import { LitElement, css, html } from "lit";

export class VjPage extends LitElement {
  static override properties = {
    heading: {},
    subtitle: {},
  };

  static override styles = css`
    :host {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      gap: var(--vj-space-3);
      height: 100%;
      min-height: 0;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--vj-space-2) var(--vj-space-4);
    }
    .titles {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: var(--vj-space-1) var(--vj-space-3);
      min-width: 0;
    }
    h1 {
      margin: 0;
      font: var(--md-sys-typescale-title-large);
    }
    p {
      margin: 0;
      font: var(--md-sys-typescale-body-medium);
      color: var(--md-sys-color-on-surface-variant);
    }
    .tools {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--vj-space-3);
    }
    .body {
      display: grid;
      gap: var(--vj-space-3);
      min-height: 0;
      align-content: start;
    }
    @media (min-width: 900px) {
      .body {
        grid-template-columns: repeat(auto-fit, minmax(var(--vj-pane-min), 1fr));
        grid-auto-flow: column;
        grid-auto-columns: minmax(var(--vj-pane-min), 1fr);
        overflow: hidden;
        align-content: stretch;
      }
    }
  `;

  declare heading: string;
  declare subtitle: string;

  constructor() {
    super();
    this.heading = "";
    this.subtitle = "";
  }

  override render() {
    return html`<header>
        <div class="titles">
          <h1>${this.heading}</h1>
          ${this.subtitle ? html`<p>${this.subtitle}</p>` : ""}
        </div>
        <div class="tools"><slot name="tools"></slot></div>
      </header>
      <div class="body"><slot></slot></div>`;
  }
}

customElements.define("vj-page", VjPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-page": VjPage;
  }
}
