import { LitElement, css, html } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { findProfile, roleIndex } from "../lights/fixture-profiles.ts";
import { type Fixture, fixtureEnd, formatAddress } from "../lights/fixtures.service.ts";
import { type LightsState, lightsStore } from "../lights/lights.store.ts";
import { dmxUniverse } from "../lights/universe.ts";
import { type ProjectorView, type ProjectorsState, projectorsStore } from "../projectors/projectors.store.ts";
import { type StageSelection, lightHash, projectorHash } from "../shell/routes.ts";

const matches = (query: string, ...values: readonly string[]): boolean =>
  !query || values.some((value) => value.toLowerCase().includes(query));

export class VjStageSidebar extends LitElement {
  static override properties = {
    selection: { attribute: false },
    query: { state: true },
    lights: { state: true },
    projectors: { state: true },
    revision: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      gap: var(--vj-space-2);
      min-height: 0;
    }
    input {
      box-sizing: border-box;
      width: 100%;
      min-height: var(--vj-field-height);
      padding-inline: var(--vj-space-3);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-surface-container-high);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-body-medium);
    }
    input:focus-visible,
    a:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 1px;
    }
    .lists {
      display: grid;
      align-content: start;
      gap: var(--vj-space-3);
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    section {
      display: grid;
      gap: 2px;
    }
    .heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--vj-space-1) var(--vj-space-2);
    }
    h2 {
      margin: 0;
      font: var(--md-sys-typescale-label-large);
      color: var(--md-sys-color-on-surface-variant);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .add {
      display: inline-grid;
      place-items: center;
      min-width: 1.75rem;
      min-height: 1.75rem;
      padding-inline: var(--vj-space-2);
      border-radius: var(--md-sys-shape-corner-full);
      color: var(--md-sys-color-primary);
      font: var(--md-sys-typescale-label-large);
      text-decoration: none;
    }
    .add:hover {
      background: var(--md-sys-color-surface-container-highest);
    }
    .item {
      display: grid;
      grid-template-columns: 0.75rem minmax(0, 1fr);
      align-items: center;
      gap: var(--vj-space-2);
      padding: var(--vj-space-2);
      border-radius: var(--md-sys-shape-corner-medium);
      color: var(--md-sys-color-on-surface);
      text-decoration: none;
    }
    .item:hover {
      background: var(--md-sys-color-surface-container-high);
    }
    .item[aria-current="page"] {
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
    }
    .dot {
      width: 0.75rem;
      height: 0.75rem;
      border-radius: 50%;
      border: 1px solid var(--md-sys-color-outline);
      background: var(--md-sys-color-surface-container-lowest);
    }
    .dot.projector {
      border-radius: 2px;
      background: var(--md-sys-color-tertiary);
      border-color: transparent;
    }
    .text {
      display: grid;
      min-width: 0;
    }
    strong {
      font: var(--md-sys-typescale-label-large);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    small {
      font: var(--md-sys-typescale-mono);
      font-size: 0.75rem;
      color: var(--md-sys-color-on-surface-variant);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .item[aria-current="page"] small {
      color: inherit;
    }
    p {
      margin: 0;
      padding: var(--vj-space-1) var(--vj-space-2);
      font: var(--md-sys-typescale-body-medium);
      color: var(--md-sys-color-on-surface-variant);
    }
    p a {
      color: var(--md-sys-color-primary);
    }
  `;

  declare selection: StageSelection | undefined;
  declare query: string;
  declare lights: LightsState;
  declare projectors: ProjectorsState;
  declare revision: number;
  #unsubscribe: (() => void)[] = [];

  constructor() {
    super();
    this.selection = undefined;
    this.query = "";
    this.lights = lightsStore.state;
    this.projectors = projectorsStore.state;
    this.revision = 0;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = [
      lightsStore.subscribe((state) => (this.lights = state)),
      projectorsStore.subscribe((state) => (this.projectors = state)),
      dmxUniverse.subscribe(() => (this.revision += 1)),
    ];
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe.forEach((stop) => stop());
    this.#unsubscribe = [];
  }

  #lightColor(fixture: Fixture): string {
    const profile = findProfile(fixture.profile);
    const level = (role: "red" | "green" | "blue" | "white" | "dimmer"): number => {
      const index = roleIndex(profile, role);
      return index < 0 ? -1 : dmxUniverse.level(fixture.output, fixture.address + index);
    };
    const dimmer = level("dimmer");
    const scale = dimmer < 0 ? 1 : dimmer / 255;
    const white = Math.max(0, level("white"));
    const [red, green, blue] = (["red", "green", "blue"] as const).map((role) => {
      const value = level(role);
      return Math.round(Math.min(255, (value < 0 ? (dimmer < 0 ? 0 : 255) : value) + white) * scale);
    });
    return `rgb(${red} ${green} ${blue})`;
  }

  #projector(projector: ProjectorView) {
    const current = this.selection?.kind === "projector" && this.selection.id === projector.id;
    return html`<a class="item" href=${projectorHash(projector.id, current && this.selection?.kind === "projector" ? this.selection.tab : "screen")} aria-current=${current ? "page" : "false"}>
      <span class="dot projector" aria-hidden="true"></span>
      <span class="text"><strong>${projector.name}</strong><small>${projector.detail}</small></span>
    </a>`;
  }

  #light(fixture: Fixture) {
    const current = this.selection?.kind === "light" && this.selection.id === fixture.id;
    return html`<a class="item" href=${lightHash(fixture.id)} aria-current=${current ? "page" : "false"}>
      <span class="dot" aria-hidden="true" style=${styleMap({ background: this.#lightColor(fixture) })}></span>
      <span class="text">
        <strong>${fixture.name}</strong>
        <small>${formatAddress(fixture.address)}–${formatAddress(fixtureEnd(fixture))} · ${lightsStore.outputName(fixture.output)}</small>
      </span>
    </a>`;
  }

  override render() {
    const query = this.query.trim().toLowerCase();
    const projectors = this.projectors.projectors.filter((projector) => matches(query, projector.name, projector.detail));
    const fixtures = this.lights.fixtures.filter((fixture) =>
      matches(query, fixture.name, formatAddress(fixture.address), lightsStore.outputName(fixture.output)),
    );
    return html`<input
        type="search"
        placeholder="Cerca luce o proiettore"
        aria-label="Cerca luce o proiettore"
        maxlength="40"
        .value=${this.query}
        @input=${(event: Event) => (this.query = (event.target as HTMLInputElement).value.slice(0, 40))}
      />
      <div class="lists">
        <section aria-label="Proiettori">
          <div class="heading"><h2>Proiettori</h2><a class="add" href="#/stage/new-projector" title="Aggiungi proiettore remoto" aria-label="Aggiungi proiettore">+</a></div>
          ${projectors.length ? projectors.map((projector) => this.#projector(projector)) : html`<p>${query ? "Nessun risultato." : "Caricamento…"}</p>`}
        </section>
        <section aria-label="Luci">
          <div class="heading"><h2>Luci</h2><a class="add" href="#/stage/new-light" title="Aggiungi luce" aria-label="Aggiungi luce">+</a></div>
          ${fixtures.length
            ? fixtures.map((fixture) => this.#light(fixture))
            : html`<p>${query ? "Nessun risultato." : html`Nessuna luce. <a href="#/stage/new-light">Aggiungi la prima</a>.`}</p>`}
        </section>
      </div>`;
  }
}

customElements.define("vj-stage-sidebar", VjStageSidebar);

declare global {
  interface HTMLElementTagNameMap {
    "vj-stage-sidebar": VjStageSidebar;
  }
}
