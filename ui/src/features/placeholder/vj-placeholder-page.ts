import { LitElement, css, html } from "lit";
import "../../design-system/components/empty-state/vj-empty-state.ts";

export class VjPlaceholderPage extends LitElement {
  static override properties = {
    headline: {},
    supporting: {},
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-5);
    }
    h1 {
      margin: 0;
      font: var(--md-sys-typescale-headline-large);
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
    return html`<h1>${this.headline}</h1>
      <vj-empty-state headline="In arrivo" supporting=${this.supporting}></vj-empty-state>`;
  }
}

customElements.define("vj-placeholder-page", VjPlaceholderPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-placeholder-page": VjPlaceholderPage;
  }
}
