import { LitElement, html } from "lit";
import { Plus, Projector, Search } from "lucide";
import "../../design-system/components/icon/vj-icon.ts";
import { sidebarStyles } from "../stage/sidebar-styles.ts";
import { type StageSelection, projectorHash } from "../shell/routes.ts";
import { type ProjectorView, type ProjectorsState, projectorsStore } from "./projectors.store.ts";

export class VjProjectorsSidebar extends LitElement {
  static override properties = {
    selection: { attribute: false },
    query: { state: true },
    projectors: { state: true },
  };

  static override styles = sidebarStyles;

  declare selection: StageSelection | undefined;
  declare query: string;
  declare projectors: ProjectorsState;
  #unsubscribe: (() => void) | undefined;

  constructor() {
    super();
    this.selection = undefined;
    this.query = "";
    this.projectors = projectorsStore.state;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = projectorsStore.subscribe((state) => (this.projectors = state));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe?.();
  }

  #item(projector: ProjectorView) {
    const selection = this.selection;
    const current = selection?.kind === "projector" && selection.id === projector.id;
    const tab = current ? selection.tab : "screen";
    return html`<a class="item" href=${projectorHash(projector.id, tab)} aria-current=${current ? "page" : "false"}>
      <span class="tile projector" aria-hidden="true"><vj-icon .icon=${Projector}></vj-icon></span>
      <span class="text"><strong>${projector.name}</strong><small>${projector.detail}</small></span>
    </a>`;
  }

  override render() {
    const query = this.query.trim().toLowerCase();
    const projectors = this.projectors.projectors.filter((projector) => !query || `${projector.name} ${projector.detail}`.toLowerCase().includes(query));
    return html`<label class="search"
        ><vj-icon .icon=${Search}></vj-icon
        ><input
          type="search"
          placeholder="Cerca proiettore"
          aria-label="Cerca proiettore"
          maxlength="40"
          .value=${this.query}
          @input=${(event: Event) => (this.query = (event.target as HTMLInputElement).value.slice(0, 40))}
      /></label>
      <div class="lists">
        <section aria-label="Videoproiettori">
          <div class="heading">
            <h2><vj-icon .icon=${Projector}></vj-icon>Videoproiettori</h2>
            <a class="add" href="#/stage/new-projector" title="Aggiungi proiettore remoto" aria-label="Aggiungi proiettore"><vj-icon .icon=${Plus}></vj-icon></a>
          </div>
          ${projectors.length ? projectors.map((projector) => this.#item(projector)) : html`<p>${query ? "Nessun risultato." : "Caricamento…"}</p>`}
        </section>
      </div>`;
  }
}

customElements.define("vj-projectors-sidebar", VjProjectorsSidebar);

declare global {
  interface HTMLElementTagNameMap {
    "vj-projectors-sidebar": VjProjectorsSidebar;
  }
}
