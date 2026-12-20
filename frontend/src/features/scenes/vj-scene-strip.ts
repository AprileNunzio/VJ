import { LitElement, css, html } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { LampCeiling, Layers, Plus, X } from "lucide";
import type { IconNode } from "lucide";
import "../../design-system/components/icon/vj-icon.ts";
import { SCENE_NAME_MAX, type Scene } from "./scenes.service.ts";

export interface StripPreset {
  readonly id: string;
  readonly name: string;
  readonly swatch?: string;
}

export class VjSceneStrip extends LitElement {
  static override properties = {
    label: {},
    icon: { attribute: false },
    presets: { attribute: false },
    saved: { attribute: false },
    active: {},
    canSave: { type: Boolean },
    naming: { state: true },
  };

  static override styles = css`
    :host {
      display: flex;
      align-items: center;
      gap: var(--vj-space-2);
      min-width: 0;
    }
    .label {
      --vj-icon-size: 0.875rem;
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-1);
      flex: none;
      width: 5.5rem;
      font: var(--md-sys-typescale-label-medium);
      color: var(--md-sys-color-on-surface-variant);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .strip {
      display: flex;
      flex: 1;
      gap: var(--vj-space-1);
      min-width: 0;
      overflow-x: auto;
      scrollbar-width: thin;
      padding-block: 2px;
    }
    .chip {
      display: inline-flex;
      flex: none;
    }
    button,
    input {
      --vj-icon-size: 0.8125rem;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-1);
      flex: none;
      min-height: 1.75rem;
      padding-inline: var(--vj-space-2);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-small);
      background: var(--md-sys-color-surface-container-high);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-label-medium);
      cursor: pointer;
      white-space: nowrap;
    }
    button:hover {
      background: var(--md-sys-color-surface-container-highest);
    }
    button[aria-pressed="true"] {
      border-color: var(--md-sys-color-primary);
      box-shadow: var(--vj-glow);
    }
    button:focus-visible,
    input:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 1px;
    }
    .swatch {
      width: 0.625rem;
      height: 0.625rem;
      border-radius: 50%;
      border: 1px solid rgb(255 255 255 / 0.25);
    }
    .custom button:first-child {
      border-start-end-radius: 0;
      border-end-end-radius: 0;
    }
    .custom button.delete {
      border-inline-start: none;
      border-start-start-radius: 0;
      border-end-start-radius: 0;
      color: var(--md-sys-color-on-surface-variant);
      padding-inline: var(--vj-space-1);
    }
    .add {
      border-style: dashed;
      color: var(--md-sys-color-primary);
    }
    .add:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    .divider {
      flex: none;
      width: 1px;
      align-self: stretch;
      margin-inline: var(--vj-space-1);
      background: var(--md-sys-color-outline-variant);
    }
    input {
      width: 8rem;
      cursor: text;
    }
    @media (max-width: 599px) {
      .label span {
        display: none;
      }
      .label {
        width: auto;
      }
    }
  `;

  declare label: string;
  declare icon: IconNode | undefined;
  declare presets: readonly StripPreset[];
  declare saved: readonly Scene[];
  declare active: string;
  declare canSave: boolean;
  declare naming: boolean;

  constructor() {
    super();
    this.label = "";
    this.icon = undefined;
    this.presets = [];
    this.saved = [];
    this.active = "";
    this.canSave = true;
    this.naming = false;
  }

  override updated(): void {
    if (this.naming) this.renderRoot.querySelector("input")?.focus();
  }

  #fire(name: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  #commit(value: string): void {
    if (!this.naming) return;
    this.naming = false;
    const name = value.trim().slice(0, SCENE_NAME_MAX);
    if (name) this.#fire("save", name);
  }

  #key(event: KeyboardEvent): void {
    if (event.key === "Enter") this.#commit((event.target as HTMLInputElement).value);
    if (event.key === "Escape") this.naming = false;
  }

  override render() {
    return html`<span class="label">${this.icon ? html`<vj-icon .icon=${this.icon}></vj-icon>` : ""}<span>${this.label}</span></span>
      <div class="strip" role="group" aria-label=${this.label}>
        ${this.presets.map(
          (preset) => html`<button type="button" aria-pressed=${this.active === preset.id ? "true" : "false"} @click=${() => this.#fire("preset", preset.id)}>
            ${preset.swatch ? html`<span class="swatch" style=${styleMap({ background: preset.swatch })}></span>` : ""}${preset.name}
          </button>`,
        )}
        ${this.saved.length ? html`<span class="divider"></span>` : ""}
        ${this.saved.map(
          (scene) => html`<span class="chip custom">
            <button
              type="button"
              title=${scene.scope.type === "light" ? "Scena singola" : "Scena comune"}
              aria-pressed=${this.active === scene.id ? "true" : "false"}
              @click=${() => this.#fire("apply", scene.id)}
            >
              <vj-icon .icon=${scene.scope.type === "light" ? LampCeiling : Layers}></vj-icon>${scene.name}
            </button>
            <button type="button" class="delete" aria-label=${`Elimina ${scene.name}`} @click=${() => this.#fire("remove", scene.id)}>
              <vj-icon .icon=${X}></vj-icon>
            </button>
          </span>`,
        )}
        ${this.naming
          ? html`<input
              type="text"
              maxlength=${SCENE_NAME_MAX}
              placeholder="Nome e Invio"
              aria-label="Nome della scena"
              @keydown=${(event: KeyboardEvent) => this.#key(event)}
              @blur=${(event: FocusEvent) => this.#commit((event.target as HTMLInputElement).value)}
            />`
          : html`<button type="button" class="add" ?disabled=${!this.canSave} title="Salva lo stato attuale delle luci selezionate" @click=${() => (this.naming = true)}>
              <vj-icon .icon=${Plus}></vj-icon>Salva
            </button>`}
      </div>`;
  }
}

customElements.define("vj-scene-strip", VjSceneStrip);

declare global {
  interface HTMLElementTagNameMap {
    "vj-scene-strip": VjSceneStrip;
  }
}
