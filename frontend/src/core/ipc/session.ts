const KEY = "vj.token";

export const session = {
  token(): string | undefined {
    return sessionStorage.getItem(KEY) ?? undefined;
  },
  save(token: string): void {
    sessionStorage.setItem(KEY, token);
  },
  clear(): void {
    sessionStorage.removeItem(KEY);
  },
};

export const UNAUTHORIZED_EVENT = "vj:unauthorized";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,256}$/;

export const consumeUrlToken = (): void => {
  const url = new URL(globalThis.location.href);
  const token = url.searchParams.get("token");
  if (token === null) return;
  url.searchParams.delete("token");
  globalThis.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  if (TOKEN_PATTERN.test(token)) session.save(token);
};
