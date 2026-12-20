import { LitElement, css, html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import { COLOR_PRESETS, type ColorPreset, hexToRgb, rgbToHex } from "./color-presets.ts";
import { type ChannelRole, type FixtureProfile, findProfile, roleIndex } from "./fixture-profiles.ts";
import { type Fixture, fixtureEnd, formatAddress } from "./fixtures.service.ts";
import { lightsStore } from "./lights.store.ts";
import { dmxUniverse } from "./universe.ts";
import "./vj-light-presets.ts";
import "./vj-pan-tilt-pad.ts";
import type { PanTilt } from "./vj-pan-tilt-pad.ts";

export class VjLightInspector extends LitElement {
  static override properties = {
    fixtureId: { attribute: "fixture-id" },
    revision: { state: true },
    confirming: { state: true },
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
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container);
    }
    h3 {
      margin: 0;
      font: var(--md-sys-typescale-label-large);
      color: var(--md-sys-color-on-surface-variant);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .swatches {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-1);
    }
    .swatch {
      width: 1.75rem;
      height: 1.75rem;
      border: 2px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-small);
      cursor: pointer;
    }
    .swatch:focus-visible,
    input:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
    }
    input[type="color"] {
      width: 1.75rem;
      height: 1.75rem;
      padding: 0;
      border: 2px dashed var(--md-sys-color-outline);
      border-radius: var(--md-sys-shape-corner-small);
      background: none;
      cursor: pointer;
    }
    .channels {
      display: grid;
      gap: var(--vj-space-1) var(--vj-space-4);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
    }
    .channel {
      display: grid;
      grid-template-columns: 2.75rem minmax(5rem, 7rem) minmax(0, 1fr) 2.25rem;
      align-items: center;
      gap: var(--vj-space-2);
      min-height: 2rem;
    }
    .address,
    output {
      font: var(--md-sys-typescale-mono);
      color: var(--md-sys-color-on-surface-variant);
    }
    output {
      text-align: end;
      color: var(--md-sys-color-on-surface);
    }
    label {
      font: var(--md-sys-typescale-body-medium);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    input[type="range"] {
      width: 100%;
      margin: 0;
      accent-color: var(--md-sys-color-primary);
      cursor: pointer;
    }
    @media (min-width: 1100px) {
      .layout.moving {
        grid-template-columns: minmax(14rem, 18rem) minmax(0, 1fr);
      }
      .layout.moving .channels-section {
        grid-column: 2;
        grid-row: 1 / span 2;
      }
    }
  `;

  declare fixtureId: string;
  declare revision: number;
  declare confirming: boolean;
  #unsubscribe: (() => void)[] = [];

  constructor() {
    super();
    this.fixtureId = "";
    this.revision = 0;
    this.confirming = false;
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has("fixtureId")) this.confirming = false;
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

  #setRole(fixture: Fixture, profile: FixtureProfile, role: ChannelRole, value: number): void {
    const index = roleIndex(profile, role);
    if (index >= 0) this.#set(fixture, index, value);
  }

  #applyColor(fixture: Fixture, profile: FixtureProfile, rgb: readonly number[], white: number): void {
    this.#setRole(fixture, profile, "red", rgb[0] ?? 0);
    this.#setRole(fixture, profile, "green", rgb[1] ?? 0);
    this.#setRole(fixture, profile, "blue", rgb[2] ?? 0);
    this.#setRole(fixture, profile, "white", white);
    const dimmer = roleIndex(profile, "dimmer");
    if (dimmer >= 0 && this.#level(fixture, dimmer) === 0) this.#set(fixture, dimmer, 255);
  }

  #off(fixture: Fixture, profile: FixtureProfile): void {
    dmxUniverse.write(
      fixture.output,
      fixture.address,
      profile.channels.map((definition, index) =>
        definition.role === "pan" || definition.role === "tilt" ? this.#level(fixture, index) : 0,
      ),
    );
  }

  #edit(): void {
    globalThis.location.hash = `/stage/light/${this.fixtureId}/edit`;
  }

  async #remove(fixture: Fixture): Promise<void> {
    try {
      await lightsStore.remove(fixture.id);
      globalThis.location.hash = "/stage";
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  #colors(fixture: Fixture, profile: FixtureProfile) {
    const rgb = ["red", "green", "blue"].map((role) => roleIndex(profile, role as ChannelRole));
    if (rgb.some((index) => index < 0)) return nothing;
    const current = rgbToHex(rgb.map((index) => this.#level(fixture, index)));
    return html`<section>
      <h3>Colore</h3>
      <div class="swatches">
        ${COLOR_PRESETS.map(
          (preset: ColorPreset) => html`<button
            type="button"
            class="swatch"
            title=${preset.label}
            aria-label=${preset.label}
            style=${styleMap({ background: rgbToHex(preset.rgb) })}
            @click=${() => this.#applyColor(fixture, profile, preset.rgb, preset.white)}
          ></button>`,
        )}
        <input
          type="color"
          aria-label="Colore personalizzato"
          .value=${current}
          @input=${(event: Event) => {
            const value = hexToRgb((event.target as HTMLInputElement).value);
            if (value) this.#applyColor(fixture, profile, value, 0);
          }}
        />
      </div>
    </section>`;
  }

  #position(fixture: Fixture, profile: FixtureProfile) {
    const pan = roleIndex(profile, "pan");
    const tilt = roleIndex(profile, "tilt");
    if (pan < 0 || tilt < 0) return nothing;
    return html`<section>
      <h3>Posizione</h3>
      <vj-pan-tilt-pad
        .pan=${this.#level(fixture, pan)}
        .tilt=${this.#level(fixture, tilt)}
        @pantilt=${(event: CustomEvent<PanTilt>) => {
          this.#set(fixture, pan, event.detail.pan);
          this.#set(fixture, tilt, event.detail.tilt);
        }}
      ></vj-pan-tilt-pad>
    </section>`;
  }

  #channels(fixture: Fixture, profile: FixtureProfile) {
    return html`<section class="channels-section">
      <h3>Canali</h3>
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
              .value=${String(level)}
              @input=${(event: Event) => this.#set(fixture, index, Number((event.target as HTMLInputElement).value))}
            />
            <output for=${id}>${level}</output>
          </div>`;
        })}
      </div>
    </section>`;
  }

  override render() {
    const fixture = this.#fixture;
    if (!fixture) return html`<p class="meta">Luce non trovata.</p>`;
    const profile = findProfile(fixture.profile);
    const moving = roleIndex(profile, "pan") >= 0;
    return html`<header>
        <div>
          <h2>${fixture.name}</h2>
          <p class="meta">
            ${formatAddress(fixture.address)}–${formatAddress(fixtureEnd(fixture))} · ${lightsStore.outputName(fixture.output)} · ${profile.name}
          </p>
        </div>
        <div class="actions">
          <vj-button variant="tonal" @click=${() => this.#off(fixture, profile)}>Spegni</vj-button>
          <vj-button variant="outlined" @click=${() => this.#edit()}>Modifica</vj-button>
          ${this.confirming
            ? html`<vj-button variant="filled" @click=${() => void this.#remove(fixture)}>Conferma rimozione</vj-button>
                <vj-button variant="text" @click=${() => (this.confirming = false)}>Annulla</vj-button>`
            : html`<vj-button variant="text" @click=${() => (this.confirming = true)}>Rimuovi</vj-button>`}
        </div>
      </header>
      <section>
        <h3>Preset</h3>
        <vj-light-presets .fixture=${fixture}></vj-light-presets>
      </section>
      <div class=${moving ? "layout moving" : "layout"}>
        ${this.#position(fixture, profile)} ${this.#colors(fixture, profile)} ${this.#channels(fixture, profile)}
      </div>`;
  }
}

customElements.define("vj-light-inspector", VjLightInspector);

declare global {
  interface HTMLElementTagNameMap {
    "vj-light-inspector": VjLightInspector;
  }
}
