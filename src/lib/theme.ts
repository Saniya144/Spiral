/** Group theming: curated palette, fonts, cover presets and the contrast guardrail (PRD §5.5). */
import type { Theme } from "./db/schema";

export const PALETTE = [
  { name: "Peach paper", hex: "#FCE8DC" },
  { name: "Butter", hex: "#FBF1C7" },
  { name: "Mint", hex: "#DDF1E4" },
  { name: "Sky", hex: "#DCEBFA" },
  { name: "Lilac", hex: "#E9E1FA" },
  { name: "Bubblegum", hex: "#FADDE8" },
  { name: "Oat", hex: "#F3EDE3" },
  { name: "Sage", hex: "#E2E9D6" },
];

export const ACCENTS = ["#F48FB1", "#FFB385", "#F5CF5B", "#7FD1AE", "#7DB7F0", "#B39DF2", "#E27C6B", "#5C6BC0"];

export const FONTS = [
  { id: "fraunces", label: "Fraunces", family: "'Fraunces Variable', Georgia, serif", vibe: "warm serif" },
  { id: "instrument", label: "Instrument Serif", family: "'Instrument Serif', Georgia, serif", vibe: "editorial" },
  { id: "dmsans", label: "DM Sans", family: "'DM Sans Variable', system-ui, sans-serif", vibe: "clean" },
  { id: "grotesk", label: "Space Grotesk", family: "'Space Grotesk Variable', system-ui, sans-serif", vibe: "techy" },
  { id: "nunito", label: "Nunito", family: "'Nunito Variable', system-ui, sans-serif", vibe: "round & soft" },
  { id: "youngserif", label: "Young Serif", family: "'Young Serif', Georgia, serif", vibe: "bookish" },
  { id: "caveat", label: "Caveat", family: "'Caveat Variable', 'Comic Sans MS', cursive", vibe: "handwritten" },
  { id: "plexmono", label: "IBM Plex Mono", family: "'IBM Plex Mono', ui-monospace, monospace", vibe: "zine typewriter" },
] as const;


export function fontFamily(id: string | undefined) {
  return (FONTS.find((f) => f.id === id) ?? FONTS[0]).family;
}

/** In-house cover art (PRD: "ship with a small in-house set first"; artist library is P1). */
export const COVER_PRESETS = [
  { id: "blobs", label: "Soft blobs", artist: "Spiral studio", src: "/covers/blobs.svg" },
  { id: "confetti", label: "Paper confetti", artist: "Spiral studio", src: "/covers/confetti.svg" },
  { id: "waves", label: "Slow waves", artist: "Spiral studio", src: "/covers/waves.svg" },
  { id: "grid", label: "Notebook grid", artist: "Spiral studio", src: "/covers/grid.svg" },
  { id: "sun", label: "Sunrise", artist: "Spiral studio", src: "/covers/sun.svg" },
  { id: "spiral", label: "Spiral", artist: "Spiral studio", src: "/covers/spiral.svg" },
];

export function coverSrc(theme: Theme): string {
  if (theme.coverFileId) return `/api/files/${theme.coverFileId}`;
  return (COVER_PRESETS.find((c) => c.id === theme.coverPreset) ?? COVER_PRESETS[0]).src;
}

export const DEFAULT_THEME: Theme = {
  background: PALETTE[0].hex,
  accent: ACCENTS[0],
  font: "fraunces",
  coverPreset: "blobs",
  coverFileId: null,
  photos: [],
};

// ── Contrast (WCAG 2.2) ─────────────────────────────────────
export function isHex(s: unknown): s is string {
  return typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s);
}

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function contrast(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

export const INK_DARK = "#2B2433";
export const INK_LIGHT = "#FFFDF8";

/** Pick whichever ink reads best on the background; report whether it passes AA. */
export function inkFor(bg: string) {
  const dark = contrast(bg, INK_DARK);
  const light = contrast(bg, INK_LIGHT);
  const ink = dark >= light ? INK_DARK : INK_LIGHT;
  const ratio = Math.max(dark, light);
  return { ink, ratio, passes: ratio >= 4.5 };
}

/** CSS custom properties applied to a group's space. */
export function themeVars(theme: Theme): Record<string, string> {
  const { ink } = inkFor(theme.background);
  return {
    "--g-bg": theme.background,
    "--g-ink": ink,
    "--g-accent": theme.accent,
    "--g-accent-ink": inkFor(theme.accent).ink,
    "--g-font": fontFamily(theme.font),
  };
}
