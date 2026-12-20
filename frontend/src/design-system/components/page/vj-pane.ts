import { LitElement, css, html } from "lit";

export class VjPane extends LitElement {
  static override properties = {
    heading: {},
    wide: { type: Boolean, reflect: true },
  };

  static override styles = css`
    :host {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      min-height: 0;
      min-width: 0;
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container);
      border: 1px solid var(--md-sys-color-outline-variant);
      box-shadow: var(--vj-elevation-1);
      overflow: hidden;
    }
    :host([wide]) {
      grid-column: span 2;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--vj-space-3);
      padding: var(--vj-space-3) var(--vj-space-4) var(--vj-space-1);
    }
    h2 {
      margin: 0;
      font: var(--md-sys-typescale-title-medium);
    }
    .content {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: minmax(0, 1fr);
      align-content: start;
      min-height: 0;
      overflow: auto;
      padding: var(--vj-space-2) var(--vj-space-4) var(--vj-space-4);
      overscroll-behavior: contain;
    }
    @media (max-width: 899px) {
      :host([wide]) {
        grid-column: auto;
      }
      .content {
        overflow: visible;
      }
    }
  `;

  declare heading: string;
  declare wide: boolean;

  constructor() {
    super();
    this.heading = "";
    this.wide = false;
  }

  override render() {
    return html`<header>
        <h2>${this.heading}</h2>
        <slot name="tools"></slot>
      </header>
      <div class="content"><slot></slot></div>`;
  }
}

customElements.define("vj-pane", VjPane);

declare global {
  interface HTMLElementTagNameMap {
    "vj-pane": VjPane;
  }
}
