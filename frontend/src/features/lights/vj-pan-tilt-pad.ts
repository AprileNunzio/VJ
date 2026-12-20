import { LitElement, css, html } from "lit";
import { styleMap } from "lit/directives/style-map.js";

export interface PadPosition {
  readonly x: number;
  readonly y: number;
}

const COARSE = 1 / 255;
const FINE = 1 / 65535;

const unit = (value: number): number => Math.min(1, Math.max(0, value));

export class VjPanTiltPad extends LitElement {
  static override properties = {
    x: { type: Number },
    y: { type: Number },
  };

  static override styles = css`
    :host {
      display: block;
    }
    .pad {
      position: relative;
      aspect-ratio: 1;
      width: 100%;
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-medium);
      background:
        linear-gradient(color-mix(in srgb, var(--md-sys-color-primary) 35%, transparent) 0 0) center / 1px 100% no-repeat,
        linear-gradient(color-mix(in srgb, var(--md-sys-color-primary) 35%, transparent) 0 0) center / 100% 1px no-repeat,
        repeating-linear-gradient(90deg, var(--md-sys-color-outline-variant) 0 1px, transparent 1px 12.5%),
        repeating-linear-gradient(0deg, var(--md-sys-color-outline-variant) 0 1px, transparent 1px 12.5%),
        radial-gradient(circle at center, var(--md-sys-color-surface-container-high), var(--md-sys-color-surface-container-lowest));
      touch-action: none;
      cursor: crosshair;
      overflow: hidden;
    }
    .pad:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
    }
    .h,
    .v {
      position: absolute;
      background: color-mix(in srgb, var(--md-sys-color-secondary) 55%, transparent);
      pointer-events: none;
    }
    .h {
      left: 0;
      right: 0;
      height: 1px;
    }
    .v {
      top: 0;
      bottom: 0;
      width: 1px;
    }
    .dot {
      position: absolute;
      width: 0.875rem;
      height: 0.875rem;
      translate: -50% -50%;
      border: 2px solid #fff;
      border-radius: 50%;
      background: var(--md-sys-color-secondary);
      box-shadow: 0 0 0.75rem var(--md-sys-color-secondary);
      pointer-events: none;
    }
  `;

  declare x: number;
  declare y: number;

  constructor() {
    super();
    this.x = 0.5;
    this.y = 0.5;
  }

  #emit(x: number, y: number): void {
    this.x = unit(x);
    this.y = unit(y);
    this.dispatchEvent(new CustomEvent<PadPosition>("position", { detail: { x: this.x, y: this.y }, bubbles: true, composed: true }));
  }

  #fromPointer(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.#emit((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
  }

  #down(event: PointerEvent): void {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.#fromPointer(event);
  }

  #move(event: PointerEvent): void {
    if ((event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) this.#fromPointer(event);
  }

  #key(event: KeyboardEvent): void {
    const step = event.altKey ? FINE * 16 : event.shiftKey ? COARSE * 10 : COARSE;
    const moves: Record<string, readonly [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (event.key === "Home") {
      event.preventDefault();
      this.#emit(0.5, 0.5);
      return;
    }
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    this.#emit(this.x + move[0], this.y + move[1]);
  }

  override render() {
    const left = `${this.x * 100}%`;
    const top = `${this.y * 100}%`;
    return html`<div
      class="pad"
      role="slider"
      tabindex="0"
      aria-label="Posizione: frecce per muovere, Maiusc per passi grandi, Alt per passi fini, Home per centrare"
      aria-valuetext=${`Pan ${Math.round(this.x * 100)}%, Tilt ${Math.round(this.y * 100)}%`}
      @pointerdown=${this.#down}
      @pointermove=${this.#move}
      @keydown=${this.#key}
      @dblclick=${() => this.#emit(0.5, 0.5)}
    >
      <span class="h" style=${styleMap({ top })}></span>
      <span class="v" style=${styleMap({ left })}></span>
      <span class="dot" style=${styleMap({ left, top })}></span>
    </div>`;
  }
}

customElements.define("vj-pan-tilt-pad", VjPanTiltPad);

declare global {
  interface HTMLElementTagNameMap {
    "vj-pan-tilt-pad": VjPanTiltPad;
  }
}
