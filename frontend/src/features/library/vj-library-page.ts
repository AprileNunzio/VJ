import { isTauri } from "@tauri-apps/api/core";
import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import "../../design-system/components/text-field/vj-text-field.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import {
  type ImportStatus,
  type LibraryItem,
  PRESETS,
  importStatus,
  listItems,
  removeItem,
  startImport,
} from "./library.service.ts";

const POLL_MS = 3000;
const DEFAULT_LIMIT = 200;

export class VjLibraryPage extends LitElement {
  static override properties = {
    items: { state: true },
    progress: { state: true },
    category: { state: true },
    limit: { state: true },
    status: { state: true },
  };

  static override styles = css`
    :host,
    .panel {
      display: grid;
      gap: var(--vj-space-4);
    }
    h1 {
      margin: 0;
      font: var(--md-sys-typescale-headline-large);
    }
    p {
      margin: var(--vj-space-1) 0 0;
      color: var(--md-sys-color-on-surface-variant);
    }
    .row {
      display: flex;
      gap: var(--vj-space-2);
      flex-wrap: wrap;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
      gap: var(--vj-space-3);
    }
    .meta {
      font: var(--md-sys-typescale-body-small);
      color: var(--md-sys-color-on-surface-variant);
      overflow-wrap: anywhere;
    }
    a {
      color: var(--md-sys-color-primary);
    }
  `;

  declare items: readonly LibraryItem[];
  declare progress: ImportStatus | undefined;
  declare category: string;
  declare limit: string;
  declare status: string;
  #timer: number | undefined;

  constructor() {
    super();
    this.items = [];
    this.progress = undefined;
    this.category = PRESETS[0]?.category ?? "";
    this.limit = String(DEFAULT_LIMIT);
    this.status = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#refresh();
    this.#timer = window.setInterval(() => void this.#refresh(), POLL_MS);
  }

  override disconnectedCallback(): void {
    window.clearInterval(this.#timer);
    super.disconnectedCallback();
  }

  async #run(action: () => Promise<void>): Promise<void> {
    try {
      await action();
      this.status = "";
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  #refresh(): Promise<void> {
    return this.#run(async () => {
      [this.items, this.progress] = await Promise.all([listItems(), importStatus()]);
    });
  }

  #start(): Promise<void> {
    const limit = Math.trunc(Number(this.limit));
    return this.#run(async () => {
      await startImport(this.category.trim(), Number.isFinite(limit) ? limit : DEFAULT_LIMIT);
      await this.#refresh();
    });
  }

  #remove(item: LibraryItem): Promise<void> {
    return this.#run(async () => {
      await removeItem(item.name);
      await this.#refresh();
    });
  }

  #importer() {
    const running = this.progress?.running === true;
    return html`<vj-card>
      <div slot="headline">Importa file liberi da Wikimedia Commons</div>
      <div class="panel">
        <div class="row">
          ${PRESETS.map(
            (preset) => html`<vj-button variant="tonal" @click=${() => (this.category = preset.category)}>${preset.label}</vj-button>`,
          )}
        </div>
        <vj-text-field label="Categoria" .value=${this.category} @valuechange=${(e: CustomEvent<string>) => (this.category = e.detail)}></vj-text-field>
        <vj-text-field label="Quanti file al massimo (1-1000)" .value=${this.limit} @valuechange=${(e: CustomEvent<string>) => (this.limit = e.detail)}></vj-text-field>
        <vj-button ?disabled=${running} @click=${() => void this.#start()}>${running ? "Importazione in corso" : "Importa"}</vj-button>
        ${this.progress && (running || this.progress.message)
          ? html`<p role="status">${this.progress.category}: ${this.progress.imported} importati, ${this.progress.skipped} già presenti, ${this.progress.failed} falliti ${this.progress.message && !running ? `(${this.progress.message})` : ""}</p>`
          : ""}
      </div>
    </vj-card>`;
  }

  override render() {
    if (isTauri()) {
      return html`<vj-empty-state headline="Gestione dal browser" supporting="Apri l'indirizzo HTTPS del motore da un browser o da Android per usare il catalogo."></vj-empty-state>`;
    }
    return html`<header>
        <h1>Catalogo</h1>
        <p>Immagini PNG, SVG, JPEG e video liberi. Ogni file conserva autore e licenza. Dopo l'importazione si usano dalla pagina Video.</p>
      </header>
      ${this.#importer()}
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}
      ${this.items.length
        ? html`<div class="grid">${this.items.map(
            (item) => html`<vj-card>
              <div slot="headline">${item.title}</div>
              <p class="meta">${item.kind === "image" ? "Immagine" : "Video"} · ${item.license}${item.author ? ` · ${item.author}` : ""}</p>
              <p class="meta">${item.name}${item.sourceUrl ? html` · <a href=${item.sourceUrl} target="_blank" rel="noopener noreferrer">fonte</a>` : ""}</p>
              <vj-button variant="text" @click=${() => void this.#remove(item)}>Rimuovi</vj-button>
            </vj-card>`,
          )}</div>`
        : html`<vj-empty-state headline="Catalogo vuoto" supporting="Scegli una categoria e premi Importa."></vj-empty-state>`}`;
  }
}

customElements.define("vj-library-page", VjLibraryPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-library-page": VjLibraryPage;
  }
}
