import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";

export class VjBpmBar extends LitElement {
  static override properties = {
    bpm: { state: true },
    beat: { state: true },
  };

  static override styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-2);
    }
    .led {
      width: 0.7rem;
      height: 0.7rem;
      border-radius: 50%;
      background: var(--md-sys-color-outline-variant);
      transition: transform 80ms ease, background-color 80ms ease;
    }
    .led[data-on="true"] {
      background: #22c55e;
      transform: scale(1.3);
    }
    .bpm {
      min-width: 5.5rem;
      font: var(--md-sys-typescale-label-large);
      font-variant-numeric: tabular-nums;
    }
  `;

  declare bpm: number;
  declare beat: boolean;
  #taps: number[] = [];
  #timer: number | undefined;

  constructor() {
    super();
    this.bpm = 120;
    this.beat = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#restartClock();
  }

  override disconnectedCallback(): void {
    window.clearInterval(this.#timer);
    super.disconnectedCallback();
  }

  #restartClock(): void {
    window.clearInterval(this.#timer);
    const interval = Math.max(200, Math.round(60000 / Math.max(40, Math.min(240, this.bpm))));
    this.#timer = window.setInterval(() => {
      this.beat = true;
      window.setTimeout(() => (this.beat = false), 90);
    }, interval);
  }

  #tap(): void {
    const now = performance.now();
    const prev = this.#taps[this.#taps.length - 1];
    if (prev !== undefined && now - prev > 2000) this.#taps = [];
    this.#taps.push(now);
    if (this.#taps.length > 6) this.#taps.shift();
    if (this.#taps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < this.#taps.length; i += 1) {
        sum += (this.#taps[i] ?? now) - (this.#taps[i - 1] ?? now);
      }
      const avg = sum / (this.#taps.length - 1);
      if (avg > 0) {
        this.bpm = Math.round(Math.max(40, Math.min(240, 60000 / avg)));
        this.#restartClock();
      }
    }
  }

  override render() {
    return html`<span class="led" data-on=${this.beat ? "true" : "false"}></span>
      <span class="bpm">${this.bpm} BPM</span>
      <vj-button variant="tonal" @click=${() => this.#tap()}>TAP</vj-button>`;
  }
}

customElements.define("vj-bpm-bar", VjBpmBar);

declare global {
  interface HTMLElementTagNameMap {
    "vj-bpm-bar": VjBpmBar;
  }
}
