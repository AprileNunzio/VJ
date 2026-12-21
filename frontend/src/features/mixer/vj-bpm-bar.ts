import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import { AudioReactiveService } from "./audio-reactive.service.ts";

export class VjBpmBar extends LitElement {
  static override properties = {
    bpm: { state: true },
    beat: { state: true },
    micActive: { state: true },
    bassLevel: { state: true },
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
    .meter {
      width: 3.5rem;
      height: 0.5rem;
      border-radius: 999px;
      background: var(--md-sys-color-surface-container-highest);
      overflow: hidden;
    }
    .meter > span {
      display: block;
      height: 100%;
      background: linear-gradient(90deg, #22c55e, #facc15, #ef4444);
      transition: width 60ms linear;
    }
  `;

  declare bpm: number;
  declare beat: boolean;
  declare micActive: boolean;
  declare bassLevel: number;
  #taps: number[] = [];
  #timer: number | undefined;
  #raf = 0;
  #audio = new AudioReactiveService();

  constructor() {
    super();
    this.bpm = 120;
    this.beat = false;
    this.micActive = false;
    this.bassLevel = 0;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#restartClock();
  }

  override disconnectedCallback(): void {
    window.clearInterval(this.#timer);
    cancelAnimationFrame(this.#raf);
    this.#audio.stop();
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

  async #toggleMic(): Promise<void> {
    if (this.micActive) {
      cancelAnimationFrame(this.#raf);
      this.#audio.stop();
      this.micActive = false;
      this.bassLevel = 0;
      return;
    }
    try {
      await this.#audio.start();
      this.micActive = true;
      const sampleLoop = (): void => {
        if (!this.micActive) return;
        const bands = this.#audio.sample();
        this.bassLevel = Math.min(100, Math.round(bands.bass * 100));
        window.dispatchEvent(new CustomEvent("vj-audio-bands", { detail: bands }));
        this.#raf = requestAnimationFrame(sampleLoop);
      };
      this.#raf = requestAnimationFrame(sampleLoop);
    } catch {
      this.micActive = false;
    }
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
      <vj-button variant="tonal" @click=${() => this.#tap()}>TAP</vj-button>
      <vj-button variant=${this.micActive ? "filled" : "outlined"} @click=${() => void this.#toggleMic()}>
        ${this.micActive ? "Audio ON" : "Audio FFT"}
      </vj-button>
      ${this.micActive ? html`<span class="meter"><span style="width:${this.bassLevel}%"></span></span>` : ""}`;
  }
}

customElements.define("vj-bpm-bar", VjBpmBar);

declare global {
  interface HTMLElementTagNameMap {
    "vj-bpm-bar": VjBpmBar;
  }
}
