import { apiFetch } from "../../core/ipc/http-bridge.ts";

const MAX_CACHED = 120;
const cache = new Map<string, string>();
const pending = new Map<string, Promise<string>>();

const remember = (name: string, url: string): string => {
  cache.set(name, url);
  if (cache.size > MAX_CACHED) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) {
      const stale = cache.get(oldest);
      if (stale) URL.revokeObjectURL(stale);
      cache.delete(oldest);
    }
  }
  return url;
};

export const mediaUrl = (name: string): Promise<string> => {
  const cached = cache.get(name);
  if (cached) return Promise.resolve(cached);
  const running = pending.get(name);
  if (running) return running;
  const request = apiFetch(`/video/media/${encodeURIComponent(name)}`)
    .then((response) => response.blob())
    .then((blob) => remember(name, URL.createObjectURL(blob)))
    .finally(() => pending.delete(name));
  pending.set(name, request);
  return request;
};

export const forgetMedia = (name: string): void => {
  const url = cache.get(name);
  if (url) URL.revokeObjectURL(url);
  cache.delete(name);
};

export const displayTitle = (title: string, name: string): string => {
  const base = (title || name).replace(/^(file|image|immagine):/i, "").replace(/\.[a-z0-9]{2,4}$/i, "");
  const clean = base.replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return clean.length > 60 ? `${clean.slice(0, 57)}…` : clean;
};

export const formatBytes = (bytes: number): string => {
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};
