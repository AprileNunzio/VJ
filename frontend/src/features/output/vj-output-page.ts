import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { apiJson } from "../../core/ipc/http-bridge.ts";
import { ZonePlayer } from "../animations/engine/zone-player.ts";
import type { ShowState, ZoneMapping } from "../animations/show/model.ts";
import { showStore } from "../animations/show/store.ts";
import { ZONE_COMMAND_EVENT, type ZoneCommandDetail } from "../animations/show/sync.ts";
import { DEFAULT_CANVAS } from "../devices/display.service.ts";
import { WarpRenderer, buildGeometry } from "./warp-renderer.ts";

const SOURCE_WIDTH = 1280;
const SOURCE_HEIGHT = 720;
const GUIDE_POLL_MS = 2000;
const GUIDE_FRESH_MS = 7000;
const GUIDE_KEY = "output-guides";
const COLORS = ["#ff4d6d", "#4dd2ff", "#ffd24d", "#7dff7d", "#c58bff", "#ff9a4d"];

interface Layer {
  readonly player: ZonePlayer;
  readonly canvas: HTMLCanvasElement;
  mapping: ZoneMapping;
  name: string;
  signature: string;
}

const outline = (mapping: ZoneMapping, width: number, height: number): readonly { x: number; y: number }[] => {
  if (mapping.kind === "rect") return [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }];
  if (mapping.kind === "corners") return mapping.points;
  const { columns, rows, points } = mapping;
  const at = (c: number, r: number) => points[r * (columns + 1) + c] ?? { x: 0, y: 0 };
  const edge: { x: number; y: number }[] = [];
  for (let c = 0; c <= columns; c += 1) edge.push(at(c, 0));
  for (let r = 1; r <= rows; r += 1) edge.push(at(columns, r));
  for (let c = columns - 1; c >= 0; c -= 1) edge.push(at(c, rows));
  for (let r = rows - 1; r >= 1; r -= 1) edge.push(at(0, r));
  return edge;
};

export class VjOutputPage extends LitElement {
  static override styles = css`
    :host {
      position: fixed;
      inset: 0;
      display: block;
      background: #000;
      cursor: none;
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
  #lastGuideValue: unknown;
  #lastGuideChange = 0;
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
        player.resize(SOURCE_WIDTH, SOURCE_HEIGHT);
        player.start();
        layer = { player, canvas, mapping: zone.mapping ?? { kind: "rect" }, name: zone.name, signature: "" };
        this.#layers.set(zone.id, layer);
      }
      layer.mapping = zone.mapping ?? { kind: "rect" };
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
      const value = await apiJson<unknown>(`/settings/${GUIDE_KEY}`);
      if (value !== this.#lastGuideValue) {
        this.#lastGuideValue = value;
        this.#lastGuideChange = performance.now();
      }
    } catch {
      this.#lastGuideValue = undefined;
    }
    this.#guides = this.#lastGuideValue !== undefined && performance.now() - this.#lastGuideChange < GUIDE_FRESH_MS;
  }

  #paint(stage: HTMLCanvasElement): void {
    const width = Math.max(1, Math.round(stage.clientWidth * Math.min(2, window.devicePixelRatio || 1)));
    const height = Math.max(1, Math.round(stage.clientHeight * Math.min(2, window.devicePixelRatio || 1)));
    if (stage.width !== width || stage.height !== height) {
      stage.width = width;
      stage.height = height;
    }
    const scaleX = width / DEFAULT_CANVAS.width;
    const scaleY = height / DEFAULT_CANVAS.height;
    const items = [...this.#layers.values()].map((layer) => ({
      source: layer.canvas,
      geometry: buildGeometry(layer.mapping, width, height, scaleX, scaleY),
    }));
    this.#renderer?.draw(width, height, items);
    this.#drawGuides(width, height, scaleX, scaleY);
  }

  #drawGuides(width: number, height: number, scaleX: number, scaleY: number): void {
    const overlay = this.renderRoot.querySelector<HTMLCanvasElement>("#guides");
    const g = overlay?.getContext("2d");
    if (!overlay || !g) return;
    if (overlay.width !== width || overlay.height !== height) {
      overlay.width = width;
      overlay.height = height;
    }
    g.clearRect(0, 0, width, height);
    if (!this.#guides) return;
    let index = 0;
    for (const layer of this.#layers.values()) {
      const color = COLORS[index % COLORS.length] ?? "#fff";
      index += 1;
      const points = outline(layer.mapping, DEFAULT_CANVAS.width, DEFAULT_CANVAS.height);
      g.beginPath();
      points.forEach((point, i) => (i === 0 ? g.moveTo(point.x * scaleX, point.y * scaleY) : g.lineTo(point.x * scaleX, point.y * scaleY)));
      g.closePath();
      g.lineWidth = Math.max(3, width / 480);
      g.strokeStyle = color;
      g.stroke();
      const first = points[0];
      if (first) {
        g.fillStyle = color;
        g.font = `${Math.round(width / 60)}px sans-serif`;
        g.fillText(layer.name, first.x * scaleX + 12, first.y * scaleY + width / 50);
      }
    }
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
