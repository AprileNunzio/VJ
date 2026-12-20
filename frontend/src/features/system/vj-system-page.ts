import { LitElement, css, html } from "lit";
import "../../design-system/components/page/vj-page.ts";
import "../../design-system/components/page/vj-pane.ts";
import "../lights/vj-dmx-outputs.ts";
import "../modules/vj-hardware-panel.ts";
import "../modules/vj-modules-page.ts";
import "../modules/vj-network-panel.ts";

export class VjSystemPage extends LitElement {
  static override properties = {
    online: { type: Boolean },
  };

  static override styles = css`
    :host {
      display: block;
      height: 100%;
      min-height: 0;
    }
  `;

  declare online: boolean;

  constructor() {
    super();
    this.online = false;
  }

  override render() {
    return html`<vj-page heading="Sistema" subtitle="Interfacce collegate, uscite luci, rete e moduli del motore.">
      <vj-pane heading="Collegati ora">${this.online ? html`<vj-hardware-panel></vj-hardware-panel>` : ""}</vj-pane>
      <vj-pane heading="Uscite luci (DMX)">${this.online ? html`<vj-dmx-outputs></vj-dmx-outputs>` : ""}</vj-pane>
      <vj-pane heading="Rete">${this.online ? html`<vj-network-panel></vj-network-panel>` : ""}</vj-pane>
      <vj-pane heading="Motore"><vj-modules-page ?online=${this.online}></vj-modules-page></vj-pane>
    </vj-page>`;
  }
}

customElements.define("vj-system-page", VjSystemPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-system-page": VjSystemPage;
  }
}
