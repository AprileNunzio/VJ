import { apiFetch } from "../../core/ipc/http-bridge.ts";

export type SessionResult = string | "denied" | "limited" | "offline";

const TOKEN_PATTERN = /^vj_[0-9a-f]{64}$/;

export const requestSession = async (password: string): Promise<SessionResult> => {
  let response: Response;
  try {
    response = await fetch("/api/v1/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
      credentials: "omit",
      cache: "no-store",
    });
  } catch {
    return "offline";
  }
  if (response.status === 429) return "limited";
  if (!response.ok) return "denied";
  const payload = (await response.json().catch(() => undefined)) as { token?: unknown } | undefined;
  return typeof payload?.token === "string" && TOKEN_PATTERN.test(payload.token) ? payload.token : "denied";
};

export const passwordMustChange = async (): Promise<boolean> => {
  const response = await apiFetch("/auth/password");
  const payload = (await response.json()) as { mustChange?: unknown };
  return payload.mustChange === true;
};

export const changePassword = async (current: string, replacement: string): Promise<void> => {
  await apiFetch("/auth/password", { method: "PUT", body: JSON.stringify({ current, replacement }) });
};
