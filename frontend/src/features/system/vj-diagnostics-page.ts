import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { apiJson } from "../../core/ipc/http-bridge.ts";
import "../../design-system/components/card/vj-card.ts";

interface DiagnosticsView {
  readonly nodeId: string;
  readonly coordinatorId: string;
  readonly rssMb: number | null;
  readonly cpuTempC: number | null;
  readonly meshEntries: number;
  readonly meshHeadHash: string;
  readonly discoveredPeers: number;
  readonly platform: string;
  readonly arch: string;
}

const POLL_MS = 3000;

export class VjDiagnosticsPage extends LitElement {
  static override properties = {
    data: { state: true },
    status: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-4);
    }
    .grid {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
    }
    .metric {
      display: grid;
      gap: var(--vj-space-1);
    }
    .label {
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-label-medium);
    }
    .value {
      font: var(--md-sys-typescale-headline-small);
      font-weight: 600;
    }
    code {
      word-break: break-all;
      font: var(--md-sys-typescale-body-small);
    }
  `;

  declare data: DiagnosticsView | undefined;
  declare status: string;
  #timer: number | undefined;

  constructor() {
    super();
    this.data = undefined;
    this.status = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#load();
    this.#timer = window.setInterval(() => void this.#load(), POLL_MS);
  }

  override disconnectedCallback(): void {
    window.clearInterval(this.#timer);
    super.disconnectedCallback();
  }

  async #load(): Promise<void> {
    try {
      this.data = await apiJson<DiagnosticsView>("/diagnostics");
      this.status = "";
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  override render() {
    const d = this.data;
    return html`<div class="grid">
        <vj-card>
          <div class="metric">
            <span class="label">Memoria RAM (RSS)</span>
            <span class="value">${d?.rssMb !== null && d?.rssMb !== undefined ? `${d.rssMb} MB` : "—"}</span>
          </div>
        </vj-card>
        <vj-card>
          <div class="metric">
            <span class="label">Temperatura CPU</span>
            <span class="value">${d?.cpuTempC !== null && d?.cpuTempC !== undefined ? `${d.cpuTempC} °C` : "—"}</span>
          </div>
        </vj-card>
        <vj-card>
          <div class="metric">
            <span class="label">Operazioni Mesh</span>
            <span class="value">${d?.meshEntries ?? 0}</span>
          </div>
        </vj-card>
        <vj-card>
          <div class="metric">
            <span class="label">Nodi rilevati LAN</span>
            <span class="value">${d?.discoveredPeers ?? 0}</span>
          </div>
        </vj-card>
      </div>
      <vj-card>
        <div class="metric">
          <span class="label">Identità nodo, coordinator & catena hash</span>
          <code>Nodo: ${d?.nodeId ?? "—"} · Coordinator: ${d?.coordinatorId ?? "—"} · ${d?.platform ?? ""}/${d?.arch ?? ""}</code>
          <code>Hash: ${d?.meshHeadHash ?? "genesis"}</code>
        </div>
      </vj-card>
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}`;
  }
}

customElements.define("vj-diagnostics-page", VjDiagnosticsPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-diagnostics-page": VjDiagnosticsPage;
  }
}
