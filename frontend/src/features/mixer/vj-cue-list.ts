import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import { ANIMATIONS, findAnimation } from "../animations/catalog.ts";
import { ZONES_SOURCE_ID } from "./live-mixer.service.ts";

export interface CueItem {
  readonly id: string;
  readonly sourceId: string;
  readonly seconds: number;
  readonly transitionMs: number;
}

const sourceName = (id: string): string => (id === ZONES_SOURCE_ID ? "Zone Palco" : (findAnimation(id)?.name ?? id));

export class VjCueList extends LitElement {
  static override properties = {
    cues: { state: true },
    playing: { state: true },
    currentIndex: { state: true },
    newSource: { state: true },
    newSeconds: { state: true },
  };

  static override styles = css`
    :host {
      display: block;
    }
    .body {
      display: grid;
      gap: var(--vj-space-3);
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--vj-space-2);
    }
    .list {
      display: grid;
      gap: var(--vj-space-1);
    }
    .item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--vj-space-2);
      padding: var(--vj-space-2) var(--vj-space-3);
      border-radius: var(--md-sys-shape-corner-medium);
      background: var(--md-sys-color-surface-container-highest);
      font: var(--md-sys-typescale-body-medium);
    }
    .item[data-active="true"] {
      outline: 2px solid var(--md-sys-color-primary);
      background: var(--md-sys-color-primary-container);
      color: var(--md-sys-color-on-primary-container);
    }
    select,
    input {
      min-height: 2.2rem;
      border-radius: var(--md-sys-shape-corner-full);
      border: 1px solid var(--md-sys-color-outline);
      background: var(--md-sys-color-surface-container-highest);
      color: var(--md-sys-color-on-surface);
      padding-inline: var(--vj-space-3);
      font: var(--md-sys-typescale-body-medium);
    }
    input {
      width: 5.5rem;
    }
  `;

  declare cues: readonly CueItem[];
  declare playing: boolean;
  declare currentIndex: number;
  declare newSource: string;
  declare newSeconds: number;
  #timer: number | undefined;

  constructor() {
    super();
    this.cues = [];
    this.playing = false;
    this.currentIndex = -1;
    this.newSource = ANIMATIONS[0]?.id ?? ZONES_SOURCE_ID;
    this.newSeconds = 15;
  }

  override disconnectedCallback(): void {
    window.clearTimeout(this.#timer);
    super.disconnectedCallback();
  }

  #add(): void {
    const id = `cue-${Date.now().toString(36)}`;
    this.cues = [...this.cues, { id, sourceId: this.newSource, seconds: Math.max(3, this.newSeconds), transitionMs: 1000 }];
  }

  #remove(id: string): void {
    this.cues = this.cues.filter((cue) => cue.id !== id);
    if (!this.cues.length) this.#stop();
  }

  #trigger(index: number): void {
    const cue = this.cues[index];
    if (!cue) return;
    this.currentIndex = index;
    this.dispatchEvent(new CustomEvent<CueItem>("cuetrigger", { detail: cue }));
    window.clearTimeout(this.#timer);
    if (this.playing) {
      this.#timer = window.setTimeout(() => {
        const next = (index + 1) % Math.max(1, this.cues.length);
        this.#trigger(next);
      }, cue.seconds * 1000);
    }
  }

  #togglePlay(): void {
    if (this.playing) {
      this.#stop();
      return;
    }
    if (!this.cues.length) return;
    this.playing = true;
    this.#trigger(this.currentIndex >= 0 ? this.currentIndex : 0);
  }

  #stop(): void {
    this.playing = false;
    window.clearTimeout(this.#timer);
  }

  override render() {
    return html`<vj-card>
      <div class="body">
        <div class="row" style="justify-content: space-between">
          <strong>Cue List (Auto-follow)</strong>
          <div class="row">
            <vj-button variant="filled" ?disabled=${!this.cues.length} @click=${() => this.#togglePlay()}>
              ${this.playing ? "Pausa" : "Avvia sequenza"}
            </vj-button>
            ${this.playing ? html`<vj-button variant="outlined" @click=${() => this.#stop()}>Stop</vj-button>` : ""}
          </div>
        </div>
        <div class="row">
          <select .value=${this.newSource} @change=${(e: Event) => (this.newSource = (e.target as HTMLSelectElement).value)}>
            <option value=${ZONES_SOURCE_ID}>Zone Palco</option>
            ${ANIMATIONS.map((anim) => html`<option value=${anim.id}>${anim.name}</option>`)}
          </select>
          <input
            type="number"
            min="3"
            max="3600"
            .value=${String(this.newSeconds)}
            @change=${(e: Event) => (this.newSeconds = Math.max(3, Number((e.target as HTMLInputElement).value) || 15))}
          />
          <span>sec</span>
          <vj-button variant="tonal" @click=${() => this.#add()}>Aggiungi Cue</vj-button>
        </div>
        <div class="list">
          ${this.cues.map(
            (cue, idx) => html`<div class="item" data-active=${idx === this.currentIndex ? "true" : "false"}>
              <span>${idx + 1}. ${sourceName(cue.sourceId)} · ${cue.seconds}s</span>
              <div class="row">
                <vj-button variant="text" @click=${() => this.#trigger(idx)}>Vai</vj-button>
                <vj-button variant="text" @click=${() => this.#remove(cue.id)}>Rimuovi</vj-button>
              </div>
            </div>`,
          )}
        </div>
      </div>
    </vj-card>`;
  }
}

customElements.define("vj-cue-list", VjCueList);

declare global {
  interface HTMLElementTagNameMap {
    "vj-cue-list": VjCueList;
  }
}
