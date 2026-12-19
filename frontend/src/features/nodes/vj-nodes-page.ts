import { isTauri } from "@tauri-apps/api/core";
import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import { formStyles } from "../../design-system/components/form/form-styles.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import {
  type RemoteNodeView,
  listNodes,
  nodeModules,
  probeNode,
  removeNode,
  saveNode,
  slugify,
} from "./nodes.service.ts";

export class VjNodesPage extends LitElement {
  static override properties = {
    nodes: { state: true },
    name: { state: true },
    url: { state: true },
    token: { state: true },
    fingerprint: { state: true },
    status: { state: true },
    busy: { state: true },
  };

  static override styles = [
    formStyles,
    css`
      :host {
        display: grid;
        gap: var(--vj-space-5);
      }
      h1 {
        margin: 0;
        font: var(--md-sys-typescale-headline-large);
      }
      p {
        margin: var(--vj-space-1) 0 0;
        color: var(--md-sys-color-on-surface-variant);
      }
      form,
      .grid {
        display: grid;
        gap: var(--vj-space-4);
      }
      .grid {
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr));
      }
      label {
        display: grid;
        gap: var(--vj-space-1);
        font: var(--md-sys-typescale-label-large);
      }
      code {
        overflow-wrap: anywhere;
        font-size: 0.8em;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--vj-space-3);
      }
    `,
  ];

  declare nodes: readonly RemoteNodeView[];
  declare name: string;
  declare url: string;
  declare token: string;
  declare fingerprint: string;
  declare status: string;
  declare busy: boolean;

  constructor() {
    super();
    this.nodes = [];
    this.name = "";
    this.url = "";
    this.token = "";
    this.fingerprint = "";
    this.status = "";
    this.busy = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#refresh();
  }

  async #run(task: () => Promise<void>): Promise<void> {
    this.busy = true;
    try {
      await task();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    } finally {
      this.busy = false;
    }
  }

  async #refresh(): Promise<void> {
    if (isTauri()) return;
    await this.#run(async () => {
      this.nodes = await listNodes();
    });
  }

  #detect(): Promise<void> {
    return this.#run(async () => {
      this.fingerprint = await probeNode(this.url.trim());
      this.status = "Verifica che l'impronta corrisponda a quella mostrata dal proiettore, poi conferma.";
    });
  }

  #save(): Promise<void> {
    return this.#run(async () => {
      await saveNode({
        id: slugify(this.name),
        name: this.name.trim(),
        url: this.url.trim(),
        fingerprint: this.fingerprint,
        token: this.token,
      });
      this.name = this.url = this.token = this.fingerprint = "";
      this.status = "Proiettore salvato.";
      this.nodes = await listNodes();
    });
  }

  #check(node: RemoteNodeView): Promise<void> {
    return this.#run(async () => {
      const modules = await nodeModules(node.id);
      this.status = `${node.name}: raggiungibile, ${modules.length} moduli.`;
    });
  }

  #remove(node: RemoteNodeView): Promise<void> {
    return this.#run(async () => {
      await removeNode(node.id);
      this.nodes = await listNodes();
    });
  }

  #form() {
    const ready = Boolean(slugify(this.name) && this.url && this.token && this.fingerprint);
    return html`<vj-card>
      <div slot="headline">Aggiungi proiettore remoto</div>
      <form @submit=${(event: Event) => event.preventDefault()}>
        <label>Nome<input type="text" maxlength="40" .value=${this.name} @input=${(e: Event) => (this.name = (e.target as HTMLInputElement).value)} /></label>
        <label>Indirizzo (https://host:8443)<input type="text" .value=${this.url} @input=${(e: Event) => (this.url = (e.target as HTMLInputElement).value)} /></label>
        <label>Token del proiettore<input type="password" autocomplete="off" .value=${this.token} @input=${(e: Event) => (this.token = (e.target as HTMLInputElement).value)} /></label>
        ${this.fingerprint ? html`<div>Impronta certificato: <code>${this.fingerprint}</code></div>` : ""}
        <div class="actions">
          <vj-button variant="tonal" ?disabled=${this.busy || !this.url} @click=${() => void this.#detect()}>Rileva certificato</vj-button>
          <vj-button ?disabled=${this.busy || !ready} @click=${() => void this.#save()}>Conferma e salva</vj-button>
        </div>
      </form>
    </vj-card>`;
  }

  override render() {
    if (isTauri()) {
      return html`<vj-empty-state headline="Gestione dal browser" supporting="Apri l'indirizzo HTTPS del motore da un browser o da Android per gestire i proiettori remoti."></vj-empty-state>`;
    }
    return html`<header>
        <h1>Proiettori remoti</h1>
        <p>Ogni proiettore è un motore indipendente, collegato con certificato fissato e token cifrato.</p>
      </header>
      ${this.#form()}
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}
      ${this.nodes.length
        ? html`<div class="grid">${this.nodes.map(
            (node) => html`<vj-card>
              <div slot="headline">${node.name}</div>
              <p>${node.url}</p>
              <p><code>${node.fingerprint}</code></p>
              <div class="actions">
                <vj-button variant="tonal" ?disabled=${this.busy} @click=${() => void this.#check(node)}>Verifica</vj-button>
                <vj-button variant="text" ?disabled=${this.busy} @click=${() => void this.#remove(node)}>Rimuovi</vj-button>
              </div>
            </vj-card>`,
          )}</div>`
        : html`<vj-empty-state headline="Nessun proiettore remoto" supporting="Aggiungi un altro motore VJ per gestirlo da qui."></vj-empty-state>`}`;
  }
}

customElements.define("vj-nodes-page", VjNodesPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-nodes-page": VjNodesPage;
  }
}
