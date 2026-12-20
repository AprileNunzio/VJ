import { LitElement, css, html } from "lit";
import { lightsStore } from "../lights/lights.store.ts";
import { dmxUniverse } from "../lights/universe.ts";
import { ROUTES, type RouteId } from "./routes.ts";

export class VjTopBar extends LitElement {
  static override properties = {
    selected: {},
    online: { type: Boolean },
  };

  static override styles = css`
    :host {
      display: block;
      background: var(--md-sys-color-surface-container);
      border-bottom: 1px solid var(--md-sys-color-outline-variant);
      padding-top: env(safe-area-inset-top);
    }
    .bar {
      display: flex;
      align-items: center;
      gap: var(--vj-space-3);
      min-height: var(--vj-topbar-height);
      padding-inline: var(--vj-space-3);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: var(--vj-space-2);
      font: var(--md-sys-typescale-title-large);
      letter-spacing: 0.04em;
    }
    .status {
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
      background: var(--md-sys-color-error);
    }
    :host([online]) .status {
      background: var(--md-sys-color-success);
    }
    nav {
      display: flex;
      flex: 1;
      gap: var(--vj-space-1);
      min-width: 0;
      overflow-x: auto;
      scrollbar-width: none;
    }
    a {
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-1);
      flex: none;
      min-height: var(--vj-control-height);
      padding-inline: var(--vj-space-3);
      border-radius: var(--md-sys-shape-corner-full);
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-label-large);
      text-decoration: none;
    }
    a:hover {
      background: var(--md-sys-color-surface-container-high);
    }
    a[aria-current="page"] {
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
    }
    a:focus-visible,
    button:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 1px;
    }
    .glyph {
      font-size: 0.875em;
    }
    button {
      flex: none;
      min-height: var(--vj-control-height);
      padding-inline: var(--vj-space-3);
      border: 1px solid var(--md-sys-color-error);
      border-radius: var(--md-sys-shape-corner-full);
      background: transparent;
      color: var(--md-sys-color-error);
      font: var(--md-sys-typescale-label-large);
      cursor: pointer;
    }
    button:active {
      background: var(--md-sys-color-error);
      color: var(--md-sys-color-on-error);
    }
    @media (max-width: 599px) {
      .bar {
        flex-wrap: wrap;
        row-gap: 0;
        padding-block: var(--vj-space-1);
      }
      nav {
        order: 3;
        flex-basis: 100%;
        padding-bottom: var(--vj-space-1);
      }
      .brand {
        flex: 1;
      }
      .label-long {
        display: none;
      }
    }
  `;

  declare selected: RouteId;
  declare online: boolean;

  constructor() {
    super();
    this.selected = "stage";
    this.online = false;
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has("online")) this.toggleAttribute("online", this.online);
  }

  #blackout(): void {
    dmxUniverse.blackout(lightsStore.state.outputs.map((output) => output.id));
  }

  override render() {
    return html`<div class="bar">
      <span class="brand"><span class="status" role="img" aria-label=${this.online ? "Motore collegato" : "Motore non collegato"}></span>VJ</span>
      <nav aria-label="Navigazione principale">
        ${ROUTES.map(
          (route) => html`<a href=${`#/${route.id}`} aria-current=${route.id === this.selected ? "page" : "false"}
            ><span class="glyph" aria-hidden="true">${route.glyph}</span>${route.label}</a
          >`,
        )}
      </nav>
      <button type="button" title="Spegne tutte le luci" @click=${() => this.#blackout()}>Blackout<span class="label-long"> luci</span></button>
    </div>`;
  }
}

customElements.define("vj-top-bar", VjTopBar);

declare global {
  interface HTMLElementTagNameMap {
    "vj-top-bar": VjTopBar;
  }
}
