import { LitElement, css, html } from "lit";

export interface Step {
  readonly id: string;
  readonly label: string;
}

export class VjStepper extends LitElement {
  static override properties = {
    steps: { attribute: false },
    current: {},
    base: {},
  };

  static override styles = css`
    :host {
      display: block;
    }
    ol {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    a {
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-2);
      min-height: var(--vj-touch-target);
      padding-inline: var(--vj-space-4);
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-surface-container-highest);
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-label-large);
      text-decoration: none;
    }
    a[aria-current="step"] {
      background: var(--md-sys-color-primary);
      color: var(--md-sys-color-on-primary);
    }
    a:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
    }
    .number {
      display: grid;
      place-items: center;
      width: 1.5rem;
      height: 1.5rem;
      border-radius: var(--md-sys-shape-corner-full);
      background: color-mix(in srgb, currentColor 18%, transparent);
      font: var(--md-sys-typescale-label-medium);
    }
  `;

  declare steps: readonly Step[];
  declare current: string;
  declare base: string;

  constructor() {
    super();
    this.steps = [];
    this.current = "";
    this.base = "";
  }

  override render() {
    return html`<nav aria-label="Passaggi"><ol>
      ${this.steps.map(
        (step, index) => html`<li>
          <a href=${`${this.base}/${step.id}`} aria-current=${step.id === this.current ? "step" : "false"}>
            <span class="number">${index + 1}</span>${step.label}
          </a>
        </li>`,
      )}
    </ol></nav>`;
  }
}

customElements.define("vj-stepper", VjStepper);

declare global {
  interface HTMLElementTagNameMap {
    "vj-stepper": VjStepper;
  }
}
