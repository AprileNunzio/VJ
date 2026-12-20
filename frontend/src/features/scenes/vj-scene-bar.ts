import { LitElement, css, html } from "lit";
import { Clapperboard, Crosshair, Palette, Timer } from "lucide";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/icon/vj-icon.ts";
import type { LightGroup } from "../groups/groups.service.ts";
import { type GroupsState, groupsStore } from "../groups/groups.store.ts";
import type { Fixture } from "../lights/fixtures.service.ts";
import { type LightsState, lightsStore } from "../lights/lights.store.ts";
import type { StageSelection } from "../shell/routes.ts";
import { BUILTIN_COLORS, BUILTIN_POSITIONS } from "./builtin-scenes.ts";
import { captureValues, hasCapable, runBuiltinColor, runBuiltinPosition, runSaved } from "./scene-actions.ts";
import { parseScope, resolveScope } from "./scene-scope.ts";
import { MAX_SCENES, type Scene, type SceneKind, type SceneScope, loadScenes, saveScenes, sceneId } from "./scenes.service.ts";
import "./vj-scene-strip.ts";

const FADES: readonly number[] = [0, 0.5, 1, 2, 3, 5, 10];

const scopeFromSelection = (selection: StageSelection | undefined): string => {
  if (selection?.kind === "light") return `light:${selection.id}`;
  if (selection?.kind === "group") return `group:${selection.id}`;
  return "all";
};

export class VjSceneBar extends LitElement {
  static override properties = {
    selection: { attribute: false },
    scenes: { state: true },
    lights: { state: true },
    groups: { state: true },
    fade: { state: true },
    scope: { state: true },
    active: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-1);
      min-width: 0;
      padding: var(--vj-space-2) var(--vj-space-3);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container-low);
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--vj-space-2);
    }
    .title {
      --vj-icon-size: 0.9375rem;
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-2);
      font: var(--md-sys-typescale-label-medium);
      color: var(--md-sys-color-on-surface-variant);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .spacer {
      flex: 1;
    }
    label {
      --vj-icon-size: 0.875rem;
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-1);
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-label-medium);
    }
    select {
      box-sizing: border-box;
      min-height: 1.75rem;
      max-width: 14rem;
      padding-inline: var(--vj-space-2);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-small);
      background: var(--md-sys-color-surface-container-high);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-label-medium);
    }
    select:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 1px;
    }
  `;

  declare selection: StageSelection | undefined;
  declare scenes: readonly Scene[];
  declare lights: LightsState;
  declare groups: GroupsState;
  declare fade: number;
  declare scope: string;
  declare active: string;
  #unsubscribe: (() => void)[] = [];

  constructor() {
    super();
    this.selection = undefined;
    this.scenes = [];
    this.lights = lightsStore.state;
    this.groups = groupsStore.state;
    this.fade = 1;
    this.scope = "all";
    this.active = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = [lightsStore.subscribe((state) => (this.lights = state)), groupsStore.subscribe((state) => (this.groups = state))];
    loadScenes()
      .then((scenes) => (this.scenes = scenes))
      .catch((cause: unknown) => errorChannel.report(cause));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe.forEach((stop) => stop());
    this.#unsubscribe = [];
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has("selection")) this.scope = scopeFromSelection(this.selection);
  }

  get #scope(): SceneScope {
    return parseScope(this.scope);
  }

  get #fixtures(): Fixture[] {
    return resolveScope(this.#scope, this.lights.fixtures, this.groups.groups);
  }

  get #fadeMs(): number {
    return this.fade * 1000;
  }

  async #persist(scenes: readonly Scene[]): Promise<void> {
    try {
      await saveScenes(scenes);
      this.scenes = scenes;
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  #save(kind: SceneKind, name: string): void {
    const scene: Scene = { id: sceneId(), name, kind, scope: this.#scope, values: captureValues(kind, this.#fixtures) };
    if (!Object.keys(scene.values).length) return;
    this.active = scene.id;
    void this.#persist([...this.scenes, scene].slice(-MAX_SCENES));
  }

  #apply(id: string): void {
    const scene = this.scenes.find((candidate) => candidate.id === id);
    if (!scene) return;
    this.active = id;
    runSaved(scene, this.lights.fixtures, this.#fadeMs);
  }

  #remove(id: string): void {
    void this.#persist(this.scenes.filter((scene) => scene.id !== id));
  }

  #options(groups: readonly LightGroup[]) {
    return html`<option value="all" ?selected=${this.scope === "all"}>Tutte le luci</option>
      ${groups.length
        ? html`<optgroup label="Gruppi">${groups.map((group) => html`<option value=${`group:${group.id}`} ?selected=${this.scope === `group:${group.id}`}>${group.name}</option>`)}</optgroup>`
        : ""}
      ${this.lights.fixtures.length
        ? html`<optgroup label="Luci singole">
            ${this.lights.fixtures.map((fixture) => html`<option value=${`light:${fixture.id}`} ?selected=${this.scope === `light:${fixture.id}`}>${fixture.name}</option>`)}
          </optgroup>`
        : ""}`;
  }

  #strip(kind: SceneKind) {
    const colors = kind === "color";
    const fixtures = this.#fixtures;
    return html`<vj-scene-strip
      label=${colors ? "Colore" : "Posizione"}
      .icon=${colors ? Palette : Crosshair}
      .presets=${colors
        ? BUILTIN_COLORS.map((scene) => ({ id: scene.id, name: scene.name, swatch: scene.swatch }))
        : BUILTIN_POSITIONS.map((scene) => ({ id: scene.id, name: scene.name }))}
      .saved=${this.scenes.filter((scene) => scene.kind === kind)}
      .active=${this.active}
      ?canSave=${hasCapable(kind, fixtures)}
      @preset=${(event: CustomEvent<string>) => {
        this.active = event.detail;
        if (colors) {
          const scene = BUILTIN_COLORS.find((candidate) => candidate.id === event.detail);
          if (scene) runBuiltinColor(scene, fixtures, this.#fadeMs);
          return;
        }
        const scene = BUILTIN_POSITIONS.find((candidate) => candidate.id === event.detail);
        if (scene) runBuiltinPosition(scene, fixtures, this.#fadeMs);
      }}
      @apply=${(event: CustomEvent<string>) => this.#apply(event.detail)}
      @remove=${(event: CustomEvent<string>) => this.#remove(event.detail)}
      @save=${(event: CustomEvent<string>) => this.#save(kind, event.detail)}
    ></vj-scene-strip>`;
  }

  override render() {
    return html`<div class="head">
        <span class="title"><vj-icon .icon=${Clapperboard}></vj-icon>Scene</span>
        <label
          >Agisci su
          <select aria-label="Luci su cui agire" @change=${(event: Event) => (this.scope = (event.target as HTMLSelectElement).value)}>${this.#options(this.groups.groups)}</select>
        </label>
        <span class="spacer"></span>
        <label title="Dissolvenza tra le scene">
          <vj-icon .icon=${Timer}></vj-icon>
          <select aria-label="Dissolvenza" @change=${(event: Event) => (this.fade = Number((event.target as HTMLSelectElement).value))}>
            ${FADES.map((value) => html`<option value=${String(value)} ?selected=${value === this.fade}>${value === 0 ? "Istantaneo" : `${value} s`}</option>`)}
          </select>
        </label>
      </div>
      ${this.#strip("color")} ${this.#strip("position")}`;
  }
}

customElements.define("vj-scene-bar", VjSceneBar);

declare global {
  interface HTMLElementTagNameMap {
    "vj-scene-bar": VjSceneBar;
  }
}
