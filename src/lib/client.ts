"use client";
/** Small browser helpers: JSON fetch with friendly errors, toasts, uploads. */

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  const res = await fetch(path, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: { ...(opts.body ? { "Content-Type": "application/json" } : {}), ...opts.headers },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as { error?: string }).error ?? "Something went wrong") as Error & { status?: number; data?: unknown };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

export async function upload(file: Blob, kind: string, groupId?: string, filename = "upload") {
  const form = new FormData();
  form.append("file", file instanceof File ? file : new File([file], filename, { type: file.type }));
  form.append("kind", kind);
  if (groupId) form.append("groupId", groupId);
  const res = await fetch("/api/uploads", { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Upload failed");
  return data as { id: string; url: string; mime: string };
}

export function toast(message: string) {
  window.dispatchEvent(new CustomEvent("spiral:toast", { detail: message }));
}
