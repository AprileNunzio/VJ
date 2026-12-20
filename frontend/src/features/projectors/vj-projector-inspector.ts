import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import type { ShowState } from "../animations/show/model.ts";
import { showStore } from "../animations/show/store.ts";
import { DEFAULT_CANVAS } from "../devices/display.service.ts";
import "../devices/vj-device-screen.ts";
import "../devices/vj-zone-list.ts";
import "../devices/vj-zone-mapping.ts";
import "../devices/vj-zone-show.ts";
import { removeNode } from "../nodes/nodes.service.ts";
import { PROJECTOR_TABS, type ProjectorTab, projectorHash } from "../shell/routes.ts";
import "../video/vj-video-page.ts";
import { type ProjectorView, type ProjectorsState, projectorsStore } from "./projectors.store.ts";

export class VjProjectorInspector extends LitElement {
  static override properties = {
    projectorId: { attribute: "projector-id" },
    tab: {},
    zoneId: { state: true },
    show: { state: true },
    projectors: { state: true },
    confirming: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      gap: var(--vj-space-3);
      min-height: 0;
      height: 100%;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--vj-space-2) var(--vj-space-4);
    }
    h2 {
      margin: 0;
      font: var(--md-sys-typescale-title-large);
    }
    .meta {
      margin: 0;
      font: var(--md-sys-typescale-mono);
      color: var(--md-sys-color-on-surface-variant);
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-1);
      padding: var(--vj-space-1);
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-surface-container);
    }
    nav a {
      display: inline-flex;
      align-items: center;
      min-height: var(--vj-control-height);
      padding-inline: var(--vj-space-3);
      border-radius: var(--md-sys-shape-corner-full);
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-label-large);
      text-decoration: none;
    }
    nav a .num {
      display: inline-grid;
      place-items: center;
      width: 1.125rem;
      height: 1.125rem;
      margin-inline-end: var(--vj-space-2);
      border-radius: 50%;
      background: var(--md-sys-color-surface-container-highest);
      font: var(--md-sys-typescale-label-medium);
      font-size: 0.6875rem;
    }
    nav a[aria-current="page"] .num {
      background: var(--md-sys-color-primary);
      color: var(--md-sys-color-on-primary);
    }
    nav a[aria-current="page"] {
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
    }
    nav a:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 1px;
    }
    .panes {
      display: grid;
      gap: var(--vj-space-3);
      min-height: 0;
      align-content: start;
      grid-template-columns: minmax(0, 1fr);
    }
    .remote {
      display: grid;
      align-content: start;
      gap: var(--vj-space-3);
      max-width: 40rem;
    }
    .remote p {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
    }
    .remote a {
      color: var(--md-sys-color-primary);
      font: var(--md-sys-typescale-label-large);
      word-break: break-all;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-2);
    }
    @media (min-width: 1100px) {
      .panes.split {
        grid-template-columns: minmax(17rem, 22rem) repeat(2, minmax(0, 1fr));
        align-content: stretch;
      }
      .panes.full {
        align-content: stretch;
      }
    }
  `;

  declare projectorId: string;
  declare tab: ProjectorTab;
  declare zoneId: string;
  declare show: ShowState;
  declare projectors: ProjectorsState;
  declare confirming: boolean;
  #unsubscribe: (() => void)[] = [];

  constructor() {
    super();
    this.projectorId = "local";
    this.tab = "screen";
    this.zoneId = "";
    this.show = showStore.state;
    this.projectors = projectorsStore.state;
    this.confirming = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = [
      showStore.subscribe((state) => {
        this.show = state;
        this.#ensureZone();
      }),
      projectorsStore.subscribe((state) => (this.projectors = state)),
    ];
    this.#ensureZone();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe.forEach((stop) => stop());
    this.#unsubscribe = [];
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has("projectorId")) this.confirming = false;
  }

  #ensureZone(): void {
    if (!this.show.zones.some((zone) => zone.id === this.zoneId)) this.zoneId = this.show.zones[0]?.id ?? "";
  }

  #refresh(): void {
    projectorsStore.refresh().catch((cause: unknown) => errorChannel.report(cause));
  }

  async #remove(projector: ProjectorView): Promise<void> {
    try {
      await removeNode(projector.id);
      await projectorsStore.refresh();
      globalThis.location.hash = "/stage/projectors";
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  #zones() {
    return html`<vj-zone-list .selected=${this.zoneId} @select=${(event: CustomEvent<string>) => (this.zoneId = event.detail)}></vj-zone-list>`;
  }

  #content(projector: ProjectorView | undefined) {
    const canvas = projector?.display ?? DEFAULT_CANVAS;
    switch (this.tab) {
      case "zones":
        return html`<div class="panes split">
          ${this.#zones()}
          <vj-zone-mapping
            .zoneId=${this.zoneId}
            .width=${canvas.width}
            .height=${canvas.height}
            @next=${() => (globalThis.location.hash = projectorHash(this.projectorId, "show"))}
          ></vj-zone-mapping>
        </div>`;
      case "show":
        return html`<div class="panes split">${this.#zones()}<vj-zone-show .zoneId=${this.zoneId}></vj-zone-show></div>`;
      case "video":
        return html`<div class="panes full"><vj-video-page></vj-video-page></div>`;
      default:
        return html`<div class="panes full" @displaychange=${() => this.#refresh()}>
          <vj-device-screen deviceId=${this.projectorId}></vj-device-screen>
        </div>`;
    }
  }

  #remote(projector: ProjectorView) {
    return html`<header>
        <div>
          <h2>${projector.name}</h2>
          <p class="meta">${projector.url ?? ""}</p>
        </div>
      </header>
      <div class="remote">
        <p>Questo proiettore ha il suo motore: zone, playlist e video si gestiscono dalla sua interfaccia.</p>
        ${projector.url?.startsWith("https://")
          ? html`<a href=${projector.url} target="_blank" rel="noopener noreferrer">Apri l'interfaccia del proiettore ↗</a>`
          : ""}
        <div class="actions">
          ${this.confirming
            ? html`<vj-button @click=${() => void this.#remove(projector)}>Conferma rimozione</vj-button>
                <vj-button variant="text" @click=${() => (this.confirming = false)}>Annulla</vj-button>`
            : html`<vj-button variant="text" @click=${() => (this.confirming = true)}>Rimuovi proiettore</vj-button>`}
        </div>
      </div>`;
  }

  override render() {
    const projector = projectorsStore.projector(this.projectorId);
    if (projector?.remote) return this.#remote(projector);
    return html`<header>
        <div>
          <h2>${projector?.name ?? "Questo computer"}</h2>
          <p class="meta">${projector?.detail ?? ""}</p>
        </div>
        <nav aria-label="Sezioni del proiettore">
          ${PROJECTOR_TABS.map(
            (tab) => html`<a href=${projectorHash(this.projectorId, tab.id)} aria-current=${tab.id === this.tab ? "page" : "false"}>${tab.step ? html`<span class="num">${tab.step}</span>` : ""}${tab.label}</a>`,
          )}
        </nav>
      </header>
      ${this.#content(projector)}`;
  }
}

customElements.define("vj-projector-inspector", VjProjectorInspector);

declare global {
  interface HTMLElementTagNameMap {
    "vj-projector-inspector": VjProjectorInspector;
  }
}
