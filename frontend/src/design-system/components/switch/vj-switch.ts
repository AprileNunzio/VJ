import { LitElement, css, html } from "lit";

export class VjSwitch extends LitElement {
  static override properties = {
    checked: { type: Boolean, reflect: true },
    label: {},
  };

  static override styles = css`
    :host {
      display: inline-flex;
    }
    button {
      all: unset;
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-3);
      min-height: var(--vj-touch-target);
      cursor: pointer;
      font: var(--md-sys-typescale-label-large);
      color: var(--md-sys-color-on-surface);
    }
    button:focus-visible .track {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
    }
    .track {
      position: relative;
      width: 3.25rem;
      height: 2rem;
      border-radius: var(--md-sys-shape-corner-full);
      border: 2px solid var(--md-sys-color-outline);
      background: var(--md-sys-color-surface-container-highest);
      transition: background-color var(--md-sys-motion-spring-default-effects-duration) var(--md-sys-motion-spring-default-effects);
    }
    .handle {
      position: absolute;
      top: 50%;
      left: 0.375rem;
      width: 1rem;
      height: 1rem;
      translate: 0 -50%;
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-outline);
      transition:
        left var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial),
        width var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial),
        height var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial),
        background-color var(--md-sys-motion-spring-default-effects-duration) var(--md-sys-motion-spring-default-effects);
    }
    :host([checked]) .track {
      background: var(--md-sys-color-primary);
      border-color: var(--md-sys-color-primary);
    }
    :host([checked]) .handle {
      left: 1.5rem;
      width: 1.5rem;
      height: 1.5rem;
      background: var(--md-sys-color-on-primary);
    }
    button:active .handle {
      width: 1.75rem;
    }
  `;

  declare checked: boolean;
  declare label: string;

  constructor() {
    super();
    this.checked = false;
    this.label = "";
  }

  #toggle(): void {
    this.checked = !this.checked;
    this.dispatchEvent(new CustomEvent<boolean>("change", { detail: this.checked, bubbles: true, composed: true }));
  }

  override render() {
    return html`<button type="button" role="switch" aria-checked=${this.checked ? "true" : "false"} @click=${this.#toggle}>
      <span class="track"><span class="handle"></span></span>
      <span>${this.label}</span>
    </button>`;
  }
}

customElements.define("vj-switch", VjSwitch);

declare global {
  interface HTMLElementTagNameMap {
    "vj-switch": VjSwitch;
  }
}
