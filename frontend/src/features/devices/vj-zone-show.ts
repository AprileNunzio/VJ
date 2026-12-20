import { LitElement, css, html } from "lit";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import "../../design-system/components/page/vj-pane.ts";
import "../animations/pages/vj-zone-card.ts";
import type { ShowState } from "../animations/show/model.ts";
import { showStore } from "../animations/show/store.ts";

export class VjZoneShow extends LitElement {
  static override properties = {
    zoneId: {},
    show: { state: true },
  };

  static override styles = css`
    :host {
      display: contents;
    }
    vj-zone-card {
      display: block;
    }
  `;

  declare zoneId: string;
  declare show: ShowState;
  #unsubscribe: (() => void) | undefined;

  constructor() {
    super();
    this.zoneId = "";
    this.show = showStore.state;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = showStore.subscribe((state) => (this.show = state));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe?.();
  }

  override render() {
    const zone = this.show.zones.find((candidate) => candidate.id === this.zoneId);
    if (!zone) {
      return html`<vj-pane heading="Scaletta"><vj-empty-state headline="Scegli una zona" supporting="Seleziona una zona per comporre la sua scaletta."></vj-empty-state></vj-pane>`;
    }
    return html`<vj-pane heading=${`Scaletta di ${zone.name}`} wide>
      <vj-zone-card .zone=${zone}></vj-zone-card>
    </vj-pane>`;
  }
}

customElements.define("vj-zone-show", VjZoneShow);

declare global {
  interface HTMLElementTagNameMap {
    "vj-zone-show": VjZoneShow;
  }
}
