import { AppError } from "../errors/app-error.ts";
import type { CommandMap, KernelEvent } from "./contracts.ts";
import { UNAUTHORIZED_EVENT, session } from "./session.ts";

interface Route {
  readonly method: "GET" | "POST";
  readonly path: string;
}

type RouteTable = { readonly [K in keyof CommandMap]: (args: CommandMap[K]["args"]) => Route };

const ROUTES: RouteTable = {
  system_info: () => ({ method: "GET", path: "/system" }),
  modules_list: () => ({ method: "GET", path: "/modules" }),
  modules_start: ({ id }) => ({ method: "POST", path: `/modules/${encodeURIComponent(id)}/start` }),
  modules_stop: ({ id }) => ({ method: "POST", path: `/modules/${encodeURIComponent(id)}/stop` }),
};

const API = "/api/v1";

export const apiFetch = async (path: string, init: RequestInit = {}): Promise<Response> => {
  const token = session.token();
  if (!token) throw new AppError("unauthorized", "Accesso richiesto.");
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${token}`);
  if (init.body !== undefined) headers.set("content-type", "application/json");
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, { ...init, headers, credentials: "omit", cache: "no-store" });
  } catch (cause) {
    throw new AppError("network", "Il motore VJ non risponde.", { cause });
  }
  if (response.status === 401) {
    session.clear();
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    throw new AppError("unauthorized", "Sessione scaduta o token non valido.");
  }
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => undefined);
    throw AppError.from(payload ?? new AppError("http_error", `Richiesta rifiutata (${response.status}).`));
  }
  return response;
};

export const apiJson = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const response = await apiFetch(path, init);
  return (await response.json()) as T;
};

export const httpCall = async <K extends keyof CommandMap>(
  command: K,
  args: CommandMap[K]["args"],
): Promise<CommandMap[K]["result"]> => {
  const route = ROUTES[command](args);
  const response = await apiFetch(route.path, { method: route.method });
  return response.status === 204 ? (null as CommandMap[K]["result"]) : ((await response.json()) as CommandMap[K]["result"]);
};

const parseFrames = (buffer: string, emit: (event: KernelEvent) => void): string => {
  const frames = buffer.split("\n\n");
  const rest = frames.pop() ?? "";
  for (const frame of frames) {
    const data = frame
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .join("");
    if (data) emit(JSON.parse(data) as KernelEvent);
  }
  return rest;
};

export const httpEvents = (emit: (event: KernelEvent) => void): (() => void) => {
  const controller = new AbortController();
  const loop = async (): Promise<void> => {
    let delay = 1000;
    while (!controller.signal.aborted) {
      try {
        const response = await apiFetch("/events", { signal: controller.signal });
        const reader = response.body?.getReader();
        if (!reader) return;
        const decoder = new TextDecoder();
        let buffer = "";
        delay = 1000;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer = parseFrames(buffer + decoder.decode(value, { stream: true }), emit);
        }
      } catch (cause) {
        if (controller.signal.aborted || (cause instanceof AppError && cause.code === "unauthorized")) return;
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(delay * 2, 15000);
    }
  };
  void loop();
  return () => controller.abort();
};
