import { LitElement, css, html, nothing } from "lit";
import "../../design-system/components/button/vj-button.ts";
import { formStyles } from "../../design-system/components/form/form-styles.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { changePassword, passwordMustChange } from "./password.service.ts";

const MIN_LENGTH = 8;

export class VjPasswordBanner extends LitElement {
  static override properties = {
    required: { state: true },
    busy: { state: true },
    message: { state: true },
  };

  static override styles = [
    formStyles,
    css`
      :host {
        display: block;
      }
      section {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--vj-space-3);
        padding: var(--vj-space-3) var(--vj-pane-margin);
        background: var(--md-sys-color-error-container);
        color: var(--md-sys-color-on-error-container);
        font: var(--md-sys-typescale-body-medium);
      }
      strong {
        flex: 1 1 16rem;
      }
      input {
        flex: 1 1 10rem;
        min-width: 0;
      }
    `,
  ];

  declare required: boolean;
  declare busy: boolean;
  declare message: string;

  constructor() {
    super();
    this.required = false;
    this.busy = false;
    this.message = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    passwordMustChange()
      .then((required) => {
        this.required = required;
      })
      .catch((cause: unknown) => errorChannel.report(cause));
  }

  async #submit(event: Event): Promise<void> {
    event.preventDefault();
    const inputs = this.renderRoot.querySelectorAll("input");
    const current = inputs[0]?.value ?? "";
    const replacement = inputs[1]?.value ?? "";
    if (replacement.length < MIN_LENGTH) {
      this.message = `Minimo ${MIN_LENGTH} caratteri.`;
      return;
    }
    this.busy = true;
    this.message = "";
    try {
      await changePassword(current, replacement);
      this.required = false;
    } catch (cause) {
      this.message = "Password non cambiata: controlla quella attuale e scegline una diversa.";
      errorChannel.report(cause);
    } finally {
      this.busy = false;
    }
  }

  override render() {
    if (!this.required) return nothing;
    return html`<section role="alert">
      <strong>Stai usando la password di default: cambiala per proteggere luci e proiettori.</strong>
      <input type="password" autocomplete="current-password" aria-label="Password attuale" placeholder="Attuale" />
      <input type="password" autocomplete="new-password" aria-label="Nuova password" placeholder="Nuova (min. ${MIN_LENGTH})" />
      <vj-button ?disabled=${this.busy} @click=${(event: Event) => void this.#submit(event)}>Cambia</vj-button>
      ${this.message ? html`<span>${this.message}</span>` : nothing}
    </section>`;
  }
}

customElements.define("vj-password-banner", VjPasswordBanner);

declare global {
  interface HTMLElementTagNameMap {
    "vj-password-banner": VjPasswordBanner;
  }
}
