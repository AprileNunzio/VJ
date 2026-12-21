import { LitElement, css, html } from "lit";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/empty-state/vj-empty-state.ts";
import "../../design-system/components/page/vj-pane.ts";
import "../../design-system/components/text-field/vj-text-field.ts";
import { setFit, setMapping } from "../animations/show/actions.ts";
import { FIT_LABELS, FIT_MODES, LIMITS, type ContentFit, type MapPoint, type ShowState, type ZoneConfig, type ZoneMapping } from "../animations/show/model.ts";
import { showStore } from "../animations/show/store.ts";
import "../video/vj-corner-editor.ts";
import { flatMesh } from "../video/vj-mesh-panel.ts";
import { apiFetch } from "../../core/ipc/http-bridge.ts";
import { errorChannel } from "../../core/errors/error-channel.ts";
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
  };

  static override styles = css`
    :host {
      display: contents;
    }
    .modes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-2);
    }
    .modes button {
      min-height: var(--vj-touch-target);
      padding-inline: var(--vj-space-4);
      border: 1px solid var(--md-sys-color-outline);
      border-radius: var(--md-sys-shape-corner-full);
      background: transparent;
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-label-large);
      cursor: pointer;
    }
    .modes button[aria-pressed="true"] {
      border-color: transparent;
      background: var(--md-sys-color-secondary-container);
      color: var(--md-sys-color-on-secondary-container);
    }
    .modes button:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 2px;
    }
    .fields {
      display: grid;
      gap: var(--vj-space-3);
      grid-template-columns: repeat(2, minmax(0, 12rem));
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: var(--vj-space-3);
      align-items: center;
    }
    .banner {
      padding: var(--vj-space-3);
      border-radius: var(--md-sys-shape-corner-medium);
      background: var(--md-sys-color-tertiary-container);
      color: var(--md-sys-color-on-tertiary-container);
      font: var(--md-sys-typescale-body-medium);
    }
    p {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
    }
  `;

  declare zoneId: string;
  declare width: number;
  declare height: number;
  declare show: ShowState;
  declare calibrating: boolean;
  #unsubscribe: (() => void) | undefined;
  #beat: number | undefined;

  #announce(active: boolean): void {
    const payload = { active, zoneId: active ? this.zoneId : "", at: Date.now() };
    apiFetch("/settings/output-guides", { method: "PUT", body: JSON.stringify(payload) }).catch((cause: unknown) =>
      errorChannel.report(cause),
    );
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

  #editor(mapping: ZoneMapping) {
    if (mapping.kind === "rect") {
      return html`<p>La zona occupa tutto lo schermo. Scegli "4 angoli" o "Griglia" per adattarla a una superficie.</p>`;
    }
    const meshed = mapping.kind === "mesh";
    return html`${meshed
        ? html`<div class="fields">
            <vj-text-field label="Colonne (1-16)" .value=${String(mapping.columns)} @valuechange=${(e: CustomEvent<string>) => this.#resize(cells(e.detail, mapping.columns), mapping.rows)}></vj-text-field>
            <vj-text-field label="Righe (1-16)" .value=${String(mapping.rows)} @valuechange=${(e: CustomEvent<string>) => this.#resize(mapping.columns, cells(e.detail, mapping.rows))}></vj-text-field>
          </div>`
        : ""}
      <vj-corner-editor
        .corners=${mapping.points}
        .columns=${meshed ? mapping.columns : 0}
        .rows=${meshed ? mapping.rows : 0}
        .canvasWidth=${this.width}
        .canvasHeight=${this.height}
        @cornerschange=${(e: CustomEvent<readonly MapPoint[]>) =>
          this.#apply(meshed ? { ...mapping, points: e.detail } : { kind: "corners", points: e.detail })}
      ></vj-corner-editor>
      <div class="row"><vj-button variant="text" @click=${() => this.#mode(mapping.kind)}>Ripristina</vj-button></div>`;
  }

  override render() {
    const zone = this.#zone;
    if (!zone) {
      return html`<vj-pane heading="Mapping"><vj-empty-state headline="Scegli una zona" supporting="Seleziona o crea una zona per posizionarla sullo schermo."></vj-empty-state></vj-pane>`;
    }
    const mapping: ZoneMapping = zone.mapping ?? { kind: "rect" };
    const fit: ContentFit = zone.fit ?? "contain";
    return html`<vj-pane heading=${`Mapping di ${zone.name}`} wide>
      <div class="banner" role="status">
        ${this.calibrating
          ? "Calibrazione attiva sul proiettore: il video è nascosto e sul muro vedi griglia e punti numerati."
          : "Video live visibile sul proiettore."}
      </div>
      <div class="row">
        <div class="modes" role="group" aria-label="Tipo di mapping">
          ${MODES.map((mode) => html`<button type="button" aria-pressed=${mode.kind === mapping.kind ? "true" : "false"} @click=${() => this.#mode(mode.kind)}>${mode.label}</button>`)}
        </div>
        <vj-button variant=${this.calibrating ? "outlined" : "filled"} @click=${() => this.#toggleCalibration()}>
          ${this.calibrating ? "Mostra video live" : "Mostra griglia calibrazione"}
        </vj-button>
      </div>
      <div class="modes" role="group" aria-label="Adattamento contenuto">
        ${FIT_MODES.map((mode) => html`<button type="button" aria-pressed=${mode === fit ? "true" : "false"} @click=${() => this.#fit(mode)}>${FIT_LABELS[mode]}</button>`)}
      </div>
      ${this.#editor(mapping)}
      <div class="row"><vj-button @click=${() => this.dispatchEvent(new CustomEvent("next"))}>Avanti: playlist</vj-button></div>
    </vj-pane>`;
  }
}

customElements.define("vj-zone-mapping", VjZoneMapping);

declare global {
  interface HTMLElementTagNameMap {
    "vj-zone-mapping": VjZoneMapping;
  }
}
