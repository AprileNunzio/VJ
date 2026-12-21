import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import "../../design-system/components/page/vj-pane.ts";
import {
  type DisplayInfo,
  type OutputResolution,
  RESOLUTION_PRESETS,
  listDisplays,
  loadOutputResolution,
  loadSelectedDisplay,
  saveOutputResolution,
  saveSelectedDisplay,
} from "./display.service.ts";

export class VjDeviceScreen extends LitElement {
  static override properties = {
    deviceId: {},
    displays: { state: true },
    selected: { state: true },
    resolution: { state: true },
    status: { state: true },
  };

  static override styles = css`
    :host {
      display: contents;
    }
    .grid {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
    }
    button {
      display: grid;
      gap: var(--vj-space-2);
      padding: var(--vj-space-3);
      border: 2px solid transparent;
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container-high);
      color: inherit;
      font: var(--md-sys-typescale-body-medium);
      text-align: start;
      cursor: pointer;
    }
    button[aria-pressed="true"] {
      border-color: var(--md-sys-color-primary);
      background: var(--md-sys-color-primary-container);
      color: var(--md-sys-color-on-primary-container);
    }
    button:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
    }
    .monitor {
      display: grid;
      place-items: center;
      width: 100%;
      border-radius: var(--md-sys-shape-corner-small);
      background: #000;
      color: #fff;
      font: var(--md-sys-typescale-title-large);
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-2);
    }
    .chips button {
      display: inline-flex;
      align-items: center;
      min-height: var(--vj-touch-target);
      padding-inline: var(--vj-space-4);
      border: 1px solid var(--md-sys-color-outline);
      border-radius: var(--md-sys-shape-corner-full);
      background: transparent;
      font: var(--md-sys-typescale-label-large);
    }
    .chips button[aria-pressed="true"] {
      border-color: transparent;
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
    }
    strong {
      font: var(--md-sys-typescale-title-medium);
    }
    p {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
    }
    .next {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-3);
    }
  `;

  declare deviceId: string;
  declare displays: readonly DisplayInfo[];
  declare selected: string;
  declare resolution: OutputResolution | null;
  declare status: string;

  constructor() {
    super();
    this.deviceId = "local";
    this.displays = [];
    this.selected = "";
    this.resolution = null;
    this.status = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#load();
  }

  async #load(): Promise<void> {
    try {
      const [displays, selected, resolution] = await Promise.all([
        listDisplays(),
        loadSelectedDisplay(this.deviceId),
        loadOutputResolution(this.deviceId),
      ]);
      this.displays = displays;
      this.selected = selected ?? displays.find((display) => display.primary)?.id ?? displays[0]?.id ?? "";
      this.resolution = resolution;
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  async #choose(display: DisplayInfo): Promise<void> {
    this.selected = display.id;
    try {
      await saveSelectedDisplay(this.deviceId, display.id);
      this.status = `Uscita scelta: ${display.name}.`;
      this.dispatchEvent(new CustomEvent<string>("displaychange", { detail: display.id, bubbles: true, composed: true }));
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  async #chooseResolution(value: OutputResolution | null, label: string): Promise<void> {
    this.resolution = value;
    try {
      await saveOutputResolution(this.deviceId, value);
      this.status = `Risoluzione uscita: ${label}.`;
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  #isPresetActive(value: OutputResolution | null): boolean {
    if (!value && !this.resolution) return true;
    if (!value || !this.resolution) return false;
    return value.width === this.resolution.width && value.height === this.resolution.height;
  }

  #card(display: DisplayInfo) {
    const ratio = `${display.width} / ${display.height}`;
    return html`<button type="button" aria-pressed=${display.id === this.selected ? "true" : "false"} @click=${() => void this.#choose(display)}>
      <span class="monitor" style="aspect-ratio:${ratio}">${display.width}×${display.height}</span>
      <strong>${display.name}</strong>
      <span>${display.primary ? "Schermo principale" : "Schermo aggiuntivo"} · posizione ${display.x},${display.y}</span>
    </button>`;
  }

  override render() {
    return html`<vj-pane heading="Su quale schermo proiettare?" wide>
      ${this.displays.length
        ? html`<div class="grid">${this.displays.map((display) => this.#card(display))}</div>`
        : html`<vj-empty-state headline="Nessuno schermo rilevato" supporting="Collega un proiettore o un monitor a questo computer: comparirà qui da solo."></vj-empty-state>`}
      <strong>Risoluzione proiezione</strong>
      <div class="chips" role="group" aria-label="Risoluzione uscita">
        ${RESOLUTION_PRESETS.map(
          (preset) => html`<button
            type="button"
            aria-pressed=${this.#isPresetActive(preset.value) ? "true" : "false"}
            @click=${() => void this.#chooseResolution(preset.value, preset.label)}
          >${preset.label}</button>`,
        )}
      </div>
      <div class="next">
        <vj-button @click=${() => (globalThis.location.hash = `/stage/projector/${this.deviceId}/zones`)}>Avanti: mapping e zone</vj-button>
      </div>
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}
    </vj-pane>`;
  }
}

customElements.define("vj-device-screen", VjDeviceScreen);

declare global {
  interface HTMLElementTagNameMap {
    "vj-device-screen": VjDeviceScreen;
  }
}
