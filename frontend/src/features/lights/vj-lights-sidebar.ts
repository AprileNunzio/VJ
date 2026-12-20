import { LitElement, html } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { LampCeiling, Layers, Plus, Search } from "lucide";
import "../../design-system/components/icon/vj-icon.ts";
import type { LightGroup } from "../groups/groups.service.ts";
import { type GroupsState, groupsStore } from "../groups/groups.store.ts";
import { type StageSelection, groupHash, lightHash } from "../shell/routes.ts";
import { sidebarStyles } from "../stage/sidebar-styles.ts";
import { findProfile, roleIndex } from "./fixture-profiles.ts";
import { type Fixture, fixtureEnd, formatAddress } from "./fixtures.service.ts";
import { type LightsState, lightsStore } from "./lights.store.ts";
import { dmxUniverse } from "./universe.ts";

const matches = (query: string, ...values: readonly string[]): boolean => !query || values.some((value) => value.toLowerCase().includes(query));

export class VjLightsSidebar extends LitElement {
  static override properties = {
    selection: { attribute: false },
    query: { state: true },
    lights: { state: true },
    groups: { state: true },
    revision: { state: true },
  };

  static override styles = sidebarStyles;

  declare selection: StageSelection | undefined;
  declare query: string;
  declare lights: LightsState;
  declare groups: GroupsState;
  declare revision: number;
  #unsubscribe: (() => void)[] = [];

  constructor() {
    super();
    this.selection = undefined;
    this.query = "";
    this.lights = lightsStore.state;
    this.groups = groupsStore.state;
    this.revision = 0;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = [
      lightsStore.subscribe((state) => (this.lights = state)),
      groupsStore.subscribe((state) => (this.groups = state)),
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

  #light(fixture: Fixture) {
    const current = this.selection?.kind === "light" && this.selection.id === fixture.id;
    const color = this.#lightColor(fixture);
    return html`<a class="item" href=${lightHash(fixture.id)} aria-current=${current ? "page" : "false"}>
      <span class="tile light" aria-hidden="true" style=${styleMap({ "--lamp": color, color: color === "rgb(0 0 0)" ? "" : color })}
        ><vj-icon .icon=${LampCeiling}></vj-icon
      ></span>
      <span class="text">
        <strong>${fixture.name}</strong>
        <small>${formatAddress(fixture.address)}–${formatAddress(fixtureEnd(fixture))} · ${lightsStore.outputName(fixture.output)}</small>
      </span>
    </a>`;
  }

  #group(group: LightGroup) {
    const current = this.selection?.kind === "group" && this.selection.id === group.id;
    const existing = new Set(this.lights.fixtures.map((fixture) => fixture.id));
    const count = group.members.filter((member) => existing.has(member)).length;
    return html`<a class="item" href=${groupHash(group.id)} aria-current=${current ? "page" : "false"}>
      <span class="tile group" aria-hidden="true"><vj-icon .icon=${Layers}></vj-icon></span>
      <span class="text"><strong>${group.name}</strong><small>${count} ${count === 1 ? "luce" : "luci"}</small></span>
    </a>`;
  }

  override render() {
    const query = this.query.trim().toLowerCase();
    const fixtures = this.lights.fixtures.filter((fixture) =>
      matches(query, fixture.name, formatAddress(fixture.address), lightsStore.outputName(fixture.output)),
    );
    const groups = this.groups.groups.filter((group) => matches(query, group.name));
    return html`<label class="search"
        ><vj-icon .icon=${Search}></vj-icon
        ><input
          type="search"
          placeholder="Cerca luce o gruppo"
          aria-label="Cerca luce o gruppo"
          maxlength="40"
          .value=${this.query}
          @input=${(event: Event) => (this.query = (event.target as HTMLInputElement).value.slice(0, 40))}
      /></label>
      <div class="lists">
        <section aria-label="Gruppi">
          <div class="heading">
            <h2><vj-icon .icon=${Layers}></vj-icon>Gruppi</h2>
            <a class="add" href="#/stage/new-group" title="Crea gruppo" aria-label="Crea gruppo"><vj-icon .icon=${Plus}></vj-icon></a>
          </div>
          ${groups.length ? groups.map((group) => this.#group(group)) : html`<p>${query ? "Nessun risultato." : html`Nessun gruppo. <a href="#/stage/new-group">Creane uno</a>.`}</p>`}
        </section>
        <section aria-label="Luci">
          <div class="heading">
            <h2><vj-icon .icon=${LampCeiling}></vj-icon>Luci</h2>
            <a class="add" href="#/stage/new-light" title="Aggiungi luce" aria-label="Aggiungi luce"><vj-icon .icon=${Plus}></vj-icon></a>
          </div>
          ${fixtures.length
            ? fixtures.map((fixture) => this.#light(fixture))
            : html`<p>${query ? "Nessun risultato." : html`Nessuna luce. <a href="#/stage/new-light">Aggiungi la prima</a>.`}</p>`}
        </section>
      </div>`;
  }
}

customElements.define("vj-lights-sidebar", VjLightsSidebar);

declare global {
  interface HTMLElementTagNameMap {
    "vj-lights-sidebar": VjLightsSidebar;
  }
}
