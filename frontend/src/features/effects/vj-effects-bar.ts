import { LitElement, html } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { ChevronDown, ChevronUp, Gauge, Search, Square, Zap } from "lucide";
import "../../design-system/components/icon/vj-icon.ts";
import { type GroupsState, groupsStore } from "../groups/groups.store.ts";
import type { Fixture } from "../lights/fixtures.service.ts";
import { type LightsState, lightsStore } from "../lights/lights.store.ts";
import type { StageSelection } from "../shell/routes.ts";
import { EFFECTS, QUICK_EFFECT_IDS, findEffect } from "./catalog.ts";
import { MAX_SPEED, MIN_SPEED, type EngineState, effectEngine } from "./effect-engine.ts";
import { fixturesForScope, scopeFromSelection } from "./effect-scope.ts";
import { CATEGORIES, type EffectCategory, type EffectDefinition } from "./effect-types.ts";
import { effectsStyles } from "./effects-styles.ts";

const QUERY_MAX = 40;

export class VjEffectsBar extends LitElement {
  static override properties = {
    selection: { attribute: false },
    lights: { state: true },
    groups: { state: true },
    engine: { state: true },
    scope: { state: true },
    open: { state: true },
    category: { state: true },
    query: { state: true },
  };

  static override styles = effectsStyles;

  declare selection: StageSelection | undefined;
  declare lights: LightsState;
  declare groups: GroupsState;
  declare engine: EngineState;
  declare scope: string;
  declare open: boolean;
  declare category: EffectCategory | "tutti";
  declare query: string;
  #unsubscribe: (() => void)[] = [];

  constructor() {
    super();
    this.selection = undefined;
    this.lights = lightsStore.state;
    this.groups = groupsStore.state;
    this.engine = effectEngine.state;
    this.scope = "all";
    this.open = false;
    this.category = "tutti";
    this.query = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = [
      lightsStore.subscribe((state) => (this.lights = state)),
      groupsStore.subscribe((state) => (this.groups = state)),
      effectEngine.subscribe((state) => (this.engine = state)),
    ];
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe.forEach((stop) => stop());
    this.#unsubscribe = [];
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has("selection")) this.scope = scopeFromSelection(this.selection);
  }

  get #fixtures(): Fixture[] {
    return fixturesForScope(this.scope, this.lights.fixtures, this.groups.groups);
  }

  #toggle(effect: EffectDefinition): void {
    if (this.engine.effect?.id === effect.id) {
      effectEngine.stop();
      return;
    }
    const fixtures = this.#fixtures;
    if (fixtures.length) effectEngine.start(effect, fixtures);
  }

  #visible(): EffectDefinition[] {
    const needle = this.query.trim().toLowerCase();
    return EFFECTS.filter((effect) => (this.category === "tutti" || effect.category === this.category) && effect.name.toLowerCase().includes(needle));
  }

  #chip(effect: EffectDefinition) {
    return html`<button type="button" aria-pressed=${this.engine.effect?.id === effect.id ? "true" : "false"} @click=${() => this.#toggle(effect)}>
      <span class="swatch" style=${styleMap({ background: effect.swatch })}></span>${effect.name}
    </button>`;
  }

  #options() {
    const { fixtures } = this.lights;
    const { groups } = this.groups;
    return html`<option value="all" ?selected=${this.scope === "all"}>Tutte le luci</option>
      ${groups.length
        ? html`<optgroup label="Gruppi">${groups.map((group) => html`<option value=${`group:${group.id}`} ?selected=${this.scope === `group:${group.id}`}>${group.name}</option>`)}</optgroup>`
        : ""}
      ${fixtures.length
        ? html`<optgroup label="Luci singole">${fixtures.map((fixture) => html`<option value=${`light:${fixture.id}`} ?selected=${this.scope === `light:${fixture.id}`}>${fixture.name}</option>`)}</optgroup>`
        : ""}`;
  }

  #browser() {
    const visible = this.#visible();
    return html`<div class="more">
      <div class="tabs" role="group" aria-label="Categorie">
        <button type="button" aria-pressed=${this.category === "tutti" ? "true" : "false"} @click=${() => (this.category = "tutti")}>Tutti (${EFFECTS.length})</button>
        ${CATEGORIES.map(
          (category) => html`<button type="button" aria-pressed=${this.category === category.id ? "true" : "false"} @click=${() => (this.category = category.id)}>${category.label}</button>`,
        )}
        <span class="spacer"></span>
        <label
          ><vj-icon .icon=${Search}></vj-icon>
          <input
            type="search"
            maxlength=${QUERY_MAX}
            placeholder="Cerca effetto"
            aria-label="Cerca effetto"
            .value=${this.query}
            @input=${(event: Event) => (this.query = (event.target as HTMLInputElement).value.slice(0, QUERY_MAX))}
          />
        </label>
      </div>
      ${visible.length ? html`<div class="grid">${visible.map((effect) => this.#chip(effect))}</div>` : html`<p class="empty">Nessun effetto trovato.</p>`}
    </div>`;
  }

  override render() {
    const quick = QUICK_EFFECT_IDS.flatMap((id) => findEffect(id) ?? []);
    return html`<div class="head">
        <span class="title"><vj-icon .icon=${Zap}></vj-icon>Effetti</span>
        <label
          >Agisci su
          <select aria-label="Luci su cui applicare l'effetto" @change=${(event: Event) => (this.scope = (event.target as HTMLSelectElement).value)}>${this.#options()}</select>
        </label>
        <span class="spacer"></span>
        <label title="Velocità dell'effetto">
          <vj-icon .icon=${Gauge}></vj-icon>
          <input
            type="range"
            aria-label="Velocità effetto"
            min=${MIN_SPEED}
            max=${MAX_SPEED}
            step="0.05"
            .value=${String(this.engine.speed)}
            @input=${(event: Event) => effectEngine.setSpeed(Number((event.target as HTMLInputElement).value))}
          />
          ×${this.engine.speed.toFixed(2)}
        </label>
        <button type="button" class="stop" ?disabled=${!this.engine.effect} @click=${() => effectEngine.stop()}><vj-icon .icon=${Square}></vj-icon>Stop</button>
      </div>
      <div class="quick" role="group" aria-label="Effetti rapidi">
        ${quick.map((effect) => this.#chip(effect))}
        <button type="button" aria-expanded=${this.open ? "true" : "false"} @click=${() => (this.open = !this.open)}>
          <vj-icon .icon=${this.open ? ChevronUp : ChevronDown}></vj-icon>Tutti gli effetti (${EFFECTS.length})
        </button>
      </div>
      ${this.open ? this.#browser() : ""}`;
  }
}

customElements.define("vj-effects-bar", VjEffectsBar);

declare global {
  interface HTMLElementTagNameMap {
    "vj-effects-bar": VjEffectsBar;
  }
}
