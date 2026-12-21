import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import {
  DEFAULT_OUTPUT_PREFS,
  type OutputColorPrefs,
  loadOutputPrefs,
  saveOutputPrefs,
} from "../output/output-prefs.service.ts";

export class VjCalibrationPage extends LitElement {
  static override properties = {
    prefs: { state: true },
    status: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-4);
    }
    .grid {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
    }
    label {
      display: grid;
      gap: 0.25rem;
      font: var(--md-sys-typescale-label-large);
    }
    .val {
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-body-small);
    }
    input[type="range"] {
      width: 100%;
      accent-color: var(--md-sys-color-primary);
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: var(--vj-space-2);
    }
  `;

  declare prefs: OutputColorPrefs;
  declare status: string;

  constructor() {
    super();
    this.prefs = DEFAULT_OUTPUT_PREFS;
    this.status = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#load();
  }

  async #load(): Promise<void> {
    try {
      this.prefs = await loadOutputPrefs();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  async #apply(next: OutputColorPrefs, msg = ""): Promise<void> {
    this.prefs = next;
    try {
      await saveOutputPrefs(next);
      this.status = msg;
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  #slider(label: string, value: number, min: number, max: number, step: number, onChange: (n: number) => void) {
    return html`<label>
      <span class="row"><span>${label}</span><span class="val">${value.toFixed(2)}</span></span>
      <input
        type="range"
        min=${min}
        max=${max}
        step=${step}
        .value=${String(value)}
        @input=${(e: Event) => onChange(Number((e.target as HTMLInputElement).value))}
      />
    </label>`;
  }

  override render() {
    const p = this.prefs;
    return html`<vj-card>
        <div class="grid">
          ${this.#slider("Luminosità", p.brightness, -0.5, 0.5, 0.01, (brightness) => void this.#apply({ ...p, brightness }))}
          ${this.#slider("Contrasto", p.contrast, 0.5, 2, 0.02, (contrast) => void this.#apply({ ...p, contrast }))}
          ${this.#slider("Gamma", p.gamma, 0.4, 2.5, 0.02, (gamma) => void this.#apply({ ...p, gamma }))}
          ${this.#slider("Rosso (R)", p.red, 0, 2, 0.02, (red) => void this.#apply({ ...p, red }))}
          ${this.#slider("Verde (G)", p.green, 0, 2, 0.02, (green) => void this.#apply({ ...p, green }))}
          ${this.#slider("Blu (B)", p.blue, 0, 2, 0.02, (blue) => void this.#apply({ ...p, blue }))}
        </div>
      </vj-card>
      <vj-card>
        <div class="grid">
          ${this.#slider("Edge Blend Sinistra", p.edge.left, 0, 0.45, 0.01, (left) => void this.#apply({ ...p, edge: { ...p.edge, left } }))}
          ${this.#slider("Edge Blend Destra", p.edge.right, 0, 0.45, 0.01, (right) => void this.#apply({ ...p, edge: { ...p.edge, right } }))}
          ${this.#slider("Edge Blend Alto", p.edge.top, 0, 0.45, 0.01, (top) => void this.#apply({ ...p, edge: { ...p.edge, top } }))}
          ${this.#slider("Edge Blend Basso", p.edge.bottom, 0, 0.45, 0.01, (bottom) => void this.#apply({ ...p, edge: { ...p.edge, bottom } }))}
          ${this.#slider("Curva Edge Blend", p.edge.gamma, 1, 4, 0.05, (gamma) => void this.#apply({ ...p, edge: { ...p.edge, gamma } }))}
        </div>
      </vj-card>
      <vj-card>
        <div class="grid">
          ${this.#slider("Colonne Wall (proiettori)", p.slice.cols, 1, 4, 1, (cols) => void this.#apply({ ...p, slice: { ...p.slice, cols: Math.round(cols), col: Math.min(p.slice.col, Math.round(cols) - 1) } }))}
          ${this.#slider("Righe Wall (proiettori)", p.slice.rows, 1, 4, 1, (rows) => void this.#apply({ ...p, slice: { ...p.slice, rows: Math.round(rows), row: Math.min(p.slice.row, Math.round(rows) - 1) } }))}
          ${this.#slider("Indice Colonna (0..N)", p.slice.col, 0, Math.max(0, p.slice.cols - 1), 1, (col) => void this.#apply({ ...p, slice: { ...p.slice, col: Math.round(col) } }))}
          ${this.#slider("Indice Riga (0..N)", p.slice.row, 0, Math.max(0, p.slice.rows - 1), 1, (row) => void this.#apply({ ...p, slice: { ...p.slice, row: Math.round(row) } }))}
        </div>
      </vj-card>
      <div class="row">
        <vj-button variant="outlined" @click=${() => void this.#apply(DEFAULT_OUTPUT_PREFS, "Valori predefiniti ripristinati.")}>
          Ripristina valori
        </vj-button>
        ${this.status ? html`<span class="val" role="status">${this.status}</span>` : ""}
      </div>`;
  }
}

customElements.define("vj-calibration-page", VjCalibrationPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-calibration-page": VjCalibrationPage;
  }
}
