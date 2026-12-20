import { LitElement, css, html } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { COLOR_PRESETS, type ColorPreset, hexToRgb, rgbToHex } from "./color-presets.ts";
import { applyColor, applyDimmer, dimmerUnit, hasColor, readRole } from "./light-actions.ts";
import type { Fixture } from "./fixtures.service.ts";

export class VjColorControl extends LitElement {
  static override properties = {
    fixtures: { attribute: false },
    revision: { type: Number },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-2);
    }
    .swatches {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-1);
    }
    .swatch {
      width: 1.75rem;
      height: 1.75rem;
      padding: 0;
      border: 2px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-small);
      cursor: pointer;
    }
    .swatch:hover {
      border-color: var(--md-sys-color-on-surface);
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
    label {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) 2.5rem;
      align-items: center;
      gap: var(--vj-space-2);
      font: var(--md-sys-typescale-label-medium);
      color: var(--md-sys-color-on-surface-variant);
    }
    output {
      font: var(--md-sys-typescale-mono);
      text-align: end;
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
  `;

  declare fixtures: readonly Fixture[];
  declare revision: number;

  constructor() {
    super();
    this.fixtures = [];
    this.revision = 0;
  }

  #paint(rgb: readonly number[], white: number): void {
    this.fixtures.forEach((fixture) => applyColor(fixture, rgb, white));
  }

  #current(): string {
    const lead = this.fixtures.find(hasColor);
    if (!lead) return "#000000";
    return rgbToHex((["red", "green", "blue"] as const).map((role) => readRole(lead, role) ?? 0));
  }

  override render() {
    const lead = this.fixtures.find((fixture) => dimmerUnit(fixture) !== undefined);
    const unit = lead ? (dimmerUnit(lead) ?? 0) : 0;
    return html`<div class="swatches">
        ${COLOR_PRESETS.map(
          (preset: ColorPreset) => html`<button
            type="button"
            class="swatch"
            title=${preset.label}
            aria-label=${preset.label}
            style=${styleMap({ background: rgbToHex(preset.rgb) })}
            @click=${() => this.#paint(preset.rgb, preset.white)}
          ></button>`,
        )}
        <input
          type="color"
          aria-label="Colore personalizzato"
          .value=${this.#current()}
          @input=${(event: Event) => {
            const value = hexToRgb((event.target as HTMLInputElement).value);
            if (value) this.#paint(value, 0);
          }}
        />
      </div>
      ${lead
        ? html`<label
            >Intensità
            <input
              type="range"
              min="0"
              max="100"
              style=${styleMap({ "--fill": `${unit * 100}%` })}
              .value=${String(Math.round(unit * 100))}
              @input=${(event: Event) => {
                const value = Number((event.target as HTMLInputElement).value) / 100;
                this.fixtures.forEach((fixture) => applyDimmer(fixture, value));
              }}
            />
            <output>${Math.round(unit * 100)}%</output></label
          >`
        : ""}`;
  }
}

customElements.define("vj-color-control", VjColorControl);

declare global {
  interface HTMLElementTagNameMap {
    "vj-color-control": VjColorControl;
  }
}
