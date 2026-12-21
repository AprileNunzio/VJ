import { errorChannel } from "../../../core/errors/error-channel.ts";
import { findAnimation } from "../catalog.ts";
import { MEDIA_ENTRY } from "../show/model.ts";
import { MediaInstance } from "./media-instance.ts";
import type { LoopMode, PlaylistEntry } from "../show/model.ts";
import { AudioBus } from "./audio-bus.ts";
import { randomSeed, seededRandom } from "./random.ts";
import type { AnimationInstance } from "./types.ts";

const FADE_SECONDS = 0.6;
const MAX_FRAME_SECONDS = 0.1;
const TICK_INTERVAL_MS = 250;

export interface PlayerConfig {
  readonly entries: readonly PlaylistEntry[];
  readonly loop: LoopMode;
  readonly audio: boolean;
}

export interface PlayerState {
  readonly index: number;
  readonly elapsed: number;
  readonly playing: boolean;
}

export class ZonePlayer {
  readonly #canvas: HTMLCanvasElement;
  readonly #g: CanvasRenderingContext2D;
  readonly #audio = new AudioBus();
  readonly #onTick: (state: PlayerState) => void;
  #config: PlayerConfig = { entries: [], loop: "playlist", audio: false };
  #instance: AnimationInstance | undefined;
  #loadedId = "";
  #index = 0;
  #elapsed = 0;
  #playing = true;
  #width = 1;
  #height = 1;
  #frame = 0;
  #last = 0;
  #lastTick = 0;

  constructor(canvas: HTMLCanvasElement, onTick: (state: PlayerState) => void) {
    const g = canvas.getContext("2d");
    if (!g) throw new Error("canvas 2d context unavailable");
    this.#canvas = canvas;
    this.#g = g;
    this.#onTick = onTick;
  }

  get state(): PlayerState {
    return { index: this.#index, elapsed: this.#elapsed, playing: this.#playing };
  }

  configure(config: PlayerConfig): void {
    this.#config = config;
    this.#audio.setEnabled(config.audio);
    if (this.#index >= config.entries.length) this.#index = 0;
    this.#load(false);
  }

  start(): void {
    if (this.#frame) return;
    this.#last = performance.now();
    const step = (now: number): void => {
      this.#frame = requestAnimationFrame(step);
      const dt = Math.min(MAX_FRAME_SECONDS, (now - this.#last) / 1000);
      this.#last = now;
      this.#advanceFrame(dt, now);
    };
    this.#frame = requestAnimationFrame(step);
  }

  stop(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }

  dispose(): void {
    this.stop();
    this.#instance?.dispose();
    this.#instance = undefined;
    this.#audio.dispose();
  }

  resize(width: number, height: number): void {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.#width = Math.max(1, Math.round(width));
    this.#height = Math.max(1, Math.round(height));
    this.#canvas.width = Math.round(this.#width * ratio);
    this.#canvas.height = Math.round(this.#height * ratio);
    this.#g.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.#g.imageSmoothingEnabled = true;
    this.#g.imageSmoothingQuality = "high";
    this.#instance?.resize(this.#width, this.#height);
  }

  setPlaying(playing: boolean): void {
    this.#playing = playing;
    this.#emit(true);
  }

  next(): void {
    this.jump(this.#index + 1);
  }

  previous(): void {
    this.jump(this.#index - 1);
  }

  jump(index: number): void {
    const count = this.#config.entries.length;
    if (!count) return;
    this.#index = ((index % count) + count) % count;
    this.#elapsed = 0;
    this.#load(true);
    this.#emit(true);
  }

  #entry(): PlaylistEntry | undefined {
    return this.#config.entries[this.#index];
  }

  #load(force: boolean): void {
    const entry = this.#entry();
    if (!entry) {
      this.#instance?.dispose();
      this.#instance = undefined;
      this.#loadedId = "";
      return;
    }
    const key = entry.animation === MEDIA_ENTRY ? `${MEDIA_ENTRY}:${entry.media ?? ""}:${entry.repeatMedia === true}` : entry.animation;
    if (!force && key === this.#loadedId && this.#instance) return;
    this.#instance?.dispose();
    if (entry.animation === MEDIA_ENTRY && entry.media) {
      this.#instance = new MediaInstance({
        name: entry.media,
        repeat: entry.repeatMedia === true,
        audio: this.#config.audio,
        width: this.#width,
        height: this.#height,
      });
    } else {
      this.#instance = findAnimation(entry.animation)?.create({
        width: this.#width,
        height: this.#height,
        audio: this.#audio,
        random: seededRandom(randomSeed()),
      });
    }
    this.#loadedId = key;
    this.#g.globalCompositeOperation = "source-over";
    this.#g.globalAlpha = 1;
    this.#g.fillStyle = "#000";
    this.#g.fillRect(0, 0, this.#width, this.#height);
  }

  #finishEntry(): void {
    const last = this.#index >= this.#config.entries.length - 1;
    if (this.#config.loop === "entry") {
      this.#elapsed = 0;
      this.#load(true);
    } else if (!last || this.#config.loop === "playlist") {
      this.jump(this.#index + 1);
    } else {
      this.#playing = false;
      this.#emit(true);
    }
  }

  #advanceFrame(dt: number, now: number): void {
    const entry = this.#entry();
    if (!entry || !this.#instance) {
      this.#g.fillStyle = "#000";
      this.#g.fillRect(0, 0, this.#width, this.#height);
      return;
    }
    try {
      if (this.#playing) {
        this.#instance.update(dt);
        this.#elapsed += dt;
      }
      this.#instance.render(this.#g);
      this.#drawFade(entry);
    } catch (cause) {
      errorChannel.report(cause);
      this.#instance = undefined;
      this.#loadedId = "";
      this.next();
      return;
    }
    if (this.#playing && this.#elapsed >= entry.seconds) this.#finishEntry();
    this.#emit(false, now);
  }

  #drawFade(entry: PlaylistEntry): void {
    if (this.#config.loop === "entry") return;
    const edge = Math.min(this.#elapsed, entry.seconds - this.#elapsed);
    const alpha = 1 - Math.min(1, Math.max(0, edge / FADE_SECONDS));
    if (alpha <= 0) return;
    this.#g.globalCompositeOperation = "source-over";
    this.#g.globalAlpha = alpha;
    this.#g.fillStyle = "#000";
    this.#g.fillRect(0, 0, this.#width, this.#height);
    this.#g.globalAlpha = 1;
  }

  #emit(force: boolean, now = performance.now()): void {
    if (!force && now - this.#lastTick < TICK_INTERVAL_MS) return;
    this.#lastTick = now;
    this.#onTick(this.state);
  }
}
