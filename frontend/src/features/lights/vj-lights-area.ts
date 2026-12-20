import { LitElement, css, html, nothing } from "lit";
import { ArrowLeft, LampCeiling } from "lucide";
import "../../design-system/components/icon/vj-icon.ts";
import "../effects/vj-effects-bar.ts";
import "../groups/vj-group-form.ts";
import "../groups/vj-group-inspector.ts";
import "../scenes/vj-scene-bar.ts";
import type { StageSelection } from "../shell/routes.ts";
import { areaStyles } from "../stage/area-styles.ts";
import "./vj-light-form.ts";
import "./vj-light-inspector.ts";
import "./vj-lights-sidebar.ts";

export class VjLightsArea extends LitElement {
  static override properties = {
    selection: { attribute: false },
  };

  static override styles = [
    areaStyles,
    css`
      :host([focus]) {
        grid-template-rows: auto minmax(0, 1fr);
      }
      .tools {
        grid-column: 1 / -1;
        display: grid;
        gap: var(--vj-space-2);
        min-width: 0;
      }
    `,
  ];

  declare selection: StageSelection | undefined;

  constructor() {
    super();
    this.selection = undefined;
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has("selection")) {
      this.toggleAttribute("detail", this.selection !== undefined && this.selection.kind !== "lights");
      this.toggleAttribute("focus", this.selection?.kind === "light" && !this.selection.editing);
    }
  }

  #inspector() {
    const selection = this.selection;
    switch (selection?.kind) {
      case "light":
        return selection.editing
          ? html`<vj-light-form fixture-id=${selection.id}></vj-light-form>`
          : html`<vj-light-inspector fixture-id=${selection.id}></vj-light-inspector>`;
      case "new-light":
        return html`<vj-light-form></vj-light-form>`;
      case "group":
        return selection.editing
          ? html`<vj-group-form group-id=${selection.id}></vj-group-form>`
          : html`<vj-group-inspector group-id=${selection.id}></vj-group-inspector>`;
      case "new-group":
        return html`<vj-group-form></vj-group-form>`;
      default:
        return html`<div class="welcome">
          <h2>Scegli una luce o un gruppo</h2>
          <p>A sinistra trovi gruppi e luci. Le scene qui sopra agiscono sulla selezione: una luce, un gruppo oppure tutte.</p>
        </div>`;
    }
  }

  override render() {
    return html`<header>
        <a href="#/stage"><vj-icon .icon=${ArrowLeft}></vj-icon>Palco</a>
        <h1><vj-icon .icon=${LampCeiling}></vj-icon>Luci</h1>
      </header>
      ${this.selection?.kind === "light" && !this.selection.editing
        ? nothing
        : html`<div class="tools">
            <vj-scene-bar .selection=${this.selection}></vj-scene-bar>
            <vj-effects-bar .selection=${this.selection}></vj-effects-bar>
          </div>`}
      <aside aria-label="Gruppi e luci"><vj-lights-sidebar .selection=${this.selection}></vj-lights-sidebar></aside>
      <section class="inspector" aria-label="Modifica">
        <a class="back" href="#/stage/lights">← Elenco</a>
        ${this.#inspector()}
      </section>`;
  }
}

customElements.define("vj-lights-area", VjLightsArea);

declare global {
  interface HTMLElementTagNameMap {
    "vj-lights-area": VjLightsArea;
  }
}
