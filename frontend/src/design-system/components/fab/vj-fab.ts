import { LitElement, css, html } from "lit";

export class VjFab extends LitElement {
  static override properties = {
    label: {},
    extended: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
  };

  static override styles = css`
    :host {
      display: inline-flex;
    }
    button {
      all: unset;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: var(--vj-space-3);
      min-height: 3.5rem;
      min-width: 3.5rem;
      padding-inline: var(--vj-space-4);
      cursor: pointer;
      font: var(--md-sys-typescale-label-large);
      background: var(--md-sys-color-primary-container);
      color: var(--md-sys-color-on-primary-container);
      border-radius: var(--md-sys-shape-corner-large);
      box-shadow: 0 3px 0.5rem rgb(0 0 0 / 0.2);
      transition:
        border-radius var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial),
        box-shadow var(--md-sys-motion-spring-default-effects-duration) var(--md-sys-motion-spring-default-effects);
    }
    :host([extended]) button {
      padding-inline: var(--vj-space-5);
    }
    button:hover {
      box-shadow: 0 0.375rem 0.75rem rgb(0 0 0 / 0.25);
    }
    button:active {
      border-radius: var(--md-sys-shape-corner-extra-large);
    }
    button:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
    }
    :host([disabled]) button {
      opacity: 0.38;
      cursor: default;
      box-shadow: none;
    }
  `;

  declare label: string;
  declare extended: boolean;
  declare disabled: boolean;

  constructor() {
    super();
    this.label = "";
    this.extended = false;
    this.disabled = false;
  }

  override render() {
    return html`<button type="button" aria-label=${this.label} ?disabled=${this.disabled}>
      <slot></slot>
      ${this.extended ? html`<span>${this.label}</span>` : ""}
    </button>`;
  }
}

customElements.define("vj-fab", VjFab);

declare global {
  interface HTMLElementTagNameMap {
    "vj-fab": VjFab;
  }
}
