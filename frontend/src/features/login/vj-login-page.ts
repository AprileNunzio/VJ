import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import { formStyles } from "../../design-system/components/form/form-styles.ts";
import { session } from "../../core/ipc/session.ts";
import { boot } from "../boot/boot.service.ts";
import type { BootOutcome } from "../boot/boot.service.ts";
import { requestSession } from "./password.service.ts";

export class VjLoginPage extends LitElement {
  static override properties = {
    busy: { state: true },
    message: { state: true },
  };

  static override styles = [
    formStyles,
    css`
      :host {
        display: grid;
        place-items: center;
        min-height: 100dvh;
        padding: var(--vj-space-4);
        background: var(--md-sys-color-surface-container-lowest);
      }
      form {
        display: grid;
        gap: var(--vj-space-4);
        width: min(100%, 26.25rem);
        padding: var(--vj-space-6) var(--vj-space-5);
        border-radius: var(--md-sys-shape-corner-extra-large);
        background: var(--md-sys-color-surface-container);
      }
      h1 {
        margin: 0;
        font: var(--md-sys-typescale-headline-medium);
      }
      p {
        margin: 0;
        color: var(--md-sys-color-on-surface-variant);
        font: var(--md-sys-typescale-body-medium);
      }
      .error {
        color: var(--md-sys-color-error);
      }
      input {
        width: 100%;
      }
    `,
  ];

  declare busy: boolean;
  declare message: string;

  constructor() {
    super();
    this.busy = false;
    this.message = "";
  }

  async #submit(event: Event): Promise<void> {
    event.preventDefault();
    const input = this.renderRoot.querySelector("input");
    const password = input?.value ?? "";
    if (!password) return;
    this.busy = true;
    this.message = "";
    const token = await requestSession(password);
    if (token === "limited") {
      this.busy = false;
      this.message = "Troppi tentativi. Riprova tra un minuto.";
      return;
    }
    if (token === "denied") {
      this.busy = false;
      this.message = "Password non valida.";
      return;
    }
    if (token === "offline") {
      this.busy = false;
      this.message = "Il motore VJ non risponde.";
      return;
    }
    session.save(token);
    const outcome: BootOutcome = await boot();
    this.busy = false;
    if (outcome.online) {
      this.dispatchEvent(new CustomEvent<BootOutcome>("booted", { detail: outcome, bubbles: true, composed: true }));
      return;
    }
    session.clear();
    this.message = outcome.needsLogin ? "Password non valida." : "Il motore VJ non risponde.";
  }

  override render() {
    return html`<form @submit=${(event: Event) => void this.#submit(event)}>
      <h1>Accesso a VJ</h1>
      <p>Inserisci la password di accesso.</p>
      <input type="password" autocomplete="current-password" spellcheck="false" aria-label="Password di accesso" placeholder="Password" />
      ${this.message ? html`<p class="error" role="alert">${this.message}</p>` : null}
      <vj-button ?disabled=${this.busy} @click=${(event: Event) => void this.#submit(event)}>${this.busy ? "Verifica…" : "Entra"}</vj-button>
    </form>`;
  }
}

customElements.define("vj-login-page", VjLoginPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-login-page": VjLoginPage;
  }
}
