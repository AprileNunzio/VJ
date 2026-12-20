import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import type { ModuleDescriptor } from "../../core/ipc/contracts.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import "./vj-hardware-panel.ts";
import "./vj-network-panel.ts";
import { KIND_LABELS, STATE_LABELS } from "./module-labels.ts";
import { listModules, startModule, stopModule, watchModules } from "./modules.service.ts";

export class VjModulesPage extends LitElement {
  static override properties = {
    online: { type: Boolean },
    modules: { state: true },
    pending: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-5);
    }
    header h1 {
      margin: 0;
      font: var(--md-sys-typescale-headline-large);
    }
    header p {
      margin: var(--vj-space-1) 0 0;
      color: var(--md-sys-color-on-surface-variant);
    }
    .grid {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
    }
    details {
      display: grid;
      gap: var(--vj-space-3);
    }
    summary {
      cursor: pointer;
      font: var(--md-sys-typescale-title-medium);
    }
    .chip {
      display: inline-flex;
      margin-top: var(--vj-space-3);
      padding: var(--vj-space-1) var(--vj-space-3);
      border-radius: var(--md-sys-shape-corner-small);
      font: var(--md-sys-typescale-label-medium);
      background: var(--md-sys-color-surface-container-highest);
    }
    .chip[data-state="running"] {
      background: var(--md-sys-color-tertiary-container);
      color: var(--md-sys-color-on-tertiary-container);
    }
    .chip[data-state="faulted"] {
      background: var(--md-sys-color-error-container);
      color: var(--md-sys-color-on-error-container);
    }
  `;

  declare online: boolean;
  declare modules: readonly ModuleDescriptor[];
  declare pending: ReadonlySet<string>;
  #unwatch: (() => void) | undefined;

  constructor() {
    super();
    this.online = false;
    this.modules = [];
    this.pending = new Set();
  }

  override async connectedCallback(): Promise<void> {
    super.connectedCallback();
    if (!this.online) return;
    await this.#refresh();
    this.#unwatch = await watchModules(() => void this.#refresh()).catch((cause: unknown) => {
      errorChannel.report(cause);
      return undefined;
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unwatch?.();
  }

  async #refresh(): Promise<void> {
    this.modules = await listModules().catch((cause: unknown) => {
      errorChannel.report(cause);
      return this.modules;
    });
  }

  async #toggle(module: ModuleDescriptor): Promise<void> {
    const id = module.manifest.id;
    this.pending = new Set([...this.pending, id]);
    const action = module.state === "running" ? stopModule : startModule;
    await action(id).catch((cause: unknown) => errorChannel.report(cause));
    this.pending = new Set([...this.pending].filter((entry) => entry !== id));
    await this.#refresh();
  }

  #card(module: ModuleDescriptor) {
    const { manifest, state } = module;
    const running = state === "running";
    return html`<vj-card>
      <h2 slot="headline">${manifest.name}</h2>
      <p slot="supporting">${KIND_LABELS[manifest.kind]} · v${manifest.version} · matrice ${manifest.matrix.rows}×${manifest.matrix.columns}</p>
      <span class="chip" data-state=${state}>${STATE_LABELS[state]}</span>
      <vj-button
        slot="actions"
        variant=${running ? "tonal" : "filled"}
        ?disabled=${this.pending.has(manifest.id)}
        @click=${() => void this.#toggle(module)}
        >${running ? "Ferma" : "Avvia"}</vj-button
      >
    </vj-card>`;
  }

  override render() {
    const advanced = this.modules.length
      ? html`<details>
          <summary>Moduli del motore (avanzate)</summary>
          <div class="grid">${this.modules.map((module) => this.#card(module))}</div>
        </details>`
      : "";
    return html`<header>
        <h1>Dispositivi</h1>
        <p>I dispositivi USB compaiono da soli quando li colleghi. Quelli di rete si aggiungono a mano.</p>
      </header>
      ${this.online
        ? html`<vj-hardware-panel></vj-hardware-panel><vj-network-panel></vj-network-panel>${advanced}`
        : html`<vj-empty-state headline="Motore non raggiungibile" supporting="Questa finestra non è collegata al motore VJ."></vj-empty-state>`}`;
  }
}

customElements.define("vj-modules-page", VjModulesPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-modules-page": VjModulesPage;
  }
}
