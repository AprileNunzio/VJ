import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { apiJson } from "../../core/ipc/http-bridge.ts";
import "../../design-system/components/card/vj-card.ts";

interface SystemInfo {
  readonly version: string;
  readonly platform?: string;
  readonly architecture?: string;
}

export class VjSystemInfoPage extends LitElement {
  static override properties = {
    info: { state: true },
    status: { state: true },
  };

  static override styles = css`
    :host {
      display: block;
    }
    .grid {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
    }
    .item {
      display: grid;
      gap: var(--vj-space-1);
    }
    .label {
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-label-medium);
    }
    .value {
      font: var(--md-sys-typescale-title-medium);
    }
  `;

  declare info: SystemInfo | undefined;
  declare status: string;

  constructor() {
    super();
    this.info = undefined;
    this.status = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#load();
  }

  async #load(): Promise<void> {
    try {
      this.info = await apiJson<SystemInfo>("/system");
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  override render() {
    return html`<vj-card>
      <div class="grid">
        <div class="item">
          <span class="label">Versione</span>
          <span class="value">${this.info?.version ?? "—"}</span>
        </div>
        <div class="item">
          <span class="label">Piattaforma</span>
          <span class="value">${this.info?.platform ?? "—"}</span>
        </div>
        <div class="item">
          <span class="label">Architettura</span>
          <span class="value">${this.info?.architecture ?? "—"}</span>
        </div>
      </div>
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}
    </vj-card>`;
  }
}

customElements.define("vj-system-info-page", VjSystemInfoPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-system-info-page": VjSystemInfoPage;
  }
}
