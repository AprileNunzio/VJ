import { mediaUrl } from "../../library/media-url.ts";
import { errorChannel } from "../../../core/errors/error-channel.ts";
import type { AnimationInstance } from "./types.ts";

const VIDEO_EXTENSIONS = new Set(["mp4", "m4v", "webm", "mov", "mkv", "ogv", "avi", "ts"]);

export interface MediaOptions {
  readonly name: string;
  readonly repeat: boolean;
  readonly audio: boolean;
  readonly width: number;
  readonly height: number;
}

export const isVideoName = (name: string): boolean => VIDEO_EXTENSIONS.has(name.slice(name.lastIndexOf(".") + 1).toLowerCase());

export class MediaInstance implements AnimationInstance {
  #width: number;
  #height: number;
  #source: CanvasImageSource | undefined;
  #video: HTMLVideoElement | undefined;
  #disposed = false;

  constructor(options: MediaOptions) {
    this.#width = options.width;
    this.#height = options.height;
    void this.#load(options);
  }

  async #load(options: MediaOptions): Promise<void> {
    try {
      const url = await mediaUrl(options.name);
      if (this.#disposed) return;
      if (isVideoName(options.name)) {
        const video = document.createElement("video");
        video.src = url;
        video.loop = options.repeat;
        video.muted = !options.audio;
        video.playsInline = true;
        this.#video = video;
        await video.play().catch(() => {
          video.muted = true;
          return video.play();
        });
        this.#source = video;
      } else {
        const image = new Image();
        image.decoding = "async";
        image.src = url;
        await image.decode();
        if (!this.#disposed) this.#source = image;
      }
    } catch (cause) {
      errorChannel.report(cause);
    }
  }

  update(): void {}

  render(g: CanvasRenderingContext2D): void {
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.fillStyle = "#000";
    g.fillRect(0, 0, this.#width, this.#height);
    const source = this.#source;
    if (!source) return;
    const sw = source instanceof HTMLVideoElement ? source.videoWidth : (source as HTMLImageElement).naturalWidth;
    const sh = source instanceof HTMLVideoElement ? source.videoHeight : (source as HTMLImageElement).naturalHeight;
    if (!sw || !sh) return;
    const scale = Math.min(this.#width / sw, this.#height / sh);
    const w = sw * scale;
    const h = sh * scale;
    g.drawImage(source, (this.#width - w) / 2, (this.#height - h) / 2, w, h);
  }

  resize(width: number, height: number): void {
    this.#width = width;
    this.#height = height;
  }

  dispose(): void {
    this.#disposed = true;
    this.#video?.pause();
    this.#video?.removeAttribute("src");
    this.#video?.load();
    this.#source = undefined;
  }
}
