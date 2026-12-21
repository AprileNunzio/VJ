import { LitElement, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/page/vj-page.ts";
import { ANIMATIONS, findAnimation } from "../animations/catalog.ts";
import { ZonePlayer } from "../animations/engine/zone-player.ts";
import { type LibraryItem, listItems } from "../library/library.service.ts";
import { displayTitle } from "../library/media-url.ts";
import { mixerPageStyles } from "./mixer-styles.ts";
import {
  ALL_DEVICES_ID,
  ALL_NODES_ID,
  DEFAULT_MIXER_STATE,
  LOCAL_NODE_ID,
  type LiveMixerState,
  type MixerTargetDevice,
  type MixerTargetNode,
  ZONES_SOURCE_ID,
  isMediaSource,
  listMixerDevices,
  listMixerNodes,
  loadLiveMixer,
  mediaSourceId,
  mediaSourceName,
  saveLiveMixer,
  toPlaylistEntries,
} from "./live-mixer.service.ts";
import "./vj-bpm-bar.ts";
import { type CueItem, type VjCueList } from "./vj-cue-list.ts";
import "./vj-cue-list.ts";
import { type RegiaLogEntry } from "./vj-mixer-deck.ts";
import "./vj-mixer-deck.ts";
import { formatClock } from "./rundown.service.ts";

const TRANSITIONS: readonly { readonly label: string; readonly ms: number }[] = [
  { label: "Taglio", ms: 0 },
  { label: "Dissolvenza 0,5 s", ms: 500 },
  { label: "Dissolvenza 1 s", ms: 1000 },
  { label: "Dissolvenza 2 s", ms: 2000 },
];

const sourceLabel = (id: string, media: readonly LibraryItem[] = []): string => {
  if (id === ZONES_SOURCE_ID) return "Zone Palco";
  if (isMediaSource(id)) {
    const name = mediaSourceName(id);
    const found = media.find((m) => m.name === name);
    return displayTitle(found?.title ?? "", name);
  }
  return findAnimation(id)?.name ?? id;
};

export class VjMixerPage extends LitElement {
  static override properties = {
    mixer: { state: true },
    status: { state: true },
    nodes: { state: true },
    devices: { state: true },
    targetNode: { state: true },
    targetDevice: { state: true },
    logs: { state: true },
    media: { state: true },
  };

  static override styles = mixerPageStyles;

  declare mixer: LiveMixerState;
  declare status: string;
  declare nodes: readonly MixerTargetNode[];
  declare devices: readonly MixerTargetDevice[];
  declare targetNode: string;
  declare targetDevice: string;
  declare logs: readonly RegiaLogEntry[];
  declare media: readonly LibraryItem[];
  #previewPlayer: ZonePlayer | undefined;
  #programPlayer: ZonePlayer | undefined;
  #lastPreview = "";
  #lastProgram = "";

  readonly #onKey = (event: KeyboardEvent): void => {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (event.code === "Space") {
      event.preventDefault();
      this.renderRoot.querySelector<VjCueList>("vj-cue-list")?.goNext();
    } else if (event.key === "Enter") {
      event.preventDefault();
      this.#take(this.mixer.transitionMs);
    } else if (event.key === "b" || event.key === "B") {
      this.#toggleBlackout();
    } else if (event.key === "f" || event.key === "F") {
      this.#toggleFreeze();
    } else if (event.key >= "1" && event.key <= "9") {
      const idx = Number(event.key) - 1;
      const target = idx === 0 ? ZONES_SOURCE_ID : ANIMATIONS[idx - 1]?.id;
      if (target) this.#selectPreview(target);
    }
  };

  constructor() {
    super();
    this.mixer = DEFAULT_MIXER_STATE;
    this.status = "";
    this.nodes = [{ id: LOCAL_NODE_ID, name: "Questo nodo" }];
    this.devices = [{ id: ALL_DEVICES_ID, label: "Tutte le uscite del nodo" }];
    this.targetNode = LOCAL_NODE_ID;
    this.targetDevice = ALL_DEVICES_ID;
    this.logs = [];
    this.media = [];
  }

  override firstUpdated(): void {
    const previewCanvas = this.renderRoot.querySelector<HTMLCanvasElement>("#preview-canvas");
    const programCanvas = this.renderRoot.querySelector<HTMLCanvasElement>("#program-canvas");
    if (previewCanvas) {
      this.#previewPlayer = new ZonePlayer(previewCanvas, () => undefined);
      this.#previewPlayer.resize(640, 360);
      this.#previewPlayer.start();
    }
    if (programCanvas) {
      this.#programPlayer = new ZonePlayer(programCanvas, () => undefined);
      this.#programPlayer.resize(640, 360);
      this.#programPlayer.start();
    }
    window.addEventListener("keydown", this.#onKey);
    void this.#load();
  }

  override disconnectedCallback(): void {
    window.removeEventListener("keydown", this.#onKey);
    this.#previewPlayer?.dispose();
    this.#programPlayer?.dispose();
    super.disconnectedCallback();
  }

  #pushLog(text: string): void {
    if (!text) return;
    this.logs = [{ at: formatClock(new Date()), text }, ...this.logs].slice(0, 20);
  }

  #toggleFreeze(): void {
    const freeze = !this.mixer.freeze;
    void this.#update({ ...this.mixer, freeze }, freeze ? "Freeze attivo." : "Riproduzione ripresa.");
  }

  #ftb(): void {
    const nextBlackout = !this.mixer.blackout;
    void this.#update(
      { ...this.mixer, blackout: nextBlackout, dimmer: nextBlackout ? 0 : 1, mixRatio: 0 },
      nextBlackout ? "Fade to Black attivo." : "Uscita ripristinata al 100%.",
    );
  }

  #syncPlayers(): void {
    if (this.#previewPlayer && this.mixer.previewId !== this.#lastPreview) {
      this.#lastPreview = this.mixer.previewId;
      this.#previewPlayer.configure({ entries: toPlaylistEntries(this.#lastPreview), loop: "entry", audio: false });
    }
    if (this.#programPlayer && this.mixer.programId !== this.#lastProgram) {
      this.#lastProgram = this.mixer.programId;
      this.#programPlayer.configure({ entries: toPlaylistEntries(this.#lastProgram), loop: "entry", audio: false });
    }
  }

  async #load(): Promise<void> {
    try {
      const [nodes, devices, mixer, media] = await Promise.all([
        listMixerNodes(),
        listMixerDevices(this.targetNode),
        loadLiveMixer(this.targetNode),
        listItems().catch(() => [] as LibraryItem[]),
      ]);
      this.nodes = nodes;
      this.devices = devices;
      this.mixer = mixer;
      this.media = media;
      this.targetDevice = mixer.targetDeviceId ?? ALL_DEVICES_ID;
      this.#syncPlayers();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  async #selectNode(nodeId: string): Promise<void> {
    this.targetNode = nodeId;
    this.devices = await listMixerDevices(nodeId);
    const mixer = await loadLiveMixer(nodeId).catch(() => DEFAULT_MIXER_STATE);
    this.mixer = mixer;
    this.targetDevice = this.devices.some((d) => d.id === mixer.targetDeviceId)
      ? (mixer.targetDeviceId ?? ALL_DEVICES_ID)
      : ALL_DEVICES_ID;
    this.#syncPlayers();
    const msg = nodeId === ALL_NODES_ID ? "Regia sincronizzata su tutti i nodi." : `Regia su: ${this.#nodeName(nodeId)}.`;
    this.status = msg;
    this.#pushLog(msg);
  }

  #selectDevice(deviceId: string): void {
    this.targetDevice = deviceId;
    void this.#update({ ...this.mixer, targetDeviceId: deviceId }, `Dispositivo selezionato: ${this.#deviceName(deviceId)}.`);
  }

  #nodeName(id: string): string {
    return this.nodes.find((n) => n.id === id)?.name ?? id;
  }

  #deviceName(id: string): string {
    return this.devices.find((d) => d.id === id)?.label ?? id;
  }

  async #update(next: LiveMixerState, message = ""): Promise<void> {
    const withTarget = { ...next, targetDeviceId: this.targetDevice };
    this.mixer = withTarget;
    this.#syncPlayers();
    if (message) this.#pushLog(message);
    try {
      await saveLiveMixer(withTarget, this.targetNode);
      this.status = message;
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  #selectPreview(id: string): void {
    void this.#update({ ...this.mixer, previewId: id });
  }

  #cutToProgram(id: string): void {
    void this.#update(
      { ...this.mixer, fromId: this.mixer.programId, programId: id, previewId: id, takeAt: Date.now(), blackout: false },
      `In onda: ${sourceLabel(id)}.`,
    );
  }

  #take(ms: number): void {
    const nextProgram = this.mixer.previewId;
    const nextPreview = this.mixer.programId;
    void this.#update(
      {
        ...this.mixer,
        fromId: this.mixer.programId,
        programId: nextProgram,
        previewId: nextPreview,
        transitionMs: ms,
        takeAt: Date.now(),
        blackout: false,
      },
      `In onda: ${sourceLabel(nextProgram)}.`,
    );
  }

  #toggleBlackout(): void {
    const blackout = !this.mixer.blackout;
    void this.#update({ ...this.mixer, blackout }, blackout ? "Blackout attivo." : "Uscita ripristinata.");
  }

  #roleOf(id: string): string {
    if (this.mixer.programId === id) return "program";
    if (this.mixer.previewId === id) return "preview";
    return "";
  }

  #renderTile(id: string, label: string) {
    const role = this.#roleOf(id);
    return html`<button
      type="button"
      class="tile"
      data-role=${role}
      @click=${() => this.#selectPreview(id)}
      @dblclick=${() => this.#cutToProgram(id)}
    >
      <span>${label}</span>
      ${role ? html`<span class="role-tag">${role === "program" ? "IN ONDA" : "ANTEPRIMA"}</span>` : ""}
    </button>`;
  }

  override render() {
    return html`<vj-page stack heading="Mixer live" subtitle="Regia collegata direttamente al proiettore HDMI: anteprima, programma e blackout istantaneo.">
      <vj-card>
        <div class="controls">
          <label>Nodo
            <select .value=${this.targetNode} @change=${(e: Event) => void this.#selectNode((e.target as HTMLSelectElement).value)}>
              ${this.nodes.map((node) => html`<option value=${node.id} ?selected=${node.id === this.targetNode}>${node.name}</option>`)}
            </select>
          </label>
          <label>Dispositivo / Uscita
            <select .value=${this.targetDevice} @change=${(e: Event) => this.#selectDevice((e.target as HTMLSelectElement).value)}>
              ${this.devices.map((dev) => html`<option value=${dev.id} ?selected=${dev.id === this.targetDevice}>${dev.label}</option>`)}
            </select>
          </label>
          <vj-button variant="tonal" @click=${() => void this.#load()}>Aggiorna lista</vj-button>
        </div>
      </vj-card>

      <div class="monitors">
        <div class="monitor-wrap">
          <div class="monitor-label">
            <span class="badge" data-role="preview">ANTEPRIMA</span>
            <span>${sourceLabel(this.mixer.previewId, this.media)}</span>
          </div>
          <div class="screen" data-role="preview">
            <canvas id="preview-canvas"></canvas>
            ${this.mixer.previewId === ZONES_SOURCE_ID ? html`<div class="screen-overlay">Zone e mapping di Palco</div>` : ""}
          </div>
        </div>
        <div class="monitor-wrap">
          <div class="monitor-label">
            <span class="badge" data-role="program">PROGRAMMA</span>
            <span>${this.mixer.blackout ? "BLACKOUT" : sourceLabel(this.mixer.programId, this.media)}</span>
          </div>
          <div class="screen" data-role="program">
            <canvas id="program-canvas"></canvas>
            ${this.mixer.blackout
              ? html`<div class="screen-overlay">BLACKOUT</div>`
              : this.mixer.programId === ZONES_SOURCE_ID
                ? html`<div class="screen-overlay">Zone e mapping di Palco</div>`
                : ""}
          </div>
        </div>
      </div>

      <vj-card>
        <div class="controls">
          <select
            .value=${String(this.mixer.transitionMs)}
            @change=${(e: Event) => void this.#update({ ...this.mixer, transitionMs: Number((e.target as HTMLSelectElement).value) })}
          >
            ${TRANSITIONS.map((item) => html`<option value=${String(item.ms)} ?selected=${item.ms === this.mixer.transitionMs}>${item.label}</option>`)}
          </select>
          <vj-button variant="filled" @click=${() => this.#take(this.mixer.transitionMs)}>TAKE</vj-button>
          <vj-button variant="tonal" @click=${() => this.#take(0)}>TAGLIO</vj-button>
          <vj-button variant="outlined" @click=${() => this.#toggleBlackout()}>
            ${this.mixer.blackout ? "Ripristina uscita" : "BLACKOUT"}
          </vj-button>
          <vj-bpm-bar></vj-bpm-bar>
        </div>
      </vj-card>

      <vj-mixer-deck
        .mixRatio=${this.mixer.mixRatio ?? 0}
        .dimmer=${this.mixer.dimmer ?? 1}
        .freeze=${this.mixer.freeze === true}
        .flash=${this.mixer.flash === true}
        .blackout=${this.mixer.blackout}
        .logs=${this.logs}
        @mixchange=${(e: CustomEvent<number>) => void this.#update({ ...this.mixer, mixRatio: e.detail })}
        @dimmerchange=${(e: CustomEvent<number>) => void this.#update({ ...this.mixer, dimmer: e.detail })}
        @togglefreeze=${() => this.#toggleFreeze()}
        @flashchange=${(e: CustomEvent<boolean>) => void this.#update({ ...this.mixer, flash: e.detail })}
        @ftb=${() => this.#ftb()}
      ></vj-mixer-deck>

      <div class="tiles" role="group" aria-label="Sorgenti mixer">
        ${this.#renderTile(ZONES_SOURCE_ID, "Zone Palco")}
        ${ANIMATIONS.map((anim) => this.#renderTile(anim.id, anim.name))}
        ${this.media.map((item) =>
          this.#renderTile(
            mediaSourceId(item.name),
            `${item.kind === "video" ? "🎬 " : "🖼 "}${displayTitle(item.title, item.name)}`,
          ),
        )}
      </div>
      <vj-cue-list
        .nodes=${this.nodes}
        .media=${this.media}
        @cuetrigger=${(e: CustomEvent<CueItem>) => {
          const cue = e.detail;
          const nextNode = cue.targetNode || this.targetNode;
          const state = {
            ...this.mixer,
            fromId: this.mixer.programId,
            programId: cue.sourceId,
            transitionMs: cue.transitionMs,
            takeAt: Date.now(),
            blackout: cue.blackout,
            mixRatio: 0,
            targetDeviceId: this.targetDevice,
          };
          this.mixer = state;
          this.#syncPlayers();
          const msg = `Cue: ${cue.label || sourceLabel(cue.sourceId, this.media)} → ${this.#nodeName(nextNode)}.`;
          this.#pushLog(msg);
          void saveLiveMixer(state, nextNode)
            .then(() => {
              this.status = msg;
            })
            .catch((cause: unknown) => {
              this.status = errorChannel.report(cause).message;
            });
        }}
      ></vj-cue-list>
      <p class="hint">Un clic seleziona l'anteprima, doppio clic manda subito in onda. ${this.status}</p>
    </vj-page>`;
  }
}

customElements.define("vj-mixer-page", VjMixerPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-mixer-page": VjMixerPage;
  }
}
