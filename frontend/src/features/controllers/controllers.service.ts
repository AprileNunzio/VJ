import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export interface BoundCell {
  readonly cell: { readonly row: number; readonly column: number };
  readonly binding: { readonly kind: string; readonly universe?: number; readonly channel?: number };
}

export interface MatrixSnapshot {
  readonly dimensions: { readonly rows: number; readonly columns: number };
  readonly cells: readonly BoundCell[];
}

export const MODULE_ID = "apc-mini";

export const loadMatrix = (): Promise<MatrixSnapshot> => apiJson<MatrixSnapshot>(`/modules/${MODULE_ID}/matrix`);

export const bindDmx = async (row: number, column: number, universe: number, channel: number): Promise<void> => {
  await apiFetch(`/modules/${MODULE_ID}/matrix/${row}/${column}`, {
    method: "PUT",
    body: JSON.stringify({ kind: "dmxChannel", universe, channel }),
  });
};

export const unbind = async (row: number, column: number): Promise<void> => {
  await apiFetch(`/modules/${MODULE_ID}/matrix/${row}/${column}`, { method: "DELETE" });
};

export const startController = async (): Promise<void> => {
  await apiFetch(`/modules/${MODULE_ID}/start`, { method: "POST" });
};
