import { LitElement, css, html } from "lit";
import "../../design-system/components/page/vj-page.ts";
import "../../design-system/components/page/vj-pane.ts";
import "../../design-system/components/button-group/vj-button-group.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import "../../design-system/components/slider/vj-slider.ts";
import "../../design-system/components/text-field/vj-text-field.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import {
  type DmxDevice,
  type DmxProtocol,
  listDmxDevices,
  removeDmxDevice,
  saveDmxDevice,
  sendFrame,
} from "./lights.service.ts";

const CHANNELS = 16;
const SEND_DELAY_MS = 40;

const slug = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);

export class VjLightsPage extends LitElement {
  static override properties = {
    devices: { state: true },
    active: { state: true },
    levels: { state: true },
    name: { state: true },
    protocol: { state: true },
    target: { state: true },
    universe: { state: true },
    status: { state: true },
  };

  static override styles = css`
    :host {
      height: 100%;
      min-height: 0;
    }
    :host,
    form,
    .grid {
      display: grid;
      gap: var(--vj-space-4);
    }
    .grid {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 21.25rem), 1fr));
    }
    h1 {
      margin: 0;
      font: var(--md-sys-typescale-headline-large);
    }
    p {
      margin: var(--vj-space-1) 0 0;
      color: var(--md-sys-color-on-surface-variant);
    }
    .faders {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-3);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-3);
    }
  `;

  declare devices: readonly DmxDevice[];
  declare active: string;
  declare levels: readonly number[];
  declare name: string;
  declare protocol: DmxProtocol;
  declare target: string;
  declare universe: string;
  declare status: string;
  #timer: number | undefined;

  constructor() {
    super();
    this.devices = [];
    this.active = "";
    this.levels = Array.from({ length: CHANNELS }, () => 0);
    this.name = "";
    this.protocol = "artnet";
    this.target = "";
    this.universe = "0";
    this.status = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#refresh();
  }

  override disconnectedCallback(): void {
    window.clearTimeout(this.#timer);
    super.disconnectedCallback();
  }

  async #guard(task: () => Promise<void>): Promise<void> {
    try {
      await task();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  async #refresh(): Promise<void> {
    await this.#guard(async () => {
      this.devices = await listDmxDevices();
      if (!this.devices.some((device) => device.id === this.active)) this.active = this.devices[0]?.id ?? "";
    });
  }

  #save(): Promise<void> {
    const id = slug(this.name);
    return this.#guard(async () => {
      await saveDmxDevice({ id, name: this.name.trim(), protocol: this.protocol, target: this.target.trim(), universe: Number(this.universe) || 0 });
      this.name = this.target = "";
      this.status = "Uscita luci salvata.";
      await this.#refresh();
      this.active = id;
    });
  }

  #remove(device: DmxDevice): Promise<void> {
    return this.#guard(async () => {
      await removeDmxDevice(device.id);
      await this.#refresh();
    });
  }

  #fader(index: number, value: number): void {
    this.levels = this.levels.map((level, position) => (position === index ? value : level));
    window.clearTimeout(this.#timer);
    this.#timer = window.setTimeout(() => {
      if (this.active) void this.#guard(() => sendFrame(this.active, this.levels));
    }, SEND_DELAY_MS);
  }

  #blackout(): void {
    this.levels = this.levels.map(() => 0);
    if (this.active) void this.#guard(() => sendFrame(this.active, this.levels));
  }

  #form() {
    return html`<vj-card>
      <div slot="headline">Nuova uscita luci</div>
      <form @submit=${(event: Event) => event.preventDefault()}>
        <vj-text-field label="Nome" maxlength="40" .value=${this.name} @valuechange=${(e: CustomEvent<string>) => (this.name = e.detail)}></vj-text-field>
        <vj-button-group
          label="Protocollo"
          .value=${this.protocol}
          .options=${[{ value: "artnet", label: "Art-Net" }, { value: "sacn", label: "sACN" }, { value: "enttec", label: "USB" }]}
          @valuechange=${(e: CustomEvent<string>) => (this.protocol = e.detail as DmxProtocol)}
        ></vj-button-group>
        ${this.protocol === "sacn"
          ? ""
          : html`<vj-text-field
              label=${this.protocol === "artnet" ? "Indirizzo IP del nodo" : "Porta seriale"}
              placeholder=${this.protocol === "artnet" ? "192.168.1.50" : "/dev/ttyUSB0 oppure COM3"}
              .value=${this.target}
              @valuechange=${(e: CustomEvent<string>) => (this.target = e.detail)}
            ></vj-text-field>`}
        <vj-text-field label="Universo" maxlength="5" .value=${this.universe} @valuechange=${(e: CustomEvent<string>) => (this.universe = e.detail)}></vj-text-field>
        <vj-button ?disabled=${!slug(this.name)} @click=${() => void this.#save()}>Salva</vj-button>
      </form>
    </vj-card>`;
  }

  #devices() {
    return this.devices.length
      ? html`<div class="grid">${this.devices.map(
          (device) => html`<vj-card>
            <div slot="headline">${device.name}</div>
            <p>${device.config.protocol} · universo ${device.config.universe ?? 0} · ${device.config.target ?? device.config.port ?? "multicast"}</p>
            <div class="actions">
              <vj-button variant=${device.id === this.active ? "filled" : "tonal"} @click=${() => (this.active = device.id)}>${device.id === this.active ? "In uso" : "Usa per il test"}</vj-button>
              <vj-button variant="text" @click=${() => void this.#remove(device)}>Rimuovi</vj-button>
            </div>
          </vj-card>`,
        )}</div>`
      : html`<vj-empty-state headline="Nessuna uscita luci" supporting="Aggiungi un nodo Art-Net, sACN o un'interfaccia USB per inviare DMX."></vj-empty-state>`;
  }

  override render() {
    return html`<vj-page heading="Luci" subtitle=${`Uscite DMX indipendenti e banco di prova con i primi ${CHANNELS} canali.`}>
      <vj-pane heading="Uscite DMX"><div class="grid">${this.#form()}${this.#devices()}</div>${this.status ? html`<p role="status">${this.status}</p>` : ""}</vj-pane>
      <vj-pane heading="Banco di prova" wide>${this.active
        ? html`<vj-card>
            <div slot="headline">Canali di prova (${this.active})</div>
            <div class="faders">
              ${this.levels.map(
                (level, index) => html`<vj-slider vertical label=${`C${index + 1}`} .value=${level} @valuechange=${(e: CustomEvent<number>) => this.#fader(index, e.detail)}></vj-slider>`,
              )}
            </div>
            <div class="actions"><vj-button variant="tonal" @click=${() => this.#blackout()}>Blackout</vj-button></div>
          </vj-card>`
        : html`<p>Scegli un'uscita per provare i canali.</p>`}</vj-pane>
    </vj-page>`;
  }
}

customElements.define("vj-lights-page", VjLightsPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-lights-page": VjLightsPage;
  }
}
