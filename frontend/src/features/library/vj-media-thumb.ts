import { LitElement, css, html, nothing } from "lit";
import "../../design-system/components/icon/vj-icon.ts";
import { Film, ImageOff } from "lucide";
import { mediaUrl } from "./media-url.ts";

export class VjMediaThumb extends LitElement {
  static override properties = {
    name: { type: String },
    kind: { type: String },
    controls: { type: Boolean },
    src: { state: true },
    failed: { state: true },
  };

  static override styles = css`
    :host {
      display: block;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: var(--md-sys-shape-corner-medium);
      background: var(--md-sys-color-surface-container-lowest, #07070d);
    }
    img,
    video,
    .fallback {
      width: 100%;
      height: 100%;
      display: grid;
      place-items: center;
      object-fit: contain;
      color: var(--md-sys-color-on-surface-variant);
    }
    .fallback {
      background: repeating-linear-gradient(135deg, transparent 0 10px, rgb(255 255 255 / 0.03) 10px 20px);
    }
  `;

  declare name: string;
  declare kind: "image" | "video";
  declare controls: boolean;
  declare src: string | undefined;
  declare failed: boolean;
  #observer: IntersectionObserver | undefined;

  constructor() {
    super();
    this.name = "";
    this.kind = "image";
    this.controls = false;
    this.failed = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        this.#observer?.disconnect();
        void this.#load();
      }
    });
    this.#observer.observe(this);
  }

  override disconnectedCallback(): void {
    this.#observer?.disconnect();
    super.disconnectedCallback();
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has("name") && changed.get("name") !== undefined) {
      this.src = undefined;
      this.failed = false;
      void this.#load();
    }
    if (changed.has("controls") && this.controls) void this.#load();
  }

  async #load(): Promise<void> {
    if (this.src || !this.name) return;
    if (this.kind === "video" && !this.controls) return;
    try {
      this.src = await mediaUrl(this.name);
    } catch {
      this.failed = true;
    }
  }

  override render() {
    if (this.failed) return html`<div class="fallback"><vj-icon .icon=${ImageOff} style="--vj-icon-size:1.75rem"></vj-icon></div>`;
    if (this.kind === "image") {
      return this.src ? html`<img src=${this.src} alt="" decoding="async" />` : html`<div class="fallback"></div>`;
    }
    if (this.controls && this.src) return html`<video src=${this.src} controls muted playsinline preload="metadata"></video>`;
    return html`<div class="fallback"><vj-icon .icon=${Film} style="--vj-icon-size:2rem"></vj-icon></div>${nothing}`;
  }
}

customElements.define("vj-media-thumb", VjMediaThumb);

declare global {
  interface HTMLElementTagNameMap {
    "vj-media-thumb": VjMediaThumb;
  }
}
