import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import "../../design-system/components/page/vj-page.ts";
import "../../design-system/components/text-field/vj-text-field.ts";
import {
  type DiscoveredPeer,
  type MeshStateSummary,
  type PairingInfo,
  acceptDiscoveredPeer,
  getMeshState,
  getPairingInfo,
  listDiscoveredPeers,
  rejectDiscoveredPeer,
  setMeshBlackout,
  triggerMeshSync,
} from "./sync.service.ts";

const REFRESH_MS = 4000;

const STATUS_LABELS: Readonly<Record<DiscoveredPeer["status"], string>> = {
  pending: "In attesa",
  accepted: "Accettato",
  rejected: "Rifiutato",
};

export class VjSyncPage extends LitElement {
  static override properties = {
    peers: { state: true },
    mesh: { state: true },
    pairing: { state: true },
    status: { state: true },
    busy: { state: true },
  };

  static override styles = css`
    :host {
      display: block;
    }
    .grid {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-2);
      align-items: center;
    }
    .meta {
      display: grid;
      gap: var(--vj-space-1);
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-body-medium);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 0.2rem 0.65rem;
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
      font: var(--md-sys-typescale-label-medium);
    }
    .badge[data-status="pending"] {
      background: var(--md-sys-color-tertiary-container);
      color: var(--md-sys-color-on-tertiary-container);
    }
    .badge[data-status="rejected"] {
      background: var(--md-sys-color-error-container);
      color: var(--md-sys-color-on-error-container);
    }
    .card-body {
      display: grid;
      gap: var(--vj-space-3);
    }
    code {
      word-break: break-all;
      font: var(--md-sys-typescale-body-small);
    }
    p {
      margin: 0;
    }
  `;

  declare peers: readonly DiscoveredPeer[];
  declare mesh: MeshStateSummary | undefined;
  declare pairing: PairingInfo | undefined;
  declare status: string;
  declare busy: boolean;
  #timer: number | undefined;
  #tokens = new Map<string, string>();

  constructor() {
    super();
    this.peers = [];
    this.mesh = undefined;
    this.pairing = undefined;
    this.status = "";
    this.busy = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#refresh();
    this.#timer = window.setInterval(() => void this.#refresh(), REFRESH_MS);
  }

  override disconnectedCallback(): void {
    window.clearInterval(this.#timer);
    super.disconnectedCallback();
  }

  async #refresh(): Promise<void> {
    try {
      const [peers, mesh, pairing] = await Promise.all([
        listDiscoveredPeers(),
        getMeshState(),
        getPairingInfo().catch(() => undefined),
      ]);
      this.peers = peers;
      this.mesh = mesh;
      this.pairing = pairing;
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  async #accept(peer: DiscoveredPeer): Promise<void> {
    this.busy = true;
    try {
      await acceptDiscoveredPeer(peer.nodeId, this.#tokens.get(peer.nodeId));
      this.status = `Nodo ${peer.name} accettato.`;
      await this.#refresh();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    } finally {
      this.busy = false;
    }
  }

  async #reject(peer: DiscoveredPeer): Promise<void> {
    this.busy = true;
    try {
      await rejectDiscoveredPeer(peer.nodeId);
      this.status = `Nodo ${peer.name} rifiutato.`;
      await this.#refresh();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    } finally {
      this.busy = false;
    }
  }

  async #syncNow(): Promise<void> {
    this.busy = true;
    try {
      const outcomes = await triggerMeshSync();
      this.status = `Sincronizzazione completata (${outcomes.length} nodi contattati).`;
      await this.#refresh();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    } finally {
      this.busy = false;
    }
  }

  async #toggleBlackout(): Promise<void> {
    this.busy = true;
    const next = !(this.mesh?.blackout ?? false);
    try {
      await setMeshBlackout(next);
      this.status = next ? "Blackout globale attivato." : "Blackout globale disattivato.";
      await this.#refresh();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    } finally {
      this.busy = false;
    }
  }

  #peerCard(peer: DiscoveredPeer) {
    return html`<vj-card>
      <div class="card-body">
        <div class="row" style="justify-content: space-between">
          <strong>${peer.name}</strong>
          <span class="badge" data-status=${peer.status}>${STATUS_LABELS[peer.status]}</span>
        </div>
        <div class="meta">
          <span>ID: <code>${peer.nodeId}</code></span>
          <span>Indirizzo: <code>${peer.url}</code></span>
        </div>
        ${peer.status === "pending"
          ? html`<vj-text-field
                label="Token del nodo (opzionale per sync HTTPS)"
                .value=${this.#tokens.get(peer.nodeId) ?? ""}
                @valuechange=${(e: CustomEvent<string>) => this.#tokens.set(peer.nodeId, e.detail)}
              ></vj-text-field>
              <div class="row">
                <vj-button variant="filled" ?disabled=${this.busy} @click=${() => void this.#accept(peer)}>ACCETTA</vj-button>
                <vj-button variant="outlined" ?disabled=${this.busy} @click=${() => void this.#reject(peer)}>RIFIUTA</vj-button>
              </div>`
          : html`<div class="row">
              ${peer.status === "rejected"
                ? html`<vj-button variant="text" ?disabled=${this.busy} @click=${() => void this.#accept(peer)}>ACCETTA</vj-button>`
                : html`<vj-button variant="text" ?disabled=${this.busy} @click=${() => void this.#reject(peer)}>RIFIUTA</vj-button>`}
            </div>`}
      </div>
    </vj-card>`;
  }

  override render() {
    return html`<vj-page stack heading="Sync rete e nodi">
      <vj-card>
        <div class="card-body">
          <div class="row" style="justify-content: space-between">
            <div class="meta">
              <strong>Registro condiviso (Mesh)</strong>
              <span>Operazioni: ${this.mesh?.entryCount ?? 0} · Hash: <code>${this.mesh?.headHash ?? "genesis"}</code></span>
              ${this.pairing
                ? html`<span>Codice pairing questo nodo: <strong>${this.pairing.pairingCode}</strong> (<code>${this.pairing.nodeId}</code>)</span>`
                : ""}
            </div>
            <div class="row">
              <vj-button variant="filled" ?disabled=${this.busy} @click=${() => void this.#syncNow()}>Sincronizza ora</vj-button>
              <vj-button variant="outlined" ?disabled=${this.busy} @click=${() => void this.#toggleBlackout()}>
                ${this.mesh?.blackout ? "Disattiva blackout" : "Blackout emergenza"}
              </vj-button>
            </div>
          </div>
        </div>
      </vj-card>
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}
      ${this.peers.length
        ? html`<div class="grid">${this.peers.map((peer) => this.#peerCard(peer))}</div>`
        : html`<vj-empty-state
            headline="Scansione automatica attiva in LAN"
            supporting="Accendi un altro nodo sulla stessa rete locale: comparirà qui automaticamente con i pulsanti ACCETTA o RIFIUTA."
          ></vj-empty-state>`}
    </vj-page>`;
  }
}

customElements.define("vj-sync-page", VjSyncPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-sync-page": VjSyncPage;
  }
}
