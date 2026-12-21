import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/page/vj-page.ts";
import { ANIMATIONS, findAnimation } from "../animations/catalog.ts";
import { ZonePlayer } from "../animations/engine/zone-player.ts";
import {
  ALL_DEVICES_ID,
  ALL_NODES_ID,
  DEFAULT_MIXER_STATE,
  LOCAL_NODE_ID,
  type LiveMixerState,
  type MixerTargetDevice,
  type MixerTargetNode,
  ZONES_SOURCE_ID,
  listMixerDevices,
  listMixerNodes,
  loadLiveMixer,
  saveLiveMixer,
} from "./live-mixer.service.ts";
import "./vj-bpm-bar.ts";
import { type CueItem } from "./vj-cue-list.ts";
import "./vj-cue-list.ts";

const TRANSITIONS: readonly { readonly label: string; readonly ms: number }[] = [
  { label: "Taglio", ms: 0 },
  { label: "Dissolvenza 0,5 s", ms: 500 },
  { label: "Dissolvenza 1 s", ms: 1000 },
  { label: "Dissolvenza 2 s", ms: 2000 },
];

const sourceLabel = (id: string): string => {
  if (id === ZONES_SOURCE_ID) return "Zone Palco";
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
  };

  static override styles = css`
    :host {
      display: block;
      height: 100%;
      min-height: 0;
    }
    .monitors {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    @media (max-width: 720px) {
      .monitors {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    .monitor-wrap {
      display: grid;
      gap: var(--vj-space-2);
    }
    .monitor-label {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font: var(--md-sys-typescale-label-large);
      letter-spacing: 0.04em;
    }
    .badge {
      padding: 0.15rem 0.6rem;
      border-radius: var(--md-sys-shape-corner-full);
      font: var(--md-sys-typescale-label-small);
      font-weight: 700;
    }
    .badge[data-role="preview"] {
      background: #065f46;
      color: #d1fae5;
    }
    .badge[data-role="program"] {
      background: #991b1b;
      color: #fee2e2;
    }
    .screen {
      position: relative;
      width: 100%;
      max-height: 36vh;
      aspect-ratio: 16 / 9;
      border-radius: var(--md-sys-shape-corner-large);
      background: #000000;
      overflow: hidden;
      outline: 3px solid transparent;
    }
    .screen[data-role="preview"] {
      outline-color: #10b981;
    }
    .screen[data-role="program"] {
      outline-color: #ef4444;
    }
    .screen canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
    .screen-overlay {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      color: #ffffff;
      font: var(--md-sys-typescale-title-medium);
      pointer-events: none;
      background: #000000;
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-3);
      align-items: center;
    }
    select {
      min-height: var(--vj-touch-target);
      border-radius: var(--md-sys-shape-corner-full);
      border: 1px solid var(--md-sys-color-outline);
      background: var(--md-sys-color-surface-container-highest);
      color: var(--md-sys-color-on-surface);
      padding-inline: var(--vj-space-4);
      font: var(--md-sys-typescale-body-medium);
    }
    .tiles {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
      gap: var(--vj-space-2);
    }
    .tile {
      all: unset;
      box-sizing: border-box;
      min-height: 4.5rem;
      display: grid;
      place-items: center;
      gap: 0.25rem;
      text-align: center;
      cursor: pointer;
      padding: var(--vj-space-3);
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container-high);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-label-large);
      outline: 3px solid transparent;
      transition: transform 140ms ease, background 140ms ease;
    }
    .tile:hover {
      transform: translateY(-2px);
      background: var(--md-sys-color-surface-container-highest);
    }
    .tile[data-role="preview"] {
      outline-color: #10b981;
    }
    .tile[data-role="program"] {
      background: var(--md-sys-color-error-container);
      color: var(--md-sys-color-on-error-container);
      outline-color: #ef4444;
    }
    .tile:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
    }
    .role-tag {
      font: var(--md-sys-typescale-label-small);
      opacity: 0.85;
    }
    .hint {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-body-small);
    }
  `;

  declare mixer: LiveMixerState;
  declare status: string;
  declare nodes: readonly MixerTargetNode[];
  declare devices: readonly MixerTargetDevice[];
  declare targetNode: string;
  declare targetDevice: string;
  #previewPlayer: ZonePlayer | undefined;
  #programPlayer: ZonePlayer | undefined;
  #lastPreview = "";
  #lastProgram = "";

  constructor() {
    super();
    this.mixer = DEFAULT_MIXER_STATE;
    this.status = "";
    this.nodes = [{ id: LOCAL_NODE_ID, name: "Questo nodo" }];
    this.devices = [{ id: ALL_DEVICES_ID, label: "Tutte le uscite del nodo" }];
    this.targetNode = LOCAL_NODE_ID;
    this.targetDevice = ALL_DEVICES_ID;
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
    void this.#load();
  }

  override disconnectedCallback(): void {
    this.#previewPlayer?.dispose();
    this.#programPlayer?.dispose();
    super.disconnectedCallback();
  }

  #syncPlayers(): void {
    if (this.#previewPlayer && this.mixer.previewId !== this.#lastPreview) {
      this.#lastPreview = this.mixer.previewId;
      const entries = this.#lastPreview === ZONES_SOURCE_ID ? [] : [{ animation: this.#lastPreview, seconds: 3600 }];
      this.#previewPlayer.configure({ entries, loop: "entry", audio: false });
    }
    if (this.#programPlayer && this.mixer.programId !== this.#lastProgram) {
      this.#lastProgram = this.mixer.programId;
      const entries = this.#lastProgram === ZONES_SOURCE_ID ? [] : [{ animation: this.#lastProgram, seconds: 3600 }];
      this.#programPlayer.configure({ entries, loop: "entry", audio: false });
    }
  }

  async #load(): Promise<void> {
    try {
      const [nodes, devices, mixer] = await Promise.all([
        listMixerNodes(),
        listMixerDevices(this.targetNode),
        loadLiveMixer(this.targetNode),
      ]);
      this.nodes = nodes;
      this.devices = devices;
      this.mixer = mixer;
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
    this.status = nodeId === ALL_NODES_ID ? "Regia sincronizzata su tutti i nodi." : `Regia su: ${this.#nodeName(nodeId)}.`;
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
            <span>${sourceLabel(this.mixer.previewId)}</span>
          </div>
          <div class="screen" data-role="preview">
            <canvas id="preview-canvas"></canvas>
            ${this.mixer.previewId === ZONES_SOURCE_ID ? html`<div class="screen-overlay">Zone e mapping di Palco</div>` : ""}
          </div>
        </div>
        <div class="monitor-wrap">
          <div class="monitor-label">
            <span class="badge" data-role="program">PROGRAMMA</span>
            <span>${this.mixer.blackout ? "BLACKOUT" : sourceLabel(this.mixer.programId)}</span>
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

      <div class="tiles" role="group" aria-label="Sorgenti mixer">
        ${this.#renderTile(ZONES_SOURCE_ID, "Zone Palco")}
        ${ANIMATIONS.map((anim) => this.#renderTile(anim.id, anim.name))}
      </div>
      <vj-cue-list
        .nodes=${this.nodes}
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
            targetDeviceId: this.targetDevice,
          };
          this.mixer = state;
          this.#syncPlayers();
          void saveLiveMixer(state, nextNode)
            .then(() => {
              this.status = `Cue: ${cue.label || sourceLabel(cue.sourceId)} → ${this.#nodeName(nextNode)}.`;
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
