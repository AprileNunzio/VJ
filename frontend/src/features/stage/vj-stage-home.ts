import { LitElement, css, html } from "lit";
import { ArrowRight, LampCeiling, Projector } from "lucide";
import type { IconNode } from "lucide";
import "../../design-system/components/icon/vj-icon.ts";
import { type GroupsState, groupsStore } from "../groups/groups.store.ts";
import { type LightsState, lightsStore } from "../lights/lights.store.ts";
import { type ProjectorsState, projectorsStore } from "../projectors/projectors.store.ts";

export class VjStageHome extends LitElement {
  static override properties = {
    lights: { state: true },
    groups: { state: true },
    projectors: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-4);
      align-content: start;
      max-width: 62rem;
      margin-inline: auto;
      padding-top: var(--vj-space-4);
    }
    h1 {
      margin: 0;
      font: var(--md-sys-typescale-headline-large);
    }
    .lead {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
    }
    .cards {
      display: grid;
      gap: var(--vj-space-4);
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    }
    a.card {
      position: relative;
      display: grid;
      gap: var(--vj-space-3);
      align-content: start;
      padding: var(--vj-space-5);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-extra-large);
      background:
        radial-gradient(circle at 100% 0%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 55%),
        var(--md-sys-color-surface-container);
      box-shadow: var(--vj-elevation-1);
      color: inherit;
      text-decoration: none;
      transition: border-color 150ms ease, transform 150ms ease;
    }
    a.card:hover {
      border-color: var(--accent);
      transform: translateY(-2px);
    }
    a.card:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 3px;
    }
    .tile {
      --vj-icon-size: 1.75rem;
      display: grid;
      place-items: center;
      width: 3.25rem;
      height: 3.25rem;
      border-radius: var(--md-sys-shape-corner-large);
      background: color-mix(in srgb, var(--accent) 18%, var(--md-sys-color-surface-container-highest));
      color: var(--accent);
    }
    h2 {
      margin: 0;
      font: var(--md-sys-typescale-headline-small);
    }
    p {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
    }
    .stats {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-2);
    }
    .stat {
      padding: var(--vj-space-1) var(--vj-space-3);
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-surface-container-highest);
      font: var(--md-sys-typescale-label-medium);
    }
    .go {
      --vj-icon-size: 1rem;
      position: absolute;
      inset: var(--vj-space-4) var(--vj-space-4) auto auto;
      color: var(--md-sys-color-on-surface-variant);
    }
  `;

  declare lights: LightsState;
  declare groups: GroupsState;
  declare projectors: ProjectorsState;
  #unsubscribe: (() => void)[] = [];

  constructor() {
    super();
    this.lights = lightsStore.state;
    this.groups = groupsStore.state;
    this.projectors = projectorsStore.state;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = [
      lightsStore.subscribe((state) => (this.lights = state)),
      groupsStore.subscribe((state) => (this.groups = state)),
      projectorsStore.subscribe((state) => (this.projectors = state)),
    ];
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe.forEach((stop) => stop());
    this.#unsubscribe = [];
  }

  #card(href: string, icon: IconNode, accent: string, title: string, text: string, stats: readonly string[]) {
    return html`<a class="card" href=${href} style=${`--accent:${accent}`}>
      <vj-icon class="go" .icon=${ArrowRight}></vj-icon>
      <span class="tile"><vj-icon .icon=${icon}></vj-icon></span>
      <h2>${title}</h2>
      <p>${text}</p>
      <span class="stats">${stats.map((stat) => html`<span class="stat">${stat}</span>`)}</span>
    </a>`;
  }

  override render() {
    const projectors = this.projectors.projectors.length;
    const lights = this.lights.fixtures.length;
    const groups = this.groups.groups.length;
    return html`<div>
        <h1>Palco</h1>
        <p class="lead">Cosa vuoi gestire?</p>
      </div>
      <div class="cards">
        ${this.#card("#/stage/projectors", Projector, "var(--md-sys-color-secondary)", "Videoproiettori", "Scegli lo schermo, crea le zone, componi la scaletta e il video.", [
          `${projectors} ${projectors === 1 ? "proiettore" : "proiettori"}`,
        ])}
        ${this.#card("#/stage/lights", LampCeiling, "var(--md-sys-color-primary)", "Luci", "Luci, gruppi e scene di colore e posizione, con controllo di precisione.", [
          `${lights} ${lights === 1 ? "luce" : "luci"}`,
          `${groups} ${groups === 1 ? "gruppo" : "gruppi"}`,
        ])}
      </div>`;
  }
}

customElements.define("vj-stage-home", VjStageHome);

declare global {
  interface HTMLElementTagNameMap {
    "vj-stage-home": VjStageHome;
  }
}
