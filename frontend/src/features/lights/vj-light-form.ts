import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import { formStyles } from "../../design-system/components/form/form-styles.ts";
import { DEFAULT_PROFILE_ID, FIXTURE_PROFILES, findProfile, homeValues } from "./fixture-profiles.ts";
import { DMX_SLOTS, type Fixture, fixtureEnd, fixtureId, formatAddress, overlaps } from "./fixtures.service.ts";
import { type LightsState, lightsStore } from "./lights.store.ts";
import { dmxUniverse } from "./universe.ts";

const NAME_MAX = 60;

export class VjLightForm extends LitElement {
  static override properties = {
    fixtureId: { attribute: "fixture-id" },
    name: { state: true },
    output: { state: true },
    address: { state: true },
    profile: { state: true },
    lights: { state: true },
    busy: { state: true },
  };

  static override styles = [
    formStyles,
    css`
      :host {
        display: grid;
        align-content: start;
        gap: var(--vj-space-3);
        max-width: 40rem;
      }
      h2 {
        margin: 0;
        font: var(--md-sys-typescale-title-large);
      }
      form {
        display: grid;
        gap: var(--vj-space-3);
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
      }
      label {
        display: grid;
        gap: var(--vj-space-1);
        font: var(--md-sys-typescale-label-medium);
        color: var(--md-sys-color-on-surface-variant);
      }
      .wide {
        grid-column: 1 / -1;
      }
      p {
        margin: 0;
        font: var(--md-sys-typescale-body-medium);
        color: var(--md-sys-color-on-surface-variant);
      }
      p.error {
        color: var(--md-sys-color-error);
      }
      a {
        color: var(--md-sys-color-primary);
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--vj-space-2);
      }
    `,
  ];

  declare fixtureId: string;
  declare name: string;
  declare output: string;
  declare address: number;
  declare profile: string;
  declare lights: LightsState;
  declare busy: boolean;
  #unsubscribe: (() => void) | undefined;

  constructor() {
    super();
    this.fixtureId = "";
    this.name = "";
    this.output = "";
    this.address = 1;
    this.profile = DEFAULT_PROFILE_ID;
    this.lights = lightsStore.state;
    this.busy = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = lightsStore.subscribe((state) => {
      this.lights = state;
      if (!this.output) this.output = state.outputs[0]?.id ?? "";
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe?.();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has("fixtureId")) return;
    const existing = lightsStore.fixture(this.fixtureId);
    if (existing) {
      this.name = existing.name;
      this.output = existing.output;
      this.address = existing.address;
      this.profile = existing.profile;
      return;
    }
    this.name = "";
    this.profile = DEFAULT_PROFILE_ID;
    this.address = this.#nextFreeAddress();
  }

  #nextFreeAddress(): number {
    const used = this.lights.fixtures.filter((fixture) => fixture.output === this.output);
    return used.length ? Math.min(DMX_SLOTS, Math.max(...used.map(fixtureEnd)) + 1) : 1;
  }

  #draft(): Fixture {
    const id = this.fixtureId || fixtureId(this.name, this.lights.fixtures);
    const existing = lightsStore.fixture(this.fixtureId);
    const presets = existing?.profile === this.profile ? existing.presets : [];
    return { id, name: this.name.trim(), output: this.output, address: this.address, profile: this.profile, presets };
  }

  #problem(draft: Fixture): string {
    if (!draft.name) return "Dai un nome alla luce.";
    if (!draft.output) return "Scegli l'uscita DMX.";
    if (!Number.isInteger(draft.address) || draft.address < 1) return "L'indirizzo parte da 1.";
    if (fixtureEnd(draft) > DMX_SLOTS) return `La luce finirebbe oltre il canale ${DMX_SLOTS}.`;
    const clash = overlaps(draft, this.lights.fixtures);
    return clash ? `I canali si sovrappongono a «${clash.name}» (${formatAddress(clash.address)}–${formatAddress(fixtureEnd(clash))}).` : "";
  }

  async #save(): Promise<void> {
    const draft = this.#draft();
    if (this.#problem(draft)) return;
    this.busy = true;
    try {
      await lightsStore.upsert(draft);
      if (!this.fixtureId) dmxUniverse.write(draft.output, draft.address, homeValues(findProfile(draft.profile)));
      globalThis.location.hash = `/stage/light/${draft.id}`;
    } catch (cause) {
      errorChannel.report(cause);
    } finally {
      this.busy = false;
    }
  }

  #cancel(): void {
    globalThis.location.hash = this.fixtureId ? `/stage/light/${this.fixtureId}` : "/stage/lights";
  }

  override render() {
    if (this.lights.loaded && !this.lights.outputs.length) {
      return html`<h2>Aggiungi luce</h2>
        <p>Prima collega l'interfaccia DMX (USB o rete). La trovi in <a href="#/system">Sistema</a>: appena collegata compare da sola.</p>`;
    }
    const draft = this.#draft();
    const problem = this.#problem(draft);
    const channels = findProfile(this.profile).channels.length;
    return html`<h2>${this.fixtureId ? "Modifica luce" : "Aggiungi luce"}</h2>
      <form @submit=${(event: Event) => (event.preventDefault(), void this.#save())}>
        <label class="wide"
          >Nome
          <input
            type="text"
            maxlength=${NAME_MAX}
            autocomplete="off"
            placeholder="Testa mobile sinistra"
            .value=${this.name}
            @input=${(event: Event) => (this.name = (event.target as HTMLInputElement).value.slice(0, NAME_MAX))}
        /></label>
        <label class="wide"
          >Tipo di luce
          <select .value=${this.profile} @change=${(event: Event) => (this.profile = (event.target as HTMLSelectElement).value)}>
            ${FIXTURE_PROFILES.map((profile) => html`<option value=${profile.id} ?selected=${profile.id === this.profile}>${profile.name}</option>`)}
          </select></label
        >
        <label
          >Uscita DMX
          <select .value=${this.output} @change=${(event: Event) => (this.output = (event.target as HTMLSelectElement).value)}>
            ${this.lights.outputs.map((output) => html`<option value=${output.id} ?selected=${output.id === this.output}>${output.name}</option>`)}
          </select></label
        >
        <label
          >Indirizzo DMX (1–${DMX_SLOTS})
          <input
            type="number"
            min="1"
            max=${DMX_SLOTS}
            step="1"
            inputmode="numeric"
            .value=${String(this.address)}
            @input=${(event: Event) => (this.address = Math.trunc(Number((event.target as HTMLInputElement).value)))}
        /></label>
        <p class="wide">Occupa ${channels} canali: ${formatAddress(this.address || 1)}–${formatAddress((this.address || 1) + channels - 1)}.</p>
        ${problem && this.name.trim() ? html`<p class="wide error" role="alert">${problem}</p>` : ""}
        <div class="actions wide">
          <vj-button ?disabled=${Boolean(problem) || this.busy} @click=${() => void this.#save()}>Salva</vj-button>
          <vj-button variant="text" @click=${() => this.#cancel()}>Annulla</vj-button>
        </div>
      </form>`;
  }
}

customElements.define("vj-light-form", VjLightForm);

declare global {
  interface HTMLElementTagNameMap {
    "vj-light-form": VjLightForm;
  }
}
