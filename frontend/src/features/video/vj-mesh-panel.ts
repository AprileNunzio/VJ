import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/switch/vj-switch.ts";
import "../../design-system/components/text-field/vj-text-field.ts";
import "./vj-corner-editor.ts";
import type { Point } from "./vj-corner-editor.ts";

export interface MeshSpec {
  readonly columns: number;
  readonly rows: number;
  readonly points: readonly Point[];
}

const MIN_CELLS = 1;
const MAX_CELLS = 16;

const cells = (value: string, fallback: number): number => {
  const parsed = Math.trunc(Number(value));
  return Number.isFinite(parsed) ? Math.min(Math.max(parsed, MIN_CELLS), MAX_CELLS) : fallback;
};

export const flatMesh = (columns: number, rows: number, width: number, height: number): readonly Point[] =>
  Array.from({ length: (rows + 1) * (columns + 1) }, (_, index) => ({
    x: Math.round((width * (index % (columns + 1))) / columns),
    y: Math.round((height * Math.floor(index / (columns + 1))) / rows),
  }));

export class VjMeshPanel extends LitElement {
  static override properties = {
    canvasWidth: { type: Number },
    canvasHeight: { type: Number },
    enabled: { state: true },
    columns: { state: true },
    rows: { state: true },
    points: { state: true },
  };

  static override styles = css`
    :host,
    form,
    .fields {
      display: grid;
      gap: var(--vj-space-4);
    }
    .fields {
      grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
    }
    .actions {
      display: flex;
      gap: var(--vj-space-3);
      flex-wrap: wrap;
    }
  `;

  declare canvasWidth: number;
  declare canvasHeight: number;
  declare enabled: boolean;
  declare columns: number;
  declare rows: number;
  declare points: readonly Point[];

  constructor() {
    super();
    this.canvasWidth = 1920;
    this.canvasHeight = 1080;
    this.enabled = false;
    this.columns = 3;
    this.rows = 3;
    this.points = [];
  }

  #publish(): void {
    const detail: MeshSpec | undefined = this.enabled
      ? { columns: this.columns, rows: this.rows, points: this.points }
      : undefined;
    this.dispatchEvent(new CustomEvent<MeshSpec | undefined>("meshchange", { detail }));
  }

  #reset(columns = this.columns, rows = this.rows): void {
    this.columns = columns;
    this.rows = rows;
    this.points = flatMesh(columns, rows, this.canvasWidth, this.canvasHeight);
    this.#publish();
  }

  #toggle(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled && this.points.length === 0) this.#reset();
    else this.#publish();
  }

  override render() {
    return html`<vj-card>
      <div slot="headline">Mapping a griglia: molti punti per superficie</div>
      <form @submit=${(event: Event) => event.preventDefault()}>
        <vj-switch label="Attiva la griglia" .checked=${this.enabled} @change=${(e: CustomEvent<boolean>) => this.#toggle(e.detail)}></vj-switch>
        ${this.enabled
          ? html`<div class="fields">
                <vj-text-field label="Colonne (1-16)" .value=${String(this.columns)} @valuechange=${(e: CustomEvent<string>) => this.#reset(cells(e.detail, this.columns), this.rows)}></vj-text-field>
                <vj-text-field label="Righe (1-16)" .value=${String(this.rows)} @valuechange=${(e: CustomEvent<string>) => this.#reset(this.columns, cells(e.detail, this.rows))}></vj-text-field>
              </div>
              <vj-corner-editor
                .corners=${this.points}
                .columns=${this.columns}
                .rows=${this.rows}
                .canvasWidth=${this.canvasWidth}
                .canvasHeight=${this.canvasHeight}
                @cornerschange=${(e: CustomEvent<readonly Point[]>) => {
                  this.points = e.detail;
                  this.#publish();
                }}
              ></vj-corner-editor>
              <div class="actions"><vj-button variant="text" @click=${() => this.#reset()}>Ripristina</vj-button></div>`
          : ""}
      </form>
    </vj-card>`;
  }
}

customElements.define("vj-mesh-panel", VjMeshPanel);

declare global {
  interface HTMLElementTagNameMap {
    "vj-mesh-panel": VjMeshPanel;
  }
}
