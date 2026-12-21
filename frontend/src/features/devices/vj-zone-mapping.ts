import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import { apiFetch } from "../../core/ipc/http-bridge.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import "../../design-system/components/page/vj-pane.ts";
import "../../design-system/components/text-field/vj-text-field.ts";
import { setFit, setMapping } from "../animations/show/actions.ts";
import {
  FIT_LABELS,
  FIT_MODES,
  LIMITS,
  type ContentFit,
  type MapPoint,
  type ShowState,
  type ZoneConfig,
  type ZoneMapping,
} from "../animations/show/model.ts";
import { showStore } from "../animations/show/store.ts";
import { TEST_PATTERNS, type TestPatternKind } from "../output/test-patterns.ts";
import "../video/vj-corner-editor.ts";
import { flatMesh } from "../video/vj-mesh-panel.ts";
import { DEFAULT_CANVAS } from "./display.service.ts";

const GUIDE_BEAT_MS = 1000;

type Kind = ZoneMapping["kind"];

const MODES: readonly { readonly kind: Kind; readonly label: string }[] = [
  { kind: "rect", label: "Intero" },
  { kind: "corners", label: "4 angoli" },
  { kind: "mesh", label: "Griglia" },
];

const cells = (value: string, fallback: number): number => {
  const parsed = Math.trunc(Number(value));
  return Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), LIMITS.meshCells) : fallback;
};

const corners = (width: number, height: number): readonly MapPoint[] => [
  { x: 0, y: 0 },
  { x: width, y: 0 },
  { x: width, y: height },
  { x: 0, y: height },
];

export class VjZoneMapping extends LitElement {
  static override properties = {
    zoneId: {},
    width: { type: Number },
    height: { type: Number },
    show: { state: true },
    calibrating: { state: true },
    pattern: { state: true },
  };

  static override styles = css`
    :host {
      display: contents;
    }
    .workspace {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      gap: var(--vj-space-2);
      height: 100%;
      min-height: 0;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--vj-space-2);
    }
    .group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.35rem;
    }
    .pill {
      min-height: 2rem;
      padding-inline: var(--vj-space-3);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-full);
      background: transparent;
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-label-medium);
      cursor: pointer;
      white-space: nowrap;
    }
    .pill[aria-pressed="true"] {
      border-color: transparent;
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
    }
    .pill:focus-visible {
      outline: 2px solid var(--md-sys-color-primary);
      outline-offset: 1px;
    }
    .status-dot {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.25rem 0.65rem;
      border-radius: var(--md-sys-shape-corner-full);
      background: var(--md-sys-color-surface-container-highest);
      color: var(--md-sys-color-on-surface-variant);
      font: var(--md-sys-typescale-label-small);
    }
    .status-dot[data-active="true"] {
      background: #064e3b;
      color: #d1fae5;
    }
    .grid-inputs {
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-2);
      width: 11rem;
    }
    .stage-wrap {
      display: grid;
      min-height: 0;
      height: 100%;
    }
    .rect-hint {
      display: grid;
      place-items: center;
      height: 100%;
      margin: 0;
      padding: var(--vj-space-4);
      border-radius: var(--md-sys-shape-corner-large);
      border: 1px dashed var(--md-sys-color-outline-variant);
      color: var(--md-sys-color-on-surface-variant);
      text-align: center;
    }
  `;

  declare zoneId: string;
  declare width: number;
  declare height: number;
  declare show: ShowState;
  declare calibrating: boolean;
  declare pattern: TestPatternKind;
  #unsubscribe: (() => void) | undefined;
  #beat: number | undefined;

  #announce(active: boolean): void {
    const payload = { active, zoneId: active ? this.zoneId : "", pattern: this.pattern, at: Date.now() };
    apiFetch("/settings/output-guides", { method: "PUT", body: JSON.stringify(payload) }).catch((cause: unknown) =>
      errorChannel.report(cause),
    );
  }

  #setPattern(pattern: TestPatternKind): void {
    this.pattern = pattern;
    this.calibrating = true;
    this.#announce(true);
  }

  #toggleCalibration(): void {
    this.calibrating = !this.calibrating;
    this.#announce(this.calibrating);
  }

  constructor() {
    super();
    this.zoneId = "";
    this.width = DEFAULT_CANVAS.width;
    this.height = DEFAULT_CANVAS.height;
    this.show = showStore.state;
    this.calibrating = true;
    this.pattern = "grid";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = showStore.subscribe((state) => (this.show = state));
    this.#announce(this.calibrating);
    this.#beat = window.setInterval(() => {
      if (this.calibrating) this.#announce(true);
    }, GUIDE_BEAT_MS);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearInterval(this.#beat);
    this.#announce(false);
    this.#unsubscribe?.();
  }

  get #zone(): ZoneConfig | undefined {
    return this.show.zones.find((zone) => zone.id === this.zoneId);
  }

  #apply(mapping: ZoneMapping): void {
    showStore.update((state) => setMapping(state, this.zoneId, mapping));
  }

  #fit(fit: ContentFit): void {
    showStore.update((state) => setFit(state, this.zoneId, fit));
  }

  #mode(kind: Kind): void {
    if (kind === "rect") this.#apply({ kind });
    else if (kind === "corners") this.#apply({ kind, points: corners(this.width, this.height) });
    else this.#apply({ kind, columns: 3, rows: 3, points: flatMesh(3, 3, this.width, this.height) });
  }

  #resize(columns: number, rows: number): void {
    this.#apply({ kind: "mesh", columns, rows, points: flatMesh(columns, rows, this.width, this.height) });
  }

  #stage(mapping: ZoneMapping) {
    if (mapping.kind === "rect") {
      return html`<p class="rect-hint">La zona occupa tutto lo schermo. Scegli "4 angoli" o "Griglia" per deformarla sulla superficie.</p>`;
    }
    const meshed = mapping.kind === "mesh";
    return html`<vj-corner-editor
      .corners=${mapping.points}
      .columns=${meshed ? mapping.columns : 0}
      .rows=${meshed ? mapping.rows : 0}
      .canvasWidth=${this.width}
      .canvasHeight=${this.height}
      @cornerschange=${(e: CustomEvent<readonly MapPoint[]>) =>
        this.#apply(meshed ? { ...mapping, points: e.detail } : { kind: "corners", points: e.detail })}
    ></vj-corner-editor>`;
  }

  override render() {
    const zone = this.#zone;
    if (!zone) {
      return html`<vj-pane heading="Mapping"><vj-empty-state headline="Scegli una zona" supporting="Seleziona o crea una zona per posizionarla sullo schermo."></vj-empty-state></vj-pane>`;
    }
    const mapping: ZoneMapping = zone.mapping ?? { kind: "rect" };
    const fit: ContentFit = zone.fit ?? "contain";
    const meshed = mapping.kind === "mesh";
    return html`<vj-pane heading=${`Mapping · ${zone.name}`} wide fit>
      <span slot="tools" class="status-dot" data-active=${this.calibrating ? "true" : "false"}>
        ${this.calibrating ? "● Griglia sul proiettore" : "● Video live"}
      </span>
      <div class="workspace">
        <div class="toolbar">
          <div class="group" role="group" aria-label="Tipo di mapping">
            ${MODES.map((mode) => html`<button type="button" class="pill" aria-pressed=${mode.kind === mapping.kind ? "true" : "false"} @click=${() => this.#mode(mode.kind)}>${mode.label}</button>`)}
          </div>
          <div class="group" role="group" aria-label="Adattamento contenuto">
            ${FIT_MODES.map((mode) => html`<button type="button" class="pill" aria-pressed=${mode === fit ? "true" : "false"} @click=${() => this.#fit(mode)}>${FIT_LABELS[mode]}</button>`)}
          </div>
          <div class="group" role="group" aria-label="Pattern di test">
            ${TEST_PATTERNS.map((item) => html`<button type="button" class="pill" aria-pressed=${this.calibrating && this.pattern === item.id ? "true" : "false"} @click=${() => this.#setPattern(item.id)}>${item.label}</button>`)}
          </div>
          ${meshed
            ? html`<div class="grid-inputs">
                <vj-text-field label="Col" .value=${String(mapping.columns)} @valuechange=${(e: CustomEvent<string>) => this.#resize(cells(e.detail, mapping.columns), mapping.rows)}></vj-text-field>
                <vj-text-field label="Righe" .value=${String(mapping.rows)} @valuechange=${(e: CustomEvent<string>) => this.#resize(mapping.columns, cells(e.detail, mapping.rows))}></vj-text-field>
              </div>`
            : ""}
          <div class="group">
            <vj-button variant="outlined" @click=${() => this.#toggleCalibration()}>
              ${this.calibrating ? "Video live" : "Griglia"}
            </vj-button>
            ${mapping.kind !== "rect" ? html`<vj-button variant="text" @click=${() => this.#mode(mapping.kind)}>Reset</vj-button>` : ""}
            <vj-button variant="filled" @click=${() => this.dispatchEvent(new CustomEvent("next"))}>Playlist</vj-button>
          </div>
        </div>
        <div class="stage-wrap">${this.#stage(mapping)}</div>
      </div>
    </vj-pane>`;
  }
}

customElements.define("vj-zone-mapping", VjZoneMapping);

declare global {
  interface HTMLElementTagNameMap {
    "vj-zone-mapping": VjZoneMapping;
  }
}
