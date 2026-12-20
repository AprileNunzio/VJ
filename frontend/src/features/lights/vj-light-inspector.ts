import { LitElement, css, html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { Crosshair, Palette, Pencil, Power, SlidersHorizontal, Trash } from "lucide";
import "../effects/vj-effects-bar.ts";
import "../scenes/vj-scene-bar.ts";
import type { IconNode } from "lucide";
import "../../design-system/components/icon/vj-icon.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import { type FixtureProfile, findProfile } from "./fixture-profiles.ts";
import { type Fixture, fixtureEnd, formatAddress } from "./fixtures.service.ts";
import { lightsStore } from "./lights.store.ts";
import { dmxUniverse } from "./universe.ts";
import "./vj-color-control.ts";
import { dimmerUnit, hasColor, readRole, switchOff } from "./light-actions.ts";
import { axisDegrees, hasPosition, readAxis } from "./position.ts";
import "./vj-position-control.ts";

type Tab = "control" | "channels" | "scenes" | "effects";

const TABS: ReadonlyArray<readonly [Tab, string]> = [
  ["control", "Controllo"],
  ["channels", "Canali"],
  ["scenes", "Scene"],
  ["effects", "Effetti"],
];

export class VjLightInspector extends LitElement {
  static override properties = {
    fixtureId: { attribute: "fixture-id" },
    revision: { state: true },
    confirming: { state: true },
    tab: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      align-content: start;
      gap: var(--vj-space-3);
      min-height: 0;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--vj-space-2);
    }
    h2 {
      margin: 0;
      font: var(--md-sys-typescale-title-large);
    }
    .meta {
      margin: 0;
      font: var(--md-sys-typescale-mono);
      color: var(--md-sys-color-on-surface-variant);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-2);
    }
    .layout {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: minmax(0, 1fr);
    }
    section {
      display: grid;
      align-content: start;
      gap: var(--vj-space-2);
      padding: var(--vj-space-3);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container);
      box-shadow: var(--vj-elevation-1);
    }
    h3 {
      --vj-icon-size: 0.875rem;
      display: flex;
      align-items: center;
      gap: var(--vj-space-2);
      margin: 0;
      font: var(--md-sys-typescale-label-medium);
      color: var(--md-sys-color-on-surface-variant);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .channels {
      display: grid;
      gap: var(--vj-space-1) var(--vj-space-4);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 21rem), 1fr));
    }
    .channel {
      display: grid;
      grid-template-columns: 2.5rem minmax(4.5rem, 6.5rem) minmax(0, 1fr) 3rem 2.5rem;
      align-items: center;
      gap: var(--vj-space-2);
      min-height: 2rem;
    }
    .address,
    .percent {
      font: var(--md-sys-typescale-mono);
      font-size: 0.75rem;
      color: var(--md-sys-color-on-surface-variant);
    }
    .percent {
      text-align: end;
    }
    input[type="number"] {
      box-sizing: border-box;
      width: 100%;
      min-height: 1.625rem;
      padding: 0 var(--vj-space-1);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-extra-small);
      background: var(--md-sys-color-surface-container-lowest);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-mono);
      text-align: end;
    }
    .header-actions vj-button {
      --vj-icon-size: 0.9375rem;
    }
    label {
      font: var(--md-sys-typescale-body-medium);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    input[type="range"] {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 1.25rem;
      margin: 0;
      background: transparent;
      cursor: pointer;
    }
    input[type="range"]::-webkit-slider-runnable-track {
      height: 0.25rem;
      border-radius: 2px;
      background: linear-gradient(90deg, var(--md-sys-color-primary) var(--fill), var(--md-sys-color-surface-container-highest) var(--fill));
    }
    input[type="range"]::-moz-range-track {
      height: 0.25rem;
      border-radius: 2px;
      background: linear-gradient(90deg, var(--md-sys-color-primary) var(--fill), var(--md-sys-color-surface-container-highest) var(--fill));
    }
    input[type="range"]::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 0.875rem;
      height: 0.875rem;
      margin-top: -0.3125rem;
      border: 2px solid var(--md-sys-color-primary);
      border-radius: 50%;
      background: var(--md-sys-color-surface);
    }
    input[type="range"]::-moz-range-thumb {
      width: 0.625rem;
      height: 0.625rem;
      border: 2px solid var(--md-sys-color-primary);
      border-radius: 50%;
      background: var(--md-sys-color-surface);
    }
    .hero {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--vj-space-3) var(--vj-space-5);
      padding: var(--vj-space-3);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container);
    }
    .badge {
      width: 3rem;
      height: 3rem;
      border-radius: 0.875rem;
      background: var(--swatch);
      box-shadow: 0 0 1.25rem -0.25rem var(--swatch);
    }
    .hero .titles {
      min-width: 0;
      flex: 1 1 14rem;
    }
    .live {
      display: flex;
      gap: var(--vj-space-5);
    }
    .live div {
      display: grid;
      gap: 2px;
    }
    .live small {
      font: var(--md-sys-typescale-label-small);
      color: var(--md-sys-color-on-surface-variant);
      text-transform: uppercase;
    }
    .live b {
      font: var(--md-sys-typescale-mono);
      color: var(--md-sys-color-primary);
    }
    .tabs {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-1);
    }
    .tabs button {
      all: unset;
      box-sizing: border-box;
      min-height: var(--vj-control-height);
      padding-inline: var(--vj-space-4);
      border-radius: var(--md-sys-shape-corner-medium);
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-label-large);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
    }
    .tabs button[aria-selected="true"] {
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
    }
    .tabs button:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 1px;
    }
    .control vj-position-control {
      --vj-pad-max: 26rem;
    }
    .control {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: minmax(0, 1fr);
    }
    @media (min-width: 900px) {
      .control.moving {
        grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
      }
    }
  `;

  declare fixtureId: string;
  declare revision: number;
  declare confirming: boolean;
  declare tab: Tab;
  #unsubscribe: (() => void)[] = [];

  constructor() {
    super();
    this.fixtureId = "";
    this.revision = 0;
    this.confirming = false;
    this.tab = "control";
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has("fixtureId")) {
      this.confirming = false;
      this.tab = "control";
    }
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = [
      lightsStore.subscribe(() => (this.revision += 1)),
      dmxUniverse.subscribe((output) => {
        if (output === this.#fixture?.output) this.revision += 1;
      }),
    ];
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe.forEach((stop) => stop());
    this.#unsubscribe = [];
  }

  get #fixture(): Fixture | undefined {
    return lightsStore.fixture(this.fixtureId);
  }

  #level(fixture: Fixture, offset: number): number {
    return dmxUniverse.level(fixture.output, fixture.address + offset);
  }

  #set(fixture: Fixture, offset: number, value: number): void {
    dmxUniverse.write(fixture.output, fixture.address + offset, [value]);
  }

  #edit(): void {
    globalThis.location.hash = `/stage/light/${this.fixtureId}/edit`;
  }

  async #remove(fixture: Fixture): Promise<void> {
    try {
      await lightsStore.remove(fixture.id);
      globalThis.location.hash = "/stage/lights";
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  #colors(fixture: Fixture) {
    if (!hasColor(fixture)) return nothing;
    return html`<section>
      ${this.#title(Palette, "Colore")}
      <vj-color-control .fixtures=${[fixture]} .revision=${this.revision}></vj-color-control>
    </section>`;
  }

  #position(fixture: Fixture, profile: FixtureProfile) {
    if (!hasPosition(profile)) return nothing;
    return html`<section>
      ${this.#title(Crosshair, "Posizione")}
      <vj-position-control .fixtures=${[fixture]} .revision=${this.revision}></vj-position-control>
    </section>`;
  }

  #title(icon: IconNode, label: string) {
    return html`<h3><vj-icon .icon=${icon}></vj-icon>${label}</h3>`;
  }

  #channels(fixture: Fixture, profile: FixtureProfile) {
    return html`<section class="channels-section">
      ${this.#title(SlidersHorizontal, "Canali")}
      <div class="channels">
        ${profile.channels.map((definition, index) => {
          const id = `ch-${index}`;
          const level = this.#level(fixture, index);
          return html`<div class="channel">
            <span class="address">${formatAddress(fixture.address + index)}</span>
            <label for=${id}>${definition.label}</label>
            <input
              id=${id}
              type="range"
              min="0"
              max="255"
              style=${styleMap({ "--fill": `${(level / 255) * 100}%` })}
              .value=${String(level)}
              @input=${(event: Event) => this.#set(fixture, index, Number((event.target as HTMLInputElement).value))}
            />
            <input
              type="number"
              min="0"
              max="255"
              step="1"
              aria-label=${`${definition.label} valore`}
              .value=${String(level)}
              @change=${(event: Event) => {
                const value = Math.trunc(Number((event.target as HTMLInputElement).value));
                if (Number.isFinite(value)) this.#set(fixture, index, value);
              }}
            />
            <span class="percent">${Math.round((level / 255) * 100)}%</span>
          </div>`;
        })}
      </div>
    </section>`;
  }

  #live(fixture: Fixture, profile: FixtureProfile) {
    const cells: [string, string][] = [];
    if (hasPosition(profile)) {
      for (const axis of ["pan", "tilt"] as const) {
        const degrees = axisDegrees(profile, axis);
        const unit = readAxis(fixture, profile, axis);
        cells.push([axis === "pan" ? "Pan" : "Tilt", degrees === undefined ? `${Math.round(unit * 100)}%` : `${(unit * degrees).toFixed(1).replace(".", ",")}°`]);
      }
    }
    const dimmer = dimmerUnit(fixture);
    if (dimmer !== undefined) cells.push(["Dimmer", `${Math.round(dimmer * 100)}%`]);
    return html`<div class="live">${cells.map(([label, value]) => html`<div><small>${label}</small><b>${value}</b></div>`)}</div>`;
  }

  #swatch(fixture: Fixture): string {
    if (!hasColor(fixture)) return "var(--md-sys-color-primary)";
    const channel = (role: "red" | "green" | "blue") => readRole(fixture, role) ?? 0;
    const scale = dimmerUnit(fixture) ?? 1;
    const lift = (value: number) => Math.round(value * (0.35 + 0.65 * scale));
    return `rgb(${lift(channel("red"))} ${lift(channel("green"))} ${lift(channel("blue"))})`;
  }

  #panel(fixture: Fixture, profile: FixtureProfile, moving: boolean) {
    switch (this.tab) {
      case "channels":
        return this.#channels(fixture, profile);
      case "scenes":
        return html`<vj-scene-bar .selection=${{ kind: "light", id: fixture.id, editing: false }}></vj-scene-bar>`;
      case "effects":
        return html`<vj-effects-bar .selection=${{ kind: "light", id: fixture.id, editing: false }}></vj-effects-bar>`;
      default:
        return html`<div class=${moving ? "control moving" : "control"}>${this.#position(fixture, profile)}${this.#colors(fixture)}</div>
          <vj-scene-bar .selection=${{ kind: "light", id: fixture.id, editing: false }}></vj-scene-bar>`;
    }
  }

  override render() {
    const fixture = this.#fixture;
    if (!fixture) return html`<p class="meta">Luce non trovata.</p>`;
    const profile = findProfile(fixture.profile);
    const moving = hasPosition(profile);
    return html`<div class="hero" style=${styleMap({ "--swatch": this.#swatch(fixture) })}>
        <div class="badge"></div>
        <div class="titles">
          <h2>${fixture.name}</h2>
          <p class="meta">
            ${formatAddress(fixture.address)}–${formatAddress(fixtureEnd(fixture))} · ${lightsStore.outputName(fixture.output)} · ${profile.name}
          </p>
        </div>
        ${this.#live(fixture, profile)}
        <div class="actions header-actions">
          <vj-button variant="tonal" @click=${() => switchOff(fixture)}><vj-icon .icon=${Power}></vj-icon>Spegni</vj-button>
          <vj-button variant="outlined" @click=${() => this.#edit()}><vj-icon .icon=${Pencil}></vj-icon>Modifica</vj-button>
          ${this.confirming
            ? html`<vj-button variant="filled" @click=${() => void this.#remove(fixture)}>Conferma rimozione</vj-button>
                <vj-button variant="text" @click=${() => (this.confirming = false)}>Annulla</vj-button>`
            : html`<vj-button variant="text" label="Rimuovi" @click=${() => (this.confirming = true)}><vj-icon .icon=${Trash}></vj-icon></vj-button>`}
        </div>
      </div>
      <div class="tabs" role="tablist" aria-label="Sezioni luce">
        ${TABS.map(([id, label]) => html`<button type="button" role="tab" aria-selected=${this.tab === id ? "true" : "false"} @click=${() => (this.tab = id)}>${label}</button>`)}
      </div>
      ${this.#panel(fixture, profile, moving)}`;
  }
}

customElements.define("vj-light-inspector", VjLightInspector);

declare global {
  interface HTMLElementTagNameMap {
    "vj-light-inspector": VjLightInspector;
  }
}
