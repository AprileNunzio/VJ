import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";

interface ShowBundle {
  readonly format: "vjshow";
  readonly version: 1;
  readonly exportedAt: string;
  readonly settings: Record<string, unknown>;
}

export class VjShowBackupPage extends LitElement {
  static override properties = {
    status: { state: true },
    busy: { state: true },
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
      gap: var(--vj-space-3);
      align-items: center;
    }
    p {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-body-medium);
    }
  `;

  declare status: string;
  declare busy: boolean;

  constructor() {
    super();
    this.status = "";
    this.busy = false;
  }

  async #export(): Promise<void> {
    this.busy = true;
    try {
      const pairs = await apiJson<[string, unknown][]>("/settings");
      const settings: Record<string, unknown> = {};
      for (const [key, value] of pairs) settings[key] = value;
      const bundle: ShowBundle = {
        format: "vjshow",
        version: 1,
        exportedAt: new Date().toISOString(),
        settings,
      };
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `show-${new Date().toISOString().slice(0, 10)}.vjshow`;
      link.click();
      URL.revokeObjectURL(url);
      this.status = `Esportato pacchetto show (${Object.keys(settings).length} chiavi).`;
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    } finally {
      this.busy = false;
    }
  }

  async #import(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.busy = true;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<ShowBundle>;
      if (parsed.format !== "vjshow" || !parsed.settings || typeof parsed.settings !== "object") {
        throw new Error("File .vjshow non valido.");
      }
      let restored = 0;
      for (const [key, value] of Object.entries(parsed.settings)) {
        await apiFetch(`/settings/${encodeURIComponent(key)}`, { method: "PUT", body: JSON.stringify(value) });
        restored += 1;
      }
      this.status = `Importate ${restored} impostazioni dal pacchetto .vjshow.`;
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    } finally {
      input.value = "";
      this.busy = false;
    }
  }

  override render() {
    return html`<vj-card>
        <div class="body">
          <strong>Esporta pacchetto .vjshow</strong>
          <p>Salva in un unico file tutte le impostazioni del nodo (zone, mapping, calibrazione colore, edge blend, ruoli controller e stato regia).</p>
          <div class="row">
            <vj-button variant="filled" ?disabled=${this.busy} @click=${() => void this.#export()}>Esporta .vjshow</vj-button>
          </div>
        </div>
      </vj-card>
      <vj-card>
        <div class="body">
          <strong>Importa pacchetto .vjshow</strong>
          <p>Ripristina rapidamente un intero show su questo nodo o su un nuovo proiettore.</p>
          <div class="row">
            <input type="file" accept=".vjshow,.json" ?disabled=${this.busy} @change=${(e: Event) => void this.#import(e)} />
          </div>
        </div>
      </vj-card>
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}`;
  }
}

customElements.define("vj-show-backup-page", VjShowBackupPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-show-backup-page": VjShowBackupPage;
  }
}
