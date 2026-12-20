import { LitElement, css, html } from "lit";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crosshair } from "lucide";
import type { IconNode } from "lucide";
import "../../design-system/components/icon/vj-icon.ts";
import { formStyles } from "../../design-system/components/form/form-styles.ts";
import { findProfile } from "./fixture-profiles.ts";
import type { Fixture } from "./fixtures.service.ts";
import { type Axis, axisDegrees, axisResolution, hasPosition, readAxis, writeAxis } from "./position.ts";
import "./vj-pan-tilt-pad.ts";
import type { PadPosition } from "./vj-pan-tilt-pad.ts";

const STEPS: readonly { readonly label: string; readonly value: number }[] = [
  { label: "Fine", value: 0.001 },
  { label: "Medio", value: 0.01 },
  { label: "Ampio", value: 0.05 },
];

export class VjPositionControl extends LitElement {
  static override properties = {
    fixtures: { attribute: false },
    revision: { type: Number },
    step: { state: true },
  };

  static override styles = [
    formStyles,
    css`
      :host {
        display: grid;
        gap: var(--vj-space-2);
      }
      vj-pan-tilt-pad {
        max-width: var(--vj-pad-max, 17rem);
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--vj-space-2);
      }
      .nudge {
        display: grid;
        grid-template-columns: repeat(3, 1.75rem);
        grid-template-rows: repeat(3, 1.75rem);
        gap: 2px;
      }
      .nudge button {
        --vj-icon-size: 0.875rem;
        display: grid;
        place-items: center;
        padding: 0;
        border: 1px solid var(--md-sys-color-outline-variant);
        border-radius: var(--md-sys-shape-corner-small);
        background: var(--md-sys-color-surface-container-high);
        color: var(--md-sys-color-on-surface);
        cursor: pointer;
      }
      .nudge button:hover {
        background: var(--md-sys-color-surface-container-highest);
      }
      .nudge button.center {
        color: var(--md-sys-color-secondary);
      }
      .fields {
        display: grid;
        gap: var(--vj-space-1);
      }
      label {
        display: grid;
        grid-template-columns: 2.25rem 5rem auto;
        align-items: center;
        gap: var(--vj-space-2);
        font: var(--md-sys-typescale-label-medium);
        color: var(--md-sys-color-on-surface-variant);
      }
      input[type="number"] {
        width: 5rem;
        min-height: 1.75rem;
        padding-inline: var(--vj-space-2);
        font: var(--md-sys-typescale-mono);
      }
      .unit {
        font: var(--md-sys-typescale-mono);
      }
      .segmented button {
        min-height: 1.5rem;
        padding-inline: var(--vj-space-2);
        font: var(--md-sys-typescale-label-medium);
      }
    `,
  ];

  declare fixtures: readonly Fixture[];
  declare revision: number;
  declare step: number;

  constructor() {
    super();
    this.fixtures = [];
    this.revision = 0;
    this.step = STEPS[1]?.value ?? 0.01;
  }

  get #lead(): Fixture | undefined {
    return this.fixtures.find((fixture) => hasPosition(findProfile(fixture.profile)));
  }

  #write(axis: Axis, value: number): void {
    this.fixtures.forEach((fixture) => {
      const profile = findProfile(fixture.profile);
      if (hasPosition(profile)) writeAxis(fixture, profile, axis, value);
    });
  }

  #nudge(dx: number, dy: number): void {
    const lead = this.#lead;
    if (!lead) return;
    const profile = findProfile(lead.profile);
    this.#write("pan", readAxis(lead, profile, "pan") + dx * this.step);
    this.#write("tilt", readAxis(lead, profile, "tilt") + dy * this.step);
  }

  #button(icon: IconNode, label: string, action: () => void, extra = "") {
    return html`<button type="button" class=${extra} title=${label} aria-label=${label} @click=${action}><vj-icon .icon=${icon}></vj-icon></button>`;
  }

  #field(fixture: Fixture, axis: Axis) {
    const profile = findProfile(fixture.profile);
    const value = readAxis(fixture, profile, axis);
    const degrees = axisDegrees(profile, axis);
    const scale = degrees ?? 100;
    const resolution = axisResolution(profile, axis) * scale;
    const decimals = resolution < 0.1 ? 2 : 1;
    return html`<label
      >${axis === "pan" ? "Pan" : "Tilt"}
      <input
        type="number"
        min="0"
        max=${scale}
        step=${resolution.toFixed(decimals + 1)}
        .value=${(value * scale).toFixed(decimals)}
        @change=${(event: Event) => {
          const raw = Number((event.target as HTMLInputElement).value);
          if (Number.isFinite(raw)) this.#write(axis, raw / scale);
        }}
      /><span class="unit">${degrees ? "°" : "%"}</span></label
    >`;
  }

  override render() {
    const fixture = this.#lead;
    if (!fixture) return "";
    const profile = findProfile(fixture.profile);
    return html`<vj-pan-tilt-pad
        .x=${readAxis(fixture, profile, "pan")}
        .y=${readAxis(fixture, profile, "tilt")}
        @position=${(event: CustomEvent<PadPosition>) => {
          this.#write("pan", event.detail.x);
          this.#write("tilt", event.detail.y);
        }}
      ></vj-pan-tilt-pad>
      <div class="row">
        <div class="nudge">
          <span></span>${this.#button(ArrowUp, "Su", () => this.#nudge(0, -1))}<span></span>
          ${this.#button(ArrowLeft, "Sinistra", () => this.#nudge(-1, 0))}
          ${this.#button(Crosshair, "Centra", () => (this.#write("pan", 0.5), this.#write("tilt", 0.5)), "center")}
          ${this.#button(ArrowRight, "Destra", () => this.#nudge(1, 0))}
          <span></span>${this.#button(ArrowDown, "Giù", () => this.#nudge(0, 1))}<span></span>
        </div>
        <div class="fields">
          ${this.#field(fixture, "pan")} ${this.#field(fixture, "tilt")}
          <div class="segmented" role="group" aria-label="Passo delle frecce">
            ${STEPS.map(
              (step) => html`<button type="button" aria-pressed=${step.value === this.step ? "true" : "false"} @click=${() => (this.step = step.value)}>${step.label}</button>`,
            )}
          </div>
        </div>
      </div>`;
  }
}

customElements.define("vj-position-control", VjPositionControl);

declare global {
  interface HTMLElementTagNameMap {
    "vj-position-control": VjPositionControl;
  }
}
