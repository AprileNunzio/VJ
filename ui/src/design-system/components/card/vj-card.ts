import { LitElement, css, html } from "lit";

export class VjCard extends LitElement {
  static override styles = css`
    :host {
      display: block;
      container-type: inline-size;
      padding: var(--vj-space-4);
      border-radius: var(--md-sys-shape-corner-extra-large);
      background: var(--md-sys-color-surface-container);
      color: var(--md-sys-color-on-surface);
      transition: border-radius var(--md-sys-motion-spring-default-spatial-duration)
        var(--md-sys-motion-spring-default-spatial);
    }
    :host(:hover) {
      border-radius: var(--md-sys-shape-corner-extra-large-increased);
    }
    ::slotted([slot="headline"]) {
      margin: 0;
      font: var(--md-sys-typescale-title-large);
    }
    ::slotted([slot="supporting"]) {
      margin: var(--vj-space-1) 0 0;
      font: var(--md-sys-typescale-body-medium);
      color: var(--md-sys-color-on-surface-variant);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-2);
      margin-top: var(--vj-space-4);
    }
  `;

  override render() {
    return html`<slot name="headline"></slot>
      <slot name="supporting"></slot>
      <slot></slot>
      <div class="actions"><slot name="actions"></slot></div>`;
  }
}

customElements.define("vj-card", VjCard);

declare global {
  interface HTMLElementTagNameMap {
    "vj-card": VjCard;
  }
}
