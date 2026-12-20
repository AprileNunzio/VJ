import { LitElement, css, html, nothing } from "lit";
import "../../design-system/components/button/vj-button.ts";
import { formStyles } from "../../design-system/components/form/form-styles.ts";
import type { Layer, MediaFile } from "./video.service.ts";

const MIN_SIZE = 32;
const MAX_LAYERS = 8;
const KEY_STEP = 10;

type Gesture = { readonly kind: "move" | "resize"; readonly index: number; readonly startX: number; readonly startY: number; readonly origin: Layer };

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

export class VjLayerEditor extends LitElement {
  static override properties = {
    layers: { attribute: false },
    media: { attribute: false },
    canvasWidth: { type: Number },
    canvasHeight: { type: Number },
    selected: { state: true },
  };

  static override styles = [
    formStyles,
    css`
      :host {
        display: grid;
        gap: var(--vj-space-4);
      }
      .stage {
        position: relative;
        width: 100%;
        overflow: hidden;
        border-radius: var(--md-sys-shape-corner-large);
        background: #000;
        outline: 1px solid var(--md-sys-color-outline-variant);
        touch-action: none;
        user-select: none;
      }
      .layer {
        position: absolute;
        box-sizing: border-box;
        display: grid;
        place-items: center;
        overflow: hidden;
        border: 2px solid var(--md-sys-color-outline);
        border-radius: var(--md-sys-shape-corner-small);
        background: color-mix(in srgb, var(--md-sys-color-secondary-container) 85%, transparent);
        color: var(--md-sys-color-on-secondary-container);
        font: var(--md-sys-typescale-label-large);
        cursor: grab;
        touch-action: none;
        transition: border-radius var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial);
      }
      .layer:focus-visible {
        outline: 3px solid var(--md-sys-color-primary);
        outline-offset: 2px;
      }
      .layer[aria-selected="true"] {
        border-color: var(--md-sys-color-primary);
        background: color-mix(in srgb, var(--md-sys-color-primary-container) 90%, transparent);
        color: var(--md-sys-color-on-primary-container);
        border-radius: var(--md-sys-shape-corner-medium);
      }
      .layer:active {
        cursor: grabbing;
      }
      .handle {
        position: absolute;
        right: 0;
        bottom: 0;
        width: 1.75rem;
        height: 1.75rem;
        border-top-left-radius: var(--md-sys-shape-corner-medium);
        background: var(--md-sys-color-primary);
        cursor: nwse-resize;
        touch-action: none;
      }
      .panel,
      .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--vj-space-3);
      }
      label {
        display: grid;
        gap: var(--vj-space-1);
        font: var(--md-sys-typescale-label-large);
      }
      input[type="range"] {
        accent-color: var(--md-sys-color-primary);
        min-height: var(--vj-touch-target);
      }
    `,
  ];

  declare layers: readonly Layer[];
  declare media: readonly MediaFile[];
  declare canvasWidth: number;
  declare canvasHeight: number;
  declare selected: number;
  #gesture: Gesture | undefined;

  constructor() {
    super();
    this.layers = [];
    this.media = [];
    this.canvasWidth = 1920;
    this.canvasHeight = 1080;
    this.selected = -1;
  }

  #emit(layers: readonly Layer[]): void {
    this.dispatchEvent(new CustomEvent<readonly Layer[]>("layerschange", { detail: layers }));
  }

  #replace(index: number, change: Partial<Layer>): void {
    this.#emit(this.layers.map((layer, position) => (position === index ? { ...layer, ...change } : layer)));
  }

  #scale(): number {
    const stage = this.renderRoot.querySelector<HTMLElement>(".stage");
    return stage ? this.canvasWidth / Math.max(1, stage.clientWidth) : 1;
  }

  #begin(event: PointerEvent, kind: Gesture["kind"], index: number): void {
    const origin = this.layers[index];
    if (!origin) return;
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.selected = index;
    this.#gesture = { kind, index, startX: event.clientX, startY: event.clientY, origin };
  }

  #drag(event: PointerEvent): void {
    const gesture = this.#gesture;
    if (!gesture) return;
    const scale = this.#scale();
    const dx = Math.round((event.clientX - gesture.startX) * scale);
    const dy = Math.round((event.clientY - gesture.startY) * scale);
    const { origin, index } = gesture;
    if (gesture.kind === "move") {
      this.#replace(index, {
        x: clamp(origin.x + dx, -origin.width + MIN_SIZE, this.canvasWidth - MIN_SIZE),
        y: clamp(origin.y + dy, -origin.height + MIN_SIZE, this.canvasHeight - MIN_SIZE),
      });
    } else {
      this.#replace(index, {
        width: clamp(origin.width + dx, MIN_SIZE, this.canvasWidth * 2),
        height: clamp(origin.height + dy, MIN_SIZE, this.canvasHeight * 2),
      });
    }
  }

  #end(): void {
    this.#gesture = undefined;
  }

  #key(event: KeyboardEvent, index: number): void {
    const layer = this.layers[index];
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!layer || !delta) return;
    event.preventDefault();
    const [dx = 0, dy = 0] = delta;
    if (event.shiftKey) {
      this.#replace(index, {
        width: clamp(layer.width + dx * KEY_STEP, MIN_SIZE, this.canvasWidth * 2),
        height: clamp(layer.height + dy * KEY_STEP, MIN_SIZE, this.canvasHeight * 2),
      });
    } else {
      this.#replace(index, { x: layer.x + dx * KEY_STEP, y: layer.y + dy * KEY_STEP });
    }
  }

  #add(): void {
    const first = this.media[0];
    const width = Math.round(this.canvasWidth / 2);
    const height = Math.round(this.canvasHeight / 2);
    const offset = this.layers.length * 40;
    const layer: Layer = {
      source: first ? { kind: "file", name: first.name } : { kind: "testPattern", pattern: "ball" },
      x: offset,
      y: offset,
      width,
      height,
      alpha: 100,
    };
    this.#emit([...this.layers, layer]);
    this.selected = this.layers.length;
  }

  #remove(): void {
    this.#emit(this.layers.filter((_, index) => index !== this.selected));
    this.selected = -1;
  }

  #name(layer: Layer): string {
    return layer.source.kind === "file" ? layer.source.name : "Test";
  }

  #setSource(value: string): void {
    const source: Layer["source"] = value === "@test" ? { kind: "testPattern", pattern: "ball" } : { kind: "file", name: value };
    this.#replace(this.selected, { source });
  }

  #layer(layer: Layer, index: number) {
    const left = (layer.x / this.canvasWidth) * 100;
    const top = (layer.y / this.canvasHeight) * 100;
    const width = (layer.width / this.canvasWidth) * 100;
    const height = (layer.height / this.canvasHeight) * 100;
    return html`<div
      class="layer"
      role="option"
      tabindex="0"
      aria-selected=${index === this.selected ? "true" : "false"}
      aria-label=${`Livello ${index + 1}: ${this.#name(layer)}`}
      style="left:${left}%;top:${top}%;width:${width}%;height:${height}%;z-index:${index};opacity:${0.45 + layer.alpha / 200}"
      @pointerdown=${(event: PointerEvent) => this.#begin(event, "move", index)}
      @pointermove=${(event: PointerEvent) => this.#drag(event)}
      @pointerup=${() => this.#end()}
      @pointercancel=${() => this.#end()}
      @keydown=${(event: KeyboardEvent) => this.#key(event, index)}
      @focus=${() => (this.selected = index)}
    >
      ${index + 1} · ${this.#name(layer)}
      <span
        class="handle"
        aria-hidden="true"
        @pointerdown=${(event: PointerEvent) => this.#begin(event, "resize", index)}
        @pointermove=${(event: PointerEvent) => this.#drag(event)}
        @pointerup=${() => this.#end()}
        @pointercancel=${() => this.#end()}
      ></span>
    </div>`;
  }

  #panel() {
    const layer = this.layers[this.selected];
    if (!layer) return html`<p>Seleziona un livello per cambiare file e trasparenza. Frecce: sposta, Maiusc + frecce: ridimensiona.</p>`;
    const current = layer.source.kind === "file" ? layer.source.name : "@test";
    return html`<div class="panel">
      <label>File
        <select .value=${current} @change=${(event: Event) => this.#setSource((event.target as HTMLSelectElement).value)}>
          ${this.media.map((file) => html`<option value=${file.name} ?selected=${file.name === current}>${file.name}</option>`)}
          <option value="@test" ?selected=${current === "@test"}>Schermata di test</option>
        </select>
      </label>
      <label>Opacità ${layer.alpha}%
        <input type="range" min="0" max="100" .value=${String(layer.alpha)} @input=${(event: Event) => this.#replace(this.selected, { alpha: Number((event.target as HTMLInputElement).value) })} />
      </label>
      <span>${Math.round(layer.width)}×${Math.round(layer.height)} a ${Math.round(layer.x)}, ${Math.round(layer.y)}</span>
      <vj-button variant="text" @click=${() => this.#remove()}>Rimuovi livello</vj-button>
    </div>`;
  }

  override render() {
    return html`<div
        class="stage"
        role="listbox"
        aria-label="Composizione dei livelli"
        style="aspect-ratio:${this.canvasWidth}/${this.canvasHeight}"
        @pointerdown=${() => (this.selected = -1)}
      >
        ${this.layers.map((layer, index) => this.#layer(layer, index))}
      </div>
      <div class="row">
        <vj-button variant="tonal" ?disabled=${this.layers.length >= MAX_LAYERS} @click=${() => this.#add()}>Aggiungi livello</vj-button>
      </div>
      ${this.#panel() ?? nothing}`;
  }
}

customElements.define("vj-layer-editor", VjLayerEditor);

declare global {
  interface HTMLElementTagNameMap {
    "vj-layer-editor": VjLayerEditor;
  }
}
