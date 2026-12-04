/** Formatting helpers usable on server and client. */

export function timeAgo(d: Date | string) {
  const date = typeof d === "string" ? new Date(d) : d;
  const s = Math.round((Date.now() - date.getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function clock(sec: number) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function initials(name: string) {
  return (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function inline(s: string) {
  // s is already HTML-escaped
  return s
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer nofollow">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer nofollow">$2</a>');
}

/**
 * "Rich-ish" text (PRD §5.4): paragraphs, **bold**, *italic*, `code`, links,
 * > quotes and - bullets. Escapes everything first, then adds only our own tags.
 */
export function renderRich(src: string) {
  const blocks = esc(src.replace(/\r\n/g, "\n")).split(/\n{2,}/);
  const kind = (l: string) => (/^&gt;\s?/.test(l) ? "q" : /^\s*[-•*]\s+/.test(l) ? "li" : "p");
  const out: string[] = [];
  for (const block of blocks) {
    let run: string[] = [];
    let runKind = "";
    const flush = () => {
      if (!run.length) return;
      if (runKind === "q") out.push(`<blockquote>${run.map((l) => inline(l.replace(/^&gt;\s?/, ""))).join("<br>")}</blockquote>`);
      else if (runKind === "li") out.push(`<ul>${run.map((l) => `<li>${inline(l.replace(/^\s*[-•*]\s+/, ""))}</li>`).join("")}</ul>`);
      else out.push(`<p>${run.map(inline).join("<br>")}</p>`);
      run = [];
    };
    for (const line of block.split("\n")) {
      const k = kind(line);
      if (k !== runKind) flush();
      runKind = k;
      run.push(line);
    }
    flush();
  }
  return out.join("");
}
