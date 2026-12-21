import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";

export interface RegiaLogEntry {
  readonly at: string;
  readonly text: string;
}

export class VjMixerDeck extends LitElement {
  static override properties = {
    mixRatio: { type: Number },
    dimmer: { type: Number },
    freeze: { type: Boolean },
    flash: { type: Boolean },
    blackout: { type: Boolean },
    logs: { attribute: false },
  };

  static override styles = css`
    :host {
      display: block;
    }
    .grid {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
      align-items: center;
    }
    .slider-box {
      display: grid;
      gap: 0.35rem;
    }
    .slider-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font: var(--md-sys-typescale-label-medium);
      color: var(--md-sys-color-on-surface-variant);
      font-variant-numeric: tabular-nums;
    }
    input[type="range"] {
      width: 100%;
      accent-color: var(--md-sys-color-primary);
      cursor: pointer;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-2);
    }
    .fx-btn {
      min-height: 2.35rem;
      padding-inline: 0.9rem;
      border-radius: var(--md-sys-shape-corner-full);
      border: 1px solid var(--md-sys-color-outline-variant);
      background: var(--md-sys-color-surface-container-highest);
      color: var(--md-sys-color-on-surface);
      font: 700 0.78rem / 1 system-ui, sans-serif;
      letter-spacing: 0.05em;
      cursor: pointer;
    }
    .fx-btn[data-active="true"] {
      background: #f59e0b;
      color: #0b0b0b;
      border-color: transparent;
    }
    .fx-btn.flash[data-active="true"] {
      background: #ffffff;
      color: #000000;
      box-shadow: 0 0 18px rgba(255, 255, 255, 0.75);
    }
    .hotkeys {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-body-small);
    }
    kbd {
      padding: 0.1rem 0.4rem;
      border-radius: 6px;
      background: var(--md-sys-color-surface-container-highest);
      border: 1px solid var(--md-sys-color-outline-variant);
      font: 700 0.72rem / 1 ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .log-list {
      display: grid;
      gap: 0.25rem;
      max-height: 9rem;
      overflow: auto;
      scrollbar-width: none;
    }
    .log-list::-webkit-scrollbar {
      display: none;
    }
    .log-row {
      display: flex;
      gap: 0.6rem;
      font: var(--md-sys-typescale-body-small);
      color: var(--md-sys-color-on-surface-variant);
      font-variant-numeric: tabular-nums;
    }
    .log-time {
      color: #38bdf8;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
  `;

  declare mixRatio: number;
  declare dimmer: number;
  declare freeze: boolean;
  declare flash: boolean;
  declare blackout: boolean;
  declare logs: readonly RegiaLogEntry[];

  constructor() {
    super();
    this.mixRatio = 0;
    this.dimmer = 1;
    this.freeze = false;
    this.flash = false;
    this.blackout = false;
    this.logs = [];
  }

  #emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  override render() {
    return html`<vj-card>
      <div class="grid">
        <div class="slider-box">
          <div class="slider-head">
            <span>Crossfader T-Bar (PRG ↔ PVW)</span>
            <strong>${Math.round(this.mixRatio * 100)}%</strong>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            .value=${String(Math.round(this.mixRatio * 100))}
            @input=${(e: Event) => this.#emit("mixchange", Number((e.target as HTMLInputElement).value) / 100)}
          />
        </div>
        <div class="slider-box">
          <div class="slider-head">
            <span>Dimmer Master Uscita</span>
            <strong>${Math.round(this.dimmer * 100)}%</strong>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            .value=${String(Math.round(this.dimmer * 100))}
            @input=${(e: Event) => this.#emit("dimmerchange", Number((e.target as HTMLInputElement).value) / 100)}
          />
        </div>
        <div class="actions">
          <button type="button" class="fx-btn" data-active=${this.freeze ? "true" : "false"} @click=${() => this.#emit("togglefreeze")}>
            ${this.freeze ? "FREEZE ATTIVO" : "FREEZE"}
          </button>
          <button
            type="button"
            class="fx-btn flash"
            data-active=${this.flash ? "true" : "false"}
            @pointerdown=${() => this.#emit("flashchange", true)}
            @pointerup=${() => this.#emit("flashchange", false)}
            @pointerleave=${() => {
              if (this.flash) this.#emit("flashchange", false);
            }}
          >
            FLASH
          </button>
          <vj-button variant="outlined" @click=${() => this.#emit("ftb")}>FTB</vj-button>
        </div>
      </div>
      <p class="hotkeys" style="margin-top: 0.7rem">
        Scorciatoie: <kbd>Spazio</kbd> GO · <kbd>Invio</kbd> TAKE · <kbd>B</kbd> Blackout · <kbd>F</kbd> Freeze · <kbd>1–9</kbd> Anteprima rapida
      </p>
      ${this.logs.length
        ? html`<div class="log-list" style="margin-top: 0.65rem">
            ${this.logs.map((entry) => html`<div class="log-row"><span class="log-time">${entry.at}</span><span>${entry.text}</span></div>`)}
          </div>`
        : ""}
    </vj-card>`;
  }
}

customElements.define("vj-mixer-deck", VjMixerDeck);

declare global {
  interface HTMLElementTagNameMap {
    "vj-mixer-deck": VjMixerDeck;
  }
}
