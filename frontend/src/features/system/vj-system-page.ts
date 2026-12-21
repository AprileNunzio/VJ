import { LitElement, css, html } from "lit";
import { ArrowLeft } from "lucide";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/icon/vj-icon.ts";
import "../../design-system/components/page/vj-page.ts";
import "../../design-system/components/page/vj-pane.ts";
import "../lights/vj-dmx-outputs.ts";
import "../modules/vj-hardware-panel.ts";
import "../modules/vj-modules-page.ts";
import "../modules/vj-network-panel.ts";
import "../nodes/vj-nodes-page.ts";
import { SYSTEM_CARDS, type SystemCardDef, type SystemSection, isSystemSection } from "./system-apps.ts";
import "./vj-calibration-page.ts";
import "./vj-diagnostics-page.ts";
import "./vj-show-backup-page.ts";
import "./vj-system-info-page.ts";
import "./vj-updates-page.ts";

export class VjSystemPage extends LitElement {
  static override properties = {
    online: { type: Boolean },
    section: {},
  };

  static override styles = css`
    :host {
      display: block;
      height: 100%;
      min-height: 0;
    }
    .grid {
      display: grid;
      gap: var(--vj-space-4);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 15.5rem), 1fr));
      align-content: start;
      align-items: stretch;
    }
    .app-card {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--vj-space-3);
      min-height: 10.5rem;
      padding: var(--vj-space-4);
      border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 60%, transparent);
      border-radius: var(--md-sys-shape-corner-extra-large, 1.25rem);
      background: var(--md-sys-color-surface-container-high);
      color: var(--md-sys-color-on-surface);
      text-align: start;
      cursor: pointer;
      overflow: hidden;
      transition: transform 180ms cubic-bezier(0.2, 0, 0, 1), box-shadow 180ms cubic-bezier(0.2, 0, 0, 1), border-color 180ms ease;
    }
    .app-card:hover {
      transform: translateY(-3px);
      border-color: var(--md-sys-color-outline);
      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.32);
    }
    .app-card:active {
      transform: translateY(-1px) scale(0.99);
    }
    .app-card:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
    }
    .accent {
      position: absolute;
      inset: 0 0 auto 0;
      height: 4px;
    }
    .icon-badge {
      --vj-icon-size: 1.5rem;
      display: inline-grid;
      place-items: center;
      width: 3rem;
      height: 3rem;
      border-radius: var(--md-sys-shape-corner-large);
      color: #ffffff;
      box-shadow: 0 6px 16px rgba(0, 0, 0, 0.28);
      flex: none;
    }
    .title {
      font: var(--md-sys-typescale-title-medium);
      font-weight: 600;
      line-height: 1.2;
    }
    .desc {
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-body-medium);
      line-height: 1.35;
    }
    .back-row {
      display: flex;
      align-items: center;
      gap: var(--vj-space-2);
    }
    .back-btn {
      --vj-icon-size: 1.125rem;
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-2);
      min-height: var(--vj-control-height);
      padding-inline: var(--vj-space-3);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-surface-container-high);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-label-large);
      cursor: pointer;
    }
    .back-btn:hover {
      background: var(--md-sys-color-surface-container-highest);
    }
  `;

  declare online: boolean;
  declare section: string;

  constructor() {
    super();
    this.online = false;
    this.section = "";
  }

  #open(card: SystemCardDef): void {
    globalThis.location.hash = card.externalHash ?? `#/system/${card.id}`;
  }

  #renderCard(card: SystemCardDef) {
    return html`<button type="button" class="app-card" @click=${() => this.#open(card)}>
      <span class="accent" style="background:${card.gradient}"></span>
      <span class="icon-badge" style="background:${card.gradient}">
        <vj-icon .icon=${card.icon}></vj-icon>
      </span>
      <span class="title">${card.title}</span>
      <span class="desc">${card.description}</span>
    </button>`;
  }

  #renderSection(section: SystemSection) {
    const meta = SYSTEM_CARDS.find((card) => card.id === section);
    const title = meta?.title ?? "Sistema";
    const subtitle = meta?.description ?? "";
    let content;
    switch (section) {
      case "updates":
        content = html`<vj-updates-page></vj-updates-page>`;
        break;
      case "diagnostics":
        content = html`<vj-diagnostics-page></vj-diagnostics-page>`;
        break;
      case "calibration":
        content = html`<vj-calibration-page></vj-calibration-page>`;
        break;
      case "backup":
        content = html`<vj-show-backup-page></vj-show-backup-page>`;
        break;
      case "hardware":
        content = this.online ? html`<vj-pane heading="Hardware collegato"><vj-hardware-panel></vj-hardware-panel></vj-pane>` : "";
        break;
      case "dmx":
        content = this.online ? html`<vj-pane heading="Uscite luci (DMX)"><vj-dmx-outputs></vj-dmx-outputs></vj-pane>` : "";
        break;
      case "network":
        content = this.online ? html`<vj-pane heading="Rete locale"><vj-network-panel></vj-network-panel></vj-pane>` : "";
        break;
      case "engine":
        content = html`<vj-pane heading="Motore e moduli"><vj-modules-page ?online=${this.online}></vj-modules-page></vj-pane>`;
        break;
      case "nodes":
        content = html`<vj-nodes-page></vj-nodes-page>`;
        break;
      case "info":
        content = html`<vj-system-info-page></vj-system-info-page>`;
        break;
    }
    return html`<vj-page stack heading=${title} subtitle=${subtitle}>
      <div class="back-row">
        <button type="button" class="back-btn" @click=${() => (globalThis.location.hash = "#/system")}>
          <vj-icon .icon=${ArrowLeft}></vj-icon>
          <span>Tutte le impostazioni</span>
        </button>
      </div>
      ${content}
    </vj-page>`;
  }

  override render() {
    if (isSystemSection(this.section)) return this.#renderSection(this.section);
    return html`<vj-page stack heading="Sistema" subtitle="Ogni impostazione è una pagina indipendente.">
      <div class="grid">${SYSTEM_CARDS.map((card) => this.#renderCard(card))}</div>
    </vj-page>`;
  }
}

customElements.define("vj-system-page", VjSystemPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-system-page": VjSystemPage;
  }
}
