import { renderRich } from "@/lib/format";

/** Renders "rich-ish" text. renderRich escapes all input before adding its own tags. */
export function RichText({ text, className = "" }: { text: string; className?: string }) {
  return <div className={`rich ${className}`} dangerouslySetInnerHTML={{ __html: renderRich(text) }} />;
}
