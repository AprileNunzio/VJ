import { LitElement, css, html } from "lit";
import "../../design-system/components/navigation/vj-adaptive-nav.ts";
import "../../design-system/components/snackbar/vj-snackbar.ts";
import "../boot/vj-boot-page.ts";
import "../controllers/vj-controllers-page.ts";
import "../library/vj-library-page.ts";
import "../mixer/vj-mixer-page.ts";
import "../lights/vj-lights-page.ts";
import "../nodes/vj-nodes-page.ts";
import "../video/vj-video-page.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { startShowSync } from "../animations/show/sync.ts";
import type { BootOutcome } from "../boot/boot.service.ts";
import "../login/vj-login-page.ts";
import "../animations/pages/vj-gallery-page.ts";
import "../animations/pages/vj-show-page.ts";
import "../modules/vj-modules-page.ts";
import "../placeholder/vj-placeholder-page.ts";
import { UNAUTHORIZED_EVENT } from "../../core/ipc/session.ts";
import { ROUTES, resolveRoute, type RouteDefinition } from "./routes.ts";

export class VjShell extends LitElement {
  static override properties = {
    boot: { state: true },
    route: { state: true },
  };

  static override styles = css`
    :host {
      display: block;
      height: 100dvh;
    }
    .layout {
      display: grid;
      height: 100%;
      grid-template-rows: 1fr auto;
      grid-template-areas: "content" "nav";
    }
    vj-adaptive-nav {
      grid-area: nav;
    }
    main {
      grid-area: content;
      overflow-y: auto;
      padding: var(--vj-pane-margin);
      padding-top: calc(var(--vj-pane-margin) + env(safe-area-inset-top));
    }
    .content {
      max-width: 1440px;
      margin-inline: auto;
    }
    @media (min-width: 600px) {
      .layout {
        grid-template-rows: 1fr;
        grid-template-columns: auto 1fr;
        grid-template-areas: "nav content";
      }
    }
  `;

  declare boot: BootOutcome | undefined;
  declare route: RouteDefinition;
  readonly #onHashChange = (): void => {
    this.route = resolveRoute(location.hash);
  };

  constructor() {
    super();
    this.boot = undefined;
    this.route = resolveRoute(location.hash);
  }

  #stopSync: (() => void) | undefined;

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has("boot")) return;
    this.#stopSync?.();
    this.#stopSync = undefined;
    if (!this.boot?.online) return;
    startShowSync()
      .then((stop) => {
        this.#stopSync = stop;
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

  #navigate(event: CustomEvent<string>): void {
    location.hash = `/${event.detail}`;
  }

  #page(online: boolean) {
    if (this.route.upcoming) {
      return html`<vj-placeholder-page headline=${this.route.label} supporting=${this.route.upcoming}></vj-placeholder-page>`;
    }
    switch (this.route.id) {
      case "nodes":
        return html`<vj-nodes-page></vj-nodes-page>`;
      case "video":
        return html`<vj-video-page></vj-video-page>`;
      case "lights":
        return html`<vj-lights-page></vj-lights-page>`;
      case "controllers":
        return html`<vj-controllers-page></vj-controllers-page>`;
      case "mixer":
        return html`<vj-mixer-page></vj-mixer-page>`;
      case "library":
        return html`<vj-library-page></vj-library-page>`;
      case "gallery":
        return html`<vj-gallery-page></vj-gallery-page>`;
      case "show":
        return html`<vj-show-page></vj-show-page>`;
      default:
        return html`<vj-modules-page ?online=${online}></vj-modules-page>`;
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
    return html`<div class="layout">
        <vj-adaptive-nav .items=${ROUTES} selected=${this.route.id} @navigate=${this.#navigate}></vj-adaptive-nav>
        <main><div class="content">${this.#page(this.boot.online)}</div></main>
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
