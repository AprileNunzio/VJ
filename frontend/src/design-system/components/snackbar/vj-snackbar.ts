import { LitElement, css, html } from "lit";
import type { AppError } from "../../../core/errors/app-error.ts";
import { errorChannel } from "../../../core/errors/error-channel.ts";

const VISIBLE_MS = 6000;

export class VjSnackbar extends LitElement {
  static override properties = {
    current: { state: true },
  };

  static override styles = css`
    :host {
      position: fixed;
      inset-inline: var(--vj-space-4);
      bottom: calc(6rem + env(safe-area-inset-bottom));
      display: flex;
      justify-content: center;
      pointer-events: none;
      z-index: 10;
    }
    @media (min-width: 600px) {
      :host {
        bottom: var(--vj-space-5);
      }
    }
    .bar {
      display: flex;
      align-items: center;
      gap: var(--vj-space-3);
      max-width: 35rem;
      padding: var(--vj-space-3) var(--vj-space-4);
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-inverse-surface);
      color: var(--md-sys-color-inverse-on-surface);
      font: var(--md-sys-typescale-body-medium);
      pointer-events: auto;
      animation: rise var(--md-sys-motion-spring-default-spatial-duration) var(--md-sys-motion-spring-default-spatial);
    }
    code {
      font: var(--md-sys-typescale-label-medium);
      opacity: 0.7;
    }
    @keyframes rise {
      from {
        transform: translateY(1.5rem);
        opacity: 0;
      }
    }
  `;

  declare current: AppError | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #unsubscribe: (() => void) | undefined;

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = errorChannel.subscribe((error) => this.#show(error));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe?.();
    clearTimeout(this.#timer);
  }

  #show(error: AppError): void {
    this.current = error;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.current = undefined;
    }, VISIBLE_MS);
  }

  override render() {
    return this.current
      ? html`<div class="bar" role="alert"><span>${this.current.message}</span><code>${this.current.code}</code></div>`
      : null;
  }
}

customElements.define("vj-snackbar", VjSnackbar);

declare global {
  interface HTMLElementTagNameMap {
    "vj-snackbar": VjSnackbar;
  }
}
