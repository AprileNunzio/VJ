import { LitElement, css, html } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { Clapperboard, Plus, Timer, X } from "lucide";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/icon/vj-icon.ts";
import type { Fixture } from "../lights/fixtures.service.ts";
import { type LightsState, lightsStore } from "../lights/lights.store.ts";
import { BUILTIN_SCENES, type BuiltinScene, builtinTarget } from "./builtin-scenes.ts";
import { runScene, snapshot } from "./scene-runner.ts";
import { MAX_SCENES, SCENE_NAME_MAX, type Scene, loadScenes, saveScenes, sceneId } from "./scenes.service.ts";

const FADES: readonly number[] = [0, 0.5, 1, 2, 3, 5, 10];

export class VjSceneBar extends LitElement {
  static override properties = {
    scenes: { state: true },
    lights: { state: true },
    fade: { state: true },
    naming: { state: true },
    active: { state: true },
  };

  static override styles = css`
    :host {
      display: flex;
      align-items: center;
      gap: var(--vj-space-2);
      min-width: 0;
      padding: var(--vj-space-2) var(--vj-space-3);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container-low);
    }
    .label {
      --vj-icon-size: 0.9375rem;
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-2);
      flex: none;
      font: var(--md-sys-typescale-label-medium);
      color: var(--md-sys-color-on-surface-variant);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .strip {
      display: flex;
      flex: 1;
      gap: var(--vj-space-1);
      min-width: 0;
      overflow-x: auto;
      scrollbar-width: thin;
      padding-block: 2px;
    }
    .chip {
      display: inline-flex;
      flex: none;
    }
    button,
    select,
    input {
      --vj-icon-size: 0.8125rem;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-1);
      flex: none;
      min-height: 1.75rem;
      padding-inline: var(--vj-space-2);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-small);
      background: var(--md-sys-color-surface-container-high);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-label-medium);
      cursor: pointer;
      white-space: nowrap;
    }
    button:hover {
      background: var(--md-sys-color-surface-container-highest);
    }
    button[aria-pressed="true"] {
      border-color: var(--md-sys-color-primary);
      box-shadow: var(--vj-glow);
    }
    button:focus-visible,
    select:focus-visible,
    input:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 1px;
    }
    .swatch {
      width: 0.625rem;
      height: 0.625rem;
      border-radius: 50%;
      border: 1px solid rgb(255 255 255 / 0.25);
    }
    .custom button:first-child {
      border-start-end-radius: 0;
      border-end-end-radius: 0;
    }
    .custom button.delete {
      border-inline-start: none;
      border-start-start-radius: 0;
      border-end-start-radius: 0;
      color: var(--md-sys-color-on-surface-variant);
      padding-inline: var(--vj-space-1);
    }
    .add {
      border-style: dashed;
      color: var(--md-sys-color-primary);
    }
    input {
      width: 8rem;
      cursor: text;
    }
    .fade {
      --vj-icon-size: 0.875rem;
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-1);
      flex: none;
      color: var(--md-sys-color-on-surface-variant);
    }
    @media (max-width: 599px) {
      .label span {
        display: none;
      }
    }
  `;

  declare scenes: readonly Scene[];
  declare lights: LightsState;
  declare fade: number;
  declare naming: boolean;
  declare active: string;
  #unsubscribe: (() => void) | undefined;

  constructor() {
    super();
    this.scenes = [];
    this.lights = lightsStore.state;
    this.fade = 1;
    this.naming = false;
    this.active = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = lightsStore.subscribe((state) => (this.lights = state));
    loadScenes()
      .then((scenes) => (this.scenes = scenes))
      .catch((cause: unknown) => errorChannel.report(cause));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe?.();
  }

  override updated(): void {
    if (this.naming) this.renderRoot.querySelector("input")?.focus();
  }

  #builtin(scene: BuiltinScene): void {
    this.active = scene.id;
    runScene(new Map(this.lights.fixtures.map((fixture) => [fixture, builtinTarget(scene, fixture)] as const)), this.fade * 1000);
  }

  #custom(scene: Scene): void {
    this.active = scene.id;
    const targets = new Map<Fixture, readonly number[]>();
    this.lights.fixtures.forEach((fixture) => {
      const levels = scene.levels[fixture.id];
      if (levels) targets.set(fixture, levels);
    });
    runScene(targets, this.fade * 1000);
  }

  async #persist(scenes: readonly Scene[]): Promise<void> {
    try {
      await saveScenes(scenes);
      this.scenes = scenes;
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  #save(name: string): void {
    if (!this.naming) return;
    this.naming = false;
    const trimmed = name.trim().slice(0, SCENE_NAME_MAX);
    if (!trimmed) return;
    const scene: Scene = { id: sceneId(), name: trimmed, levels: snapshot(this.lights.fixtures) };
    void this.#persist([...this.scenes, scene].slice(-MAX_SCENES));
    this.active = scene.id;
  }

  #key(event: KeyboardEvent): void {
    const input = event.target as HTMLInputElement;
    if (event.key === "Enter") this.#save(input.value);
    if (event.key === "Escape") this.naming = false;
  }

  override render() {
    return html`<span class="label"><vj-icon .icon=${Clapperboard}></vj-icon><span>Scene</span></span>
      <div class="strip" role="group" aria-label="Scene">
        ${BUILTIN_SCENES.map(
          (scene) => html`<button type="button" aria-pressed=${this.active === scene.id ? "true" : "false"} @click=${() => this.#builtin(scene)}>
            <span class="swatch" style=${styleMap({ background: scene.swatch })}></span>${scene.name}
          </button>`,
        )}
        ${this.scenes.map(
          (scene) => html`<span class="chip custom">
            <button type="button" aria-pressed=${this.active === scene.id ? "true" : "false"} @click=${() => this.#custom(scene)}>${scene.name}</button>
            <button
              type="button"
              class="delete"
              aria-label=${`Elimina ${scene.name}`}
              @click=${() => void this.#persist(this.scenes.filter((candidate) => candidate.id !== scene.id))}
            >
              <vj-icon .icon=${X}></vj-icon>
            </button>
          </span>`,
        )}
        ${this.naming
          ? html`<input
              type="text"
              maxlength=${SCENE_NAME_MAX}
              placeholder="Nome e Invio"
              aria-label="Nome della scena"
              @keydown=${(event: KeyboardEvent) => this.#key(event)}
              @blur=${(event: FocusEvent) => this.#save((event.target as HTMLInputElement).value)}
            />`
          : this.scenes.length < MAX_SCENES && this.lights.fixtures.length
            ? html`<button type="button" class="add" title="Salva lo stato attuale di tutte le luci" @click=${() => (this.naming = true)}>
                <vj-icon .icon=${Plus}></vj-icon>Salva scena
              </button>`
            : ""}
      </div>
      <label class="fade" title="Dissolvenza tra le scene">
        <vj-icon .icon=${Timer}></vj-icon>
        <select aria-label="Dissolvenza" .value=${String(this.fade)} @change=${(event: Event) => (this.fade = Number((event.target as HTMLSelectElement).value))}>
          ${FADES.map((value) => html`<option value=${String(value)} ?selected=${value === this.fade}>${value === 0 ? "Istantaneo" : `${value} s`}</option>`)}
        </select>
      </label>`;
  }
}

customElements.define("vj-scene-bar", VjSceneBar);

declare global {
  interface HTMLElementTagNameMap {
    "vj-scene-bar": VjSceneBar;
  }
}
