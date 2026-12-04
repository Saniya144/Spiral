/** Media categories, topic tags and URL → type/embed detection. Shared by client and server. */

export const APP_NAME = "Spiral";

export const MEDIA_TYPES = [
  { id: "article", label: "Article", emoji: "📰", tint: "#FDE2C8" },
  { id: "video", label: "Video", emoji: "🎬", tint: "#FBD3DC" },
  { id: "podcast", label: "Podcast", emoji: "🎧", tint: "#DCD3F7" },
  { id: "music", label: "Music", emoji: "🎵", tint: "#CDEBE0" },
  { id: "film_tv", label: "Film / TV", emoji: "🍿", tint: "#FCE9A8" },
  { id: "book", label: "Book", emoji: "📚", tint: "#D4E6F9" },
  { id: "research", label: "Research paper", emoji: "🔬", tint: "#E3F0C8" },
  { id: "art", label: "Art", emoji: "🎨", tint: "#F9D7EF" },
  { id: "other", label: "Other", emoji: "✨", tint: "#EDE7DD" },
] as const;

export type MediaTypeId = (typeof MEDIA_TYPES)[number]["id"];
export const MEDIA_TYPE_IDS = MEDIA_TYPES.map((m) => m.id) as MediaTypeId[];

export function mediaType(id: string) {
  return MEDIA_TYPES.find((m) => m.id === id) ?? MEDIA_TYPES[MEDIA_TYPES.length - 1];
}

/** Suggested topic tags (from the Brainstorm tab); members can add their own. */
export const TOPIC_SUGGESTIONS = [
  "Econ",
  "Philosophy",
  "Lifestyle",
  "Politics",
  "Science",
  "Tech",
  "Culture",
  "History",
  "Design",
  "Health",
  "Fiction",
  "Climate",
];

/** Dating-app style profile prompts — members pick 3 from the pile. */
export const PROFILE_PROMPTS = [
  "The last thing that rewired my brain was…",
  "I will always send you…",
  "A hill I'll die on…",
  "My comfort rewatch is…",
  "Currently obsessed with…",
  "The book I push on everyone…",
  "Ask me about…",
  "A rabbit hole I fell into recently…",
  "My ideal Sunday involves…",
  "Something I changed my mind about…",
  "The podcast episode I quote too much…",
  "Underrated artist you should know…",
];

export const VOICE_MAX_SECONDS = 10 * 60; // PRD open question — 10 min cap for now
export const REACTION_EMOJI = ["❤️", "🔥", "😂", "🤯", "🤔", "👏"];

const host = (u: URL) => u.hostname.replace(/^www\./, "").replace(/^m\./, "");

/** Best-guess media type from a URL; always editable in the share sheet. */
export function detectMediaType(rawUrl: string, ogType?: string | null): MediaTypeId {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return "other";
  }
  const h = host(u);
  const p = u.pathname.toLowerCase();
  if (/(youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|twitch\.tv)$/.test(h)) return "video";
  if (h === "open.spotify.com" && /\/(episode|show)\//.test(p)) return "podcast";
  if (/podcasts\.apple\.com$|overcast\.fm$|pca\.st$|pocketcasts\.com$/.test(h)) return "podcast";
  if (/(open\.spotify\.com|music\.apple\.com|soundcloud\.com|bandcamp\.com|tidal\.com)$/.test(h)) return "music";
  if (/(letterboxd\.com|imdb\.com|themoviedb\.org|netflix\.com|mubi\.com)$/.test(h)) return "film_tv";
  if (/(goodreads\.com|thestorygraph\.com|bookshop\.org|openlibrary\.org)$/.test(h)) return "book";
  if (h === "amazon.com" && p.includes("/dp/")) return "book";
  if (/(arxiv\.org|nber\.org|ssrn\.com|doi\.org|jstor\.org|pubmed|nature\.com|sciencedirect\.com|biorxiv\.org)/.test(h)) return "research";
  if (p.endsWith(".pdf")) return "research";
  if (/(are\.na|artsy\.net|behance\.net|dribbble\.com|metmuseum\.org|moma\.org|tate\.org\.uk)$/.test(h)) return "art";
  if (ogType?.startsWith("video")) return "video";
  if (ogType?.startsWith("music")) return "music";
  if (ogType === "book" || ogType?.startsWith("books")) return "book";
  if (ogType === "article") return "article";
  return "article";
}

export function sourceName(rawUrl: string | null | undefined): string {
  if (!rawUrl) return "";
  try {
    return host(new URL(rawUrl));
  } catch {
    return "";
  }
}

/**
 * Embeddable player for a URL (YouTube, Vimeo, Spotify, SoundCloud, Apple Podcasts/Music).
 * We compute iframe src ourselves instead of trusting remote oEmbed HTML.
 */
export function embedFor(rawUrl: string | null | undefined): { src: string; height: number; aspect?: string } | null {
  if (!rawUrl) return null;
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  const h = host(u);
  if (h === "youtube.com" || h === "youtu.be" || h === "music.youtube.com") {
    let id = h === "youtu.be" ? u.pathname.slice(1) : u.searchParams.get("v");
    if (!id && u.pathname.startsWith("/shorts/")) id = u.pathname.split("/")[2];
    if (!id && u.pathname.startsWith("/embed/")) id = u.pathname.split("/")[2];
    if (id && /^[\w-]{6,20}$/.test(id)) return { src: `https://www.youtube-nocookie.com/embed/${id}`, height: 0, aspect: "16 / 9" };
  }
  if (h === "vimeo.com") {
    const id = u.pathname.split("/").find((s) => /^\d+$/.test(s));
    if (id) return { src: `https://player.vimeo.com/video/${id}`, height: 0, aspect: "16 / 9" };
  }
  if (h === "open.spotify.com") {
    const m = u.pathname.match(/\/(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/);
    if (m) return { src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, height: m[1] === "track" || m[1] === "episode" ? 152 : 352 };
  }
  if (h === "soundcloud.com") {
    return { src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(rawUrl)}&color=%23ff9eb5&visual=false`, height: 166 };
  }
  if (h === "podcasts.apple.com") {
    return { src: `https://embed.podcasts.apple.com${u.pathname}${u.search}`, height: u.searchParams.get("i") ? 175 : 450 };
  }
  if (h === "music.apple.com") {
    return { src: `https://embed.music.apple.com${u.pathname}${u.search}`, height: 175 };
  }
  return null;
}
