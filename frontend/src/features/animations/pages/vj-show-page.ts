import { LitElement, css, html } from "lit";
import "../../../design-system/components/button/vj-button.ts";
import "../../../design-system/components/empty-state/vj-empty-state.ts";
import { addZone } from "../show/actions.ts";
import { LIMITS, type ShowState } from "../show/model.ts";
import { showStore } from "../show/store.ts";
import "./vj-zone-card.ts";

export class VjShowPage extends LitElement {
  static override properties = {
    show: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-5);
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      justify-content: space-between;
      gap: var(--vj-space-4);
    }
    h1 {
      margin: 0;
      font: var(--md-sys-typescale-headline-large);
    }
    p {
      margin: var(--vj-space-1) 0 0;
      color: var(--md-sys-color-on-surface-variant);
    }
    .grid {
      display: grid;
      gap: var(--vj-space-4);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 26.25rem), 1fr));
    }
  `;

  declare show: ShowState;
  #unsubscribe: (() => void) | undefined;

  constructor() {
    super();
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
    return html`<header>
        <div>
          <h1>Scaletta</h1>
          <p>Ogni zona del mapper ha la sua scaletta, il suo loop e il suo audio, in modo indipendente.</p>
        </div>
        <vj-button ?disabled=${this.show.zones.length >= LIMITS.zones} @click=${() => showStore.update(addZone)}>Nuova zona</vj-button>
      </header>
      ${this.show.zones.length
        ? html`<div class="grid">${this.show.zones.map((zone) => html`<vj-zone-card .zone=${zone}></vj-zone-card>`)}</div>`
        : html`<vj-empty-state headline="Nessuna zona" supporting="Crea una zona per assegnarle una scaletta di animazioni."></vj-empty-state>`}`;
  }
}

customElements.define("vj-show-page", VjShowPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-show-page": VjShowPage;
  }
}
