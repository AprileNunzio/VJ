import { LitElement, css, html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { controllerStyles } from "./controller-styles.ts";
import { type PadPosition, SIZE, type Surface, faderLabel, samePad } from "./controllers.service.ts";

const POSITIONS: readonly PadPosition[] = Array.from({ length: SIZE * SIZE }, (_, index) => ({
  row: SIZE - 1 - Math.floor(index / SIZE),
  column: index % SIZE,
}));

export class VjPadGrid extends LitElement {
  static override properties = {
    surface: { attribute: false },
    selected: { attribute: false },
    flashed: { attribute: false },
  };

  static override styles = [
    controllerStyles,
    css`
      :host {
        display: block;
        container-type: inline-size;
        width: min(100%, 82dvh);
        margin-inline: auto;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(8, minmax(0, 1fr));
        gap: clamp(3px, 1cqi, 8px);
        margin-block-end: var(--vj-space-2);
      }
      .pad {
        box-sizing: border-box;
        min-width: 0;
        min-height: 2.25rem;
        aspect-ratio: 1.45;
        padding: 2px;
        overflow: hidden;
        cursor: pointer;
        border: 1px solid var(--pad, var(--md-sys-color-outline-variant));
        border-radius: var(--md-sys-shape-corner-small);
        background: color-mix(in srgb, var(--pad, transparent) 45%, var(--md-sys-color-surface-container-high));
        color: var(--md-sys-color-on-surface);
        font: var(--md-sys-typescale-label-medium);
        font-size: clamp(0.5rem, 1.9cqi, 0.8rem);
        overflow-wrap: anywhere;
        text-shadow: 0 1px 2px rgb(0 0 0 / 0.75);
      }
      .pad:hover {
        background: color-mix(in srgb, var(--pad, transparent) 65%, var(--md-sys-color-surface-container-high));
      }
      .pad[data-flash="true"] {
        background: var(--pad, var(--md-sys-color-primary));
        box-shadow: 0 0 1rem var(--pad, var(--md-sys-color-primary));
      }
      .pad[aria-pressed="true"],
      .pad:focus-visible {
        outline: 2px solid var(--md-sys-color-primary);
        outline-offset: 2px;
      }
      ol {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(4rem, 1fr));
        gap: var(--vj-space-1);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        display: grid;
        justify-items: center;
        text-align: center;
        padding: var(--vj-space-1);
        border-radius: var(--md-sys-shape-corner-small);
        background: var(--md-sys-color-surface-container-high);
        font: var(--md-sys-typescale-label-medium);
      }
      small {
        color: var(--md-sys-color-on-surface-variant);
      }
    `,
  ];

  declare surface: Surface;
  declare selected: PadPosition | undefined;
  declare flashed: PadPosition | undefined;

  constructor() {
    super();
    this.surface = { faders: [], master: null, pads: [] };
    this.selected = undefined;
    this.flashed = undefined;
  }

  #pad(position: PadPosition) {
    const pad = this.surface.pads.find((candidate) => samePad(candidate, position));
    return html`<button
      type="button"
      class="pad"
      style=${styleMap(pad ? { "--pad": pad.color } : {})}
      data-flash=${this.flashed && samePad(this.flashed, position) ? "true" : "false"}
      aria-pressed=${this.selected && samePad(this.selected, position) ? "true" : "false"}
      aria-label=${`Pad riga ${SIZE - position.row}, colonna ${position.column + 1}, ${pad?.label ?? "vuoto"}`}
      @click=${() => this.dispatchEvent(new CustomEvent<PadPosition>("padpress", { detail: position }))}
    >${pad?.label ?? ""}</button>`;
  }

  override render() {
    const { faders, master } = this.surface;
    return html`<div class="grid" role="group" aria-label="Pad">${POSITIONS.map((position) => this.#pad(position))}</div>
      <ol aria-label="Fader">
        ${faders.map((name, index) => html`<li><small>Fader ${index + 1}</small>${faderLabel(name)}</li>`)}
        ${master ? html`<li><small>Fader 9</small>${faderLabel(master)}</li>` : nothing}
      </ol>`;
  }
}

customElements.define("vj-pad-grid", VjPadGrid);

declare global {
  interface HTMLElementTagNameMap {
    "vj-pad-grid": VjPadGrid;
  }
}
