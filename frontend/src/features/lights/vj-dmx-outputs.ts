import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import { type LightsState, lightsStore } from "./lights.store.ts";
import { removeDmxDevice } from "./lights.service.ts";

const PROTOCOLS: Readonly<Record<string, string>> = { artnet: "Art-Net", sacn: "sACN", enttec: "USB" };

export class VjDmxOutputs extends LitElement {
  static override properties = {
    lights: { state: true },
    confirming: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-1);
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--vj-space-2);
      padding: var(--vj-space-2) var(--vj-space-3);
      border-radius: var(--md-sys-shape-corner-medium);
      background: var(--md-sys-color-surface-container-high);
    }
    strong {
      font: var(--md-sys-typescale-label-large);
    }
    small,
    p {
      margin: 0;
      font: var(--md-sys-typescale-mono);
      color: var(--md-sys-color-on-surface-variant);
    }
    .text {
      display: grid;
    }
  `;

  declare lights: LightsState;
  declare confirming: string;
  #unsubscribe: (() => void) | undefined;

  constructor() {
    super();
    this.lights = lightsStore.state;
    this.confirming = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = lightsStore.subscribe((state) => (this.lights = state));
    lightsStore.refresh().catch((cause: unknown) => errorChannel.report(cause));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe?.();
  }

  async #remove(id: string): Promise<void> {
    try {
      await removeDmxDevice(id);
      this.confirming = "";
      await lightsStore.refresh();
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  override render() {
    if (!this.lights.outputs.length) return html`<p>Nessuna uscita. Collega un'interfaccia USB DMX o aggiungi un nodo di rete.</p>`;
    return this.lights.outputs.map((output) => {
      const used = this.lights.fixtures.filter((fixture) => fixture.output === output.id).length;
      const protocol = PROTOCOLS[output.config.protocol ?? ""] ?? output.config.protocol ?? "DMX";
      return html`<div class="row">
        <span class="text">
          <strong>${output.name}</strong>
          <small>${protocol} · ${output.config.target ?? output.config.port ?? "multicast"} · universo ${output.config.universe ?? 0} · ${used} luci</small>
        </span>
        ${this.confirming === output.id
          ? html`<span>
              <vj-button @click=${() => void this.#remove(output.id)}>Conferma</vj-button>
              <vj-button variant="text" @click=${() => (this.confirming = "")}>Annulla</vj-button>
            </span>`
          : html`<vj-button variant="text" @click=${() => (this.confirming = output.id)}>Rimuovi</vj-button>`}
      </div>`;
    });
  }
}

customElements.define("vj-dmx-outputs", VjDmxOutputs);

declare global {
  interface HTMLElementTagNameMap {
    "vj-dmx-outputs": VjDmxOutputs;
  }
}
