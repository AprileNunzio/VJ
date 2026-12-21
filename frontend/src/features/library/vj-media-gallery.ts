import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import { addMediaEntry } from "../animations/show/actions.ts";
import type { ShowState } from "../animations/show/model.ts";
import { showStore } from "../animations/show/store.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { type LibraryItem, listItems, removeItem } from "./library.service.ts";
import { displayTitle, forgetMedia, formatBytes } from "./media-url.ts";
import { formStyles } from "../../design-system/components/form/form-styles.ts";
import "./vj-media-thumb.ts";
import "./vj-media-uploader.ts";

export class VjMediaGallery extends LitElement {
  static override properties = {
    items: { state: true },
    selected: { state: true },
    status: { state: true },
    show: { state: true },
    zoneId: { state: true },
  };

  static override styles = [formStyles, css`
    :host {
      display: grid;
      gap: var(--vj-space-4);
    }
    .preview {
      display: grid;
      gap: var(--vj-space-2);
      max-width: 26rem;
    }
    .grid {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 10.5rem), 1fr));
    }
    .tile {
      all: unset;
      box-sizing: border-box;
      display: grid;
      gap: var(--vj-space-2);
      padding: var(--vj-space-2);
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container);
      cursor: pointer;
    }
    .tile:hover,
    .tile[aria-pressed="true"] {
      background: var(--md-sys-color-secondary-container);
    }
    .tile:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
    }
    strong {
      font: var(--md-sys-typescale-label-large);
      overflow-wrap: anywhere;
    }
    .meta,
    p {
      margin: 0;
      font: var(--md-sys-typescale-body-small);
      color: var(--md-sys-color-on-surface-variant);
      overflow-wrap: anywhere;
    }
    a {
      color: var(--md-sys-color-primary);
    }
    .actions {
      display: flex;
      gap: var(--vj-space-2);
      flex-wrap: wrap;
    }
  `];

  declare items: readonly LibraryItem[];
  declare selected: string;
  declare status: string;
  declare show: ShowState;
  declare zoneId: string;
  #unsubscribe: (() => void) | undefined;

  constructor() {
    super();
    this.items = [];
    this.selected = "";
    this.status = "";
    this.show = showStore.state;
    this.zoneId = showStore.state.zones[0]?.id ?? "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.refresh();
    this.#unsubscribe = showStore.subscribe((state) => {
      this.show = state;
      if (!state.zones.some((zone) => zone.id === this.zoneId)) this.zoneId = state.zones[0]?.id ?? "";
    });
  }

  override disconnectedCallback(): void {
    this.#unsubscribe?.();
    super.disconnectedCallback();
  }

  async refresh(): Promise<void> {
    try {
      this.items = await listItems();
      if (!this.items.some((item) => item.name === this.selected)) this.selected = this.items[0]?.name ?? "";
      this.status = "";
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  async #remove(item: LibraryItem): Promise<void> {
    try {
      await removeItem(item.name);
      forgetMedia(item.name);
      await this.refresh();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  #preview(item: LibraryItem) {
    return html`<div class="preview">
      <vj-media-thumb .name=${item.name} .kind=${item.kind} controls></vj-media-thumb>
      <strong>${displayTitle(item.title, item.name)}</strong>
      <p>${item.kind === "image" ? "Immagine" : "Video"} · ${formatBytes(item.bytes)} · ${item.license}${item.author ? ` · ${item.author}` : ""}${item.sourceUrl ? html` · <a href=${item.sourceUrl} target="_blank" rel="noopener noreferrer">fonte</a>` : ""}</p>
      <div class="actions">
        <select aria-label="Zona di destinazione" .value=${this.zoneId} @change=${(event: Event) => (this.zoneId = (event.target as HTMLSelectElement).value)}>
          ${this.show.zones.map((zone) => html`<option value=${zone.id}>${zone.name}</option>`)}
        </select>
        <vj-button ?disabled=${!this.zoneId} @click=${() => showStore.update((state) => addMediaEntry(state, this.zoneId, item.name))}>Aggiungi alla playlist</vj-button>
        <vj-button variant="text" @click=${() => void this.#remove(item)}>Rimuovi dalla galleria</vj-button>
      </div>
    </div>`;
  }

  override render() {
    const uploader = html`<vj-media-uploader @uploaded=${() => void this.refresh()}></vj-media-uploader>`;
    if (!this.items.length) {
      return html`${uploader}<vj-empty-state headline="Nessuna immagine o video" supporting="Carica un file da PC o smartphone qui sopra, oppure apri Aggiungi contenuti."></vj-empty-state>${this.status ? html`<p role="status">${this.status}</p>` : ""}`;
    }
    const current = this.items.find((item) => item.name === this.selected);
    return html`${uploader}
      ${current ? this.#preview(current) : ""}
      <div class="grid">
        ${this.items.map(
          (item) => html`<button class="tile" type="button" aria-pressed=${item.name === this.selected ? "true" : "false"} @click=${() => (this.selected = item.name)}>
            <vj-media-thumb .name=${item.name} .kind=${item.kind}></vj-media-thumb>
            <strong>${displayTitle(item.title, item.name)}</strong>
            <span class="meta">${item.kind === "image" ? "Immagine" : "Video"}</span>
          </button>`,
        )}
      </div>
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}`;
  }
}

customElements.define("vj-media-gallery", VjMediaGallery);

declare global {
  interface HTMLElementTagNameMap {
    "vj-media-gallery": VjMediaGallery;
  }
}
