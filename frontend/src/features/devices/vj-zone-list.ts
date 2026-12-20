import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import "../../design-system/components/page/vj-pane.ts";
import { addZone, removeZone, renameZone } from "../animations/show/actions.ts";
import { LIMITS, type ShowState } from "../animations/show/model.ts";
import { showStore } from "../animations/show/store.ts";

export class VjZoneList extends LitElement {
  static override properties = {
    selected: {},
    show: { state: true },
  };

  static override styles = css`
    :host {
      display: contents;
    }
    ul {
      display: grid;
      gap: var(--vj-space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: var(--vj-space-2);
      padding: var(--vj-space-1) var(--vj-space-2);
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container-high);
    }
    li[aria-current="true"] {
      background: var(--md-sys-color-primary-container);
      color: var(--md-sys-color-on-primary-container);
    }
    input {
      flex: 1 1 auto;
      min-width: 0;
      min-height: var(--vj-touch-target);
      padding-inline: var(--vj-space-3);
      border: 0;
      border-radius: var(--md-sys-shape-corner-medium);
      background: transparent;
      color: inherit;
      font: var(--md-sys-typescale-title-medium);
    }
    input:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
    }
    .kind {
      font: var(--md-sys-typescale-label-medium);
      color: var(--md-sys-color-on-surface-variant);
      white-space: nowrap;
    }
  `;

  declare selected: string;
  declare show: ShowState;
  #unsubscribe: (() => void) | undefined;

  constructor() {
    super();
    this.selected = "";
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

  #select(id: string): void {
    this.dispatchEvent(new CustomEvent<string>("select", { detail: id }));
  }

  #add(): void {
    showStore.update(addZone);
    const last = showStore.state.zones.at(-1);
    if (last) this.#select(last.id);
  }

  #remove(id: string): void {
    showStore.update((state) => removeZone(state, id));
    this.#select(showStore.state.zones[0]?.id ?? "");
  }

  #label(kind: string | undefined): string {
    if (kind === "corners") return "4 angoli";
    if (kind === "mesh") return "griglia";
    return "intero";
  }

  override render() {
    return html`<vj-pane heading="Zone">
      <vj-button slot="tools" variant="tonal" ?disabled=${this.show.zones.length >= LIMITS.zones} @click=${() => this.#add()}>Nuova zona</vj-button>
      ${this.show.zones.length
        ? html`<ul>
            ${this.show.zones.map(
              (zone) => html`<li aria-current=${zone.id === this.selected ? "true" : "false"}>
                <input
                  type="text"
                  maxlength=${LIMITS.nameLength}
                  .value=${zone.name}
                  aria-label="Nome zona"
                  @focus=${() => this.#select(zone.id)}
                  @change=${(event: Event) => showStore.update((s) => renameZone(s, zone.id, (event.target as HTMLInputElement).value))}
                />
                <span class="kind">${this.#label(zone.mapping?.kind)}</span>
                <vj-button variant="text" label="Elimina zona" @click=${() => this.#remove(zone.id)}>✕</vj-button>
              </li>`,
            )}
          </ul>`
        : html`<vj-empty-state headline="Nessuna zona" supporting="Crea la prima zona per mapparla e darle una scaletta."></vj-empty-state>`}
    </vj-pane>`;
  }
}

customElements.define("vj-zone-list", VjZoneList);

declare global {
  interface HTMLElementTagNameMap {
    "vj-zone-list": VjZoneList;
  }
}
