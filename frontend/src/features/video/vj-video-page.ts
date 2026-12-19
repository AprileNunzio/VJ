import { isTauri } from "@tauri-apps/api/core";
import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import { formStyles } from "../../design-system/components/form/form-styles.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "./vj-layer-editor.ts";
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
} from "./video.service.ts";

type OutputKind = VideoOutput["kind"];

const slug = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);

const megabytes = (bytes: number): string => `${(bytes / 1_048_576).toFixed(1)} MB`;

export class VjVideoPage extends LitElement {
  static override properties = {
    media: { state: true },
    jobs: { state: true },
    selected: { state: true },
    outputKind: { state: true },
    mode: { state: true },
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
    if (this.outputKind === "rtmp") return { kind: "rtmp", url: this.target.trim(), bitrateKbps: 4000 };
    const [host, port] = this.target.trim().split(":");
    const parsed = Number(port);
    if (!host || !Number.isInteger(parsed)) return undefined;
    return { kind: "srt", host, port: parsed, latencyMs: 120, bitrateKbps: 4000 };
  }

  #start(): Promise<void> {
    const output = this.#output();
    const id = slug(this.outputName);
    const layered = this.mode === "layers";
    if (!output || !id || (layered ? this.layers.length === 0 : !this.selected)) {
      this.status = "Scegli i contenuti, un nome per l'uscita e una destinazione valida.";
      return Promise.resolve();
    }
    const spec: PipelineSpec = {
      source: layered ? { kind: "layers", layers: this.layers } : { kind: "file", name: this.selected },
      output,
      width: 1920,
      height: 1080,
      fps: 30,
      mapping: { rotate: 0, flipHorizontal: false, flipVertical: false },
    };
    return this.#run(async () => {
      await startJob(id, spec);
      this.jobs = await listJobs();
      this.status = `Uscita ${id} avviata.`;
    });
  }

  #stop(job: JobStatus): Promise<void> {
    return this.#run(async () => {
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
    return "";
  }

  #library() {
    return html`<vj-card>
      <div slot="headline">Libreria video</div>
      <label>Carica un file (mp4, mkv, mov, webm, avi)<input type="file" accept=".mp4,.mkv,.mov,.webm,.avi,.m4v,.ts" ?disabled=${this.busy} @change=${(e: Event) => void this.#upload(e)} /></label>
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
        <label>Nome uscita<input type="text" maxlength="32" .value=${this.outputName} @input=${(e: Event) => (this.outputName = (e.target as HTMLInputElement).value)} /></label>
        <div class="segmented" role="group" aria-label="Composizione">
          <button type="button" aria-pressed=${this.mode === "single" ? "true" : "false"} @click=${() => (this.mode = "single")}>Un video</button>
          <button type="button" aria-pressed=${this.mode === "layers" ? "true" : "false"} @click=${() => (this.mode = "layers")}>Video sovrapposti</button>
        </div>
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
          </select>
        </label>
        ${this.outputKind === "display" ? "" : html`<label>Indirizzo<input type="text" placeholder=${this.#placeholder()} .value=${this.target} @input=${(e: Event) => (this.target = (e.target as HTMLInputElement).value)} /></label>`}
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
            <div class="actions"><vj-button variant="tonal" ?disabled=${this.busy} @click=${() => void this.#stop(job)}>Ferma</vj-button></div>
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
