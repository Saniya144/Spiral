# Spiral — first pass

A private, group-based web app where friends drop in any piece of media and each item gets its own discussion room (text + voice). Built from **PRD: Media Discussion Platform (Working Draft v0.1)** and the Brainstorm page flow.

> Name: the PRD calls it "Salon" (placeholder); this build uses **Spiral** after the project folder. It's one constant: `APP_NAME` in `src/lib/media.ts` (plus the logo and `public/manifest.webmanifest`).

## Run it

Requires Node 20+.

```bash
npm install
npm run dev
```

Open http://localhost:3000, enter any email, and click the sign-in link shown on screen (dev mode prints it there and in the terminal instead of emailing it). Then use **"Load a demo group"** on the home page to get a populated group with three pretend friends, shares, threads and reactions.

**No database setup is needed.** Without `DATABASE_URL`, the app uses PGlite, a real Postgres compiled to WASM, stored in `./.data/pglite`. Migrations run automatically on first request. Delete `.data/` to start fresh.

To test with friends on other devices, deploy it (see "Deploying") or run `npm run dev -- -H 0.0.0.0` and share your local IP on the same Wi-Fi.

## Stack (per PRD §7)

| PRD says | This build |
| --- | --- |
| React web app (e.g. Next.js), responsive, PWA-capable | Next.js 16 App Router, React 19, TypeScript. Responsive CSS and a web manifest |
| Node backend, REST | Route handlers under `src/app/api/*`, matching the PRD API table |
| Postgres (+ pgvector later) | Postgres via Drizzle ORM. PGlite locally, any Postgres via `DATABASE_URL`. `docker-compose.yml` runs pgvector |
| Object storage with signed URLs | Local disk behind an access-checked `/api/files/[id]` (no public URLs). S3 swap point in `src/lib/storage.ts` |
| Browser MediaRecorder | Yes: webm/opus on Chrome and Firefox, mp4 on Safari, with an upload fallback |
| Managed auth (magic link + Google/Apple) | Self-contained email magic link with DB sessions (`src/lib/auth.ts`). Swap for Auth.js, Clerk or Supabase later |
| Link unfurling | Open Graph, Twitter cards and oEmbed (YouTube, Vimeo, Spotify, SoundCloud), with a 3s timeout and an SSRF guard |

## What's built

**Brainstorm flow**
1. **Home (many groups):** groups ordered by recent activity, with a soft "new" pill. *Create group* takes a name, description, wallpaper color, font and cover, then shows the invite code and link. *Join* works with a code or a `/join/CODE` link.
2. **Group home:** cover, title in the group font, and an optional photo strip. **Who's here** shows each member's intro, bio and first prompt. The **media collection** filters by category, topic tag, ⚡ quick reads or member. **Share** button. A media-map teaser shows progress toward 10 shares.
3. **Share media:** paste a link (auto-preview and auto-detected type), upload an image, or write it in. It takes a **personal reflection blurb**, a **media category** (article, video, podcast, music, film/TV, book, research paper, art, other), **topic tags** (suggested or your own), an optional **duration** and **quick-read** tag, and a "show on my profile" toggle. It catches duplicates ("someone already shared this → join that room"). **Double-tap a card to ❤️.**
4. **Threads (discussion room):** a YouTube, Vimeo, Spotify, SoundCloud or Apple embed, or the uploaded image, sits at the top. Below it, text and **voice memos** share one stream. The player has scrub and speed control; recording shows a waveform and timer, with preview and discard. You can **send pictures**. Replies are **Slack-like one-level threads**: tap Reply, or **drag a message right**. Formatting covers bold, italic, quote and bullets, and **drafts autosave**. Responses support spoiler blur, emoji reactions, editing and deleting your own, and "Seen by" (so sharers know someone opened it).
5. **Profiles:** picture, name, bio, location, interest tags and **3 dating-app-style prompts** picked from a pile. They show **shared media** (only items marked for the profile) and **Common ground**: "Both of you are into Econ" plus rooms you've both been in. A gentle 30-day activity line stands in for the TBD engagement score. Profiles are visible only to people in a shared group.

**PRD P0 also covered:** a customize panel with live preview and a **WCAG contrast guardrail** (8 soft colors plus a custom color, 8 fonts, 6 in-house covers or an upload, a photo strip of up to 8, and an accent color). Groups also have revocable invite links, email invites, admin and member roles, and leave/remove. In-app notifications respect per-group preferences. Users can delete their account and all content, and an `events` table records the analytics events in the tracking plan.

## Decisions on PRD open questions (all easy to change)

| Question | Chosen for now | Where |
| --- | --- | --- |
| Who can customize the group home? | Everyone | `ADMIN_ONLY` in `src/app/api/groups/[id]/theme/route.ts` |
| Voice memo length cap | 10 min | `VOICE_MAX_SECONDS` in `src/lib/media.ts` |
| Reaction counts vs "no likes counts" | Show *who* reacted (initials), never a number | `src/components/Reactions.tsx` |
| Engagement score | Plain 30-day activity line, no score | `src/app/u/[id]/page.tsx` |

## Not built yet (next steps)

- **Media map (P1):** add a `vector` column, embed items on share, then cluster. The data model and teaser are in place.
- **Email delivery:** add `RESEND_API_KEY` for magic links and invites. The notification email digest isn't wired up yet (the preference is saved).
- **Google/Apple sign-in**, server-side audio transcoding, transcripts and search (P1), feed paging past 30 items, and real-time updates (rooms poll every 20s).
- **S3/R2 storage** for production. Local disk doesn't persist on serverless hosts.
- **Snapshots:** the screenshots from the PRD's Snapshots tab weren't in the exported file, so the look follows the PRD's written visual direction and Kinopio. All styling lives in `src/app/globals.css` and `src/lib/theme.ts`.

## Project map

```
src/
  app/
    page.tsx               Home: groups list, create/join (HomeActions.tsx)
    g/[id]/                Group home, ShareButton.tsx (share sheet), customize/, settings/
    i/[id]/                Discussion room (Room.tsx = stream, threads, composer)
    u/[id]/                Profile · me/ edit profile · welcome/ onboarding
    login/ join/[code]/ notifications/
    api/                   REST routes (see PRD §7 API table)
  components/              Avatar, MediaCard, Reactions, VoicePlayer, VoiceRecorder, …
  lib/
    db/schema.ts           Data model (PRD §7 + brainstorm fields)
    db/index.ts            PGlite / Postgres connection + auto-migrations
    auth.ts access.ts      Magic-link sessions, membership checks
    queries.ts             Feed, rooms, notifications
    unfurl.ts media.ts     Link previews, type detection, embeds
    theme.ts               Palette, fonts, covers, contrast checks
drizzle/                   SQL migrations (npm run db:generate after schema changes)
```

## Deploying

The simplest path is a single Node host (Render, Railway, Fly, a VPS) with Postgres (Neon or Supabase) and `DATABASE_URL`, `APP_URL`, `RESEND_API_KEY` and `EMAIL_FROM` set. Then run `npm run build && npm start`. Keep `ALLOW_DEV_LOGIN` unset in production. For Vercel, move uploads to S3/R2 first.
