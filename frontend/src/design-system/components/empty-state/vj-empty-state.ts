import { LitElement, css, html } from "lit";

export class VjEmptyState extends LitElement {
  static override properties = {
    headline: {},
    supporting: {},
  };

  static override styles = css`
    :host {
      display: grid;
      place-items: center;
      gap: var(--vj-space-3);
      padding: var(--vj-space-6) var(--vj-space-4);
      text-align: center;
      border-radius: var(--md-sys-shape-corner-extra-extra-large);
      background: var(--md-sys-color-surface-container-low);
    }
    .glyph {
      width: 4.5rem;
      height: 4.5rem;
      border-radius: var(--md-sys-shape-corner-extra-large);
      background: var(--md-sys-color-tertiary-container);
      rotate: 12deg;
    }
    h2 {
      margin: 0;
      font: var(--md-sys-typescale-headline-small);
    }
    p {
      margin: 0;
      max-width: 48ch;
      font: var(--md-sys-typescale-body-medium);
      color: var(--md-sys-color-on-surface-variant);
    }
  `;

  declare headline: string;
  declare supporting: string;

  constructor() {
    super();
    this.headline = "";
    this.supporting = "";
  }

  override render() {
    return html`<div class="glyph" aria-hidden="true"></div>
      <h2>${this.headline}</h2>
      <p>${this.supporting}</p>
      <slot></slot>`;
  }
}

customElements.define("vj-empty-state", VjEmptyState);

declare global {
  interface HTMLElementTagNameMap {
    "vj-empty-state": VjEmptyState;
  }
}
