import { isTauri } from "@tauri-apps/api/core";
import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import { formStyles } from "../../design-system/components/form/form-styles.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button-group/vj-button-group.ts";
import "../../design-system/components/loading/vj-loading-indicator.ts";
import "../../design-system/components/switch/vj-switch.ts";
import "../../design-system/components/text-field/vj-text-field.ts";
import "./vj-corner-editor.ts";
import "./vj-mesh-panel.ts";
import type { MeshSpec } from "./vj-mesh-panel.ts";
import "./vj-layer-editor.ts";
import type { Point } from "./vj-corner-editor.ts";
import {
  type JobStatus,
  type Layer,
  type MediaFile,
  type PipelineSpec,
  type VideoOutput,
  deleteMedia,
  listJobs,
  listMedia,
  startJob,
  stopJob,
  uploadMedia,
  castPlay,
  castStop,
} from "./video.service.ts";

type OutputKind = VideoOutput["kind"] | "chromecast";

const CAST_SETTLE_MS = 6000;
const HLS_PORT = 8090;

const randomName = (): string => crypto.randomUUID();

const slug = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);

const DEFAULT_CORNERS: readonly Point[] = [
  { x: 0, y: 0 },
  { x: 1920, y: 0 },
  { x: 1920, y: 1080 },
  { x: 0, y: 1080 },
];

const megabytes = (bytes: number): string => `${(bytes / 1_048_576).toFixed(1)} MB`;

export class VjVideoPage extends LitElement {
  static override properties = {
    media: { state: true },
    jobs: { state: true },
    selected: { state: true },
    outputKind: { state: true },
    mode: { state: true },
    pin: { state: true },
    mesh: { state: true },
    blend: { state: true },
    corners: { state: true },
    layers: { state: true },
    target: { state: true },
    outputName: { state: true },
    status: { state: true },
    busy: { state: true },
  };

  static override styles = [
    formStyles,
    css`
      :host,
      form,
      .grid {
        display: grid;
        gap: var(--vj-space-4);
      }
      .grid {
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
      }
      h1 {
        margin: 0;
        font: var(--md-sys-typescale-headline-large);
      }
      p {
        margin: var(--vj-space-1) 0 0;
        color: var(--md-sys-color-on-surface-variant);
      }
      label {
        display: grid;
        gap: var(--vj-space-1);
        font: var(--md-sys-typescale-label-large);
      }
      .actions,
      li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--vj-space-3);
      }
      ul {
        display: grid;
        gap: var(--vj-space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li span {
        flex: 1 1 160px;
      }
    `,
  ];

  declare media: readonly MediaFile[];
  declare jobs: readonly JobStatus[];
  declare selected: string;
  declare outputKind: OutputKind;
  declare mode: "single" | "layers";
  declare pin: boolean;
  declare mesh: MeshSpec | undefined;
  declare blend: Record<"left" | "right" | "top" | "bottom", number>;
  declare corners: readonly Point[];
  declare layers: readonly Layer[];
  declare target: string;
  declare outputName: string;
  declare status: string;
  declare busy: boolean;
  #timer: number | undefined;

  constructor() {
    super();
    this.media = [];
    this.jobs = [];
    this.selected = "";
    this.outputKind = "display";
    this.mode = "single";
    this.pin = false;
    this.blend = { left: 0, right: 0, top: 0, bottom: 0 };
    this.corners = DEFAULT_CORNERS;
    this.layers = [];
    this.target = "";
    this.outputName = "";
    this.status = "";
    this.busy = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#refresh();
    this.#timer = window.setInterval(() => void this.#refreshJobs(), 4000);
  }

  override disconnectedCallback(): void {
    window.clearInterval(this.#timer);
    super.disconnectedCallback();
  }

  async #run(task: () => Promise<void>): Promise<void> {
    this.busy = true;
    try {
      await task();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    } finally {
      this.busy = false;
    }
  }

  async #refreshJobs(): Promise<void> {
    if (isTauri()) return;
    try {
      this.jobs = await listJobs();
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  async #refresh(): Promise<void> {
    if (isTauri()) return;
    await this.#run(async () => {
      [this.media, this.jobs] = await Promise.all([listMedia(), listJobs()]);
      if (!this.selected) this.selected = this.media[0]?.name ?? "";
    });
  }

  #upload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return Promise.resolve();
    return this.#run(async () => {
      await uploadMedia(file);
      this.media = await listMedia();
      this.selected = file.name;
      this.status = `${file.name} caricato.`;
    });
  }

  #output(): VideoOutput | undefined {
    if (this.outputKind === "display") return { kind: "display" };
    if (this.outputKind === "ndi") return { kind: "ndi", name: this.target.trim() };
    if (this.outputKind === "whip") return { kind: "whip", url: this.target.trim() };
    if (this.outputKind === "chromecast") return { kind: "hls", name: randomName(), bitrateKbps: 4000 };
    if (this.outputKind === "rtmp") return { kind: "rtmp", url: this.target.trim(), bitrateKbps: 4000 };
    const [host, port] = this.target.trim().split(":");
    const parsed = Number(port);
    if (!host || !Number.isInteger(parsed)) return undefined;
    return { kind: "srt", host, port: parsed, latencyMs: 120, bitrateKbps: 4000 };
  }

  #spec(): PipelineSpec | undefined {
    const output = this.#output();
    const layered = this.mode === "layers";
    if (!output || (layered ? this.layers.length === 0 : !this.selected)) return undefined;
    return {
      source: layered ? { kind: "layers", layers: this.layers } : { kind: "file", name: this.selected },
      output,
      width: 1920,
      height: 1080,
      fps: 30,
      mapping: {
        rotate: 0,
        flipHorizontal: false,
        flipVertical: false,
        ...(this.pin && !this.mesh ? { corners: this.corners } : {}),
        ...(this.mesh ? { mesh: this.mesh } : {}),
        blend: { ...this.blend, gammaTenths: 22 },
      },
    };
  }

  #launch(id: string): Promise<void> {
    const spec = this.#spec();
    if (!spec || !id) {
      this.status = "Scegli i contenuti, un nome per l'uscita e una destinazione valida.";
      return Promise.resolve();
    }
    return this.#run(async () => {
      await startJob(id, spec);
      if (spec.output.kind === "hls") await this.#cast(spec.output.name);
      this.jobs = await listJobs();
      this.status = `Uscita ${id} avviata.`;
    });
  }

  #setBlend(edge: "left" | "right" | "top" | "bottom", value: string): void {
    const parsed = Math.trunc(Number(value));
    const clamped = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 0), 1920) : 0;
    this.blend = { ...this.blend, [edge]: clamped };
  }

  #start(): Promise<void> {
    return this.#launch(slug(this.outputName));
  }

  async #cast(name: string): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, CAST_SETTLE_MS));
    const url = `http://${location.hostname}:${HLS_PORT}/${name.replace(/[^a-z0-9-]/g, "")}/index.m3u8`;
    await castPlay(this.target.trim(), url);
  }

  #stop(job: JobStatus): Promise<void> {
    return this.#run(async () => {
      if (job.spec.output.kind === "hls" && this.outputKind === "chromecast" && this.target.trim()) {
        await castStop(this.target.trim());
      }
      await stopJob(job.id);
      this.jobs = await listJobs();
    });
  }

  #remove(file: MediaFile): Promise<void> {
    return this.#run(async () => {
      await deleteMedia(file.name);
      this.media = await listMedia();
      if (this.selected === file.name) this.selected = this.media[0]?.name ?? "";
    });
  }

  #placeholder(): string {
    if (this.outputKind === "srt") return "host:porta";
    if (this.outputKind === "rtmp") return "rtmp://server/app/chiave";
    if (this.outputKind === "ndi") return "Nome della sorgente NDI";
    if (this.outputKind === "whip") return "https://server/whip/chiave";
    if (this.outputKind === "chromecast") return "Indirizzo IP del Chromecast, per esempio 192.168.1.40";
    return "";
  }

  #library() {
    return html`<vj-card>
      <div slot="headline">Libreria video</div>
      <label>Carica un file (video o immagini PNG, SVG, JPEG, WebP)<input type="file" accept=".mp4,.mkv,.mov,.webm,.avi,.m4v,.ts,.ogv,.png,.jpg,.jpeg,.svg,.webp" ?disabled=${this.busy} @change=${(e: Event) => void this.#upload(e)} /></label>
      ${this.media.length
        ? html`<ul>${this.media.map(
            (file) => html`<li>
              <span>${file.name} · ${megabytes(file.bytes)}</span>
              <vj-button variant="text" ?disabled=${this.busy} @click=${() => void this.#remove(file)}>Elimina</vj-button>
            </li>`,
          )}</ul>`
        : html`<p>Nessun file caricato.</p>`}
    </vj-card>`;
  }

  #launcher() {
    return html`<vj-card>
      <div slot="headline">Nuova uscita</div>
      <form @submit=${(event: Event) => event.preventDefault()}>
        <vj-text-field label="Nome uscita" maxlength="32" .value=${this.outputName} @valuechange=${(e: CustomEvent<string>) => (this.outputName = e.detail)}></vj-text-field>
        <vj-button-group
          label="Composizione"
          .value=${this.mode}
          .options=${[{ value: "single", label: "Un video" }, { value: "layers", label: "Video sovrapposti" }]}
          @valuechange=${(e: CustomEvent<string>) => (this.mode = e.detail === "layers" ? "layers" : "single")}
        ></vj-button-group>
        ${this.mode === "single"
          ? html`<label>File
              <select .value=${this.selected} @change=${(e: Event) => (this.selected = (e.target as HTMLSelectElement).value)}>
                ${this.media.map((file) => html`<option value=${file.name} ?selected=${file.name === this.selected}>${file.name}</option>`)}
              </select>
            </label>`
          : ""}
        <label>Destinazione
          <select .value=${this.outputKind} @change=${(e: Event) => (this.outputKind = (e.target as HTMLSelectElement).value as OutputKind)}>
            <option value="display">Schermo / HDMI</option>
            <option value="srt">SRT</option>
            <option value="rtmp">RTMP</option>
            <option value="ndi">NDI</option>
            <option value="whip">WebRTC (WHIP)</option>
            <option value="chromecast">Chromecast</option>
          </select>
        </label>
        ${this.outputKind === "display" ? "" : html`<vj-text-field label="Indirizzo" placeholder=${this.#placeholder()} .value=${this.target} @valuechange=${(e: CustomEvent<string>) => (this.target = e.detail)}></vj-text-field>`}
        <vj-switch label="Mapping a 4 angoli" .checked=${this.pin} @change=${(e: CustomEvent<boolean>) => (this.pin = e.detail)}></vj-switch>
        ${(["left", "right", "top", "bottom"] as const).map(
          (edge) => html`<vj-text-field
            label=${`Sfumatura ${{ left: "sinistra", right: "destra", top: "alto", bottom: "basso" }[edge]} (px)`}
            .value=${String(this.blend[edge])}
            @valuechange=${(e: CustomEvent<string>) => this.#setBlend(edge, e.detail)}
          ></vj-text-field>`,
        )}
        <vj-button ?disabled=${this.busy} @click=${() => void this.#start()}>Avvia</vj-button>
      </form>
    </vj-card>`;
  }

  #running() {
    return this.jobs.length
      ? html`<div class="grid">${this.jobs.map(
          (job) => html`<vj-card>
            <div slot="headline">${job.id}</div>
            <p>${job.spec.output.kind.toUpperCase()} · ${job.spec.width}×${job.spec.height} · ${job.state}</p>
            <div class="actions">
              <vj-button ?disabled=${this.busy} @click=${() => void this.#launch(job.id)}>Applica composizione</vj-button>
              <vj-button variant="tonal" ?disabled=${this.busy} @click=${() => void this.#stop(job)}>Ferma</vj-button>
            </div>
          </vj-card>`,
        )}</div>`
      : html`<vj-empty-state headline="Nessuna uscita attiva" supporting="Carica un video e avvia un'uscita verso lo schermo o la rete."></vj-empty-state>`;
  }

  override render() {
    if (isTauri()) {
      return html`<vj-empty-state headline="Gestione dal browser" supporting="Apri l'indirizzo HTTPS del motore da un browser o da Android per usare il video."></vj-empty-state>`;
    }
    return html`<header>
        <h1>Video</h1>
        <p>Carica i file e invia ogni uscita a un proiettore o in rete, in modo indipendente.</p>
      </header>
      <div class="grid">${this.#library()}${this.#launcher()}</div>
      ${this.mode === "layers"
        ? html`<vj-card>
            <div slot="headline">Composizione: trascina per spostare, usa l'angolo per ridimensionare</div>
            <vj-layer-editor
              .layers=${this.layers}
              .media=${this.media}
              canvasWidth="1920"
              canvasHeight="1080"
              @layerschange=${(event: CustomEvent<readonly Layer[]>) => (this.layers = event.detail)}
            ></vj-layer-editor>
          </vj-card>`
        : ""}
      ${this.pin
        ? html`<vj-card>
            <div slot="headline">Mapping: trascina i quattro angoli sulla superficie reale</div>
            <vj-corner-editor
              .corners=${this.corners}
              canvasWidth="1920"
              canvasHeight="1080"
              @cornerschange=${(event: CustomEvent<readonly Point[]>) => (this.corners = event.detail)}
            ></vj-corner-editor>
            <div class="actions"><vj-button variant="text" @click=${() => (this.corners = DEFAULT_CORNERS)}>Ripristina</vj-button></div>
          </vj-card>`
        : ""}
      <vj-mesh-panel canvasWidth="1920" canvasHeight="1080" @meshchange=${(event: CustomEvent<MeshSpec | undefined>) => (this.mesh = event.detail)}></vj-mesh-panel>
      ${this.busy ? html`<vj-loading-indicator label="Operazione in corso"></vj-loading-indicator>` : ""}
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}
      ${this.#running()}`;
  }
}

customElements.define("vj-video-page", VjVideoPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-video-page": VjVideoPage;
  }
}
