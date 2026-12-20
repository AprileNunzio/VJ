import { LitElement, css, html } from "lit";
import type { NavigationItem } from "./navigation-item.ts";

export class VjAdaptiveNav extends LitElement {
  static override properties = {
    items: { attribute: false },
    selected: { reflect: true },
  };

  static override styles = css`
    :host {
      display: block;
      background: var(--md-sys-color-surface-container);
    }
    nav {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 1fr;
      padding: var(--vj-space-3) var(--vj-space-2) calc(var(--vj-space-3) + env(safe-area-inset-bottom));
    }
    button {
      all: unset;
      display: grid;
      justify-items: center;
      gap: var(--vj-space-1);
      min-height: var(--vj-touch-target);
      cursor: pointer;
      font: var(--md-sys-typescale-label-medium);
      color: var(--md-sys-color-on-surface-variant);
    }
    button:focus-visible .indicator {
      outline: 3px solid var(--md-sys-color-primary);
    }
    .indicator {
      display: grid;
      place-items: center;
      width: 3.5rem;
      height: 2rem;
      border-radius: var(--md-sys-shape-corner-full);
      font: var(--md-sys-typescale-title-medium);
      transition:
        width var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial),
        background-color var(--md-sys-motion-spring-default-effects-duration) var(--md-sys-motion-spring-default-effects);
    }
    button[aria-current="page"] {
      color: var(--md-sys-color-on-surface);
    }
    button[aria-current="page"] .indicator {
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
    }
    @media (min-width: 600px) {
      :host {
        height: 100%;
      }
      nav {
        grid-auto-flow: row;
        grid-auto-rows: max-content;
        gap: var(--vj-space-3);
        padding: var(--vj-space-5) var(--vj-space-3);
        width: 6rem;
      }
    }
  `;

  declare items: readonly NavigationItem[];
  declare selected: string;

  constructor() {
    super();
    this.items = [];
    this.selected = "";
  }

  #select(id: string): void {
    this.selected = id;
    this.dispatchEvent(new CustomEvent<string>("navigate", { detail: id, bubbles: true, composed: true }));
  }

  override render() {
    return html`<nav aria-label="Navigazione principale">
      ${this.items.map(
        (item) => html`<button
          type="button"
          aria-current=${item.id === this.selected ? "page" : "false"}
          @click=${() => this.#select(item.id)}
        >
          <span class="indicator" aria-hidden="true">${item.glyph}</span>
          <span>${item.label}</span>
        </button>`,
      )}
    </nav>`;
  }
}

customElements.define("vj-adaptive-nav", VjAdaptiveNav);

declare global {
  interface HTMLElementTagNameMap {
    "vj-adaptive-nav": VjAdaptiveNav;
  }
}
