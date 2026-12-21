import { LitElement, css, html, svg } from "lit";

export interface Point {
  readonly x: number;
  readonly y: number;
}

const LIMIT = 0.5;

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

export class VjCornerEditor extends LitElement {
  static override properties = {
    corners: { attribute: false },
    canvasWidth: { type: Number },
    canvasHeight: { type: Number },
    columns: { type: Number },
    rows: { type: Number },
  };

  static override styles = css`
    :host {
      display: grid;
      place-items: center;
      width: 100%;
      height: 100%;
      min-height: 12rem;
      min-width: 0;
      padding: 1.4rem;
      overflow: hidden;
      container-type: size;
    }
    .stage {
      position: relative;
      width: min(100cqi, calc(100cqb * var(--vj-ar, 1.7778)));
      height: min(100cqb, calc(100cqi / var(--vj-ar, 1.7778)));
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
      fill: color-mix(in srgb, var(--md-sys-color-primary) 30%, transparent);
      stroke: var(--md-sys-color-primary);
      stroke-width: 3;
      vector-effect: non-scaling-stroke;
    }
    .corner {
      position: absolute;
      width: 2.75rem;
      height: 2.75rem;
      translate: -50% -50%;
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-primary);
      color: var(--md-sys-color-on-primary);
      display: grid;
      place-items: center;
      font: var(--md-sys-typescale-label-large);
      cursor: grab;
      touch-action: none;
    }
    .corner.small {
      width: 1.75rem;
      height: 1.75rem;
      font-size: 0.625rem;
    }
    polyline {
      fill: none;
    }
    .corner:focus-visible {
      outline: 3px solid var(--md-sys-color-tertiary);
      outline-offset: 2px;
    }
  `;

  declare corners: readonly Point[];
  declare canvasWidth: number;
  declare canvasHeight: number;
  declare columns: number;
  declare rows: number;
  #active = -1;

  constructor() {
    super();
    this.corners = [];
    this.canvasWidth = 1920;
    this.canvasHeight = 1080;
    this.columns = 0;
    this.rows = 0;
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
    const next = this.corners.map((corner, position) => (position === index ? point : corner));
    this.dispatchEvent(new CustomEvent<readonly Point[]>("cornerschange", { detail: next }));
  }

  #down(event: PointerEvent, index: number): void {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.#active = index;
  }

  #move(event: PointerEvent): void {
    if (this.#active < 0) return;
    const stage = this.renderRoot.querySelector<HTMLElement>(".stage");
    if (!stage) return;
    const bounds = stage.getBoundingClientRect();
    const fx = clamp((event.clientX - bounds.left) / bounds.width, -LIMIT, 1 + LIMIT);
    const fy = clamp((event.clientY - bounds.top) / bounds.height, -LIMIT, 1 + LIMIT);
    this.#emit(this.#active, { x: Math.round(fx * this.canvasWidth), y: Math.round(fy * this.canvasHeight) });
  }

  #up(): void {
    this.#active = -1;
  }

  #key(event: KeyboardEvent, index: number): void {
    const corner = this.corners[index];
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!corner || !delta) return;
    event.preventDefault();
    const [dx = 0, dy = 0] = delta;
    this.#emit(index, { x: corner.x + dx * 10, y: corner.y + dy * 10 });
  }

  override render() {
    const points = this.corners.map((corner) => `${corner.x},${corner.y}`).join(" ");
    const meshed = this.columns > 0 && this.rows > 0;
    const ratio = this.canvasWidth / Math.max(1, this.canvasHeight);
    return html`<div class="stage" style="--vj-ar:${ratio}" role="group" aria-label="Mapping a quattro angoli">
      <svg viewBox="0 0 ${this.canvasWidth} ${this.canvasHeight}" preserveAspectRatio="none">${meshed ? this.#lines().map((line) => svg`<polyline points=${line}></polyline>`) : svg`<polygon points=${points}></polygon>`}</svg>
      ${this.corners.map(
        (corner, index) => html`<div
          class=${meshed ? "corner small" : "corner"}
          tabindex="0"
          role="slider"
          aria-label=${`Angolo ${index + 1}`}
          aria-valuetext=${`${corner.x}, ${corner.y}`}
          style="left:${(corner.x / this.canvasWidth) * 100}%;top:${(corner.y / this.canvasHeight) * 100}%"
          @pointerdown=${(event: PointerEvent) => this.#down(event, index)}
          @pointermove=${(event: PointerEvent) => this.#move(event)}
          @pointerup=${() => this.#up()}
          @pointercancel=${() => this.#up()}
          @keydown=${(event: KeyboardEvent) => this.#key(event, index)}
        >${index + 1}</div>`,
      )}
    </div>`;
  }
}

customElements.define("vj-corner-editor", VjCornerEditor);

declare global {
  interface HTMLElementTagNameMap {
    "vj-corner-editor": VjCornerEditor;
  }
}
