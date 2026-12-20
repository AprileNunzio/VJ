import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export interface LibraryItem {
  readonly name: string;
  readonly title: string;
  readonly author: string;
  readonly license: string;
  readonly sourceUrl: string;
  readonly kind: "image" | "video";
  readonly bytes: number;
}

export interface ImportStatus {
  readonly running: boolean;
  readonly category: string;
  readonly imported: number;
  readonly skipped: number;
  readonly failed: number;
  readonly message: string;
}

export const listItems = (): Promise<LibraryItem[]> => apiJson<LibraryItem[]>("/library/items");

export const importStatus = (): Promise<ImportStatus> => apiJson<ImportStatus>("/library/import");

export const startImport = async (category: string, limit: number): Promise<void> => {
  await apiFetch("/library/import", { method: "POST", body: JSON.stringify({ category, limit }) });
};

export const removeItem = async (name: string): Promise<void> => {
  await apiFetch(`/library/items/${encodeURIComponent(name)}`, { method: "DELETE" });
};

export const PRESETS: readonly { readonly label: string; readonly category: string }[] = [
  { label: "Fiocchi di neve", category: "Category:Snowflakes" },
  { label: "Alberi di Natale", category: "Category:Christmas trees" },
  { label: "Decorazioni natalizie", category: "Category:Christmas decorations" },
  { label: "Fuochi d'artificio", category: "Category:Fireworks" },
  { label: "Capodanno", category: "Category:New Year" },
  { label: "Stelle", category: "Category:Stars" },
  { label: "Aurora boreale", category: "Category:Aurora" },
  { label: "Nuvole", category: "Category:Clouds" },
];
