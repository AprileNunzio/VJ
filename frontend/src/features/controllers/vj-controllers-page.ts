import { LitElement, css, html, nothing } from "lit";
import { Grid3x3, type IconNode, Lightbulb, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide";
import "../../design-system/components/icon/vj-icon.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { onKernelEvent } from "../../core/ipc/bridge.ts";
import type { KernelEvent } from "../../core/ipc/contracts.ts";
import { controllerStyles } from "./controller-styles.ts";
import {
  CONTROLLER_ROLES,
  type ConnectedController,
  type ControllerRole,
  type EngineFixture,
  type FixtureList,
  type MappingList,
  type PadPosition,
  ROLE_LABELS,
  type Surface,
  applyLevels,
  deleteMapping,
  loadAllControllers,
  loadControllerRoles,
  loadFixtureList,
  loadMappings,
  loadSurface,
  mappingId,
  samePad,
  saveControllerRole,
  saveMapping,
  selectFixture,
  selectMapping,
} from "./controllers.service.ts";
import "./vj-mapping-editor.ts";
import type { MappingDraft } from "./vj-mapping-editor.ts";
import "./vj-pad-grid.ts";

const FLASH_MS = 250;
const DETECT_MS = 4000;

export class VjControllersPage extends LitElement {
  static override properties = {
    lights: { state: true },
    surface: { state: true },
    mappings: { state: true },
    controllers: { state: true },
    roles: { state: true },
    draft: { state: true },
    position: { state: true },
    flashed: { state: true },
  };

  static override styles = [
    controllerStyles,
    css`
      :host {
        display: grid;
        align-content: start;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--vj-space-3);
        height: 100%;
        overflow: auto;
      }
      .bar,
      .work > * {
        padding: var(--vj-space-3);
        border: 1px solid var(--md-sys-color-outline-variant);
        border-radius: var(--md-sys-shape-corner-large);
        background: var(--md-sys-color-surface-container-low);
      }
      .bar {
        display: flex;
        flex-wrap: wrap;
        gap: var(--vj-space-3) var(--vj-space-5);
      }
      .group {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--vj-space-2);
      }
      .caption {
        --vj-icon-size: 0.9375rem;
        display: inline-flex;
        align-items: center;
        gap: var(--vj-space-1);
        font: var(--md-sys-typescale-label-medium);
        color: var(--md-sys-color-on-surface-variant);
      }
      .dot {
        width: 0.5rem;
        height: 0.5rem;
        border-radius: 50%;
        background: var(--md-sys-color-success);
      }
      .work {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        align-items: start;
        gap: var(--vj-space-3);
      }
      p {
        margin: 0;
        color: var(--md-sys-color-on-surface-variant);
      }
      a {
        color: var(--md-sys-color-primary);
      }
      @media (min-width: 900px) {
        .work.editing {
          grid-template-columns: minmax(0, 1fr) minmax(18rem, 24rem);
        }
      }
    `,
  ];

  declare lights: FixtureList;
  declare surface: Surface;
  declare mappings: MappingList;
  declare controllers: readonly ConnectedController[];
  declare roles: Readonly<Record<string, ControllerRole>>;
  declare draft: MappingDraft | undefined;
  declare position: PadPosition | undefined;
  declare flashed: PadPosition | undefined;
  #stopEvents: (() => void) | undefined;
  #flashTimer: number | undefined;
  #detectTimer: number | undefined;

  constructor() {
    super();
    this.lights = { selected: null, fixtures: [] };
    this.surface = { faders: [], master: null, pads: [] };
    this.mappings = { active: null, mappings: [] };
    this.controllers = [];
    this.roles = {};
    this.draft = undefined;
    this.position = undefined;
    this.flashed = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#refresh();
    void this.#detect();
    this.#detectTimer = window.setInterval(() => void this.#detect(), DETECT_MS);
    void this.#guard(async () => {
      const stop = await onKernelEvent((event) => this.#onEvent(event));
      if (this.isConnected) this.#stopEvents = stop;
      else stop();
    });
  }

  override disconnectedCallback(): void {
    this.#stopEvents?.();
    this.#stopEvents = undefined;
    window.clearInterval(this.#detectTimer);
    window.clearTimeout(this.#flashTimer);
    super.disconnectedCallback();
  }

  get #fixture(): EngineFixture | undefined {
    return this.lights.fixtures.find((fixture) => fixture.id === this.lights.selected);
  }

  async #guard(task: () => Promise<void>): Promise<void> {
    try {
      await task();
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  #refresh(): Promise<void> {
    return this.#guard(async () => {
      [this.lights, this.surface, this.mappings] = await Promise.all([loadFixtureList(), loadSurface(), loadMappings()]);
    });
  }

  #refreshLights(): Promise<void> {
    return this.#guard(async () => {
      this.lights = await loadFixtureList();
    });
  }

  #detect(): Promise<void> {
    return this.#guard(async () => {
      [this.controllers, this.roles] = await Promise.all([loadAllControllers(), loadControllerRoles()]);
    });
  }

  #setRole(controllerId: string, role: ControllerRole): Promise<void> {
    return this.#guard(async () => {
      this.roles = await saveControllerRole(controllerId, role);
    });
  }

  #onEvent(event: KernelEvent): void {
    switch (event.type) {
      case "fixtureSelected":
        if (event.fixture !== this.lights.selected) this.#close();
        void this.#refresh();
        break;
      case "surfaceChanged":
        void this.#refresh();
        break;
      case "fixtureChanged":
        if (this.draft) void this.#refreshLights();
        break;
      case "cellTriggered":
        this.#flash(event.cell);
        if (this.draft) this.position = event.cell;
        break;
    }
  }

  #flash(position: PadPosition): void {
    this.flashed = position;
    window.clearTimeout(this.#flashTimer);
    this.#flashTimer = window.setTimeout(() => (this.flashed = undefined), FLASH_MS);
  }

  #open(draft: MappingDraft): void {
    this.draft = draft;
    this.position = undefined;
    void this.#refreshLights();
  }

  #close(): void {
    this.draft = undefined;
    this.position = undefined;
  }

  #press(position: PadPosition): void {
    if (this.draft) {
      this.position = position;
      return;
    }
    const pad = this.surface.pads.find((candidate) => samePad(candidate, position));
    const fixture = this.#fixture;
    if (!pad || !fixture) return;
    this.#flash(position);
    void this.#guard(() => applyLevels(fixture.id, pad.levels));
  }

  #save(): Promise<void> {
    return this.#guard(async () => {
      const { draft } = this;
      if (!draft) return;
      await saveMapping(draft.id, draft.name.trim(), draft.surface);
      await selectMapping(draft.id);
      this.#close();
      await this.#refresh();
    });
  }

  #run(action: () => Promise<void>): void {
    void this.#guard(async () => {
      await action();
      await this.#refresh();
    });
  }

  #caption(icon: IconNode, label: string) {
    return html`<span class="caption"><vj-icon .icon=${icon}></vj-icon>${label}</span>`;
  }

  #chip(label: string, pressed: boolean, action: () => Promise<void>) {
    return html`<button
      type="button"
      class="chip"
      aria-pressed=${pressed ? "true" : "false"}
      ?disabled=${this.draft !== undefined}
      @click=${() => this.#run(action)}
    >${label}</button>`;
  }

  #controllerBar() {
    return html`<div class="group" role="group" aria-label="Controller">
      ${this.#caption(Grid3x3, "Controller")}
      ${this.controllers.length
        ? this.controllers.map((controller) => {
            const role: ControllerRole = this.roles[controller.id] ?? "lights";
            return html`<div class="group">
              <span class="chip"><span class="dot"></span>${controller.name} · ${controller.nodeName}</span>
              ${CONTROLLER_ROLES.map(
                (candidate) => html`<button
                  type="button"
                  class="chip"
                  aria-pressed=${candidate === role ? "true" : "false"}
                  @click=${() => void this.#setRole(controller.id, candidate)}
                >${ROLE_LABELS[candidate]}</button>`,
              )}
            </div>`;
          })
        : html`<p>Collega un controller MIDI a un qualsiasi nodo: compare qui automaticamente.</p>`}
    </div>`;
  }

  #lightBar(fixture: EngineFixture) {
    return html`<div class="group" role="group" aria-label="Luce comandata">
      ${this.#caption(Lightbulb, "Luce")}
      ${this.lights.fixtures.map((light) => this.#chip(light.name, light.id === fixture.id, () => selectFixture(light.id)))}
    </div>`;
  }

  #mappingBar() {
    const { active, mappings } = this.mappings;
    const current = mappings.find((mapping) => mapping.id === active);
    return html`<div class="group" role="group" aria-label="Mappatura">
      ${this.#caption(SlidersHorizontal, "Mappatura")}
      ${this.#chip("Predefinita", active === null, () => selectMapping(null))}
      ${mappings.map((mapping) => this.#chip(mapping.name, mapping.id === active, () => selectMapping(mapping.id)))}
      <button
        type="button"
        class="chip add"
        ?disabled=${this.draft !== undefined}
        @click=${() => this.#open({ id: mappingId(), name: "Mia mappatura", surface: this.surface })}
      >
        <vj-icon .icon=${Plus}></vj-icon>Nuova
      </button>
      ${current && !this.draft
        ? html`<button type="button" class="chip" aria-label="Modifica mappatura" title="Modifica" @click=${() => this.#open(current)}>
              <vj-icon .icon=${Pencil}></vj-icon>
            </button>
            <button
              type="button"
              class="chip"
              aria-label="Elimina mappatura"
              title="Elimina"
              @click=${() => this.#run(() => deleteMapping(current.id))}
            >
              <vj-icon .icon=${Trash2}></vj-icon>
            </button>`
        : nothing}
    </div>`;
  }

  #workspace(fixture: EngineFixture) {
    const { draft } = this;
    return html`<div class="work ${draft ? "editing" : ""}">
      <div>
        <vj-pad-grid
          .surface=${draft?.surface ?? this.surface}
          .selected=${this.position}
          .flashed=${this.flashed}
          @padpress=${(event: CustomEvent<PadPosition>) => this.#press(event.detail)}
        ></vj-pad-grid>
      </div>
      ${draft
        ? html`<vj-mapping-editor
            .draft=${draft}
            .fixture=${fixture}
            .position=${this.position}
            @draftchange=${(event: CustomEvent<MappingDraft>) => (this.draft = event.detail)}
            @save=${() => void this.#save()}
            @cancel=${() => this.#close()}
          ></vj-mapping-editor>`
        : nothing}
    </div>`;
  }

  override render() {
    const fixture = this.#fixture;
    return html`
      <div class="bar">${this.#controllerBar()} ${fixture ? html`${this.#lightBar(fixture)} ${this.#mappingBar()}` : nothing}</div>
      ${fixture
        ? this.#workspace(fixture)
        : html`<p>Aggiungi prima una luce dal <a href="#/stage/new-light">Palco &gt; Luci</a>: la mappatura si prepara da sola.</p>`}
    `;
  }
}

customElements.define("vj-controllers-page", VjControllersPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-controllers-page": VjControllersPage;
  }
}
