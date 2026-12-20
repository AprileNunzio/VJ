import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import "../../design-system/components/page/vj-page.ts";
import "../../design-system/components/stepper/vj-stepper.ts";
import type { ShowState } from "../animations/show/model.ts";
import { showStore } from "../animations/show/store.ts";
import { DEVICE_STEPS, type DeviceStep } from "../shell/routes.ts";
import { type RemoteNodeView, listNodes } from "../nodes/nodes.service.ts";
import { DEFAULT_CANVAS, type DisplayInfo, listDisplays, loadSelectedDisplay } from "./display.service.ts";
import "./vj-device-screen.ts";
import "./vj-zone-list.ts";
import "./vj-zone-mapping.ts";
import "./vj-zone-show.ts";

const LOCAL = "local";

export class VjDevicePage extends LitElement {
  static override properties = {
    deviceId: {},
    step: {},
    zoneId: { state: true },
    canvas: { state: true },
    node: { state: true },
    show: { state: true },
  };

  static override styles = css`
    :host {
      display: block;
      height: 100%;
      min-height: 0;
    }
    a.back {
      color: var(--md-sys-color-primary);
      font: var(--md-sys-typescale-label-large);
    }
  `;

  declare deviceId: string;
  declare step: DeviceStep;
  declare zoneId: string;
  declare canvas: { readonly width: number; readonly height: number };
  declare node: RemoteNodeView | undefined;
  declare show: ShowState;
  #unsubscribe: (() => void) | undefined;

  constructor() {
    super();
    this.deviceId = LOCAL;
    this.step = "screen";
    this.zoneId = "";
    this.canvas = DEFAULT_CANVAS;
    this.node = undefined;
    this.show = showStore.state;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = showStore.subscribe((state) => {
      this.show = state;
      this.#ensureZone();
    });
    this.#ensureZone();
    void this.#load();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe?.();
  }

  #ensureZone(): void {
    const zones = this.show.zones;
    if (!zones.some((zone) => zone.id === this.zoneId)) this.zoneId = zones[0]?.id ?? "";
  }

  async #load(): Promise<void> {
    try {
      if (this.deviceId !== LOCAL) {
        this.node = (await listNodes()).find((candidate) => candidate.id === this.deviceId);
        return;
      }
      const [displays, selected] = await Promise.all([listDisplays(), loadSelectedDisplay(this.deviceId)]);
      const chosen: DisplayInfo | undefined = displays.find((display) => display.id === selected) ?? displays[0];
      if (chosen) this.canvas = { width: chosen.width, height: chosen.height };
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  #step() {
    switch (this.step) {
      case "zones":
        return html`<vj-zone-list .selected=${this.zoneId} @select=${(e: CustomEvent<string>) => (this.zoneId = e.detail)}></vj-zone-list>
          <vj-zone-mapping
            .zoneId=${this.zoneId}
            .width=${this.canvas.width}
            .height=${this.canvas.height}
            @next=${() => (globalThis.location.hash = `/device/${this.deviceId}/show`)}
          ></vj-zone-mapping>`;
      case "show":
        return html`<vj-zone-list .selected=${this.zoneId} @select=${(e: CustomEvent<string>) => (this.zoneId = e.detail)}></vj-zone-list>
          <vj-zone-show .zoneId=${this.zoneId}></vj-zone-show>`;
      default:
        return html`<vj-device-screen deviceId=${this.deviceId}></vj-device-screen>`;
    }
  }

  #remote() {
    const url = this.node?.url;
    return html`<vj-page heading=${this.node?.name ?? "Proiettore remoto"} subtitle="Ogni proiettore remoto si gestisce dalla sua interfaccia.">
      <a slot="tools" class="back" href="#/devices">← Dispositivi</a>
      <vj-empty-state
        headline=${url ? "Apri l'interfaccia di questo proiettore" : "Proiettore non trovato"}
        supporting=${url ?? "Torna ai dispositivi e controlla l'elenco."}
      ></vj-empty-state>
    </vj-page>`;
  }

  override render() {
    if (this.deviceId !== LOCAL) return this.#remote();
    return html`<vj-page heading="Questo computer" subtitle="Schermo, zone e scaletta in tre passaggi.">
      <a slot="tools" class="back" href="#/devices">← Dispositivi</a>
      <vj-stepper slot="tools" .steps=${DEVICE_STEPS} current=${this.step} base=${`#/device/${this.deviceId}`}></vj-stepper>
      ${this.#step()}
    </vj-page>`;
  }
}

customElements.define("vj-device-page", VjDevicePage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-device-page": VjDevicePage;
  }
}
