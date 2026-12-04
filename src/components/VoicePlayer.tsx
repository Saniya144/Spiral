"use client";
import { useEffect, useRef, useState } from "react";
import { clock } from "@/lib/format";

const SPEEDS = [1, 1.25, 1.5, 2];

/** Voice memo player: play/pause, scrub, speed (PRD §5.4). Reports % listened once. */
export function VoicePlayer({ src, duration, onListened }: { src: string; duration?: number | null; onListened?: (pct: number) => void }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [len, setLen] = useState(duration ?? 0);
  const [speed, setSpeed] = useState(1);
  const maxPct = useRef(0);

  useEffect(() => {
    const a = ref.current!;
    const onTime = () => {
      setT(a.currentTime);
      if (len) maxPct.current = Math.max(maxPct.current, a.currentTime / len);
    };
    const onMeta = () => isFinite(a.duration) && a.duration > 0 && setLen(a.duration);
    const onEnd = () => {
      setPlaying(false);
      onListened?.(1);
    };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("durationchange", onMeta);
    a.addEventListener("ended", onEnd);
    return () => {
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("durationchange", onMeta);
      a.removeEventListener("ended", onEnd);
    };
  }, [len, onListened]);

  const toggle = async () => {
    const a = ref.current!;
    if (a.paused) {
      await a.play();
      setPlaying(true);
    } else {
      a.pause();
      setPlaying(false);
      if (maxPct.current > 0) onListened?.(maxPct.current);
    }
  };

  return (
    <div className="player">
      <audio ref={ref} src={src} preload="metadata" />
      <button type="button" className="play" onClick={toggle} aria-label={playing ? "Pause voice memo" : "Play voice memo"}>
        {playing ? (
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="4" width="5" height="16" rx="1.5" fill="currentColor" />
            <rect x="14" y="4" width="5" height="16" rx="1.5" fill="currentColor" />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z" fill="currentColor" />
          </svg>
        )}
      </button>
      <input
        type="range"
        min={0}
        max={len || 1}
        step={0.1}
        value={Math.min(t, len || 1)}
        onChange={(e) => {
          ref.current!.currentTime = Number(e.target.value);
          setT(Number(e.target.value));
        }}
        aria-label="Scrub"
      />
      <span className="time">
        {clock(t)} / {clock(len)}
      </span>
      <button
        type="button"
        className="speed"
        onClick={() => {
          const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
          ref.current!.playbackRate = next;
          setSpeed(next);
        }}
        aria-label={`Playback speed ${speed}x`}
      >
        {speed}×
      </button>
    </div>
  );
}
