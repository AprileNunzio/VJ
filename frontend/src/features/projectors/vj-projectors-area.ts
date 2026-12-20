import { LitElement, css, html } from "lit";
import { ArrowLeft, Projector } from "lucide";
import "../../design-system/components/icon/vj-icon.ts";
import "../nodes/vj-nodes-page.ts";
import type { StageSelection } from "../shell/routes.ts";
import { areaStyles } from "../stage/area-styles.ts";
import "./vj-projector-inspector.ts";
import "./vj-projectors-sidebar.ts";

export class VjProjectorsArea extends LitElement {
  static override properties = {
    selection: { attribute: false },
  };

  static override styles = [
    areaStyles,
    css`
      :host {
        grid-template-rows: auto minmax(0, 1fr);
      }
    `,
  ];

  declare selection: StageSelection | undefined;

  constructor() {
    super();
    this.selection = undefined;
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has("selection")) this.toggleAttribute("detail", this.selection !== undefined && this.selection.kind !== "projectors");
  }

  #inspector() {
    const selection = this.selection;
    switch (selection?.kind) {
      case "projector":
        return html`<vj-projector-inspector projector-id=${selection.id} tab=${selection.tab}></vj-projector-inspector>`;
      case "new-projector":
        return html`<div class="new">
          <h2>Aggiungi proiettore</h2>
          <p>I proiettori e i monitor collegati a questo computer compaiono da soli in «Questo computer». Qui aggiungi un altro PC con VJ in rete.</p>
          <vj-nodes-page></vj-nodes-page>
        </div>`;
      default:
        return html`<div class="welcome">
          <h2>Scegli un videoproiettore</h2>
          <p>Clicca un nome a sinistra per scegliere lo schermo, creare le zone e comporre la playlist.</p>
        </div>`;
    }
  }

  override render() {
    return html`<header>
        <a href="#/stage"><vj-icon .icon=${ArrowLeft}></vj-icon>Palco</a>
        <h1><vj-icon .icon=${Projector}></vj-icon>Videoproiettori</h1>
      </header>
      <aside aria-label="Videoproiettori"><vj-projectors-sidebar .selection=${this.selection}></vj-projectors-sidebar></aside>
      <section class="inspector" aria-label="Modifica">
        <a class="back" href="#/stage/projectors">← Elenco</a>
        ${this.#inspector()}
      </section>`;
  }
}

customElements.define("vj-projectors-area", VjProjectorsArea);

declare global {
  interface HTMLElementTagNameMap {
    "vj-projectors-area": VjProjectorsArea;
  }
}
