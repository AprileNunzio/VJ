import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import type { SystemInfo } from "../../core/ipc/contracts.ts";
import { loadSystemInfo } from "./boot.service.ts";

export type BootOutcome = { readonly online: true; readonly info: SystemInfo } | { readonly online: false };

export class VjBootPage extends LitElement {
  static override styles = css`
    :host {
      display: grid;
      place-items: center;
      height: 100dvh;
      background: var(--md-sys-color-surface-container-lowest);
    }
    .logo {
      display: grid;
      place-items: center;
      width: 120px;
      height: 120px;
      border-radius: var(--md-sys-shape-corner-extra-extra-large);
      background: var(--md-sys-color-primary-container);
      color: var(--md-sys-color-on-primary-container);
      font: var(--md-sys-typescale-display-medium);
      animation: morph 1.4s var(--md-sys-motion-spring-slow-spatial) infinite alternate;
    }
    @keyframes morph {
      to {
        border-radius: var(--md-sys-shape-corner-full);
        rotate: 90deg;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .logo {
        animation: none;
      }
    }
  `;

  override async firstUpdated(): Promise<void> {
    const outcome = await loadSystemInfo().then(
      (info): BootOutcome => ({ online: true, info }),
      (cause: unknown): BootOutcome => {
        errorChannel.report(cause);
        return { online: false };
      },
    );
    this.dispatchEvent(new CustomEvent<BootOutcome>("booted", { detail: outcome, bubbles: true, composed: true }));
  }

  override render() {
    return html`<div class="logo" role="progressbar" aria-label="Avvio di VJ in corso">VJ</div>`;
  }
}

customElements.define("vj-boot-page", VjBootPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-boot-page": VjBootPage;
  }
}
