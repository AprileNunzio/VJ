import { LitElement, css, html } from "lit";

export interface GroupOption {
  readonly value: string;
  readonly label: string;
}

export class VjButtonGroup extends LitElement {
  static override properties = {
    options: { attribute: false },
    value: {},
    label: {},
  };

  static override styles = css`
    :host {
      display: inline-flex;
    }
    .group {
      display: inline-flex;
      gap: 2px;
    }
    button {
      all: unset;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      min-height: var(--vj-touch-target);
      padding-inline: var(--vj-space-5);
      cursor: pointer;
      font: var(--md-sys-typescale-label-large);
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
      border-radius: var(--md-sys-shape-corner-small);
      transition:
        border-radius var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial),
        background-color var(--md-sys-motion-spring-default-effects-duration) var(--md-sys-motion-spring-default-effects);
    }
    button:first-child {
      border-start-start-radius: var(--md-sys-shape-corner-full);
      border-end-start-radius: var(--md-sys-shape-corner-full);
    }
    button:last-child {
      border-start-end-radius: var(--md-sys-shape-corner-full);
      border-end-end-radius: var(--md-sys-shape-corner-full);
    }
    button[aria-checked="true"] {
      background: var(--md-sys-color-primary);
      color: var(--md-sys-color-on-primary);
      border-radius: var(--md-sys-shape-corner-full);
    }
    button:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
    }
  `;

  declare options: readonly GroupOption[];
  declare value: string;
  declare label: string;

  constructor() {
    super();
    this.options = [];
    this.value = "";
    this.label = "";
  }

  #pick(value: string): void {
    this.value = value;
    this.dispatchEvent(new CustomEvent<string>("valuechange", { detail: value, bubbles: true, composed: true }));
  }

  override render() {
    return html`<div class="group" role="radiogroup" aria-label=${this.label}>
      ${this.options.map(
        (option) => html`<button type="button" role="radio" aria-checked=${option.value === this.value ? "true" : "false"} @click=${() => this.#pick(option.value)}>${option.label}</button>`,
      )}
    </div>`;
  }
}

customElements.define("vj-button-group", VjButtonGroup);

declare global {
  interface HTMLElementTagNameMap {
    "vj-button-group": VjButtonGroup;
  }
}
