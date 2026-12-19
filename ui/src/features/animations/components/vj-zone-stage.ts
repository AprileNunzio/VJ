import { LitElement, css, html } from "lit";
import { errorChannel } from "../../../core/errors/error-channel.ts";
import { ZonePlayer, type PlayerConfig, type PlayerState } from "../engine/zone-player.ts";

export class VjZoneStage extends LitElement {
  static override properties = {
    config: { attribute: false },
  };

  static override styles = css`
    :host {
      display: block;
      position: relative;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: var(--md-sys-shape-corner-large);
      background: #000;
    }
    :host(:fullscreen) {
      border-radius: 0;
      aspect-ratio: auto;
      width: 100vw;
      height: 100vh;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
  `;

  declare config: PlayerConfig;
  #player: ZonePlayer | undefined;
  #observer: ResizeObserver | undefined;

  constructor() {
    super();
    this.config = { entries: [], loop: "playlist", audio: false };
  }

  get player(): ZonePlayer | undefined {
    return this.#player;
  }

  override firstUpdated(): void {
    const canvas = this.renderRoot.querySelector("canvas");
    if (!canvas) return;
    try {
      this.#player = new ZonePlayer(canvas, (state: PlayerState) =>
        this.dispatchEvent(new CustomEvent<PlayerState>("playerstate", { detail: state })),
      );
    } catch (cause) {
      errorChannel.report(cause);
      return;
    }
    this.#observer = new ResizeObserver(([entry]) => {
      if (entry) this.#player?.resize(entry.contentRect.width, entry.contentRect.height);
    });
    this.#observer.observe(this);
    this.#player.resize(this.clientWidth, this.clientHeight);
    this.#player.configure(this.config);
    this.#player.start();
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has("config")) this.#player?.configure(this.config);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer?.disconnect();
    this.#player?.dispose();
    this.#player = undefined;
  }

  override render() {
    return html`<canvas role="img" aria-label="Anteprima animazione"></canvas>`;
  }
}

customElements.define("vj-zone-stage", VjZoneStage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-zone-stage": VjZoneStage;
  }
}
