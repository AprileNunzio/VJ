import { LitElement, css, html, nothing } from "lit";
import { Camera, Eraser, Palette, Save, X } from "lucide";
import "../../design-system/components/icon/vj-icon.ts";
import { controllerStyles } from "./controller-styles.ts";
import {
  type EngineFixture,
  type Fader,
  FADERS,
  LABEL_MAX,
  type Pad,
  type PadPosition,
  SIZE,
  type Surface,
  faderChoices,
  faderKey,
  faderLabel,
  samePad,
} from "./controllers.service.ts";
import { DEFAULT_COLOR, colorPad, levelsColor, recolor } from "./pad-color.ts";

export interface MappingDraft {
  readonly id: string;
  readonly name: string;
  readonly surface: Surface;
}

const valueOf = (event: Event): string => (event.target as HTMLInputElement | HTMLSelectElement).value;

export class VjMappingEditor extends LitElement {
  static override properties = {
    draft: { attribute: false },
    fixture: { attribute: false },
    position: { attribute: false },
  };

  static override styles = [
    controllerStyles,
    css`
      :host,
      section {
        display: grid;
        align-content: start;
        gap: var(--vj-space-3);
      }
      h3,
      p {
        margin: 0;
      }
      h3 {
        font: var(--md-sys-typescale-label-large);
      }
      p {
        color: var(--md-sys-color-on-surface-variant);
        font: var(--md-sys-typescale-body-medium);
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        gap: var(--vj-space-2);
      }
      .color span {
        display: inline-flex;
        align-items: center;
        gap: var(--vj-space-1);
      }
      input[type="color"] {
        min-height: 3rem;
        padding: var(--vj-space-1);
        cursor: pointer;
      }
      .faders {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
        gap: var(--vj-space-2);
      }
      label {
        display: grid;
        gap: var(--vj-space-1);
        font: var(--md-sys-typescale-label-medium);
        color: var(--md-sys-color-on-surface-variant);
      }
      input,
      select {
        width: 100%;
        min-width: 0;
      }
    `,
  ];

  declare draft: MappingDraft;
  declare fixture: EngineFixture;
  declare position: PadPosition | undefined;

  #emit(surface: Surface, name = this.draft.name): void {
    this.dispatchEvent(new CustomEvent<MappingDraft>("draftchange", { detail: { ...this.draft, name, surface } }));
  }

  #setPad(position: PadPosition, pad: Pad | undefined): void {
    const others = this.draft.surface.pads.filter((candidate) => !samePad(candidate, position));
    this.#emit({ ...this.draft.surface, pads: pad ? [...others, pad] : others });
  }

  #capture(position: PadPosition, pad: Pad | undefined): void {
    this.#setPad(position, {
      ...position,
      label: pad?.label ?? "Nuovo",
      color: levelsColor(this.fixture.levels) ?? pad?.color ?? DEFAULT_COLOR,
      levels: this.fixture.levels,
    });
  }

  #rename(position: PadPosition, pad: Pad, value: string): void {
    const label = value.trim();
    if (label) this.#setPad(position, { ...pad, label });
    else this.requestUpdate();
  }

  #recolor(position: PadPosition, pad: Pad | undefined, color: string): void {
    this.#setPad(position, pad ? recolor(this.fixture, pad, color) : { ...position, ...colorPad(this.fixture, color) });
  }

  #choice(key: string): Fader | undefined {
    return faderChoices(this.fixture).find((fader) => faderKey(fader) === key);
  }

  #setFader(index: number, key: string): void {
    const fader = this.#choice(key);
    if (!fader) return;
    const faders = [...this.draft.surface.faders];
    faders[index] = fader;
    this.#emit({ ...this.draft.surface, faders });
  }

  #options(current: Fader | null) {
    const selected = current ? faderKey(current) : "";
    return faderChoices(this.fixture).map((fader) => {
      const key = faderKey(fader);
      return html`<option value=${key} .selected=${key === selected}>${faderLabel(fader)}</option>`;
    });
  }

  #padSection() {
    const { position } = this;
    if (!position) return html`<p>Tocca un pad, qui o sul controller, per modificarlo.</p>`;
    const pad = this.draft.surface.pads.find((candidate) => samePad(candidate, position));
    return html`<section>
      <h3>Pad riga ${SIZE - position.row}, colonna ${position.column + 1}</h3>
      <label class="color"
        ><span><vj-icon .icon=${Palette}></vj-icon>Colore del tasto e della luce</span>
        <input type="color" .value=${pad?.color ?? DEFAULT_COLOR} @change=${(event: Event) => this.#recolor(position, pad, valueOf(event))} />
      </label>
      <p>Oppure regola la luce come vuoi e memorizzala su questo pad.</p>
      <div class="row">
        <button type="button" class="chip" @click=${() => this.#capture(position, pad)}>
          <vj-icon .icon=${Camera}></vj-icon>Memorizza luce attuale
        </button>
        <button type="button" class="chip" ?disabled=${!pad} @click=${() => this.#setPad(position, undefined)}>
          <vj-icon .icon=${Eraser}></vj-icon>Svuota
        </button>
      </div>
      ${pad ? this.#padDetails(position, pad) : nothing}
    </section>`;
  }

  #padDetails(position: PadPosition, pad: Pad) {
    return html`<label
        >Nome del pad
        <input maxlength=${LABEL_MAX} .value=${pad.label} @change=${(event: Event) => this.#rename(position, pad, valueOf(event))} />
      </label>`;
  }

  #faderSection() {
    const { faders, master } = this.draft.surface;
    const count = Math.min(FADERS, faders.length + 1);
    return html`<section>
      <h3>Fader</h3>
      <div class="faders">
        ${Array.from(
          { length: count },
          (_, index) => html`<label
            >Fader ${index + 1}
            <select @change=${(event: Event) => this.#setFader(index, valueOf(event))}>
              ${index >= faders.length ? html`<option value="" disabled .selected=${true}>Aggiungi</option>` : nothing}
              ${this.#options(faders[index] ?? null)}
            </select>
          </label>`,
        )}
        <label
          >Fader 9
          <select @change=${(event: Event) => this.#emit({ ...this.draft.surface, master: this.#choice(valueOf(event)) ?? null })}>
            <option value="" .selected=${master === null}>Nessuno</option>
            ${this.#options(master)}
          </select>
        </label>
      </div>
    </section>`;
  }

  override render() {
    return html`
      <label
        >Nome della mappatura
        <input maxlength=${LABEL_MAX} .value=${this.draft.name} @input=${(event: Event) => this.#emit(this.draft.surface, valueOf(event))} />
      </label>
      ${this.#padSection()} ${this.#faderSection()}
      <div class="row">
        <button type="button" class="chip primary" ?disabled=${!this.draft.name.trim()} @click=${() => this.dispatchEvent(new CustomEvent("save"))}>
          <vj-icon .icon=${Save}></vj-icon>Salva mappatura
        </button>
        <button type="button" class="chip" @click=${() => this.dispatchEvent(new CustomEvent("cancel"))}>
          <vj-icon .icon=${X}></vj-icon>Annulla
        </button>
      </div>
    `;
  }
}

customElements.define("vj-mapping-editor", VjMappingEditor);

declare global {
  interface HTMLElementTagNameMap {
    "vj-mapping-editor": VjMappingEditor;
  }
}
