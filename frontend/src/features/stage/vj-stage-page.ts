import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { groupsStore } from "../groups/groups.store.ts";
import { followLight } from "../lights/light-sync.ts";
import { lightsStore } from "../lights/lights.store.ts";
import "../lights/vj-lights-area.ts";
import { projectorsStore } from "../projectors/projectors.store.ts";
import "../projectors/vj-projectors-area.ts";
import type { StageSelection } from "../shell/routes.ts";
import "./vj-stage-home.ts";

const PROJECTOR_KINDS: readonly string[] = ["projectors", "projector", "new-projector"];

export class VjStagePage extends LitElement {
  static override properties = {
    selection: { attribute: false },
  };

  static override styles = css`
    :host {
      display: block;
      height: 100%;
      min-height: 0;
    }
    vj-projectors-area,
    vj-lights-area {
      height: 100%;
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
    this.#load(groupsStore.refresh());
    this.#load(projectorsStore.refresh());
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has("selection")) return;
    if (this.selection?.kind === "light") followLight(this.selection.id);
    const previous = changed.get("selection") as StageSelection | undefined;
    if (previous?.kind === "new-projector") this.#load(projectorsStore.refresh());
  }

  #load(task: Promise<void>): void {
    task.catch((cause: unknown) => errorChannel.report(cause));
  }

  override render() {
    const selection = this.selection;
    if (!selection) return html`<vj-stage-home></vj-stage-home>`;
    return PROJECTOR_KINDS.includes(selection.kind)
      ? html`<vj-projectors-area .selection=${selection}></vj-projectors-area>`
      : html`<vj-lights-area .selection=${selection}></vj-lights-area>`;
  }
}

customElements.define("vj-stage-page", VjStagePage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-stage-page": VjStagePage;
  }
}
