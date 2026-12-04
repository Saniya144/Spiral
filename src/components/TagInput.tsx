"use client";
import { useState } from "react";

/** Pick from suggestions or type your own; Enter/comma adds. */
export function TagInput({
  value,
  onChange,
  suggestions,
  max = 6,
  label,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  suggestions: string[];
  max?: number;
  label: string;
}) {
  const [draft, setDraft] = useState("");
  const add = (t: string) => {
    const tag = t.trim().replace(/^#/, "");
    if (!tag || value.some((v) => v.toLowerCase() === tag.toLowerCase()) || value.length >= max) return;
    onChange([...value, tag]);
  };
  const remove = (t: string) => onChange(value.filter((v) => v !== t));
  const extra = value.filter((v) => !suggestions.includes(v));
  return (
    <div className="stack" style={{ gap: 8 }} role="group" aria-label={label}>
      <div className="chips">
        {[...suggestions, ...extra].map((t) => {
          const on = value.includes(t);
          return (
            <button type="button" key={t} className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => (on ? remove(t) : add(t))}>
              #{t}
            </button>
          );
        })}
      </div>
      <input
        className="input"
        value={draft}
        placeholder={value.length >= max ? `Max ${max}` : "Add your own and press Enter"}
        disabled={value.length >= max}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add(draft);
            setDraft("");
          }
        }}
        aria-label={`Add ${label.toLowerCase()}`}
      />
    </div>
  );
}
