import { isTauri } from "@tauri-apps/api/core";
import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import "../../design-system/components/text-field/vj-text-field.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
import {
  type JobStatus,
  type LayerSource,
  type MediaFile,
  type Pattern,
  type VideoOutput,
  listJobs,
  listMedia,
  mixerCommand,
  mixerPreview,
  startJob,
  stopJob,
} from "../video/video.service.ts";

const PATTERNS: readonly Pattern[] = ["smpte", "ball", "snow", "checkers"];
const MAX_INPUTS = 8;
const MIN_INPUTS = 2;
const POLL_MS = 600;
const TRANSITIONS: readonly { readonly label: string; readonly ms: number }[] = [
  { label: "Taglio", ms: 0 },
  { label: "Dissolvenza 0,5 s", ms: 500 },
  { label: "Dissolvenza 1 s", ms: 1000 },
  { label: "Dissolvenza 2 s", ms: 2000 },
];

type OutputKind = "display" | "ndi" | "srt" | "rtmp" | "whip";

const slug = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);

const isMixer = (job: JobStatus): boolean => job.spec.source.kind === "mixer";

export class VjMixerPage extends LitElement {
  static override properties = {
    media: { state: true },
    jobs: { state: true },
    inputs: { state: true },
    outputKind: { state: true },
    target: { state: true },
    name: { state: true },
    transition: { state: true },
    previewUrl: { state: true },
    status: { state: true },
  };

  static override styles = css`
    :host,
    .setup,
    .console {
      display: grid;
      gap: var(--vj-space-4);
    }
    h1 {
      margin: 0;
      font: var(--md-sys-typescale-headline-large);
    }
    p {
      margin: var(--vj-space-1) 0 0;
      color: var(--md-sys-color-on-surface-variant);
    }
    .row {
      display: flex;
      gap: var(--vj-space-2);
      flex-wrap: wrap;
      align-items: center;
    }
    select {
      min-height: 48px;
      border-radius: var(--md-sys-shape-corner-medium);
      border: 1px solid var(--md-sys-color-outline);
      background: var(--md-sys-color-surface-container-highest);
      color: var(--md-sys-color-on-surface);
      padding: 0 var(--vj-space-3);
      font: var(--md-sys-typescale-body-large);
    }
    img.monitor {
      width: 100%;
      max-width: 640px;
      aspect-ratio: 16 / 9;
      background: #000;
      border-radius: var(--md-sys-shape-corner-large);
      object-fit: contain;
    }
    .inputs {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
      gap: var(--vj-space-2);
    }
    .tile {
      all: unset;
      box-sizing: border-box;
      min-height: 72px;
      display: grid;
      place-items: center;
      text-align: center;
      cursor: pointer;
      padding: var(--vj-space-2);
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container-highest);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-label-large);
      outline: 3px solid transparent;
    }
    .tile[data-role="preview"] {
      outline-color: var(--md-sys-color-tertiary);
    }
    .tile[data-role="program"] {
      background: var(--md-sys-color-error-container);
      color: var(--md-sys-color-on-error-container);
      outline-color: var(--md-sys-color-error);
    }
    .tile:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
    }
  `;

  declare media: readonly MediaFile[];
  declare jobs: readonly JobStatus[];
  declare inputs: readonly string[];
  declare outputKind: OutputKind;
  declare target: string;
  declare name: string;
  declare transition: number;
  declare previewUrl: string;
  declare status: string;
  #timer: number | undefined;

  constructor() {
    super();
    this.media = [];
    this.jobs = [];
    this.inputs = ["pattern:smpte", "pattern:ball"];
    this.outputKind = "display";
    this.target = "";
    this.name = "principale";
    this.transition = 500;
    this.previewUrl = "";
    this.status = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#load();
    this.#timer = window.setInterval(() => void this.#tick(), POLL_MS);
  }

  override disconnectedCallback(): void {
    window.clearInterval(this.#timer);
    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
    super.disconnectedCallback();
  }

  async #run(action: () => Promise<void>): Promise<void> {
    try {
      await action();
      this.status = "";
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  #load(): Promise<void> {
    return this.#run(async () => {
      [this.media, this.jobs] = await Promise.all([listMedia(), listJobs()]);
    });
  }

  #active(): JobStatus | undefined {
    return this.jobs.find((job) => isMixer(job) && job.state === "running");
  }

  async #tick(): Promise<void> {
    await this.#run(async () => {
      this.jobs = await listJobs();
      const job = this.#active();
      if (!job) return;
      const blob = await mixerPreview(job.id);
      const previous = this.previewUrl;
      this.previewUrl = URL.createObjectURL(blob);
      if (previous) URL.revokeObjectURL(previous);
    });
  }

  #source(value: string): LayerSource {
    if (value.startsWith("file:")) return { kind: "file", name: value.slice(5) };
    return { kind: "testPattern", pattern: value.slice(8) as Pattern };
  }

  #output(): VideoOutput | undefined {
    const target = this.target.trim();
    if (this.outputKind === "display") return { kind: "display" };
    if (this.outputKind === "ndi" && target) return { kind: "ndi", name: target };
    if (this.outputKind === "whip" && target) return { kind: "whip", url: target };
    if (this.outputKind === "rtmp" && target) return { kind: "rtmp", url: target, bitrateKbps: 4000 };
    const [host, port] = target.split(":");
    const parsed = Number(port);
    if (this.outputKind === "srt" && host && Number.isInteger(parsed)) {
      return { kind: "srt", host, port: parsed, latencyMs: 120, bitrateKbps: 4000 };
    }
    return undefined;
  }

  #start(): Promise<void> {
    const output = this.#output();
    const id = `mixer-${slug(this.name) || "main"}`;
    if (!output) {
      this.status = "Inserisci una destinazione valida.";
      return Promise.resolve();
    }
    return this.#run(async () => {
      await startJob(id, {
        source: { kind: "mixer", inputs: this.inputs.map((value) => this.#source(value)) },
        output,
        width: 1920,
        height: 1080,
        fps: 30,
        mapping: { rotate: 0, flipHorizontal: false, flipVertical: false },
      });
      await this.#load();
    });
  }

  #stop(job: JobStatus): Promise<void> {
    return this.#run(async () => {
      await stopJob(job.id);
      await this.#load();
    });
  }

  #send(job: JobStatus, command: Parameters<typeof mixerCommand>[1]): Promise<void> {
    return this.#run(() => mixerCommand(job.id, command));
  }

  #setInput(index: number, value: string): void {
    this.inputs = this.inputs.map((current, position) => (position === index ? value : current));
  }

  #options() {
    return html`${PATTERNS.map((pattern) => html`<option value=${`pattern:${pattern}`}>Pattern ${pattern}</option>`)}
    ${this.media.map((file) => html`<option value=${`file:${file.name}`}>${file.name}</option>`)}`;
  }

  #setup() {
    return html`<vj-card>
      <div slot="headline">Nuovo mixer</div>
      <div class="setup">
        <vj-text-field label="Nome" maxlength="24" .value=${this.name} @valuechange=${(e: CustomEvent<string>) => (this.name = e.detail)}></vj-text-field>
        ${this.inputs.map(
          (value, index) => html`<div class="row">
            <label>Ingresso ${index + 1}
              <select .value=${value} @change=${(e: Event) => this.#setInput(index, (e.target as HTMLSelectElement).value)}>${this.#options()}</select>
            </label>
            <vj-button variant="text" ?disabled=${this.inputs.length <= MIN_INPUTS} @click=${() => (this.inputs = this.inputs.filter((_, position) => position !== index))}>Togli</vj-button>
          </div>`,
        )}
        <div class="row">
          <vj-button variant="tonal" ?disabled=${this.inputs.length >= MAX_INPUTS} @click=${() => (this.inputs = [...this.inputs, "pattern:smpte"])}>Aggiungi ingresso</vj-button>
        </div>
        <label>Destinazione
          <select .value=${this.outputKind} @change=${(e: Event) => (this.outputKind = (e.target as HTMLSelectElement).value as OutputKind)}>
            <option value="display">Schermo / HDMI</option>
            <option value="ndi">NDI</option>
            <option value="srt">SRT</option>
            <option value="rtmp">RTMP</option>
            <option value="whip">WebRTC (WHIP)</option>
          </select>
        </label>
        ${this.outputKind === "display" ? "" : html`<vj-text-field label="Indirizzo o nome" .value=${this.target} @valuechange=${(e: CustomEvent<string>) => (this.target = e.detail)}></vj-text-field>`}
        <vj-button @click=${() => void this.#start()}>Avvia mixer</vj-button>
      </div>
    </vj-card>`;
  }

  #console(job: JobStatus) {
    const state = job.mixer;
    const source = job.spec.source;
    const inputs = source.kind === "mixer" ? source.inputs : [];
    return html`<vj-card>
      <div slot="headline">${job.id}</div>
      <div class="console">
        ${this.previewUrl ? html`<img class="monitor" alt="Anteprima del mixer" src=${this.previewUrl} />` : ""}
        <div class="inputs" role="group" aria-label="Ingressi">
          ${inputs.map((input, index) => {
            const role = state?.program === index ? "program" : state?.preview === index ? "preview" : "";
            const label = input.kind === "file" ? input.name : `Pattern ${input.pattern}`;
            return html`<button class="tile" data-role=${role} @click=${() => void this.#send(job, { cmd: "preview", input: index })} @dblclick=${() => void this.#send(job, { cmd: "program", input: index, ms: 0 })}>
              ${index + 1} · ${label}<br />${role === "program" ? "PROGRAMMA" : role === "preview" ? "ANTEPRIMA" : ""}
            </button>`;
          })}
        </div>
        <p>Un tocco sceglie l'anteprima, un doppio tocco manda l'ingresso direttamente in programma.</p>
        <div class="row">
          <select .value=${String(this.transition)} @change=${(e: Event) => (this.transition = Number((e.target as HTMLSelectElement).value))}>
            ${TRANSITIONS.map((item) => html`<option value=${String(item.ms)} ?selected=${item.ms === this.transition}>${item.label}</option>`)}
          </select>
          <vj-button @click=${() => void this.#send(job, { cmd: "take", ms: this.transition })}>Take</vj-button>
          <vj-button variant="tonal" @click=${() => void this.#send(job, { cmd: "take", ms: 0 })}>Taglio</vj-button>
          <vj-button variant="text" @click=${() => void this.#stop(job)}>Ferma</vj-button>
        </div>
      </div>
    </vj-card>`;
  }

  override render() {
    if (isTauri()) {
      return html`<vj-empty-state headline="Gestione dal browser" supporting="Apri l'indirizzo HTTPS del motore da un browser o da Android per usare il mixer."></vj-empty-state>`;
    }
    const job = this.#active();
    return html`<header>
        <h1>Mixer live</h1>
        <p>Più ingressi, anteprima e programma, passaggi con dissolvenza. Richiede Linux con lo script di supporto installato.</p>
      </header>
      ${job ? this.#console(job) : this.#setup()}
      ${this.status ? html`<p role="status">${this.status}</p>` : ""}`;
  }
}

customElements.define("vj-mixer-page", VjMixerPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-mixer-page": VjMixerPage;
  }
}
