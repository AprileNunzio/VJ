import { isTauri } from "@tauri-apps/api/core";
import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import "../../design-system/components/text-field/vj-text-field.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { onKernelEvent } from "../../core/ipc/bridge.ts";
import { MODULE_ID, type MatrixSnapshot, bindDmx, loadMatrix, startController, unbind } from "./controllers.service.ts";

const SIZE = 8;
const FLASH_MS = 250;

export class VjControllersPage extends LitElement {
  static override properties = {
    matrix: { state: true },
    selected: { state: true },
    universe: { state: true },
    channel: { state: true },
    flashed: { state: true },
    status: { state: true },
  };

  static override styles = css`
    :host,
    .editor {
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
    .pads {
      display: grid;
      grid-template-columns: repeat(8, minmax(0, 1fr));
      gap: var(--vj-space-2);
      max-width: 560px;
    }
    .pad {
      all: unset;
      box-sizing: border-box;
      aspect-ratio: 1;
      display: grid;
      place-items: center;
      cursor: pointer;
      border-radius: var(--md-sys-shape-corner-small);
      background: var(--md-sys-color-surface-container-highest);
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-label-small);
      transition:
        border-radius var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial),
        background-color var(--md-sys-motion-spring-default-effects-duration) var(--md-sys-motion-spring-default-effects);
    }
    .pad[data-bound="true"] {
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
    }
    .pad[data-flash="true"] {
      background: var(--md-sys-color-primary);
      color: var(--md-sys-color-on-primary);
      border-radius: var(--md-sys-shape-corner-large);
    }
    .pad[aria-pressed="true"] {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 1px;
    }
    .pad:focus-visible {
      outline: 3px solid var(--md-sys-color-tertiary);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-3);
    }
  `;

  declare matrix: MatrixSnapshot | undefined;
  declare selected: string;
  declare universe: string;
  declare channel: string;
  declare flashed: string;
  declare status: string;
  #stopEvents: (() => void) | undefined;
  #flashTimer: number | undefined;

  constructor() {
    super();
    this.matrix = undefined;
    this.selected = "";
    this.universe = "0";
    this.channel = "1";
    this.flashed = "";
    this.status = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (isTauri()) return;
    void this.#refresh();
    void onKernelEvent((event) => {
      if (event.type !== "cellTriggered" || event.module !== MODULE_ID) return;
      this.flashed = `${event.cell.row}:${event.cell.column}`;
      window.clearTimeout(this.#flashTimer);
      this.#flashTimer = window.setTimeout(() => (this.flashed = ""), FLASH_MS);
    }).then((stop) => (this.#stopEvents = stop));
  }

  override disconnectedCallback(): void {
    this.#stopEvents?.();
    window.clearTimeout(this.#flashTimer);
    super.disconnectedCallback();
  }

  async #guard(task: () => Promise<void>): Promise<void> {
    try {
      await task();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  #refresh(): Promise<void> {
    return this.#guard(async () => {
      this.matrix = await loadMatrix();
    });
  }

  #binding(row: number, column: number): string | undefined {
    const bound = this.matrix?.cells.find((item) => item.cell.row === row && item.cell.column === column);
    if (!bound) return undefined;
    return bound.binding.kind === "dmxChannel" ? `U${bound.binding.universe}\nC${bound.binding.channel}` : bound.binding.kind;
  }

  #select(row: number, column: number): void {
    this.selected = `${row}:${column}`;
    const bound = this.matrix?.cells.find((item) => item.cell.row === row && item.cell.column === column);
    if (bound?.binding.kind === "dmxChannel") {
      this.universe = String(bound.binding.universe ?? 0);
      this.channel = String(bound.binding.channel ?? 1);
    }
  }

  #coordinates(): [number, number] | undefined {
    const [row, column] = this.selected.split(":").map(Number);
    return row === undefined || column === undefined || Number.isNaN(row) || Number.isNaN(column) ? undefined : [row, column];
  }

  #apply(): Promise<void> {
    const at = this.#coordinates();
    if (!at) return Promise.resolve();
    return this.#guard(async () => {
      await bindDmx(at[0], at[1], Number(this.universe) || 0, Number(this.channel) || 1);
      this.status = "Pad collegato al canale DMX.";
      await this.#refresh();
    });
  }

  #clear(): Promise<void> {
    const at = this.#coordinates();
    if (!at) return Promise.resolve();
    return this.#guard(async () => {
      await unbind(at[0], at[1]);
      await this.#refresh();
    });
  }

  #start(): Promise<void> {
    return this.#guard(async () => {
      await startController();
      this.status = "Controller avviato.";
    });
  }

  #pads() {
    const cells = [];
    for (let visual = 0; visual < SIZE; visual += 1) {
      const row = SIZE - 1 - visual;
      for (let column = 0; column < SIZE; column += 1) {
        const key = `${row}:${column}`;
        const label = this.#binding(row, column);
        cells.push(html`<button
          class="pad"
          type="button"
          aria-label=${`Pad riga ${row + 1} colonna ${column + 1}${label ? `, ${label.replace("\n", " ")}` : ""}`}
          aria-pressed=${this.selected === key ? "true" : "false"}
          data-bound=${label ? "true" : "false"}
          data-flash=${this.flashed === key ? "true" : "false"}
          @click=${() => this.#select(row, column)}
        >${label ?? ""}</button>`);
      }
    }
    return cells;
  }

  override render() {
    if (isTauri()) {
      return html`<vj-empty-state headline="Gestione dal browser" supporting="Apri l'indirizzo HTTPS del motore da un browser o da Android per usare i controller."></vj-empty-state>`;
    }
    return html`<header>
        <h1>Controller</h1>
        <p>AKAI APC mini: tocca un pad per collegarlo a un canale DMX. Premendo il pad fisico il canale si accende.</p>
      </header>
      <div class="actions"><vj-button variant="tonal" @click=${() => void this.#start()}>Avvia controller</vj-button></div>
      <div class="pads" role="group" aria-label="Pad dell'APC mini">${this.#pads()}</div>
      ${this.selected
        ? html`<vj-card>
            <div slot="headline">Pad selezionato</div>
            <div class="editor">
              <vj-text-field label="Universo" maxlength="5" .value=${this.universe} @valuechange=${(e: CustomEvent<string>) => (this.universe = e.detail)}></vj-text-field>
              <vj-text-field label="Canale (1-512)" maxlength="3" .value=${this.channel} @valuechange=${(e: CustomEvent<string>) => (this.channel = e.detail)}></vj-text-field>
              <div class="actions">
                <vj-button @click=${() => void this.#apply()}>Collega</vj-button>
                <vj-button variant="text" @click=${() => void this.#clear()}>Scollega</vj-button>
              </div>
            </div>
          </vj-card>`
        : ""}
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}`;
  }
}

customElements.define("vj-controllers-page", VjControllersPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-controllers-page": VjControllersPage;
  }
}
