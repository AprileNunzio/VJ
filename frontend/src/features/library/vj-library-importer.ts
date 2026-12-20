import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/text-field/vj-text-field.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { type ImportStatus, PRESETS, importStatus, startImport } from "./library.service.ts";

const POLL_MS = 3000;
const DEFAULT_LIMIT = 50;

export class VjLibraryImporter extends LitElement {
  static override properties = {
    progress: { state: true },
    category: { state: true },
    limit: { state: true },
    status: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-4);
      max-width: 40rem;
    }
    p {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-body-medium);
    }
    .row {
      display: flex;
      gap: var(--vj-space-2);
      flex-wrap: wrap;
    }
  `;

  declare progress: ImportStatus | undefined;
  declare category: string;
  declare limit: string;
  declare status: string;
  #timer: number | undefined;
  #wasRunning = false;

  constructor() {
    super();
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

  async #refresh(): Promise<void> {
    try {
      this.progress = await importStatus();
      this.status = "";
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
    const running = this.progress?.running === true;
    if (this.#wasRunning !== running) this.dispatchEvent(new CustomEvent("imported", { bubbles: true, composed: true }));
    this.#wasRunning = running;
  }

  async #start(): Promise<void> {
    const limit = Math.trunc(Number(this.limit));
    try {
      await startImport(this.category.trim(), Number.isFinite(limit) ? limit : DEFAULT_LIMIT);
      await this.#refresh();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  override render() {
    const running = this.progress?.running === true;
    return html`<p>Scarica immagini e video liberi da Wikimedia Commons. Ogni file conserva autore e licenza e compare subito in Immagini e video.</p>
      <div class="row">
        ${PRESETS.map((preset) => html`<vj-button variant="tonal" @click=${() => (this.category = preset.category)}>${preset.label}</vj-button>`)}
      </div>
      <vj-text-field label="Categoria Commons" .value=${this.category} @valuechange=${(e: CustomEvent<string>) => (this.category = e.detail)}></vj-text-field>
      <vj-text-field label="Quanti file al massimo (1-1000)" .value=${this.limit} @valuechange=${(e: CustomEvent<string>) => (this.limit = e.detail)}></vj-text-field>
      <vj-button ?disabled=${running} @click=${() => void this.#start()}>${running ? "Download in corso" : "Scarica"}</vj-button>
      ${this.progress && (running || this.progress.message)
        ? html`<p role="status">${this.progress.imported} scaricati, ${this.progress.skipped} già presenti, ${this.progress.failed} falliti${this.progress.message && !running ? ` (${this.progress.message})` : ""}</p>`
        : ""}
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}`;
  }
}

customElements.define("vj-library-importer", VjLibraryImporter);

declare global {
  interface HTMLElementTagNameMap {
    "vj-library-importer": VjLibraryImporter;
  }
}
