import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { apiJson } from "../../core/ipc/http-bridge.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";

interface SystemInfo {
  readonly version: string;
  readonly platform?: string;
  readonly architecture?: string;
}

interface UpdateCheckView {
  readonly currentVersion: string;
  readonly latestTag: string;
  readonly publishedAt?: string | null;
  readonly releaseUrl?: string | null;
  readonly updateAvailable: boolean;
}

const UPDATE_CMD = "curl -fsSL https://github.com/AprileNunzio/VJ/releases/latest/download/install.sh | sudo VJ_FORCE=1 bash";

export class VjUpdatesPage extends LitElement {
  static override properties = {
    current: { state: true },
    checkResult: { state: true },
    checking: { state: true },
    status: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-4);
    }
    .body {
      display: grid;
      gap: var(--vj-space-3);
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--vj-space-3);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 0.25rem 0.75rem;
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
      font: var(--md-sys-typescale-label-large);
    }
    .badge[data-state="update"] {
      background: var(--md-sys-color-tertiary-container);
      color: var(--md-sys-color-on-tertiary-container);
    }
    .meta {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-body-medium);
    }
    pre {
      margin: 0;
      padding: var(--vj-space-3);
      overflow-x: auto;
      border-radius: var(--md-sys-shape-corner-medium);
      background: var(--md-sys-color-surface-container-highest);
      font: var(--md-sys-typescale-body-small);
    }
  `;

  declare current: SystemInfo | undefined;
  declare checkResult: UpdateCheckView | undefined;
  declare checking: boolean;
  declare status: string;

  constructor() {
    super();
    this.current = undefined;
    this.checkResult = undefined;
    this.checking = false;
    this.status = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#loadCurrent();
  }

  async #loadCurrent(): Promise<void> {
    try {
      this.current = await apiJson<SystemInfo>("/system");
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  async #check(): Promise<void> {
    this.checking = true;
    this.status = "Controllo aggiornamenti tramite il motore...";
    try {
      const result = await apiJson<UpdateCheckView>("/updates/check");
      this.checkResult = result;
      const dateLabel = result.publishedAt ? new Date(result.publishedAt).toLocaleString("it-IT") : "";
      this.status = dateLabel
        ? `Ultima release disponibile: ${result.latestTag} (${dateLabel}).`
        : `Ultima release disponibile: ${result.latestTag}.`;
    } catch (cause) {
      this.status = `Impossibile verificare ora dal server: ${errorChannel.report(cause).message}`;
    } finally {
      this.checking = false;
    }
  }

  override render() {
    const installed = this.checkResult?.currentVersion ?? this.current?.version ?? "—";
    const remoteTag = this.checkResult?.latestTag;
    const hasUpdate = this.checkResult?.updateAvailable ?? false;
    return html`<vj-card>
        <div class="body">
          <div class="row">
            <div>
              <strong>Versione installata: ${installed}</strong>
              <p class="meta">Auto-aggiornamento automatico attivo ogni 6 ore con rollback di sicurezza e pulizia cache.</p>
            </div>
            ${remoteTag
              ? html`<span class="badge" data-state=${hasUpdate ? "update" : "ok"}>
                  ${hasUpdate ? `Disponibile: ${remoteTag}` : "Aggiornato"}
                </span>`
              : ""}
          </div>
          <div class="row">
            <vj-button variant="filled" ?disabled=${this.checking} @click=${() => void this.#check()}>
              ${this.checking ? "Controllo..." : "Controlla aggiornamenti"}
            </vj-button>
          </div>
          ${this.status ? html`<p class="meta" role="status">${this.status}</p>` : ""}
        </div>
      </vj-card>
      <vj-card>
        <div class="body">
          <strong>Aggiornamento manuale immediato</strong>
          <p class="meta">Esegui questo comando via SSH sul nodo se vuoi forzare subito l'ultima release:</p>
          <pre>${UPDATE_CMD}</pre>
        </div>
      </vj-card>`;
  }
}

customElements.define("vj-updates-page", VjUpdatesPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-updates-page": VjUpdatesPage;
  }
}
