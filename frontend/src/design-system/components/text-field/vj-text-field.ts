import { LitElement, css, html } from "lit";

export type TextFieldType = "text" | "password" | "url";

export class VjTextField extends LitElement {
  static override properties = {
    label: {},
    value: {},
    type: {},
    placeholder: {},
    supporting: {},
    maxlength: { type: Number },
    disabled: { type: Boolean, reflect: true },
    focused: { state: true },
  };

  static override styles = css`
    :host {
      display: block;
    }
    .field {
      position: relative;
      display: block;
      min-height: var(--vj-field-height);
      border-radius: var(--md-sys-shape-corner-extra-small);
      border: 1px solid var(--md-sys-color-outline);
      background: var(--md-sys-color-surface-container-highest);
      transition:
        border-color var(--md-sys-motion-spring-default-effects-duration) var(--md-sys-motion-spring-default-effects),
        border-radius var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial);
    }
    .field:focus-within {
      border: 2px solid var(--md-sys-color-primary);
      border-radius: var(--md-sys-shape-corner-small);
    }
    input {
      all: unset;
      box-sizing: border-box;
      width: 100%;
      min-height: var(--vj-field-height);
      padding: calc(var(--vj-field-height) - 1.75rem) var(--vj-space-4) 0.375rem;
      font: var(--md-sys-typescale-body-large);
      color: var(--md-sys-color-on-surface);
    }
    .label {
      position: absolute;
      inset-inline-start: var(--vj-space-4);
      top: 50%;
      translate: 0 -50%;
      pointer-events: none;
      font: var(--md-sys-typescale-body-large);
      color: var(--md-sys-color-on-surface-variant);
      transition:
        top var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial),
        font-size var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial);
    }
    .raised .label {
      top: 0.875rem;
      font-size: 0.75rem;
    }
    .field:focus-within .label {
      color: var(--md-sys-color-primary);
    }
    .supporting {
      margin: var(--vj-space-1) var(--vj-space-4) 0;
      font: var(--md-sys-typescale-body-small);
      color: var(--md-sys-color-on-surface-variant);
    }
  `;

  declare label: string;
  declare value: string;
  declare type: TextFieldType;
  declare placeholder: string;
  declare supporting: string;
  declare maxlength: number;
  declare disabled: boolean;
  declare focused: boolean;

  constructor() {
    super();
    this.label = "";
    this.value = "";
    this.type = "text";
    this.placeholder = "";
    this.supporting = "";
    this.maxlength = 200;
    this.disabled = false;
    this.focused = false;
  }

  #input(event: Event): void {
    this.value = (event.target as HTMLInputElement).value;
    this.dispatchEvent(new CustomEvent<string>("valuechange", { detail: this.value, bubbles: true, composed: true }));
  }

  override render() {
    const raised = this.focused || this.value !== "" || this.placeholder !== "";
    return html`<label class="field ${raised ? "raised" : ""}">
        <input
          .value=${this.value}
          type=${this.type === "password" ? "password" : "text"}
          maxlength=${this.maxlength}
          placeholder=${this.placeholder}
          autocomplete="off"
          spellcheck="false"
          ?disabled=${this.disabled}
          @focus=${() => (this.focused = true)}
          @blur=${() => (this.focused = false)}
          @input=${this.#input}
        />
        <span class="label">${this.label}</span>
      </label>
      ${this.supporting ? html`<div class="supporting">${this.supporting}</div>` : ""}`;
  }
}

customElements.define("vj-text-field", VjTextField);

declare global {
  interface HTMLElementTagNameMap {
    "vj-text-field": VjTextField;
  }
}
