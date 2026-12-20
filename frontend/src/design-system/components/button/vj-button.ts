import { LitElement, css, html } from "lit";

export type ButtonVariant = "filled" | "tonal" | "outlined" | "text";

export class VjButton extends LitElement {
  static override properties = {
    variant: { reflect: true },
    disabled: { type: Boolean, reflect: true },
    label: {},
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
      --vj-icon-size: 1rem;
      gap: var(--vj-space-2);
      min-height: var(--vj-control-height);
      min-width: var(--vj-control-height);
      padding-inline: var(--vj-space-4);
      font: var(--md-sys-typescale-label-large);
      border-radius: var(--md-sys-shape-corner-medium);
      cursor: pointer;
      user-select: none;
      transition:
        border-radius var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial),
        background-color var(--md-sys-motion-spring-default-effects-duration) var(--md-sys-motion-spring-default-effects),
        transform var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial);
    }
    button:active:not(:disabled) {
      transform: scale(0.97);
    }
    button:hover:not(:disabled) {
      filter: brightness(1.12);
    }
    button:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
    }
    button:disabled {
      cursor: not-allowed;
      opacity: 0.38;
    }
    :host([variant="filled"]) button,
    :host(:not([variant])) button {
      background: var(--vj-accent-gradient);
      color: #fff;
      box-shadow: var(--vj-glow);
    }
    :host([variant="tonal"]) button {
      background: var(--md-sys-color-surface-container-highest);
      color: var(--md-sys-color-on-surface);
      box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
    }
    :host([variant="outlined"]) button {
      border: 1px solid var(--md-sys-color-outline-variant);
      color: var(--md-sys-color-on-surface-variant);
    }
    :host([variant="text"]) button {
      color: var(--md-sys-color-primary);
      padding-inline: var(--vj-space-3);
    }
  `;

  declare variant: ButtonVariant;
  declare disabled: boolean;
  declare label: string;

  constructor() {
    super();
    this.variant = "filled";
    this.disabled = false;
    this.label = "";
  }

  override render() {
    return html`<button type="button" ?disabled=${this.disabled} aria-label=${this.label || undefined}>
      <slot></slot>
    </button>`;
  }
}

customElements.define("vj-button", VjButton);

declare global {
  interface HTMLElementTagNameMap {
    "vj-button": VjButton;
  }
}
