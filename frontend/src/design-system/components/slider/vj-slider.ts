import { LitElement, css, html } from "lit";

export class VjSlider extends LitElement {
  static override properties = {
    label: {},
    value: { type: Number },
    min: { type: Number },
    max: { type: Number },
    vertical: { type: Boolean, reflect: true },
  };

  static override styles = css`
    :host {
      display: inline-grid;
      gap: var(--vj-space-1);
      justify-items: center;
      font: var(--md-sys-typescale-label-medium);
      color: var(--md-sys-color-on-surface-variant);
    }
    input {
      -webkit-appearance: none;
      appearance: none;
      margin: 0;
      width: 100%;
      min-width: 6rem;
      height: 2rem;
      background: transparent;
      cursor: pointer;
      touch-action: none;
    }
    :host([vertical]) input {
      width: 2rem;
      height: 8rem;
      writing-mode: vertical-lr;
      direction: rtl;
    }
    input::-webkit-slider-runnable-track {
      height: 0.75rem;
      border-radius: var(--md-sys-shape-corner-small);
      background: var(--md-sys-color-secondary-container);
    }
    :host([vertical]) input::-webkit-slider-runnable-track {
      width: 0.75rem;
      height: 100%;
    }
    input::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 0.25rem;
      height: 1.75rem;
      margin-top: -0.5rem;
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-primary);
    }
    :host([vertical]) input::-webkit-slider-thumb {
      width: 1.75rem;
      height: 0.25rem;
      margin-top: 0;
      margin-left: -0.5rem;
    }
    input::-moz-range-track {
      height: 0.75rem;
      border-radius: var(--md-sys-shape-corner-small);
      background: var(--md-sys-color-secondary-container);
    }
    input::-moz-range-thumb {
      width: 0.25rem;
      height: 1.75rem;
      border: none;
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-primary);
    }
    input:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
      border-radius: var(--md-sys-shape-corner-small);
    }
  `;

  declare label: string;
  declare value: number;
  declare min: number;
  declare max: number;
  declare vertical: boolean;

  constructor() {
    super();
    this.label = "";
    this.value = 0;
    this.min = 0;
    this.max = 255;
    this.vertical = false;
  }

  #input(event: Event): void {
    this.value = Number((event.target as HTMLInputElement).value);
    this.dispatchEvent(new CustomEvent<number>("valuechange", { detail: this.value, bubbles: true, composed: true }));
  }

  override render() {
    return html`<input
        type="range"
        aria-label=${this.label}
        min=${this.min}
        max=${this.max}
        .value=${String(this.value)}
        @input=${this.#input}
      />
      <span>${this.label} ${this.value}</span>`;
  }
}

customElements.define("vj-slider", VjSlider);

declare global {
  interface HTMLElementTagNameMap {
    "vj-slider": VjSlider;
  }
}
