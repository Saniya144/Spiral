/**
 * Development helper: creates a populated demo group (with three pretend
 * friends, shares, replies and reactions) and adds you to it, so you can feel
 * the product without recruiting friends first. Disabled in production.
 */
import { NextResponse } from "next/server";
import { getDb, schema } from "@/lib/db";
import { handler, HttpError, requireUser } from "@/lib/access";
import { devLoginAllowed } from "@/lib/auth";
import { newId, newInviteCode } from "@/lib/ids";

const FRIENDS = [
  {
    name: "Alice",
    bio: "Sends you a 40-minute video essay at 1am and expects notes by breakfast.",
    accentColor: "#B39DF2",
    location: "Brooklyn",
    interests: ["Philosophy", "Design", "Film"],
    prompts: [
      { prompt: "Currently obsessed with…", answer: "Kinopio and anything that feels like a paper notebook on a screen." },
      { prompt: "A hill I'll die on…", answer: "Long-form beats short-form, every time." },
    ],
  },
  {
    name: "Maya",
    bio: "Reads slowly, listens on walks, has Thoughts.",
    accentColor: "#7FD1AE",
    location: "Queens",
    interests: ["Econ", "Climate", "History"],
    prompts: [{ prompt: "The book I push on everyone…", answer: "The Dawn of Everything." }],
  },
  {
    name: "Jules",
    bio: "Music first, everything else second.",
    accentColor: "#FFB385",
    location: "Philadelphia",
    interests: ["Music", "Culture", "Tech"],
    prompts: [{ prompt: "I will always send you…", answer: "A live recording you have to hear with headphones on." }],
  },
];

export const POST = handler(async () => {
  if (!devLoginAllowed()) throw new HttpError(404, "Not found");
  const me = await requireUser();
  const db = await getDb();
  const ids = FRIENDS.map(() => newId());
  const groupId = newId();
  const t = (minsAgo: number) => new Date(Date.now() - minsAgo * 60_000);

  await db.transaction(async (tx) => {
    await tx.insert(schema.users).values(FRIENDS.map((f, i) => ({ id: ids[i], email: `demo+${ids[i]}@spiral.local`, ...f })));
    await tx.insert(schema.groups).values({
      id: groupId,
      name: "Sunday Salon",
      description: "Essays, albums, rabbit holes. One room per thing, take your time.",
      createdBy: ids[0],
      theme: { background: "#E9E1FA", accent: "#F48FB1", font: "fraunces", coverPreset: "confetti", coverFileId: null, photos: [] },
    });
    await tx.insert(schema.memberships).values([
      ...ids.map((id, i) => ({ userId: id, groupId, role: (i === 0 ? "admin" : "member") as "admin" | "member" })),
      { userId: me.id, groupId, role: "member" as const },
    ]);
    await tx.insert(schema.invites).values({ id: newId(), groupId, code: newInviteCode(), createdBy: ids[0] });

    const items = [
      {
        id: newId(),
        sharedBy: ids[0],
        url: "https://paulgraham.com/greatwork.html",
        title: "How to Do Great Work",
        source: "paulgraham.com",
        mediaType: "article",
        topics: ["Philosophy", "Lifestyle"],
        durationMinutes: 45,
        note: "Long, but the bit about curiosity being the engine (not discipline) has been rattling around my head all week. Curious whether it reads as wisdom or as survivorship bias to you.",
        createdAt: t(60 * 26),
      },
      {
        id: newId(),
        sharedBy: ids[1],
        url: null,
        title: "The Dawn of Everything — Graeber & Wengrow",
        source: "",
        mediaType: "book",
        topics: ["History", "Econ"],
        durationMinutes: null,
        note: "Halfway through. Chapter 2 on 'indigenous critique' is the most fun I've had with a history book. Anyone want to read along?",
        createdAt: t(60 * 8),
      },
      {
        id: newId(),
        sharedBy: ids[2],
        url: null,
        title: "Kind of Blue — Miles Davis",
        source: "",
        mediaType: "music",
        topics: ["Music", "Culture"],
        durationMinutes: 46,
        note: "Sunday morning record. Listen to 'Blue in Green' twice in a row and tell me it isn't a different song the second time.",
        createdAt: t(90),
      },
      {
        id: newId(),
        sharedBy: ids[0],
        url: "https://en.wikipedia.org/wiki/The_Garden_of_Earthly_Delights",
        title: "The Garden of Earthly Delights — Hieronymus Bosch",
        source: "wikipedia.org",
        mediaType: "art",
        topics: ["Design", "History"],
        durationMinutes: 5,
        quickRead: true,
        note: "Zoom into the right panel. Someone is playing music on a butt. 1500s were wild.",
        createdAt: t(20),
      },
    ];
    await tx.insert(schema.mediaItems).values(
      items.map((i) => ({ ...i, groupId, description: "", lastActivityAt: i.createdAt, quickRead: i.quickRead ?? false })),
    );

    const r1 = newId();
    await tx.insert(schema.responses).values([
      {
        id: r1,
        itemId: items[0].id,
        authorId: ids[1],
        type: "text",
        body: "Reads as wisdom to me, *with* a big asterisk.\n\n> Curiosity is the engine\n\nSure — but curiosity needs slack, and slack is unevenly distributed. The essay quietly assumes you already have it.",
        createdAt: t(60 * 20),
      },
      {
        id: newId(),
        itemId: items[0].id,
        authorId: ids[0],
        parentResponseId: r1,
        type: "text",
        body: "Okay this is exactly the tension I couldn't name. Slack as a precondition, not a reward.",
        createdAt: t(60 * 19),
      },
      {
        id: newId(),
        itemId: items[0].id,
        authorId: ids[2],
        type: "text",
        body: "Spoiler for the ending: he basically says the answer is to keep a list of questions. I started one.",
        isSpoiler: true,
        createdAt: t(60 * 3),
      },
      {
        id: newId(),
        itemId: items[1].id,
        authorId: ids[2],
        type: "text",
        body: "I'm in. Starting tonight — chapter-a-week pace?",
        createdAt: t(60 * 6),
      },
    ]);
    await tx.insert(schema.reactions).values([
      { id: newId(), targetType: "item", targetId: items[0].id, userId: ids[1], emoji: "❤️" },
      { id: newId(), targetType: "item", targetId: items[0].id, userId: ids[2], emoji: "🤯" },
      { id: newId(), targetType: "response", targetId: r1, userId: ids[0], emoji: "🔥" },
      { id: newId(), targetType: "item", targetId: items[3].id, userId: ids[2], emoji: "😂" },
    ]);
  });
  return NextResponse.json({ groupId });
});
