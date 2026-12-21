import { LitElement, css, html } from "lit";
import { CheckCircle2, Film, ImagePlus, UploadCloud, XCircle } from "lucide";
import { apiFetch } from "../../core/ipc/http-bridge.ts";
import { session } from "../../core/ipc/session.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/icon/vj-icon.ts";
import { formatBytes } from "./media-url.ts";

const ALLOWED_EXT = new Set(["mp4", "mkv", "mov", "webm", "avi", "m4v", "ts", "ogv", "png", "jpg", "jpeg", "svg", "webp"]);

interface UploadEntry {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  progress: number;
  state: "uploading" | "done" | "error";
  error?: string;
}

const sanitizeFileName = (raw: string): string => {
  const dot = raw.lastIndexOf(".");
  const rawStem = dot > 0 ? raw.slice(0, dot) : raw;
  const rawExt = dot > 0 ? raw.slice(dot + 1).toLowerCase() : "mp4";
  const ext = ALLOWED_EXT.has(rawExt) ? rawExt : "";
  if (!ext) return "";
  const stem = rawStem
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/\.+/g, "")
    .slice(0, 90 - ext.length)
    .toLowerCase();
  return `${stem || `media-${Date.now()}`}.${ext}`;
};

export class VjMediaUploader extends LitElement {
  static override properties = {
    dragging: { state: true },
    uploads: { state: true },
    notice: { state: true },
  };

  static override styles = css`
    :host {
      display: grid;
      gap: var(--vj-space-3);
    }
    .dropzone {
      display: grid;
      justify-items: center;
      gap: var(--vj-space-2);
      padding: var(--vj-space-5) var(--vj-space-4);
      border: 2px dashed var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-extra-large, 1.25rem);
      background: var(--md-sys-color-surface-container-low);
      color: var(--md-sys-color-on-surface);
      text-align: center;
      cursor: pointer;
      transition: border-color 160ms ease, background 160ms ease, transform 160ms ease;
    }
    .dropzone:hover,
    .dropzone[data-dragging="true"] {
      border-color: var(--md-sys-color-primary);
      background: color-mix(in srgb, var(--md-sys-color-primary) 12%, var(--md-sys-color-surface-container));
      transform: translateY(-1px);
    }
    .icon-ring {
      --vj-icon-size: 1.75rem;
      display: grid;
      place-items: center;
      width: 3.5rem;
      height: 3.5rem;
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-primary-container);
      color: var(--md-sys-color-on-primary-container);
    }
    .title {
      font: var(--md-sys-typescale-title-medium);
      font-weight: 600;
    }
    .hint {
      margin: 0;
      font: var(--md-sys-typescale-body-small);
      color: var(--md-sys-color-on-surface-variant);
      max-width: 44ch;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--vj-space-2);
      margin-top: var(--vj-space-1);
    }
    input[type="file"] {
      display: none;
    }
    .list {
      display: grid;
      gap: var(--vj-space-2);
    }
    .row {
      display: grid;
      gap: 0.35rem;
      padding: var(--vj-space-2) var(--vj-space-3);
      border-radius: var(--md-sys-shape-corner-large);
      background: var(--md-sys-color-surface-container-highest);
    }
    .row-head {
      --vj-icon-size: 1.1rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--vj-space-2);
      font: var(--md-sys-typescale-label-large);
    }
    .name {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .ok {
      color: #34d399;
    }
    .err {
      color: var(--md-sys-color-error);
    }
    .bar {
      height: 6px;
      border-radius: 999px;
      background: var(--md-sys-color-surface-container);
      overflow: hidden;
    }
    .fill {
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, var(--md-sys-color-primary), var(--md-sys-color-tertiary));
      transition: width 120ms linear;
    }
    .notice {
      margin: 0;
      font: var(--md-sys-typescale-body-small);
      color: var(--md-sys-color-on-surface-variant);
    }
  `;

  declare dragging: boolean;
  declare uploads: readonly UploadEntry[];
  declare notice: string;
  #seq = 0;

  constructor() {
    super();
    this.dragging = false;
    this.uploads = [];
    this.notice = "";
  }

  #openPicker(accept: string): void {
    const input = this.renderRoot.querySelector<HTMLInputElement>("#picker");
    if (!input) return;
    input.accept = accept;
    input.value = "";
    input.click();
  }

  #onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging = true;
  }

  #onDragLeave(): void {
    this.dragging = false;
  }

  #onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging = false;
    const files = event.dataTransfer?.files;
    if (files?.length) void this.#handleFiles(Array.from(files));
  }

  #onChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files;
    if (files?.length) void this.#handleFiles(Array.from(files));
  }

  #patch(id: string, update: Partial<UploadEntry>): void {
    this.uploads = this.uploads.map((item) => (item.id === id ? { ...item, ...update } : item));
  }

  async #handleFiles(files: readonly File[]): Promise<void> {
    this.notice = "";
    let uploadedAny = false;
    for (const file of files) {
      const safeName = sanitizeFileName(file.name);
      const id = `up-${++this.#seq}`;
      if (!safeName) {
        this.uploads = [
          {
            id,
            name: file.name,
            size: file.size,
            progress: 0,
            state: "error",
            error: "Formato non supportato (usa MP4, WebM, MOV, MKV, AVI, PNG, JPG, WebP, SVG).",
          },
          ...this.uploads,
        ];
        continue;
      }
      this.uploads = [{ id, name: safeName, size: file.size, progress: 0, state: "uploading" }, ...this.uploads];
      try {
        await this.#uploadOne(file, safeName, (pct) => this.#patch(id, { progress: pct }));
        this.#patch(id, { progress: 100, state: "done" });
        uploadedAny = true;
      } catch (cause) {
        this.#patch(id, { state: "error", error: cause instanceof Error ? cause.message : "Errore di caricamento." });
      }
    }
    if (uploadedAny) {
      this.dispatchEvent(new CustomEvent("uploaded", { bubbles: true, composed: true }));
      this.notice = "Caricamento completato! Sincronizzazione automatica avviata verso tutti i nodi della rete mesh.";
      apiFetch("/mesh/media-sync", { method: "POST" }).catch(() => undefined);
    }
  }

  #uploadOne(file: File, safeName: string, onProgress: (pct: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const token = session.token();
      if (!token) {
        reject(new Error("Accesso richiesto."));
        return;
      }
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", `/api/v1/video/media/${encodeURIComponent(safeName)}`, true);
      xhr.setRequestHeader("authorization", `Bearer ${token}`);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(`Upload rifiutato (${xhr.status}).`));
      };
      xhr.onerror = () => reject(new Error("Connessione interrotta durante il caricamento."));
      xhr.send(file);
    });
  }

  override render() {
    return html`<div
        class="dropzone"
        data-dragging=${this.dragging ? "true" : "false"}
        @dragover=${(e: DragEvent) => this.#onDragOver(e)}
        @dragleave=${() => this.#onDragLeave()}
        @drop=${(e: DragEvent) => this.#onDrop(e)}
        @click=${() => this.#openPicker("image/*,video/*")}
      >
        <div class="icon-ring"><vj-icon .icon=${UploadCloud}></vj-icon></div>
        <div class="title">Trascina qui foto o video, oppure tocca per scegliere</div>
        <p class="hint">
          Funziona da PC, Mac e smartphone (Galleria o Fotocamera). I formati non standard vengono convertiti
          automaticamente e distribuiti a tutti i nodi della rete mesh.
        </p>
        <div class="actions" @click=${(e: Event) => e.stopPropagation()}>
          <vj-button variant="filled" @click=${() => this.#openPicker("video/*,image/*")}>
            <vj-icon .icon=${ImagePlus}></vj-icon> Foto & Video
          </vj-button>
          <vj-button variant="tonal" @click=${() => this.#openPicker("video/*,.mkv,.mov,.avi,.ts,.m4v,.ogv")}>
            <vj-icon .icon=${Film}></vj-icon> Solo Video
          </vj-button>
        </div>
        <input id="picker" type="file" multiple accept="image/*,video/*" @change=${(e: Event) => this.#onChange(e)} />
      </div>
      ${this.uploads.length
        ? html`<div class="list">${this.uploads.map(
            (item) => html`<div class="row">
              <div class="row-head">
                <span class="name">
                  ${item.state === "done"
                    ? html`<vj-icon class="ok" .icon=${CheckCircle2}></vj-icon>`
                    : item.state === "error"
                      ? html`<vj-icon class="err" .icon=${XCircle}></vj-icon>`
                      : ""}
                  <strong>${item.name}</strong>
                </span>
                <span>${item.state === "done" ? "Pronto" : item.state === "error" ? "Errore" : `${item.progress}%`} · ${formatBytes(item.size)}</span>
              </div>
              ${item.state === "error"
                ? html`<p class="notice err">${item.error}</p>`
                : html`<div class="bar"><div class="fill" style="width:${item.progress}%"></div></div>`}
            </div>`,
          )}</div>`
        : ""}
      ${this.notice ? html`<p class="notice" role="status">${this.notice}</p>` : ""}`;
  }
}

customElements.define("vj-media-uploader", VjMediaUploader);

declare global {
  interface HTMLElementTagNameMap {
    "vj-media-uploader": VjMediaUploader;
  }
}
