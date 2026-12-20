import { LitElement, css, html } from "lit";
import "../../../design-system/components/page/vj-page.ts";
import "../../../design-system/components/page/vj-pane.ts";
import "../../../design-system/components/button/vj-button.ts";
import { formStyles } from "../../../design-system/components/form/form-styles.ts";
import "../../../design-system/components/switch/vj-switch.ts";
import "../../library/vj-library-importer.ts";
import "../../library/vj-media-gallery.ts";
import type { VjMediaGallery } from "../../library/vj-media-gallery.ts";
import { ANIMATIONS, findAnimation } from "../catalog.ts";
import "../components/vj-zone-stage.ts";
import type { VjZoneStage } from "../components/vj-zone-stage.ts";
import type { PlayerConfig } from "../engine/zone-player.ts";
import { CATEGORY_LABELS, type AnimationCategory } from "../engine/types.ts";
import { addEntry } from "../show/actions.ts";
import type { ShowState } from "../show/model.ts";
import { showStore } from "../show/store.ts";

type Filter = AnimationCategory | "all";
type Tab = "animations" | "media" | "add";

const TABS: ReadonlyArray<readonly [Tab, string]> = [
  ["animations", "Animazioni"],
  ["media", "Immagini e video"],
  ["add", "Aggiungi contenuti"],
];

const FILTERS: ReadonlyArray<readonly [Filter, string]> = [
  ["all", "Tutte"],
  ["christmas", CATEGORY_LABELS.christmas],
  ["newYear", CATEGORY_LABELS.newYear],
  ["modern", CATEGORY_LABELS.modern],
];

export class VjGalleryPage extends LitElement {
  static override properties = {
    tab: { state: true },
    filter: { state: true },
    selected: { state: true },
    audio: { state: true },
    show: { state: true },
    zoneId: { state: true },
  };

  static override styles = [
    formStyles,
    css`
      :host {
        height: 100%;
        min-height: 0;
      }
      :host {
        display: grid;
        gap: var(--vj-space-5);
      }
      h1 {
        margin: 0;
        font: var(--md-sys-typescale-headline-large);
      }
      .lead {
        margin: var(--vj-space-1) 0 0;
        color: var(--md-sys-color-on-surface-variant);
      }
      .preview {
        display: grid;
        gap: var(--vj-space-3);
      }
      .preview vj-zone-stage {
        max-height: 55dvh;
        margin-inline: auto;
        width: 100%;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--vj-space-3);
      }
      .actions select {
        flex: 1 1 11.25rem;
      }
      .grid {
        display: grid;
        gap: var(--vj-space-3);
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 13.75rem), 1fr));
      }
      .tile {
        all: unset;
        box-sizing: border-box;
        display: grid;
        gap: var(--vj-space-2);
        padding: var(--vj-space-4);
        border-radius: var(--md-sys-shape-corner-extra-large);
        background: var(--md-sys-color-surface-container);
        cursor: pointer;
        transition: border-radius var(--md-sys-motion-spring-default-spatial-duration) var(--md-sys-motion-spring-default-spatial);
      }
      .tile:hover,
      .tile[aria-pressed="true"] {
        border-radius: var(--md-sys-shape-corner-large);
        background: var(--md-sys-color-secondary-container);
      }
      .tile:focus-visible {
        outline: 3px solid var(--md-sys-color-primary);
        outline-offset: 2px;
      }
      .swatch {
        height: 3.5rem;
        border-radius: var(--md-sys-shape-corner-large);
      }
      .tile strong {
        font: var(--md-sys-typescale-title-medium);
      }
      .tile span {
        font: var(--md-sys-typescale-body-medium);
        color: var(--md-sys-color-on-surface-variant);
      }
      .tag {
        font: var(--md-sys-typescale-label-medium);
      }
    `,
  ];

  declare tab: Tab;
  declare filter: Filter;
  declare selected: string;
  declare audio: boolean;
  declare show: ShowState;
  declare zoneId: string;
  #unsubscribe: (() => void) | undefined;
  #config: PlayerConfig = { entries: [], loop: "entry", audio: false };

  constructor() {
    super();
    this.tab = "animations";
    this.filter = "all";
    this.selected = ANIMATIONS[0]?.id ?? "";
    this.audio = false;
    this.show = showStore.state;
    this.zoneId = showStore.state.zones[0]?.id ?? "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = showStore.subscribe((state) => {
      this.show = state;
      if (!state.zones.some((zone) => zone.id === this.zoneId)) this.zoneId = state.zones[0]?.id ?? "";
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe?.();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has("selected") || changed.has("audio")) {
      this.#config = { entries: [{ animation: this.selected, seconds: 3600 }], loop: "entry", audio: this.audio };
    }
  }

  #fullscreen(): void {
    const stage = this.renderRoot.querySelector<VjZoneStage>("vj-zone-stage");
    if (stage) void stage.requestFullscreen();
  }

  #animations() {
    const current = findAnimation(this.selected);
    const visible = ANIMATIONS.filter((animation) => this.filter === "all" || animation.category === this.filter);
    return html`<vj-pane heading="Anteprima"><section class="preview" aria-label="Anteprima">
        <vj-zone-stage .config=${this.#config}></vj-zone-stage>
        <div>
          <strong>${current?.name ?? ""}</strong>
          <div class="lead">${current?.description ?? ""}</div>
        </div>
        <div class="actions">
          <vj-switch label="Audio anteprima" .checked=${this.audio} @change=${(event: CustomEvent<boolean>) => (this.audio = event.detail)}></vj-switch>
          <vj-button variant="outlined" @click=${this.#fullscreen}>Schermo intero</vj-button>
          <select aria-label="Zona di destinazione" .value=${this.zoneId} @change=${(event: Event) => (this.zoneId = (event.target as HTMLSelectElement).value)}>
            ${this.show.zones.map((zone) => html`<option value=${zone.id}>${zone.name}</option>`)}
          </select>
          <vj-button ?disabled=${!this.zoneId} @click=${() => showStore.update((state) => addEntry(state, this.zoneId, this.selected))}>Aggiungi alla playlist</vj-button>
        </div>
      </section></vj-pane>
      <vj-pane heading="Animazioni" wide>
      <div class="segmented" role="group" aria-label="Categoria">
        ${FILTERS.map(([value, label]) => html`<button type="button" aria-pressed=${this.filter === value ? "true" : "false"} @click=${() => (this.filter = value)}>${label}</button>`)}
      </div>
      <div class="grid">
        ${visible.map(
          (animation) => html`<button class="tile" type="button" aria-pressed=${animation.id === this.selected ? "true" : "false"} @click=${() => (this.selected = animation.id)}>
            <div class="swatch" style="background:radial-gradient(circle at 30% 30%, ${animation.accent}, #0a0a14 75%)"></div>
            <strong>${animation.name}</strong>
            <span class="tag">${CATEGORY_LABELS[animation.category]}</span>
            <span>${animation.description}</span>
          </button>`,
        )}
      </div></vj-pane>`;
  }

  #refreshMedia(): void {
    void this.renderRoot.querySelector<VjMediaGallery>("vj-media-gallery")?.refresh();
  }

  #panel() {
    if (this.tab === "media") return html`<vj-pane heading="Immagini e video" wide><vj-media-gallery></vj-media-gallery></vj-pane>`;
    if (this.tab === "add") return html`<vj-pane heading="Aggiungi contenuti" wide><vj-library-importer @imported=${() => this.#refreshMedia()}></vj-library-importer></vj-pane>`;
    return this.#animations();
  }

  override render() {
    return html`<vj-page heading="Galleria" subtitle="Tutto ciò che puoi mettere in una playlist: animazioni, immagini e video.">
      <div slot="tools" class="segmented" role="tablist" aria-label="Contenuti">
        ${TABS.map(([value, label]) => html`<button type="button" role="tab" aria-pressed=${this.tab === value ? "true" : "false"} @click=${() => (this.tab = value)}>${label}</button>`)}
      </div>
      ${this.#panel()}</vj-page>`;
  }
}

customElements.define("vj-gallery-page", VjGalleryPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-gallery-page": VjGalleryPage;
  }
}
