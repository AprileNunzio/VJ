import { LitElement, css, html } from "lit";
import "../../design-system/components/snackbar/vj-snackbar.ts";
import "../boot/vj-boot-page.ts";
import "../controllers/vj-controllers-page.ts";
import "../mixer/vj-mixer-page.ts";
import "../stage/vj-stage-page.ts";
import "../sync/vj-sync-page.ts";
import "../system/vj-system-page.ts";
import "./vj-top-bar.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { startShowSync } from "../animations/show/sync.ts";
import type { BootOutcome } from "../boot/boot.service.ts";
import { startLightSync } from "../lights/light-sync.ts";
import "../login/vj-login-page.ts";
import "../login/vj-password-banner.ts";
import "../output/vj-output-page.ts";
import "../animations/pages/vj-gallery-page.ts";
import { UNAUTHORIZED_EVENT } from "../../core/ipc/session.ts";
import { resolveLocation, type AppLocation } from "./routes.ts";

export class VjShell extends LitElement {
  static override properties = {
    boot: { state: true },
    location: { state: true },
  };

  static override styles = css`
    :host {
      display: block;
      height: 100dvh;
    }
    .layout {
      display: grid;
      height: 100%;
      grid-template-rows: auto auto minmax(0, 1fr);
    }
    main {
      min-height: 0;
      overflow-y: auto;
      padding: var(--vj-pane-margin);
      padding-bottom: calc(var(--vj-pane-margin) + env(safe-area-inset-bottom));
    }
    @media (min-width: 840px) {
      main {
        overflow: hidden;
      }
    }
  `;

  declare boot: BootOutcome | undefined;
  declare location: AppLocation;
  readonly #onHashChange = (): void => {
    this.location = resolveLocation(globalThis.location.hash);
  };

  constructor() {
    super();
    this.boot = undefined;
    this.location = resolveLocation(globalThis.location.hash);
  }

  #stopSync: (() => void) | undefined;

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has("boot")) return;
    this.#stopSync?.();
    this.#stopSync = undefined;
    if (!this.boot?.online) return;
    Promise.all([startShowSync(), startLightSync()])
      .then((stops) => {
        this.#stopSync = () => stops.forEach((stop) => stop());
      })
      .catch((cause: unknown) => errorChannel.report(cause));
  }

  readonly #onUnauthorized = (): void => {
    this.boot = { online: false, needsLogin: true };
  };

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("hashchange", this.#onHashChange);
    window.addEventListener(UNAUTHORIZED_EVENT, this.#onUnauthorized);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("hashchange", this.#onHashChange);
    window.removeEventListener(UNAUTHORIZED_EVENT, this.#onUnauthorized);
  }

  #page(online: boolean) {
    const { selection, route } = this.location;
    switch (route.id) {
      case "sync":
        return html`<vj-sync-page></vj-sync-page>`;
      case "system":
        return html`<vj-system-page ?online=${online} section=${this.location.section ?? ""}></vj-system-page>`;
      case "controllers":
        return html`<vj-controllers-page></vj-controllers-page>`;
      case "mixer":
        return html`<vj-mixer-page></vj-mixer-page>`;
      case "gallery":
        return html`<vj-gallery-page></vj-gallery-page>`;
      default:
        return html`<vj-stage-page .selection=${selection}></vj-stage-page>`;
    }
  }

  override render() {
    const snackbar = html`<vj-snackbar></vj-snackbar>`;
    if (!this.boot) {
      return html`<vj-boot-page @booted=${(event: CustomEvent<BootOutcome>) => (this.boot = event.detail)}></vj-boot-page>${snackbar}`;
    }
    if (!this.boot.online && this.boot.needsLogin) {
      return html`<vj-login-page @booted=${(event: CustomEvent<BootOutcome>) => (this.boot = event.detail)}></vj-login-page>${snackbar}`;
    }
    if (this.location.output && this.boot.online) return html`<vj-output-page></vj-output-page>${snackbar}`;
    return html`<div class="layout">
        <vj-top-bar selected=${this.location.route.id} ?online=${this.boot.online}></vj-top-bar>
        ${this.boot.online ? html`<vj-password-banner></vj-password-banner>` : html`<div></div>`}
        <main>${this.#page(this.boot.online)}</main>
      </div>
      ${snackbar}`;
  }
}

customElements.define("vj-shell", VjShell);

declare global {
  interface HTMLElementTagNameMap {
    "vj-shell": VjShell;
  }
}
