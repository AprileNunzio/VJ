import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import {
  type DeviceRecord,
  type Hardware,
  type MidiDevice,
  type SerialDevice,
  listDevices,
  loadHardware,
  saveDevice,
  serialAsDmx,
} from "./devices.service.ts";
import { startModule } from "./modules.service.ts";

const POLL_MS = 3000;

export class VjHardwarePanel extends LitElement {
  static override properties = {
    hardware: { state: true },
    known: { state: true },
    status: { state: true },
  };

  static override styles = css`
    :host,
    section {
      display: grid;
      gap: var(--vj-space-3);
    }
    h2 {
      margin: 0;
      font: var(--md-sys-typescale-title-large);
    }
    .grid {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
    }
    p {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
    }
  `;

  declare hardware: Hardware;
  declare known: ReadonlySet<string>;
  declare status: string;
  #timer: number | undefined;

  constructor() {
    super();
    this.hardware = { serial: [], midi: [] };
    this.known = new Set();
    this.status = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#refresh();
    this.#timer = window.setInterval(() => void this.#refresh(), POLL_MS);
  }

  override disconnectedCallback(): void {
    window.clearInterval(this.#timer);
    super.disconnectedCallback();
  }

  async #refresh(): Promise<void> {
    try {
      const [hardware, devices] = await Promise.all([loadHardware(), listDevices()]);
      this.hardware = hardware;
      this.known = new Set(devices.map((device: DeviceRecord) => String(device.config.port ?? "")));
      this.status = "";
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  async #adopt(device: SerialDevice): Promise<void> {
    try {
      await saveDevice(serialAsDmx(device));
      await this.#refresh();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  async #start(module: string): Promise<void> {
    try {
      await startModule(module);
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  #serial(device: SerialDevice) {
    const label = [device.manufacturer, device.product].filter(Boolean).join(" ") || "Adattatore USB seriale";
    return html`<vj-card>
      <h3 slot="headline">${label}</h3>
      <p slot="supporting">${device.port} · ${device.suggested ? "interfaccia DMX riconosciuta" : "adattatore seriale"}</p>
      ${this.known.has(device.port)
        ? html`<p>Già aggiunto alle luci.</p>`
        : html`<vj-button slot="actions" @click=${() => void this.#adopt(device)}>Usa come interfaccia DMX</vj-button>`}
    </vj-card>`;
  }

  #midi(device: MidiDevice) {
    return html`<vj-card>
      <h3 slot="headline">${device.name}</h3>
      <p slot="supporting">Controller MIDI collegato</p>
      ${device.module
        ? html`<vj-button slot="actions" @click=${() => void this.#start(device.module ?? "")}>Avvia controller</vj-button>`
        : ""}
    </vj-card>`;
  }

  override render() {
    const { serial, midi } = this.hardware;
    return html`<section>
      <h2>Collegati ora</h2>
      ${serial.length || midi.length
        ? html`<div class="grid">${serial.map((d) => this.#serial(d))}${midi.map((d) => this.#midi(d))}</div>`
        : html`<vj-empty-state headline="Nessun dispositivo collegato" supporting="Collega un'interfaccia DMX USB o un controller MIDI: comparirà qui da solo."></vj-empty-state>`}
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}
    </section>`;
  }
}

customElements.define("vj-hardware-panel", VjHardwarePanel);

declare global {
  interface HTMLElementTagNameMap {
    "vj-hardware-panel": VjHardwarePanel;
  }
}
