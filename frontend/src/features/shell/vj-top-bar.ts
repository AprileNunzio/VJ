import { LitElement, css, html } from "lit";
import { Power } from "lucide";
import "../../design-system/components/icon/vj-icon.ts";
import { hasAnyController } from "../controllers/controllers.service.ts";
import { effectEngine } from "../effects/effect-engine.ts";
import { lightsStore } from "../lights/lights.store.ts";
import { dmxUniverse } from "../lights/universe.ts";
import { ROUTES, type RouteId } from "./routes.ts";

const CONTROLLER_POLL_MS = 8000;

export class VjTopBar extends LitElement {
  static override properties = {
    selected: {},
    online: { type: Boolean },
    hasControllers: { state: true },
  };

  static override styles = css`
    :host {
      display: block;
      background: color-mix(in srgb, var(--md-sys-color-surface-container-low) 85%, transparent);
      backdrop-filter: blur(12px);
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
      font: 700 1rem/1 var(--md-ref-typeface-brand);
      letter-spacing: 0.08em;
    }
    .mark {
      position: relative;
      display: grid;
      place-items: center;
      width: 1.75rem;
      height: 1.75rem;
      border-radius: var(--md-sys-shape-corner-small);
      background: var(--vj-accent-gradient);
      color: #fff;
      font-size: 0.75rem;
      box-shadow: var(--vj-glow);
    }
    .status {
      position: absolute;
      right: -0.1875rem;
      bottom: -0.1875rem;
      width: 0.5rem;
      height: 0.5rem;
      border: 2px solid var(--md-sys-color-surface-container-low);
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
      --vj-icon-size: 1rem;
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-2);
      flex: none;
      min-height: var(--vj-control-height);
      padding-inline: var(--vj-space-3);
      border-radius: var(--md-sys-shape-corner-medium);
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-label-large);
      text-decoration: none;
      transition: background-color 150ms ease, color 150ms ease;
    }
    a:hover {
      background: var(--md-sys-color-surface-container-high);
      color: var(--md-sys-color-on-surface);
    }
    a[aria-current="page"] {
      background: var(--md-sys-color-primary-container);
      color: var(--md-sys-color-on-primary-container);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 40%, transparent);
    }
    a[aria-current="page"] vj-icon {
      color: var(--md-sys-color-primary);
    }
    a:focus-visible,
    button:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 1px;
    }
    button {
      --vj-icon-size: 1rem;
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-2);
      flex: none;
      min-height: var(--vj-control-height);
      padding-inline: var(--vj-space-3);
      border: 1px solid color-mix(in srgb, var(--md-sys-color-error) 60%, transparent);
      border-radius: var(--md-sys-shape-corner-medium);
      background: color-mix(in srgb, var(--md-sys-color-error) 14%, transparent);
      color: var(--md-sys-color-error);
      font: var(--md-sys-typescale-label-large);
      cursor: pointer;
      transition: background-color 120ms ease;
    }
    button:hover {
      background: color-mix(in srgb, var(--md-sys-color-error) 24%, transparent);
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
  declare hasControllers: boolean;
  #pollTimer: number | undefined;

  constructor() {
    super();
    this.selected = "stage";
    this.online = false;
    this.hasControllers = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#pollTimer = window.setInterval(() => void this.#checkControllers(), CONTROLLER_POLL_MS);
  }

  override disconnectedCallback(): void {
    window.clearInterval(this.#pollTimer);
    super.disconnectedCallback();
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has("online")) {
      this.toggleAttribute("online", this.online);
      if (this.online) void this.#checkControllers();
    }
  }

  async #checkControllers(): Promise<void> {
    if (!this.online) {
      this.hasControllers = false;
      return;
    }
    try {
      this.hasControllers = await hasAnyController();
    } catch {
      this.hasControllers = false;
    }
  }

  #blackout(): void {
    effectEngine.halt();
    dmxUniverse.blackout(lightsStore.state.outputs.map((output) => output.id));
  }

  override render() {
    const visibleRoutes = ROUTES.filter(
      (route) => route.id !== "controllers" || this.hasControllers || this.selected === "controllers",
    );
    return html`<div class="bar">
      <span class="brand"
        ><span class="mark">VJ<span class="status" role="img" aria-label=${this.online ? "Motore collegato" : "Motore non collegato"}></span></span
        >Studio</span
      >
      <nav aria-label="Navigazione principale">
        ${visibleRoutes.map(
          (route) => html`<a href=${`#/${route.id}`} aria-current=${route.id === this.selected ? "page" : "false"}
            ><vj-icon .icon=${route.icon}></vj-icon>${route.label}</a
          >`,
        )}
      </nav>
      <button type="button" title="Spegne tutte le luci" @click=${() => this.#blackout()}>
        <vj-icon .icon=${Power}></vj-icon>Blackout<span class="label-long"> luci</span>
      </button>
    </div>`;
  }
}

customElements.define("vj-top-bar", VjTopBar);

declare global {
  interface HTMLElementTagNameMap {
    "vj-top-bar": VjTopBar;
  }
}
