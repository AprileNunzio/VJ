import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/text-field/vj-text-field.ts";
import {
  type DeviceRecord,
  type NetworkKind,
  listDevices,
  networkDevice,
  removeDevice,
  saveDevice,
} from "./devices.service.ts";

const KINDS: readonly { readonly value: NetworkKind; readonly label: string }[] = [
  { value: "artnet", label: "Luci Art-Net" },
  { value: "sacn", label: "Luci sACN" },
  { value: "chromecast", label: "Chromecast" },
];

const kindLabel = (device: DeviceRecord): string => {
  if (device.kind === "chromecast") return "Chromecast";
  if (device.kind === "dmx") return String(device.config.protocol ?? "dmx").toUpperCase();
  return device.kind;
};

const isNetwork = (device: DeviceRecord): boolean =>
  device.kind === "chromecast" || (device.kind === "dmx" && device.config.protocol !== "enttec");

export class VjNetworkPanel extends LitElement {
  static override properties = {
    devices: { state: true },
    kind: { state: true },
    name: { state: true },
    address: { state: true },
    universe: { state: true },
    status: { state: true },
  };

  static override styles = css`
    :host,
    section,
    form {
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
    select {
      min-height: 48px;
      border-radius: var(--md-sys-shape-corner-medium);
      border: 1px solid var(--md-sys-color-outline);
      background: var(--md-sys-color-surface-container-highest);
      color: var(--md-sys-color-on-surface);
      padding: 0 var(--vj-space-3);
      font: var(--md-sys-typescale-body-large);
    }
    p {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
    }
  `;

  declare devices: readonly DeviceRecord[];
  declare kind: NetworkKind;
  declare name: string;
  declare address: string;
  declare universe: string;
  declare status: string;

  constructor() {
    super();
    this.devices = [];
    this.kind = "artnet";
    this.name = "";
    this.address = "";
    this.universe = "0";
    this.status = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#refresh();
  }

  async #run(action: () => Promise<void>): Promise<void> {
    try {
      await action();
      this.status = "";
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  #refresh(): Promise<void> {
    return this.#run(async () => {
      this.devices = (await listDevices()).filter(isNetwork);
    });
  }

  #add(): Promise<void> {
    const universe = Math.min(Math.max(Math.trunc(Number(this.universe)) || 0, 0), 32767);
    const name = this.name.trim();
    const address = this.address.trim();
    if (!name || (this.kind !== "sacn" && !address)) {
      this.status = "Inserisci un nome e l'indirizzo IP.";
      return Promise.resolve();
    }
    return this.#run(async () => {
      await saveDevice(networkDevice(this.kind, name, address, universe));
      this.name = "";
      this.address = "";
      await this.#refresh();
    });
  }

  #remove(device: DeviceRecord): Promise<void> {
    return this.#run(async () => {
      await removeDevice(device.id);
      await this.#refresh();
    });
  }

  override render() {
    return html`<section>
      <h2>Dispositivi di rete</h2>
      ${this.devices.length
        ? html`<div class="grid">${this.devices.map(
            (device) => html`<vj-card>
              <h3 slot="headline">${device.name}</h3>
              <p slot="supporting">${kindLabel(device)} · ${String(device.config.address ?? device.config.target ?? "multicast")}</p>
              <vj-button slot="actions" variant="text" @click=${() => void this.#remove(device)}>Rimuovi</vj-button>
            </vj-card>`,
          )}</div>`
        : html`<p>Nessun dispositivo di rete aggiunto.</p>`}
      <vj-card>
        <h3 slot="headline">Aggiungi un dispositivo di rete</h3>
        <form @submit=${(event: Event) => event.preventDefault()}>
          <label>Tipo
            <select .value=${this.kind} @change=${(e: Event) => (this.kind = (e.target as HTMLSelectElement).value as NetworkKind)}>
              ${KINDS.map((item) => html`<option value=${item.value} ?selected=${item.value === this.kind}>${item.label}</option>`)}
            </select>
          </label>
          <vj-text-field label="Nome" maxlength="40" .value=${this.name} @valuechange=${(e: CustomEvent<string>) => (this.name = e.detail)}></vj-text-field>
          ${this.kind === "sacn" ? "" : html`<vj-text-field label="Indirizzo IP" placeholder="192.168.1.40" .value=${this.address} @valuechange=${(e: CustomEvent<string>) => (this.address = e.detail)}></vj-text-field>`}
          ${this.kind === "chromecast" ? "" : html`<vj-text-field label="Universo" .value=${this.universe} @valuechange=${(e: CustomEvent<string>) => (this.universe = e.detail)}></vj-text-field>`}
          <vj-button @click=${() => void this.#add()}>Aggiungi</vj-button>
        </form>
      </vj-card>
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}
    </section>`;
  }
}

customElements.define("vj-network-panel", VjNetworkPanel);

declare global {
  interface HTMLElementTagNameMap {
    "vj-network-panel": VjNetworkPanel;
  }
}
