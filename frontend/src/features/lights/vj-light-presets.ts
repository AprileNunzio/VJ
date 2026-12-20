import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { findProfile, homeValues } from "./fixture-profiles.ts";
import { type Fixture, type FixturePreset, MAX_PRESETS, PRESET_NAME_MAX } from "./fixtures.service.ts";
import { lightsStore } from "./lights.store.ts";
import { dmxUniverse } from "./universe.ts";

export class VjLightPresets extends LitElement {
  static override properties = {
    fixture: { attribute: false },
    naming: { state: true },
    draft: { state: true },
  };

  static override styles = css`
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--vj-space-1);
    }
    button,
    input {
      box-sizing: border-box;
      min-height: 1.75rem;
      padding-inline: var(--vj-space-2);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-small);
      background: var(--md-sys-color-surface-container-high);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-label-medium);
      cursor: pointer;
    }
    button:hover {
      background: var(--md-sys-color-surface-container-highest);
    }
    button:focus-visible,
    input:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 1px;
    }
    .chip {
      display: inline-flex;
    }
    .chip button:first-child {
      border-start-end-radius: 0;
      border-end-end-radius: 0;
    }
    .chip button.delete {
      border-inline-start: none;
      border-start-start-radius: 0;
      border-end-start-radius: 0;
      color: var(--md-sys-color-on-surface-variant);
    }
    .base {
      background: var(--md-sys-color-tertiary-container);
      color: var(--md-sys-color-on-tertiary-container);
      border-color: transparent;
    }
    .add {
      border-style: dashed;
      color: var(--md-sys-color-primary);
    }
    input {
      width: 9rem;
      cursor: text;
    }
  `;

  declare fixture: Fixture | undefined;
  declare naming: boolean;
  declare draft: string;

  constructor() {
    super();
    this.fixture = undefined;
    this.naming = false;
    this.draft = "";
  }

  #apply(fixture: Fixture, values: readonly number[]): void {
    dmxUniverse.write(fixture.output, fixture.address, values);
  }

  async #store(fixture: Fixture, presets: readonly FixturePreset[]): Promise<void> {
    try {
      await lightsStore.upsert({ ...fixture, presets });
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  #save(fixture: Fixture): void {
    const name = this.draft.trim().slice(0, PRESET_NAME_MAX);
    this.naming = false;
    this.draft = "";
    if (!name) return;
    const channels = findProfile(fixture.profile).channels.length;
    const values = Array.from({ length: channels }, (_, index) => dmxUniverse.level(fixture.output, fixture.address + index));
    const presets = [...fixture.presets.filter((preset) => preset.name !== name), { name, values }].slice(-MAX_PRESETS);
    void this.#store(fixture, presets);
  }

  #key(event: KeyboardEvent, fixture: Fixture): void {
    if (event.key === "Enter") this.#save(fixture);
    if (event.key === "Escape") this.naming = false;
  }

  override updated(): void {
    if (this.naming) this.renderRoot.querySelector("input")?.focus();
  }

  override render() {
    const fixture = this.fixture;
    if (!fixture) return "";
    return html`<button type="button" class="base" title="Posizione centrale e luce accesa" @click=${() => this.#apply(fixture, homeValues(findProfile(fixture.profile)))}>
        Base
      </button>
      ${fixture.presets.map(
        (preset) => html`<span class="chip">
          <button type="button" @click=${() => this.#apply(fixture, preset.values)}>${preset.name}</button>
          <button
            type="button"
            class="delete"
            aria-label=${`Elimina ${preset.name}`}
            @click=${() => void this.#store(fixture, fixture.presets.filter((candidate) => candidate !== preset))}
          >
            ×
          </button>
        </span>`,
      )}
      ${this.naming
        ? html`<input
            type="text"
            maxlength=${PRESET_NAME_MAX}
            placeholder="Nome e Invio"
            aria-label="Nome del preset"
            .value=${this.draft}
            @input=${(event: Event) => (this.draft = (event.target as HTMLInputElement).value)}
            @keydown=${(event: KeyboardEvent) => this.#key(event, fixture)}
            @blur=${() => this.#save(fixture)}
          />`
        : fixture.presets.length < MAX_PRESETS
          ? html`<button type="button" class="add" @click=${() => (this.naming = true)}>+ Salva com'è ora</button>`
          : ""}`;
  }
}

customElements.define("vj-light-presets", VjLightPresets);

declare global {
  interface HTMLElementTagNameMap {
    "vj-light-presets": VjLightPresets;
  }
}
