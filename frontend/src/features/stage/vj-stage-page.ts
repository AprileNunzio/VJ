import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { followLight } from "../lights/light-sync.ts";
import { lightsStore } from "../lights/lights.store.ts";
import "../lights/vj-light-form.ts";
import "../lights/vj-light-inspector.ts";
import "../nodes/vj-nodes-page.ts";
import { projectorsStore } from "../projectors/projectors.store.ts";
import "../projectors/vj-projector-inspector.ts";
import type { StageSelection } from "../shell/routes.ts";
import "../scenes/vj-scene-bar.ts";
import "./vj-stage-sidebar.ts";

export class VjStagePage extends LitElement {
  static override properties = {
    selection: { attribute: false },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-3);
      min-height: 100%;
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto minmax(0, 1fr);
      align-content: start;
    }
    vj-scene-bar {
      grid-column: 1 / -1;
    }
    aside,
    .inspector {
      min-height: 0;
      padding: var(--vj-space-3);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container-low);
    }
    aside {
      display: grid;
    }
    .inspector {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      gap: var(--vj-space-2);
    }
    .back {
      justify-self: start;
      color: var(--md-sys-color-primary);
      font: var(--md-sys-typescale-label-large);
      text-decoration: none;
    }
    .welcome {
      display: grid;
      align-content: center;
      justify-items: center;
      gap: var(--vj-space-2);
      text-align: center;
      color: var(--md-sys-color-on-surface-variant);
    }
    .welcome h2 {
      margin: 0;
      font: var(--md-sys-typescale-title-large);
      color: var(--md-sys-color-on-surface);
    }
    .welcome p {
      margin: 0;
      max-width: 42ch;
    }
    .new {
      display: grid;
      align-content: start;
      gap: var(--vj-space-3);
      max-width: 48rem;
    }
    .new h2 {
      margin: 0;
      font: var(--md-sys-typescale-title-large);
    }
    .new p {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
    }
    :host([selected]) aside,
    :host(:not([selected])) .inspector {
      display: none;
    }
    @media (min-width: 840px) {
      :host {
        height: 100%;
        min-height: 0;
        grid-template-columns: var(--vj-nav-width) minmax(0, 1fr);
      }
      .inspector {
        overflow: auto;
        overscroll-behavior: contain;
      }
      :host([selected]) aside {
        display: grid;
      }
      :host(:not([selected])) .inspector {
        display: grid;
      }
      .back {
        display: none;
      }
      .inspector {
        grid-template-rows: minmax(0, 1fr);
      }
    }
  `;

  declare selection: StageSelection | undefined;

  constructor() {
    super();
    this.selection = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#load(lightsStore.refresh());
    this.#load(projectorsStore.refresh());
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has("selection")) return;
    this.toggleAttribute("selected", this.selection !== undefined);
    if (this.selection?.kind === "light") followLight(this.selection.id);
    const previous = changed.get("selection") as StageSelection | undefined;
    if (previous?.kind === "new-projector") this.#load(projectorsStore.refresh());
  }

  #load(task: Promise<void>): void {
    task.catch((cause: unknown) => errorChannel.report(cause));
  }

  #inspector() {
    const selection = this.selection;
    switch (selection?.kind) {
      case "projector":
        return html`<vj-projector-inspector projector-id=${selection.id} tab=${selection.tab}></vj-projector-inspector>`;
      case "light":
        return selection.editing
          ? html`<vj-light-form fixture-id=${selection.id}></vj-light-form>`
          : html`<vj-light-inspector fixture-id=${selection.id}></vj-light-inspector>`;
      case "new-light":
        return html`<vj-light-form></vj-light-form>`;
      case "new-projector":
        return html`<div class="new">
          <h2>Aggiungi proiettore</h2>
          <p>I proiettori e i monitor collegati a questo computer compaiono da soli in «Questo computer». Qui aggiungi un altro PC con VJ in rete.</p>
          <vj-nodes-page></vj-nodes-page>
        </div>`;
      default:
        return html`<div class="welcome">
          <h2>Scegli cosa modificare</h2>
          <p>A sinistra trovi tutti i proiettori e tutte le luci. Clicca un nome per modificarlo, oppure usa + per aggiungerne uno.</p>
        </div>`;
    }
  }

  override render() {
    return html`<vj-scene-bar></vj-scene-bar>
      <aside aria-label="Proiettori e luci"><vj-stage-sidebar .selection=${this.selection}></vj-stage-sidebar></aside>
      <section class="inspector" aria-label="Modifica">
        <a class="back" href="#/stage">← Elenco</a>
        ${this.#inspector()}
      </section>`;
  }
}

customElements.define("vj-stage-page", VjStagePage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-stage-page": VjStagePage;
  }
}
