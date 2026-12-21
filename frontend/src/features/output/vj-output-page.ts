import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { apiJson } from "../../core/ipc/http-bridge.ts";
import { isConstrainedGpu } from "../animations/engine/cinema.ts";
import { ZonePlayer } from "../animations/engine/zone-player.ts";
import type { ContentFit, ShowState, ZoneMapping } from "../animations/show/model.ts";
import { showStore } from "../animations/show/store.ts";
import { ZONE_COMMAND_EVENT, type ZoneCommandDetail } from "../animations/show/sync.ts";
import { DEFAULT_CANVAS, type OutputResolution, loadOutputResolution } from "../devices/display.service.ts";
import { LIVE_MIXER_KEY, type LiveMixerState, ZONES_SOURCE_ID, sanitizeMixerState } from "../mixer/live-mixer.service.ts";
import { drawCalibration } from "./calibration-overlay.ts";
import { DEFAULT_OUTPUT_PREFS, OUTPUT_COLOR_KEY, type OutputColorPrefs, sanitizeOutputPrefs } from "./output-prefs.service.ts";
import { type TestPatternKind, drawTestPattern } from "./test-patterns.ts";
import { WarpRenderer, buildGeometry } from "./warp-renderer.ts";

const DEFAULT_SOURCE_WIDTH = 1920;
const DEFAULT_SOURCE_HEIGHT = 1080;
const SAFE_SOURCE_WIDTH = 1280;
const SAFE_SOURCE_HEIGHT = 720;
const MAX_SOURCE_WIDTH = 3840;
const MAX_SOURCE_HEIGHT = 2160;
const GUIDE_POLL_MS = 600;
const GUIDE_FRESH_MS = 4500;
const GUIDE_KEY = "output-guides";

interface Layer {
  readonly id: string;
  readonly player: ZonePlayer;
  readonly canvas: HTMLCanvasElement;
  mapping: ZoneMapping;
  fit: ContentFit;
  sourceWidth: number;
  sourceHeight: number;
  name: string;
  signature: string;
}

interface GuideSignal {
  readonly active: boolean;
  readonly zoneId: string;
  readonly pattern: TestPatternKind;
  readonly at: number;
}

const parseGuideSignal = (value: unknown): GuideSignal | undefined => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return { active: true, zoneId: "", pattern: "grid", at: value };
  }
  if (value && typeof value === "object" && "active" in value) {
    const raw = value as { active: unknown; zoneId?: unknown; pattern?: unknown; at?: unknown };
    const p = raw.pattern;
    const pattern: TestPatternKind = p === "checker" || p === "bars" || p === "focus" ? p : "grid";
    return {
      active: Boolean(raw.active),
      zoneId: typeof raw.zoneId === "string" ? raw.zoneId : "",
      pattern,
      at: typeof raw.at === "number" && Number.isFinite(raw.at) ? raw.at : 0,
    };
  }
  return undefined;
};

export class VjOutputPage extends LitElement {
  static override styles = css`
    :host {
      position: fixed;
      inset: 0;
      display: block;
      width: 100vw;
      height: 100vh;
      background: #000;
      cursor: none;
      overflow: hidden;
    }
    canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
  `;

  #layers = new Map<string, Layer>();
  #renderer: WarpRenderer | undefined;
  #frame = 0;
  #guides = false;
  #activeZoneId = "";
  #testPattern: TestPatternKind = "grid";
  #lastGuideAt = 0;
  #lastGuideChange = 0;
  #resolution: OutputResolution | null = null;
  #colorPrefs: OutputColorPrefs = DEFAULT_OUTPUT_PREFS;
  #mixer: LiveMixerState | undefined;
  #overridePlayer: ZonePlayer | undefined;
  #overrideCanvas: HTMLCanvasElement | undefined;
  #lastOverrideId = "";
  #fromPlayer: ZonePlayer | undefined;
  #fromCanvas: HTMLCanvasElement | undefined;
  #lastFromId = "";
  #pollTimer: number | undefined;
  #unsubscribe: (() => void) | undefined;

  readonly #onCommand = (event: Event): void => {
    const { zone, command } = (event as CustomEvent<ZoneCommandDetail>).detail;
    const layer = this.#layers.get(zone);
    if (!layer) return;
    if (command.kind === "play") layer.player.setPlaying(true);
    else if (command.kind === "pause") layer.player.setPlaying(false);
    else if (command.kind === "next") layer.player.next();
    else if (command.kind === "previous") layer.player.previous();
  };

  override firstUpdated(): void {
    const stage = this.renderRoot.querySelector<HTMLCanvasElement>("#stage");
    if (!stage) return;
    try {
      this.#renderer = new WarpRenderer(stage);
    } catch (cause) {
      errorChannel.report(cause);
      return;
    }
    this.#sync(showStore.state);
    this.#unsubscribe = showStore.subscribe((state) => this.#sync(state));
    window.addEventListener(ZONE_COMMAND_EVENT, this.#onCommand);
    void this.#pollGuides();
    this.#pollTimer = window.setInterval(() => void this.#pollGuides(), GUIDE_POLL_MS);
    const loop = (): void => {
      this.#frame = requestAnimationFrame(loop);
      this.#paint(stage);
    };
    this.#frame = requestAnimationFrame(loop);
  }

  override disconnectedCallback(): void {
    cancelAnimationFrame(this.#frame);
    window.clearInterval(this.#pollTimer);
    window.removeEventListener(ZONE_COMMAND_EVENT, this.#onCommand);
    this.#unsubscribe?.();
    this.#overridePlayer?.dispose();
    this.#fromPlayer?.dispose();
    this.#layers.forEach((layer) => layer.player.dispose());
    this.#layers.clear();
    super.disconnectedCallback();
  }

  #sync(state: ShowState): void {
    const wanted = new Set(state.zones.map((zone) => zone.id));
    for (const [id, layer] of this.#layers) {
      if (wanted.has(id)) continue;
      layer.player.dispose();
      this.#layers.delete(id);
    }
    for (const zone of state.zones) {
      let layer = this.#layers.get(zone.id);
      if (!layer) {
        const canvas = document.createElement("canvas");
        const player = new ZonePlayer(canvas, () => undefined);
        player.resize(DEFAULT_SOURCE_WIDTH, DEFAULT_SOURCE_HEIGHT);
        player.start();
        layer = {
          id: zone.id,
          player,
          canvas,
          mapping: zone.mapping ?? { kind: "rect" },
          fit: zone.fit ?? "contain",
          sourceWidth: DEFAULT_SOURCE_WIDTH,
          sourceHeight: DEFAULT_SOURCE_HEIGHT,
          name: zone.name,
          signature: "",
        };
        this.#layers.set(zone.id, layer);
      }
      layer.mapping = zone.mapping ?? { kind: "rect" };
      layer.fit = zone.fit ?? "contain";
      layer.name = zone.name;
      const signature = JSON.stringify([zone.entries, zone.loop, zone.audio]);
      if (signature !== layer.signature) {
        layer.signature = signature;
        layer.player.configure({ entries: zone.entries, loop: zone.loop, audio: zone.audio });
      }
    }
  }

  async #pollGuides(): Promise<void> {
    try {
      const [rawGuide, resolution, rawMixer, rawColor] = await Promise.all([
        apiJson<unknown>(`/settings/${GUIDE_KEY}`).catch(() => undefined),
        loadOutputResolution("local").catch(() => null),
        apiJson<unknown>(`/settings/${LIVE_MIXER_KEY}`).catch(() => undefined),
        apiJson<unknown>(`/settings/${OUTPUT_COLOR_KEY}`).catch(() => undefined),
      ]);
      this.#resolution = resolution;
      if (rawMixer !== undefined) {
        this.#mixer = sanitizeMixerState(rawMixer);
      }
      if (rawColor !== undefined) {
        this.#colorPrefs = sanitizeOutputPrefs(rawColor);
      }
      const signal = parseGuideSignal(rawGuide);
      if (!signal) {
        this.#guides = false;
        return;
      }
      if (!signal.active) {
        this.#guides = false;
        this.#activeZoneId = "";
        this.#lastGuideAt = signal.at;
        return;
      }
      this.#activeZoneId = signal.zoneId;
      this.#testPattern = signal.pattern;
      if (signal.at !== this.#lastGuideAt) {
        this.#lastGuideAt = signal.at;
        this.#lastGuideChange = performance.now();
      }
      this.#guides = performance.now() - this.#lastGuideChange < GUIDE_FRESH_MS;
    } catch {
      this.#guides = false;
    }
  }

  #ensureOverride(id: string, width: number, height: number): HTMLCanvasElement {
    if (!this.#overrideCanvas || !this.#overridePlayer) {
      const canvas = document.createElement("canvas");
      const player = new ZonePlayer(canvas, () => undefined);
      player.resize(width, height);
      player.start();
      this.#overrideCanvas = canvas;
      this.#overridePlayer = player;
    }
    if (this.#overrideCanvas.width !== width || this.#overrideCanvas.height !== height) {
      this.#overridePlayer.resize(width, height);
    }
    if (this.#lastOverrideId !== id) {
      this.#lastOverrideId = id;
      this.#overridePlayer.configure({ entries: [{ animation: id, seconds: 3600 }], loop: "entry", audio: false });
    }
    return this.#overrideCanvas;
  }

  #ensureFrom(id: string, width: number, height: number): HTMLCanvasElement {
    if (!this.#fromCanvas || !this.#fromPlayer) {
      const canvas = document.createElement("canvas");
      const player = new ZonePlayer(canvas, () => undefined);
      player.resize(width, height);
      player.start();
      this.#fromCanvas = canvas;
      this.#fromPlayer = player;
    }
    if (this.#fromCanvas.width !== width || this.#fromCanvas.height !== height) {
      this.#fromPlayer.resize(width, height);
    }
    if (this.#lastFromId !== id) {
      this.#lastFromId = id;
      this.#fromPlayer.configure({ entries: [{ animation: id, seconds: 3600 }], loop: "entry", audio: false });
    }
    return this.#fromCanvas;
  }

  #paint(stage: HTMLCanvasElement): void {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.min(MAX_SOURCE_WIDTH, this.#resolution?.width ?? Math.max(1, Math.round(stage.clientWidth * ratio)));
    const height = Math.min(MAX_SOURCE_HEIGHT, this.#resolution?.height ?? Math.max(1, Math.round(stage.clientHeight * ratio)));
    if (stage.width !== width || stage.height !== height) {
      stage.width = width;
      stage.height = height;
    }
    const overlay = this.renderRoot.querySelector<HTMLCanvasElement>("#guides");
    if (this.#guides) {
      this.#renderer?.draw(width, height, []);
      if (overlay) {
        if (this.#testPattern === "grid") {
          drawCalibration(
            overlay,
            [...this.#layers.values()].map((layer) => ({ id: layer.id, name: layer.name, mapping: layer.mapping })),
            this.#activeZoneId,
            DEFAULT_CANVAS.width,
            DEFAULT_CANVAS.height,
            width,
            height,
          );
        } else {
          drawTestPattern(overlay, this.#testPattern, width, height);
        }
      }
      return;
    }
    if (overlay) {
      const g = overlay.getContext("2d");
      if (g) g.clearRect(0, 0, overlay.width, overlay.height);
    }
    if (this.#mixer?.blackout) {
      this.#renderer?.draw(width, height, []);
      return;
    }
    const dimmer = this.#mixer?.dimmer ?? 1;
    const effectiveColor = {
      ...this.#colorPrefs,
      brightness: this.#colorPrefs.brightness * Math.max(0, Math.min(1, dimmer)) * (this.#mixer?.flash ? 1.85 : 1),
    };
    this.#overridePlayer?.setPlaying(!this.#mixer?.freeze);
    const scaleX = width / DEFAULT_CANVAS.width;
    const scaleY = height / DEFAULT_CANVAS.height;
    const constrained = isConstrainedGpu();
    const targetW = constrained ? SAFE_SOURCE_WIDTH : Math.min(MAX_SOURCE_WIDTH, Math.max(DEFAULT_SOURCE_WIDTH, width));
    const targetH = constrained ? SAFE_SOURCE_HEIGHT : Math.min(MAX_SOURCE_HEIGHT, Math.max(DEFAULT_SOURCE_HEIGHT, height));
    if (this.#mixer && this.#mixer.programId !== ZONES_SOURCE_ID) {
      const geometry = buildGeometry({ kind: "rect" }, width, height, scaleX, scaleY, "cover", targetW / targetH);
      const manualMix = Math.max(0, Math.min(1, this.#mixer.mixRatio ?? 0));
      const elapsed = Date.now() - this.#mixer.takeAt;
      const fading =
        this.#mixer.transitionMs > 0 &&
        this.#mixer.fromId !== ZONES_SOURCE_ID &&
        this.#mixer.fromId !== this.#mixer.programId &&
        elapsed >= 0 &&
        elapsed < this.#mixer.transitionMs;
      const incoming = this.#ensureOverride(this.#mixer.programId, targetW, targetH);
      if (manualMix > 0.01 && this.#mixer.previewId !== ZONES_SOURCE_ID && this.#mixer.previewId !== this.#mixer.programId) {
        const previewCanvas = this.#ensureFrom(this.#mixer.previewId, targetW, targetH);
        this.#renderer?.draw(
          width,
          height,
          [
            { source: incoming, geometry, alpha: 1 - manualMix },
            { source: previewCanvas, geometry, alpha: manualMix },
          ],
          effectiveColor,
        );
      } else if (fading) {
        const progress = Math.min(1, Math.max(0, elapsed / this.#mixer.transitionMs));
        const outgoing = this.#ensureFrom(this.#mixer.fromId, targetW, targetH);
        this.#renderer?.draw(
          width,
          height,
          [
            { source: outgoing, geometry, alpha: 1 - progress },
            { source: incoming, geometry, alpha: progress },
          ],
          effectiveColor,
        );
      } else {
        this.#renderer?.draw(width, height, [{ source: incoming, geometry, alpha: 1 }], effectiveColor);
      }
      return;
    }
    const items = [...this.#layers.values()].map((layer) => {
      if (layer.sourceWidth !== targetW || layer.sourceHeight !== targetH) {
        layer.sourceWidth = targetW;
        layer.sourceHeight = targetH;
        layer.player.resize(targetW, targetH);
      }
      layer.player.setPlaying(!this.#mixer?.freeze);
      return {
        source: layer.canvas,
        geometry: buildGeometry(layer.mapping, width, height, scaleX, scaleY, layer.fit, layer.sourceWidth / layer.sourceHeight),
        alpha: 1,
      };
    });
    this.#renderer?.draw(width, height, items, effectiveColor);
  }

  override render() {
    return html`<canvas id="stage"></canvas><canvas id="guides"></canvas>`;
  }
}

customElements.define("vj-output-page", VjOutputPage);

declare global {
  interface HTMLElementTagNameMap {
    "vj-output-page": VjOutputPage;
  }
}
