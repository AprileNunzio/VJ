import { LitElement, css, html } from "lit";
import { styleMap } from "lit/directives/style-map.js";

export interface PanTilt {
  readonly pan: number;
  readonly tilt: number;
}

const MAX = 255;
const STEP = 4;

const clamp = (value: number): number => Math.min(MAX, Math.max(0, Math.round(value)));

export class VjPanTiltPad extends LitElement {
  static override properties = {
    pan: { type: Number },
    tilt: { type: Number },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-2);
    }
    .pad {
      position: relative;
      aspect-ratio: 1;
      width: 100%;
      max-width: 16rem;
      border-radius: var(--md-sys-shape-corner-medium);
      background:
        linear-gradient(var(--md-sys-color-outline-variant) 0 0) center / 1px 100% no-repeat,
        linear-gradient(var(--md-sys-color-outline-variant) 0 0) center / 100% 1px no-repeat,
        var(--md-sys-color-surface-container-lowest);
      touch-action: none;
      cursor: crosshair;
    }
    .pad:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
    }
    .dot {
      position: absolute;
      width: 1.25rem;
      height: 1.25rem;
      translate: -50% -50%;
      border-radius: 50%;
      background: var(--md-sys-color-primary);
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--md-sys-color-primary) 30%, transparent);
      pointer-events: none;
    }
    .readout {
      display: flex;
      justify-content: space-between;
      max-width: 16rem;
      font: var(--md-sys-typescale-mono);
      color: var(--md-sys-color-on-surface-variant);
    }
  `;

  declare pan: number;
  declare tilt: number;

  constructor() {
    super();
    this.pan = 128;
    this.tilt = 128;
  }

  #emit(pan: number, tilt: number): void {
    this.pan = clamp(pan);
    this.tilt = clamp(tilt);
    this.dispatchEvent(new CustomEvent<PanTilt>("pantilt", { detail: { pan: this.pan, tilt: this.tilt }, bubbles: true, composed: true }));
  }

  #fromPointer(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    this.#emit(x * MAX, y * MAX);
  }

  #down(event: PointerEvent): void {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.#fromPointer(event);
  }

  #move(event: PointerEvent): void {
    if ((event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) this.#fromPointer(event);
  }

  #key(event: KeyboardEvent): void {
    const moves: Record<string, readonly [number, number]> = {
      ArrowLeft: [-STEP, 0],
      ArrowRight: [STEP, 0],
      ArrowUp: [0, -STEP],
      ArrowDown: [0, STEP],
    };
    const move = moves[event.key];
    if (event.key === "Home") {
      event.preventDefault();
      this.#emit(MAX / 2, MAX / 2);
      return;
    }
    if (!move) return;
    event.preventDefault();
    this.#emit(this.pan + move[0], this.tilt + move[1]);
  }

  override render() {
    return html`<div
        class="pad"
        role="slider"
        tabindex="0"
        aria-label="Posizione: frecce per muovere, Home per centrare"
        aria-valuetext=${`Pan ${this.pan}, Tilt ${this.tilt}`}
        @pointerdown=${this.#down}
        @pointermove=${this.#move}
        @keydown=${this.#key}
        @dblclick=${() => this.#emit(MAX / 2, MAX / 2)}
      >
        <span class="dot" style=${styleMap({ left: `${(this.pan / MAX) * 100}%`, top: `${(this.tilt / MAX) * 100}%` })}></span>
      </div>
      <div class="readout"><span>Pan ${this.pan}</span><span>Tilt ${this.tilt}</span></div>`;
  }
}

customElements.define("vj-pan-tilt-pad", VjPanTiltPad);

declare global {
  interface HTMLElementTagNameMap {
    "vj-pan-tilt-pad": VjPanTiltPad;
  }
}
