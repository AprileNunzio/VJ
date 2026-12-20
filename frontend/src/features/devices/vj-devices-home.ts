import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/page/vj-page.ts";
import "../../design-system/components/page/vj-pane.ts";
import "../modules/vj-hardware-panel.ts";
import "../modules/vj-modules-page.ts";
import "../modules/vj-network-panel.ts";
import "../nodes/vj-nodes-page.ts";
import { type RemoteNodeView, listNodes } from "../nodes/nodes.service.ts";

export class VjDevicesHome extends LitElement {
  static override properties = {
    online: { type: Boolean },
    nodes: { state: true },
  };

  static override styles = css`
    :host {
      display: block;
      height: 100%;
      min-height: 0;
    }
    .list {
      display: grid;
      gap: var(--vj-space-3);
    }
    p {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
    }
  `;

  declare online: boolean;
  declare nodes: readonly RemoteNodeView[];

  constructor() {
    super();
    this.online = false;
    this.nodes = [];
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.online) void this.#load();
  }

  async #load(): Promise<void> {
    try {
      this.nodes = await listNodes();
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  #open(id: string): void {
    globalThis.location.hash = `/device/${id}/screen`;
  }

  override render() {
    return html`<vj-page heading="Dispositivi" subtitle="Scegli dove mostrare l'effetto, poi segui i passaggi: schermo, zone, scaletta.">
      <vj-pane heading="Scegli il dispositivo">
        <div class="list">
          <vj-card>
            <h3 slot="headline">Questo computer</h3>
            <p slot="supporting">Proiettori e monitor collegati a questo motore</p>
            <vj-button slot="actions" @click=${() => this.#open("local")}>Configura</vj-button>
          </vj-card>
          ${this.nodes.map(
            (node) => html`<vj-card>
              <h3 slot="headline">${node.name}</h3>
              <p slot="supporting">Proiettore remoto · ${node.url}</p>
              <vj-button slot="actions" variant="tonal" @click=${() => this.#open(node.id)}>Apri</vj-button>
            </vj-card>`,
          )}
        </div>
        <vj-modules-page ?online=${this.online}></vj-modules-page>
      </vj-pane>
      <vj-pane heading="Collegati ora">${this.online ? html`<vj-hardware-panel></vj-hardware-panel>` : ""}</vj-pane>
      <vj-pane heading="Rete e proiettori remoti">
        ${this.online ? html`<vj-network-panel></vj-network-panel><vj-nodes-page></vj-nodes-page>` : ""}
      </vj-pane>
    </vj-page>`;
  }
}

customElements.define("vj-devices-home", VjDevicesHome);

declare global {
  interface HTMLElementTagNameMap {
    "vj-devices-home": VjDevicesHome;
  }
}
