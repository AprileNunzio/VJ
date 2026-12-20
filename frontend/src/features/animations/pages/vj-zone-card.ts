import { LitElement, css, html } from "lit";
import "../../../design-system/components/button/vj-button.ts";
import "../../../design-system/components/card/vj-card.ts";
import { formStyles } from "../../../design-system/components/form/form-styles.ts";
import "../../../design-system/components/switch/vj-switch.ts";
import { ANIMATIONS, findAnimation } from "../catalog.ts";
import { errorChannel } from "../../../core/errors/error-channel.ts";
import { type LibraryItem, listItems } from "../../library/library.service.ts";
import { displayTitle } from "../../library/media-url.ts";
import "../components/vj-zone-stage.ts";
import type { VjZoneStage } from "../components/vj-zone-stage.ts";
import type { PlayerConfig, PlayerState } from "../engine/zone-player.ts";
import {
  addEntry,
  addMediaEntry,
  moveEntry,
  removeEntry,
  removeZone,
  renameZone,
  setAudio,
  setEntryRepeat,
  setEntrySeconds,
  setLoop,
} from "../show/actions.ts";
import { LIMITS, LOOP_LABELS, LOOP_MODES, type LoopMode, type ZoneConfig } from "../show/model.ts";
import { showStore } from "../show/store.ts";
import { ZONE_COMMAND_EVENT, type ZoneCommandDetail } from "../show/sync.ts";

export class VjZoneCard extends LitElement {
  static override properties = {
    zone: { attribute: false },
    state: { state: true },
    pick: { state: true },
    media: { state: true },
  };

  static override styles = [
    formStyles,
    css`
      :host {
        display: block;
      }
      .head,
      .transport,
      .options,
      .row,
      .add {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--vj-space-3);
      }
      .head input {
        flex: 1 1 12.5rem;
        font: var(--md-sys-typescale-title-medium);
      }
      .body {
        display: grid;
        gap: var(--vj-space-4);
        margin-top: var(--vj-space-4);
      }
      .now {
        flex: 1 1 10rem;
        font: var(--md-sys-typescale-label-large);
        color: var(--md-sys-color-on-surface-variant);
      }
      .bar {
        height: 0.25rem;
        border-radius: var(--md-sys-shape-corner-full);
        background: var(--md-sys-color-surface-container-highest);
        overflow: hidden;
      }
      .bar span {
        display: block;
        height: 100%;
        background: var(--md-sys-color-primary);
      }
      ol {
        display: grid;
        gap: var(--vj-space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        padding: var(--vj-space-2) var(--vj-space-3);
        border-radius: var(--md-sys-shape-corner-medium);
        background: var(--md-sys-color-surface-container-high);
      }
      li[aria-current="true"] {
        background: var(--md-sys-color-primary-container);
        color: var(--md-sys-color-on-primary-container);
      }
      .row .name {
        flex: 1 1 8.75rem;
        font: var(--md-sys-typescale-body-large);
      }
      .row input[type="number"] {
        width: 5.75rem;
      }
      .repeat {
        display: inline-flex;
        align-items: center;
        gap: var(--vj-space-2);
        font: var(--md-sys-typescale-label-large);
      }
      .add select {
        flex: 1 1 11.25rem;
      }
    `,
  ];

  declare zone: ZoneConfig;
  declare state: PlayerState;
  declare pick: string;
  declare media: readonly LibraryItem[];
  #config: PlayerConfig = { entries: [], loop: "playlist", audio: false };

  constructor() {
    super();
    this.state = { index: 0, elapsed: 0, playing: true };
    this.pick = ANIMATIONS[0]?.id ?? "";
    this.media = [];
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has("zone")) {
      const { entries, loop, audio } = this.zone;
      this.#config = { entries, loop, audio };
    }
  }

  readonly #onZoneCommand = (event: Event): void => {
    const { zone, command } = (event as CustomEvent<ZoneCommandDetail>).detail;
    if (zone !== this.zone.id) return;
    const player = this.#stage?.player;
    switch (command.kind) {
      case "play":
        player?.setPlaying(true);
        break;
      case "pause":
        player?.setPlaying(false);
        break;
      case "next":
        player?.next();
        break;
      case "previous":
        player?.previous();
        break;
      case "setAudio":
        showStore.update((s) => setAudio(s, zone, command.enabled));
        break;
    }
  };

  override connectedCallback(): void {
    super.connectedCallback();
    listItems().then((items) => (this.media = items), (cause: unknown) => errorChannel.report(cause));
    window.addEventListener(ZONE_COMMAND_EVENT, this.#onZoneCommand);
  }

  override disconnectedCallback(): void {
    window.removeEventListener(ZONE_COMMAND_EVENT, this.#onZoneCommand);
    super.disconnectedCallback();
  }

  get #stage(): VjZoneStage | null {
    return this.renderRoot.querySelector("vj-zone-stage");
  }

  #toggleFullscreen(): void {
    const stage = this.#stage;
    if (!stage) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stage.requestFullscreen();
  }

  #label(entry: ZoneConfig["entries"][number]): string | undefined {
    if (entry.media) {
      const item = this.media.find((candidate) => candidate.name === entry.media);
      return `${item?.kind === "video" ? "Video" : "Immagine"}: ${displayTitle(item?.title ?? "", entry.media)}`;
    }
    return findAnimation(entry.animation)?.name;
  }

  #now() {
    const entry = this.zone.entries[this.state.index];
    const label = entry ? this.#label(entry) : undefined;
    const progress = entry ? Math.min(100, (this.state.elapsed / entry.seconds) * 100) : 0;
    return html`<div class="now">${label ? `${this.state.index + 1}/${this.zone.entries.length} · ${label}` : "Playlist vuota"}</div>
      <div class="bar" role="progressbar" aria-valuenow=${Math.round(progress)} aria-valuemin="0" aria-valuemax="100"><span style="width:${progress}%"></span></div>`;
  }

  #entries() {
    const id = this.zone.id;
    return html`<ol>
      ${this.zone.entries.map((entry, index) => {
        const isVideo = this.media.find((item) => item.name === entry.media)?.kind === "video";
        return html`<li aria-current=${index === this.state.index ? "true" : "false"}>
          <div class="row">
            <span class="name">${index + 1}. ${this.#label(entry) ?? entry.animation}</span>
            ${entry.media && isVideo ? html`<label class="repeat"><input type="checkbox" .checked=${entry.repeatMedia === true} @change=${(event: Event) => showStore.update((s) => setEntryRepeat(s, id, index, (event.target as HTMLInputElement).checked))} />Ripeti video</label>` : ""}
            <input
              type="number"
              min=${LIMITS.minSeconds}
              max=${LIMITS.maxSeconds}
              .value=${String(entry.seconds)}
              aria-label="Durata in secondi"
              @change=${(event: Event) =>
                showStore.update((s) => setEntrySeconds(s, id, index, Number((event.target as HTMLInputElement).value)))}
            />
            <vj-button variant="text" label="Sposta su" @click=${() => showStore.update((s) => moveEntry(s, id, index, -1))}>↑</vj-button>
            <vj-button variant="text" label="Sposta giù" @click=${() => showStore.update((s) => moveEntry(s, id, index, 1))}>↓</vj-button>
            <vj-button variant="text" label="Rimuovi" @click=${() => showStore.update((s) => removeEntry(s, id, index))}>✕</vj-button>
          </div>
        </li>`;
      })}
    </ol>`;
  }

  override render() {
    const id = this.zone.id;
    return html`<vj-card>
      <div slot="headline" class="head">
        <input
          type="text"
          maxlength=${LIMITS.nameLength}
          .value=${this.zone.name}
          aria-label="Nome zona"
          @change=${(event: Event) => showStore.update((s) => renameZone(s, id, (event.target as HTMLInputElement).value))}
        />
        <vj-button variant="text" label="Elimina zona" @click=${() => showStore.update((s) => removeZone(s, id))}>Elimina</vj-button>
      </div>
      <div class="body">
        <vj-zone-stage
          .config=${this.#config}
          @playerstate=${(event: CustomEvent<PlayerState>) => (this.state = event.detail)}
        ></vj-zone-stage>
        ${this.#now()}
        <div class="transport">
          <vj-button variant="tonal" label="Precedente" @click=${() => this.#stage?.player?.previous()}>◀◀</vj-button>
          <vj-button label=${this.state.playing ? "Pausa" : "Riproduci"} @click=${() => this.#stage?.player?.setPlaying(!this.state.playing)}>${this.state.playing ? "Pausa" : "Play"}</vj-button>
          <vj-button variant="tonal" label="Successivo" @click=${() => this.#stage?.player?.next()}>▶▶</vj-button>
          <vj-button variant="outlined" label="Schermo intero" @click=${this.#toggleFullscreen}>Schermo intero</vj-button>
        </div>
        <div class="options">
          <div class="segmented" role="group" aria-label="Ripetizione">
            ${LOOP_MODES.map(
              (mode: LoopMode) => html`<button type="button" aria-pressed=${this.zone.loop === mode ? "true" : "false"} @click=${() => showStore.update((s) => setLoop(s, id, mode))}>${LOOP_LABELS[mode]}</button>`,
            )}
          </div>
          <vj-switch label="Audio" .checked=${this.zone.audio} @change=${(event: CustomEvent<boolean>) => showStore.update((s) => setAudio(s, id, event.detail))}></vj-switch>
        </div>
        ${this.#entries()}
        <div class="add">
          <select aria-label="Animazione da aggiungere" .value=${this.pick} @change=${(event: Event) => (this.pick = (event.target as HTMLSelectElement).value)}>
            <optgroup label="Animazioni">${ANIMATIONS.map((animation) => html`<option value=${animation.id}>${animation.name}</option>`)}</optgroup>
            ${this.media.length ? html`<optgroup label="Immagini e video">${this.media.map((item) => html`<option value=${`media:${item.name}`}>${displayTitle(item.title, item.name)}</option>`)}</optgroup>` : ""}
          </select>
          <vj-button variant="tonal" @click=${() => showStore.update((s) => (this.pick.startsWith("media:") ? addMediaEntry(s, id, this.pick.slice(6)) : addEntry(s, id, this.pick)))}>Aggiungi alla playlist</vj-button>
        </div>
      </div>
    </vj-card>`;
  }
}

customElements.define("vj-zone-card", VjZoneCard);

declare global {
  interface HTMLElementTagNameMap {
    "vj-zone-card": VjZoneCard;
  }
}
