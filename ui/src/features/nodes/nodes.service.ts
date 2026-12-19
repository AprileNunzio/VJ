import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export interface RemoteNodeView {
  readonly id: string;
  readonly name: string;
  readonly url: string;
  readonly fingerprint: string;
}

export interface NodeDraft {
  readonly id: string;
  readonly name: string;
  readonly url: string;
  readonly fingerprint: string;
  readonly token: string;
}

const encode = encodeURIComponent;

export const listNodes = (): Promise<RemoteNodeView[]> => apiJson<RemoteNodeView[]>("/nodes");

export const probeNode = async (url: string): Promise<string> => {
  const result = await apiJson<{ fingerprint: string }>("/nodes/probe", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
  return result.fingerprint;
};

export const saveNode = async (draft: NodeDraft): Promise<void> => {
  const { id, ...body } = draft;
  await apiFetch(`/nodes/${encode(id)}`, { method: "PUT", body: JSON.stringify(body) });
};

export const removeNode = async (id: string): Promise<void> => {
  await apiFetch(`/nodes/${encode(id)}`, { method: "DELETE" });
};

export const nodeModules = (id: string): Promise<unknown[]> => apiJson<unknown[]>(`/nodes/${encode(id)}/proxy/modules`);

export const slugify = (value: string): string =>
  value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
