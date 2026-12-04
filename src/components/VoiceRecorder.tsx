"use client";
import { useEffect, useRef, useState } from "react";
import { clock } from "@/lib/format";
import { VOICE_MAX_SECONDS } from "@/lib/media";
import { VoicePlayer } from "./VoicePlayer";

export type Recording = { blob: Blob; url: string; seconds: number };

function pickMime() {
  if (typeof MediaRecorder === "undefined") return null;
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}

/**
 * In-browser voice memos via MediaRecorder: live waveform + timer, preview
 * before posting, discard (PRD key interactions). Falls back to uploading an
 * audio file where recording isn't supported.
 */
export function VoiceRecorder({ onDone, onCancel }: { onDone: (r: Recording) => void; onCancel: () => void }) {
  const [state, setState] = useState<"idle" | "recording" | "error">("idle");
  const [seconds, setSeconds] = useState(0);
  const [err, setErr] = useState<string>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const cleanup = useRef<() => void>(() => {});
  const supported = typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && pickMime() !== null;

  useEffect(() => () => cleanup.current(), []);

  const start = async () => {
    setErr(undefined);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mime = pickMime() || undefined;
      const r = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 48_000 } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const started = Date.now();

      // waveform
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let raf = 0;
      const draw = () => {
        const c = canvas.current;
        if (c) {
          const g = c.getContext("2d")!;
          const w = (c.width = c.clientWidth * devicePixelRatio);
          const h = (c.height = c.clientHeight * devicePixelRatio);
          analyser.getByteTimeDomainData(data);
          g.clearRect(0, 0, w, h);
          g.fillStyle = "#2B2433";
          const bars = 48;
          for (let i = 0; i < bars; i++) {
            const v = Math.abs(data[Math.floor((i / bars) * data.length)] - 128) / 128;
            const bh = Math.max(3 * devicePixelRatio, v * h * 1.8);
            const bw = (w / bars) * 0.55;
            g.beginPath();
            g.roundRect(i * (w / bars), (h - bh) / 2, bw, Math.min(bh, h), bw / 2);
            g.fill();
          }
        }
        setSeconds(Math.floor((Date.now() - started) / 1000));
        raf = requestAnimationFrame(draw);
      };
      draw();

      const tick = setInterval(() => {
        if ((Date.now() - started) / 1000 >= VOICE_MAX_SECONDS) r.stop();
      }, 500);

      cleanup.current = () => {
        cancelAnimationFrame(raf);
        clearInterval(tick);
        stream.getTracks().forEach((t) => t.stop());
        ctx.close().catch(() => {});
        if (r.state !== "inactive") r.stop();
      };

      r.onstop = () => {
        const secs = Math.round((Date.now() - started) / 1000);
        cleanup.current();
        cleanup.current = () => {};
        if (!chunks.length) return;
        const blob = new Blob(chunks, { type: (r.mimeType || "audio/webm").split(";")[0] });
        onDone({ blob, url: URL.createObjectURL(blob), seconds: secs });
      };
      rec.current = r;
      r.start(250);
      setState("recording");
    } catch (e) {
      setState("error");
      setErr((e as Error).name === "NotAllowedError" ? "Microphone access was blocked — allow it in your browser, or upload an audio file instead." : "Couldn't start recording on this browser.");
    }
  };

  if (!supported || state === "error")
    return (
      <div className="stack" style={{ gap: 8 }}>
        {err && <p className="error">{err}</p>}
        <label className="field">
          Upload a voice memo instead
          <input
            className="input"
            type="file"
            accept="audio/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onDone({ blob: f, url: URL.createObjectURL(f), seconds: 0 });
            }}
          />
        </label>
        <button type="button" className="btn ghost small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    );

  return (
    <div className="row" style={{ flexWrap: "nowrap" }}>
      <button
        type="button"
        className={`mic ${state === "recording" ? "rec" : ""}`}
        onClick={() => (state === "recording" ? rec.current?.stop() : start())}
        aria-label={state === "recording" ? "Stop recording" : "Start recording"}
      >
        {state === "recording" ? "■" : "🎙️"}
      </button>
      {state === "recording" ? (
        <>
          <canvas ref={canvas} className="wave" aria-hidden="true" />
          <span className="time" style={{ fontVariantNumeric: "tabular-nums" }} aria-live="off">
            {clock(seconds)}
          </span>
        </>
      ) : (
        <span className="muted grow">Tap the mic and talk it through. Up to {VOICE_MAX_SECONDS / 60} minutes.</span>
      )}
      <button
        type="button"
        className="btn ghost small"
        onClick={() => {
          cleanup.current();
          onCancel();
        }}
      >
        Cancel
      </button>
    </div>
  );
}

export function RecordingPreview({ rec, onDiscard }: { rec: Recording; onDiscard: () => void }) {
  return (
    <div className="stack" style={{ gap: 6 }}>
      <VoicePlayer src={rec.url} duration={rec.seconds} />
      <button type="button" className="btn ghost small" style={{ alignSelf: "flex-start" }} onClick={onDiscard}>
        🗑 Discard & re-record
      </button>
    </div>
  );
}
