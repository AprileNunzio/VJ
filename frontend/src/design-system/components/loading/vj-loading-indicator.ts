import { LitElement, css, html } from "lit";

export class VjLoadingIndicator extends LitElement {
  static override properties = {
    label: {},
  };

  static override styles = css`
    :host {
      display: inline-grid;
      place-items: center;
      width: 3rem;
      height: 3rem;
    }
    .shape {
      width: 2.25rem;
      height: 2.25rem;
      background: var(--md-sys-color-primary);
      animation:
        morph 1.4s var(--md-sys-motion-spring-default-spatial) infinite,
        spin 2.8s linear infinite;
    }
    @keyframes morph {
      0%,
      100% {
        border-radius: 50%;
        scale: 0.8;
      }
      25% {
        border-radius: 30% 70% 70% 30% / 30% 30% 70% 70%;
        scale: 1;
      }
      50% {
        border-radius: 12%;
        scale: 0.9;
      }
      75% {
        border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%;
        scale: 1;
      }
    }
    @keyframes spin {
      to {
        rotate: 360deg;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .shape {
        animation: none;
        border-radius: 30%;
      }
    }
  `;

  declare label: string;

  constructor() {
    super();
    this.label = "Caricamento";
  }

  override render() {
    return html`<div class="shape" role="progressbar" aria-label=${this.label}></div>`;
  }
}

customElements.define("vj-loading-indicator", VjLoadingIndicator);

declare global {
  interface HTMLElementTagNameMap {
    "vj-loading-indicator": VjLoadingIndicator;
  }
}
