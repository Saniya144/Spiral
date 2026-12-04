/**
 * Link previews: Open Graph / Twitter cards / <title>, plus oEmbed for a few
 * providers that hide OG tags. 3s budget (PRD §5 performance); on any failure the
 * share sheet falls back to manual entry.
 */

import "server-only";
import dns from "node:dns/promises";
import net from "node:net";
import { detectMediaType, sourceName, type MediaTypeId } from "./media";

export type Preview = {
  url: string;
  title: string;
  description: string;
  thumbnail: string | null;
  source: string;
  mediaType: MediaTypeId;
  durationMinutes: number | null;
};

const TIMEOUT_MS = 3000;
const MAX_BYTES = 1_000_000;

function isPrivateIp(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") || v.startsWith("::ffff:192.168.");
}

/** Refuse to fetch internal addresses (SSRF guard). */
async function assertPublic(u: URL) {
  if (!/^https?:$/.test(u.protocol)) throw new Error("Only http(s) links");
  if (u.hostname === "localhost") throw new Error("Blocked host");
  const addrs = net.isIP(u.hostname) ? [{ address: u.hostname }] : await dns.lookup(u.hostname, { all: true });
  if (addrs.some((a) => isPrivateIp(a.address))) throw new Error("Blocked host");
}

async function safeFetch(url: string, accept: string, signal: AbortSignal) {
  let current = new URL(url);
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(current);
    const res = await fetch(current, {
      redirect: "manual",
      signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; SpiralBot/0.1; +link-preview)",
        Accept: accept,
        "Accept-Language": "en",
      },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, current);
      continue;
    }
    return { res, finalUrl: current.toString() };
  }
  throw new Error("Too many redirects");
}

async function readCapped(res: Response) {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
    // OG tags live in <head>; stop once we've passed it
    if (Buffer.concat(chunks).toString("utf8").includes("</head>")) break;
  }
  reader.cancel().catch(() => {});
  return Buffer.concat(chunks).toString("utf8");
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .trim();

export function metaTags(html: string) {
  const out: Record<string, string> = {};
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attr = (name: string) => tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"));
    const key = attr("property") ?? attr("name") ?? attr("itemprop");
    const val = attr("content");
    if (key && val) {
      const k = (key[2] ?? key[3]).toLowerCase();
      if (!(k in out)) out[k] = decode(val[2] ?? val[3]);
    }
  }
  const title = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  if (title) out["html:title"] = decode(title[1]);
  return out;
}

function isoDurationToMinutes(iso?: string) {
  const m = iso?.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return null;
  const mins = Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) + Math.round(Number(m[3] ?? 0) / 60);
  return mins || null;
}

const OEMBED: { test: RegExp; endpoint: (u: string) => string }[] = [
  { test: /(^|\.)youtube\.com$|^youtu\.be$/, endpoint: (u) => `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(u)}` },
  { test: /(^|\.)vimeo\.com$/, endpoint: (u) => `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(u)}` },
  { test: /^open\.spotify\.com$/, endpoint: (u) => `https://open.spotify.com/oembed?url=${encodeURIComponent(u)}` },
  { test: /(^|\.)soundcloud\.com$/, endpoint: (u) => `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(u)}` },
];

export async function unfurl(rawUrl: string): Promise<Preview> {
  const url = new URL(rawUrl.trim()).toString();
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const base: Preview = {
    url,
    title: "",
    description: "",
    thumbnail: null,
    source: sourceName(url),
    mediaType: detectMediaType(url),
    durationMinutes: null,
  };

  const host = new URL(url).hostname.replace(/^www\./, "");
  const oembed = OEMBED.find((o) => o.test.test(host));

  const [ogResult, oeResult] = await Promise.allSettled([
    (async () => {
      const { res, finalUrl } = await safeFetch(url, "text/html,application/xhtml+xml", signal);
      if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return null;
      return { meta: metaTags(await readCapped(res)), finalUrl };
    })(),
    (async () => {
      if (!oembed) return null;
      const { res } = await safeFetch(oembed.endpoint(url), "application/json", signal);
      return res.ok ? ((await res.json()) as { title?: string; thumbnail_url?: string; author_name?: string; provider_name?: string }) : null;
    })(),
  ]);

  const og = ogResult.status === "fulfilled" ? ogResult.value : null;
  const oe = oeResult.status === "fulfilled" ? oeResult.value : null;
  const m = og?.meta ?? {};

  const thumb = m["og:image"] ?? m["og:image:url"] ?? m["twitter:image"] ?? m["twitter:image:src"] ?? oe?.thumbnail_url ?? null;
  return {
    ...base,
    title: oe?.title || m["og:title"] || m["twitter:title"] || m["html:title"] || "",
    description: m["og:description"] ?? m["twitter:description"] ?? m["description"] ?? "",
    thumbnail: thumb ? new URL(thumb, og?.finalUrl ?? url).toString() : null,
    source: m["og:site_name"] || oe?.provider_name || base.source,
    mediaType: detectMediaType(url, m["og:type"]),
    durationMinutes:
      isoDurationToMinutes(m["duration"]) ??
      (m["video:duration"] ? Math.round(Number(m["video:duration"]) / 60) || null : null) ??
      (m["twitter:data1"]?.match(/(\d+)\s*min/i) ? Number(m["twitter:data1"].match(/(\d+)\s*min/i)![1]) : null),
  };
}
