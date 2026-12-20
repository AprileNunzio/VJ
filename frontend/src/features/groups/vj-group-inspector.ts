import { LitElement, css, html } from "lit";
import { Crosshair, Palette, Pencil, Power, Trash } from "lucide";
import type { IconNode } from "lucide";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/icon/vj-icon.ts";
import type { Fixture } from "../lights/fixtures.service.ts";
import { hasColor, switchOff } from "../lights/light-actions.ts";
import { findProfile } from "../lights/fixture-profiles.ts";
import { lightsStore } from "../lights/lights.store.ts";
import { hasPosition } from "../lights/position.ts";
import { dmxUniverse } from "../lights/universe.ts";
import "../lights/vj-color-control.ts";
import "../lights/vj-position-control.ts";
import { lightHash } from "../shell/routes.ts";
import { groupsStore } from "./groups.store.ts";

export class VjGroupInspector extends LitElement {
  static override properties = {
    groupId: { attribute: "group-id" },
    revision: { state: true },
    confirming: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      align-content: start;
      gap: var(--vj-space-3);
      min-height: 0;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--vj-space-2);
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
    .actions {
      --vj-icon-size: 0.9375rem;
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-2);
    }
    .layout {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
      align-items: start;
    }
    section {
      display: grid;
      align-content: start;
      gap: var(--vj-space-2);
      padding: var(--vj-space-3);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container);
      box-shadow: var(--vj-elevation-1);
    }
    h3 {
      --vj-icon-size: 0.875rem;
      display: flex;
      align-items: center;
      gap: var(--vj-space-2);
      margin: 0;
      font: var(--md-sys-typescale-label-medium);
      color: var(--md-sys-color-on-surface-variant);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .members {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-1);
    }
    .members a {
      padding: var(--vj-space-1) var(--vj-space-3);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-full);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-label-medium);
      text-decoration: none;
    }
    .members a:hover {
      background: var(--md-sys-color-surface-container-high);
    }
    p {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
    }
  `;

  declare groupId: string;
  declare revision: number;
  declare confirming: boolean;
  #unsubscribe: (() => void)[] = [];

  constructor() {
    super();
    this.groupId = "";
    this.revision = 0;
    this.confirming = false;
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has("groupId")) this.confirming = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = [
      groupsStore.subscribe(() => (this.revision += 1)),
      lightsStore.subscribe(() => (this.revision += 1)),
      dmxUniverse.subscribe(() => (this.revision += 1)),
    ];
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe.forEach((stop) => stop());
    this.#unsubscribe = [];
  }

  get #members(): Fixture[] {
    const group = groupsStore.group(this.groupId);
    const ids = new Set(group?.members ?? []);
    return lightsStore.state.fixtures.filter((fixture) => ids.has(fixture.id));
  }

  async #remove(): Promise<void> {
    try {
      await groupsStore.remove(this.groupId);
      globalThis.location.hash = "/stage/lights";
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  #title(icon: IconNode, label: string) {
    return html`<h3><vj-icon .icon=${icon}></vj-icon>${label}</h3>`;
  }

  override render() {
    const group = groupsStore.group(this.groupId);
    if (!group) return html`<p>Gruppo non trovato.</p>`;
    const members = this.#members;
    const colored = members.filter(hasColor);
    const moving = members.filter((fixture) => hasPosition(findProfile(fixture.profile)));
    return html`<header>
        <div>
          <h2>${group.name}</h2>
          <p class="meta">${members.length} ${members.length === 1 ? "luce" : "luci"}</p>
        </div>
        <div class="actions">
          <vj-button variant="tonal" @click=${() => members.forEach(switchOff)}><vj-icon .icon=${Power}></vj-icon>Spegni</vj-button>
          <vj-button variant="outlined" @click=${() => (globalThis.location.hash = `/stage/group/${group.id}/edit`)}><vj-icon .icon=${Pencil}></vj-icon>Modifica</vj-button>
          ${this.confirming
            ? html`<vj-button @click=${() => void this.#remove()}>Conferma rimozione</vj-button>
                <vj-button variant="text" @click=${() => (this.confirming = false)}>Annulla</vj-button>`
            : html`<vj-button variant="text" label="Rimuovi gruppo" @click=${() => (this.confirming = true)}><vj-icon .icon=${Trash}></vj-icon></vj-button>`}
        </div>
      </header>
      <section>
        <h3>Luci del gruppo</h3>
        ${members.length
          ? html`<div class="members">${members.map((fixture) => html`<a href=${lightHash(fixture.id)}>${fixture.name}</a>`)}</div>`
          : html`<p>Nessuna luce nel gruppo. Usa Modifica per aggiungerne.</p>`}
      </section>
      <div class="layout">
        ${colored.length
          ? html`<section>${this.#title(Palette, "Colore del gruppo")}<vj-color-control .fixtures=${colored} .revision=${this.revision}></vj-color-control></section>`
          : ""}
        ${moving.length
          ? html`<section>
              ${this.#title(Crosshair, "Posizione del gruppo")}<vj-position-control .fixtures=${moving} .revision=${this.revision}></vj-position-control>
            </section>`
          : ""}
      </div>`;
  }
}

customElements.define("vj-group-inspector", VjGroupInspector);

declare global {
  interface HTMLElementTagNameMap {
    "vj-group-inspector": VjGroupInspector;
  }
}
