import { LitElement, css, html, svg } from "lit";

export interface Point {
  readonly x: number;
  readonly y: number;
}

const LIMIT = 0.25;

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

export class VjCornerEditor extends LitElement {
  static override properties = {
    corners: { attribute: false },
    canvasWidth: { type: Number },
    canvasHeight: { type: Number },
    columns: { type: Number },
    rows: { type: Number },
    selected: { state: true },
  };

  static override styles = css`
    :host {
      box-sizing: border-box;
      display: grid;
      grid-template-rows: minmax(0, 1fr) auto;
      gap: 0.45rem;
      width: 100%;
      height: 100%;
      min-height: 14rem;
      min-width: 0;
      overflow: hidden;
    }
    .canvas-area {
      box-sizing: border-box;
      position: relative;
      display: grid;
      place-items: center;
      width: 100%;
      height: 100%;
      min-height: 0;
      min-width: 0;
      container-type: size;
      overflow: hidden;
    }
    .stage {
      box-sizing: border-box;
      position: relative;
      width: min(calc(100cqi - 4.2rem), calc((100cqb - 4.2rem) * var(--vj-ar, 1.7778)));
      height: min(calc(100cqb - 4.2rem), calc((100cqi - 4.2rem) / var(--vj-ar, 1.7778)));
      min-width: 6rem;
      min-height: 4rem;
      overflow: visible;
      border-radius: var(--md-sys-shape-corner-large);
      background: #000;
      outline: 1px solid var(--md-sys-color-outline-variant);
      touch-action: none;
      user-select: none;
    }
    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
    polygon,
    polyline {
      fill: color-mix(in srgb, var(--md-sys-color-primary) 26%, transparent);
      stroke: var(--md-sys-color-primary);
      stroke-width: 2.5;
      vector-effect: non-scaling-stroke;
    }
    polyline {
      fill: none;
    }
    .corner {
      position: absolute;
      width: 2.35rem;
      height: 2.35rem;
      translate: -50% -50%;
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-primary);
      color: var(--md-sys-color-on-primary);
      display: grid;
      place-items: center;
      font: var(--md-sys-typescale-label-large);
      font-weight: 700;
      cursor: grab;
      touch-action: none;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.55);
      z-index: 2;
    }
    .corner::after {
      content: "";
      position: absolute;
      inset: -0.45rem;
      border-radius: inherit;
    }
    .corner:active {
      cursor: grabbing;
    }
    .corner.small {
      width: 1.65rem;
      height: 1.65rem;
      font-size: 0.68rem;
    }
    .corner[data-selected="true"] {
      background: var(--md-sys-color-tertiary);
      color: var(--md-sys-color-on-tertiary);
      outline: 3px solid #ffffff;
      outline-offset: 2px;
      z-index: 4;
    }
    .corner:focus-visible {
      outline: 3px solid #ffffff;
      outline-offset: 2px;
    }
    .nudge-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.45rem;
      padding: 0.35rem 0.65rem;
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container-highest);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-label-medium);
    }
    .nudge-group {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      flex-wrap: wrap;
    }
    .nudge-btn {
      min-width: 1.9rem;
      height: 1.8rem;
      padding-inline: 0.45rem;
      border-radius: var(--md-sys-shape-corner-small);
      border: 1px solid var(--md-sys-color-outline-variant);
      background: var(--md-sys-color-surface-container);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-label-small);
      cursor: pointer;
    }
    .nudge-btn:hover {
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
    }
    .coords {
      font-variant-numeric: tabular-nums;
      color: var(--md-sys-color-on-surface-variant);
    }
  `;

  declare corners: readonly Point[];
  declare canvasWidth: number;
  declare canvasHeight: number;
  declare columns: number;
  declare rows: number;
  declare selected: number;
  #active = -1;

  constructor() {
    super();
    this.corners = [];
    this.canvasWidth = 1920;
    this.canvasHeight = 1080;
    this.columns = 0;
    this.rows = 0;
    this.selected = 0;
  }

  #lines(): readonly string[] {
    const stride = this.columns + 1;
    const at = (row: number, column: number): string => {
      const point = this.corners[row * stride + column];
      return point ? `${point.x},${point.y}` : "";
    };
    const horizontal = Array.from({ length: this.rows + 1 }, (_, row) =>
      Array.from({ length: stride }, (_, column) => at(row, column)).join(" "),
    );
    const vertical = Array.from({ length: stride }, (_, column) =>
      Array.from({ length: this.rows + 1 }, (_, row) => at(row, column)).join(" "),
    );
    return [...horizontal, ...vertical];
  }

  #emit(index: number, point: Point): void {
    const bounded: Point = {
      x: Math.round(clamp(point.x, -this.canvasWidth * LIMIT, this.canvasWidth * (1 + LIMIT))),
      y: Math.round(clamp(point.y, -this.canvasHeight * LIMIT, this.canvasHeight * (1 + LIMIT))),
    };
    const next = this.corners.map((corner, position) => (position === index ? bounded : corner));
    this.dispatchEvent(new CustomEvent<readonly Point[]>("cornerschange", { detail: next }));
  }

  #down(event: PointerEvent, index: number): void {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.#active = index;
    this.selected = index;
  }

  #move(event: PointerEvent): void {
    if (this.#active < 0) return;
    const stage = this.renderRoot.querySelector<HTMLElement>(".stage");
    if (!stage) return;
    const bounds = stage.getBoundingClientRect();
    const fx = clamp((event.clientX - bounds.left) / Math.max(1, bounds.width), -LIMIT, 1 + LIMIT);
    const fy = clamp((event.clientY - bounds.top) / Math.max(1, bounds.height), -LIMIT, 1 + LIMIT);
    this.#emit(this.#active, { x: fx * this.canvasWidth, y: fy * this.canvasHeight });
  }

  #up(): void {
    this.#active = -1;
  }

  #nudge(dx: number, dy: number): void {
    const index = Math.min(Math.max(0, this.selected), Math.max(0, this.corners.length - 1));
    const current = this.corners[index];
    if (!current) return;
    this.#emit(index, { x: current.x + dx, y: current.y + dy });
  }

  #selectIndex(index: number): void {
    if (!this.corners.length) return;
    this.selected = ((index % this.corners.length) + this.corners.length) % this.corners.length;
  }

  #key(event: KeyboardEvent, index: number): void {
    const corner = this.corners[index];
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!corner || !delta) return;
    event.preventDefault();
    this.selected = index;
    const step = event.shiftKey ? 25 : event.altKey ? 1 : 10;
    const [dx = 0, dy = 0] = delta;
    this.#emit(index, { x: corner.x + dx * step, y: corner.y + dy * step });
  }

  override render() {
    const points = this.corners.map((corner) => `${corner.x},${corner.y}`).join(" ");
    const meshed = this.columns > 0 && this.rows > 0;
    const ratio = this.canvasWidth / Math.max(1, this.canvasHeight);
    const safeSelected = Math.min(Math.max(0, this.selected), Math.max(0, this.corners.length - 1));
    const activePoint = this.corners[safeSelected];
    return html`<div class="canvas-area">
        <div class="stage" style="--vj-ar:${ratio}" role="group" aria-label="Mapping a quattro angoli">
          <svg viewBox="0 0 ${this.canvasWidth} ${this.canvasHeight}" preserveAspectRatio="none">
            ${meshed
              ? this.#lines().map((line) => svg`<polyline points=${line}></polyline>`)
              : svg`<polygon points=${points}></polygon>`}
          </svg>
          ${this.corners.map(
            (corner, index) => html`<div
              class=${meshed ? "corner small" : "corner"}
              data-selected=${index === safeSelected ? "true" : "false"}
              tabindex="0"
              role="slider"
              aria-label=${`Angolo ${index + 1}`}
              aria-valuetext=${`${corner.x}, ${corner.y}`}
              style="left:${(corner.x / this.canvasWidth) * 100}%;top:${(corner.y / this.canvasHeight) * 100}%"
              @pointerdown=${(event: PointerEvent) => this.#down(event, index)}
              @pointermove=${(event: PointerEvent) => this.#move(event)}
              @pointerup=${() => this.#up()}
              @pointercancel=${() => this.#up()}
              @click=${() => (this.selected = index)}
              @keydown=${(event: KeyboardEvent) => this.#key(event, index)}
            >${index + 1}</div>`,
          )}
        </div>
      </div>
      ${activePoint
        ? html`<div class="nudge-bar">
            <div class="nudge-group">
              <button type="button" class="nudge-btn" @click=${() => this.#selectIndex(safeSelected - 1)}>◀</button>
              <strong>Punto ${safeSelected + 1}/${this.corners.length}</strong>
              <button type="button" class="nudge-btn" @click=${() => this.#selectIndex(safeSelected + 1)}>▶</button>
              <span class="coords">X: ${activePoint.x} · Y: ${activePoint.y}</span>
            </div>
            <div class="nudge-group">
              <button type="button" class="nudge-btn" @click=${() => this.#nudge(-10, 0)}>←</button>
              <button type="button" class="nudge-btn" @click=${() => this.#nudge(10, 0)}>→</button>
              <button type="button" class="nudge-btn" @click=${() => this.#nudge(0, -10)}>↑</button>
              <button type="button" class="nudge-btn" @click=${() => this.#nudge(0, 10)}>↓</button>
              <button type="button" class="nudge-btn" @click=${() => this.#nudge(0, -1)}>↑1</button>
              <button type="button" class="nudge-btn" @click=${() => this.#nudge(0, 1)}>↓1</button>
            </div>
          </div>`
        : ""}`;
  }
}

customElements.define("vj-corner-editor", VjCornerEditor);

declare global {
  interface HTMLElementTagNameMap {
    "vj-corner-editor": VjCornerEditor;
  }
}
