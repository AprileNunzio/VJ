import { LitElement, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/switch/vj-switch.ts";
import { ANIMATIONS, findAnimation } from "../animations/catalog.ts";
import { type LibraryItem } from "../library/library.service.ts";
import { displayTitle } from "../library/media-url.ts";
import {
  ALL_NODES_ID,
  LOCAL_NODE_ID,
  type MixerTargetNode,
  ZONES_SOURCE_ID,
  isMediaSource,
  mediaSourceId,
  mediaSourceName,
} from "./live-mixer.service.ts";
import { rundownStyles } from "./rundown-styles.ts";
import {
  type CueItem,
  type CueTriggerMode,
  DEFAULT_RUNDOWN,
  type ShowRundown,
  buildNewYearPreset,
  cueTargetTimestamp,
  formatClock,
  formatCountdown,
  loadRundown,
  sanitizeRundown,
  saveRundown,
  todayIso,
} from "./rundown.service.ts";

export type { CueItem } from "./rundown.service.ts";

const MODE_LABELS: Readonly<Record<CueTriggerMode, string>> = {
  manual: "Manuale (GO)",
  follow: "Auto-follow",
  clock: "Orario preciso",
};

const sourceName = (id: string, media: readonly LibraryItem[] = []): string => {
  if (id === ZONES_SOURCE_ID) return "Zone Palco";
  if (isMediaSource(id)) {
    const name = mediaSourceName(id);
    const found = media.find((m) => m.name === name);
    return displayTitle(found?.title ?? "", name);
  }
  return findAnimation(id)?.name ?? id;
};

export class VjCueList extends LitElement {
  static override properties = {
    nodes: { attribute: false },
    media: { attribute: false },
    rundown: { state: true },
    currentIndex: { state: true },
    playing: { state: true },
    nowMs: { state: true },
    firedIds: { state: true },
    status: { state: true },
    newLabel: { state: true },
    newSource: { state: true },
    newMode: { state: true },
    newDate: { state: true },
    newTime: { state: true },
    newSeconds: { state: true },
    newTransitionMs: { state: true },
    newTargetNode: { state: true },
    newNotes: { state: true },
    newBlackout: { state: true },
  };

  static override styles = rundownStyles;

  declare nodes: readonly MixerTargetNode[];
  declare media: readonly LibraryItem[];
  declare rundown: ShowRundown;
  declare currentIndex: number;
  declare playing: boolean;
  declare nowMs: number;
  declare firedIds: ReadonlySet<string>;
  declare status: string;
  declare newLabel: string;
  declare newSource: string;
  declare newMode: CueTriggerMode;
  declare newDate: string;
  declare newTime: string;
  declare newSeconds: number;
  declare newTransitionMs: number;
  declare newTargetNode: string;
  declare newNotes: string;
  declare newBlackout: boolean;

  #followTimer: number | undefined;
  #clockTimer: number | undefined;

  constructor() {
    super();
    this.nodes = [
      { id: LOCAL_NODE_ID, name: "Questo nodo" },
      { id: ALL_NODES_ID, name: "Tutti i nodi (sync)" },
    ];
    this.media = [];
    this.rundown = DEFAULT_RUNDOWN;
    this.currentIndex = -1;
    this.playing = false;
    this.nowMs = Date.now();
    this.firedIds = new Set();
    this.status = "";
    this.newLabel = "";
    this.newSource = ANIMATIONS[0]?.id ?? ZONES_SOURCE_ID;
    this.newMode = "clock";
    this.newDate = todayIso();
    this.newTime = "23:59:50";
    this.newSeconds = 60;
    this.newTransitionMs = 1000;
    this.newTargetNode = ALL_NODES_ID;
    this.newNotes = "";
    this.newBlackout = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#load();
    this.#clockTimer = window.setInterval(() => this.#tickClock(), 250);
  }

  override disconnectedCallback(): void {
    window.clearTimeout(this.#followTimer);
    window.clearInterval(this.#clockTimer);
    super.disconnectedCallback();
  }

  async #load(): Promise<void> {
    try {
      this.rundown = await loadRundown();
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  async #commit(next: ShowRundown, message = ""): Promise<void> {
    this.rundown = next;
    try {
      await saveRundown(next);
      if (message) this.status = message;
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    }
  }

  #tickClock(): void {
    const now = Date.now();
    this.nowMs = now;
    if (!this.rundown.armed || this.rundown.hold) return;
    for (let i = 0; i < this.rundown.cues.length; i++) {
      const cue = this.rundown.cues[i]!;
      if (!cue.enabled || cue.triggerMode !== "clock" || this.firedIds.has(cue.id)) continue;
      const target = cueTargetTimestamp(cue);
      if (target !== undefined && now >= target && now - target < 5000) {
        this.#trigger(i);
        break;
      }
    }
  }

  #nextScheduled(): { cue: CueItem; diffMs: number } | undefined {
    let best: { cue: CueItem; diffMs: number } | undefined;
    for (const cue of this.rundown.cues) {
      if (!cue.enabled || cue.triggerMode !== "clock" || this.firedIds.has(cue.id)) continue;
      const target = cueTargetTimestamp(cue);
      if (target === undefined) continue;
      const diffMs = target - this.nowMs;
      if (diffMs < -5000) continue;
      if (!best || diffMs < best.diffMs) best = { cue, diffMs };
    }
    return best;
  }

  #addCue(): void {
    const id = `cue-${Date.now().toString(36)}`;
    const cue: CueItem = {
      id,
      label: this.newLabel.trim() || sourceName(this.newSource),
      sourceId: this.newSource,
      triggerMode: this.newMode,
      scheduledDate: this.newDate || todayIso(),
      scheduledTime: this.newTime.length === 5 ? `${this.newTime}:00` : this.newTime || "00:00:00",
      seconds: Math.max(1, Math.min(86400, this.newSeconds)),
      transitionMs: this.newTransitionMs,
      targetNode: this.newTargetNode,
      blackout: this.newBlackout,
      audioCue: true,
      enabled: true,
      notes: this.newNotes.trim(),
    };
    const nextCues = [...this.rundown.cues, cue];
    this.newLabel = "";
    this.newNotes = "";
    void this.#commit({ ...this.rundown, cues: nextCues }, `Cue "${cue.label}" aggiunta e salvata.`);
  }

  #remove(id: string): void {
    const cues = this.rundown.cues.filter((cue) => cue.id !== id);
    if (!cues.length) this.#stopFollow();
    void this.#commit({ ...this.rundown, cues }, "Cue rimossa.");
  }

  #move(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= this.rundown.cues.length) return;
    const cues = [...this.rundown.cues];
    const [item] = cues.splice(index, 1);
    if (!item) return;
    cues.splice(target, 0, item);
    void this.#commit({ ...this.rundown, cues });
  }

  #toggleEnabled(id: string): void {
    const cues = this.rundown.cues.map((cue) => (cue.id === id ? { ...cue, enabled: !cue.enabled } : cue));
    void this.#commit({ ...this.rundown, cues });
  }

  #trigger(index: number): void {
    const cue = this.rundown.cues[index];
    if (!cue || !cue.enabled) return;
    this.currentIndex = index;
    this.firedIds = new Set([...this.firedIds, cue.id]);
    this.dispatchEvent(new CustomEvent<CueItem>("cuetrigger", { detail: cue }));
    this.status = `In onda: ${cue.label || sourceName(cue.sourceId)}`;
    window.clearTimeout(this.#followTimer);
    if (cue.triggerMode === "follow" || this.playing) {
      const nextIdx = this.#nextEnabledIndex(index);
      if (nextIdx >= 0 && this.rundown.cues[nextIdx]?.triggerMode !== "clock") {
        this.#followTimer = window.setTimeout(() => this.#trigger(nextIdx), cue.seconds * 1000);
      }
    }
  }

  #nextEnabledIndex(from: number): number {
    for (let i = from + 1; i < this.rundown.cues.length; i++) {
      if (this.rundown.cues[i]?.enabled) return i;
    }
    return -1;
  }

  #goNext(): void {
    const nextIdx = this.#nextEnabledIndex(this.currentIndex);
    if (nextIdx >= 0) this.#trigger(nextIdx);
    else if (this.rundown.cues.length) {
      const first = this.#nextEnabledIndex(-1);
      if (first >= 0) this.#trigger(first);
    }
  }

  goNext(): void {
    this.#goNext();
  }

  #duplicate(cue: CueItem, index: number): void {
    const copy: CueItem = { ...cue, id: `cue-${Date.now().toString(36)}`, label: `${cue.label || sourceName(cue.sourceId)} (copia)` };
    const cues = [...this.rundown.cues];
    cues.splice(index + 1, 0, copy);
    void this.#commit({ ...this.rundown, cues }, `Cue "${copy.label}" duplicata.`);
  }

  #conflicts(): Set<string> {
    const counts = new Map<string, number>();
    for (const cue of this.rundown.cues) {
      if (!cue.enabled || cue.triggerMode !== "clock") continue;
      const key = `${cue.scheduledDate || todayIso()} ${cue.scheduledTime}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const dup = new Set<string>();
    for (const [k, v] of counts) {
      if (v > 1) dup.add(k);
    }
    return dup;
  }

  #goPrev(): void {
    for (let i = this.currentIndex - 1; i >= 0; i--) {
      if (this.rundown.cues[i]?.enabled) {
        this.#trigger(i);
        return;
      }
    }
  }

  #stopFollow(): void {
    this.playing = false;
    window.clearTimeout(this.#followTimer);
  }

  #rearm(): void {
    this.firedIds = new Set();
    this.currentIndex = -1;
    this.#stopFollow();
    this.status = "Tutte le cue ri-armate e pronte.";
  }

  #loadPreset(): void {
    this.firedIds = new Set();
    this.currentIndex = -1;
    void this.#commit(buildNewYearPreset(), "Scaletta Capodanno caricata con conto alla rovescia 23:59:50 e fuochi 00:00:00.");
  }

  #exportJson(): void {
    const blob = new Blob([JSON.stringify(this.rundown, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${this.rundown.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "scaletta"}.vjrundown.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async #importJson(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const parsed = sanitizeRundown(JSON.parse(await file.text()));
      this.firedIds = new Set();
      this.currentIndex = -1;
      await this.#commit(parsed, `Scaletta "${parsed.name}" importata (${parsed.cues.length} cue).`);
    } catch {
      this.status = "File scaletta JSON non valido.";
    }
    input.value = "";
  }

  #cueState(cue: CueItem, idx: number, armedIdx: number): string {
    if (!cue.enabled) return "disabled";
    if (idx === this.currentIndex) return "live";
    if (idx === armedIdx) return "armed";
    if (this.firedIds.has(cue.id)) return "done";
    return "idle";
  }

  #stateLabel(state: string): string {
    if (state === "live") return "IN ONDA";
    if (state === "armed") return "ARMATO";
    if (state === "done") return "ESEGUITO";
    if (state === "disabled") return "OFF";
    return "ATTESA";
  }

  override render() {
    const now = new Date(this.nowMs);
    const next = this.#nextScheduled();
    const armedIdx = this.#nextEnabledIndex(this.currentIndex);
    const urgent = next !== undefined && next.diffMs <= 10_000;
    return html`<vj-card>
      <div class="body">
        <div class="header">
          <div class="clock-panel">
            <span class="master-clock" aria-label="Orario master">${formatClock(now)}</span>
            ${next
              ? html`<span class="next-pill" data-urgent=${urgent ? "true" : "false"}>
                  PROSSIMO: ${next.cue.label || sourceName(next.cue.sourceId)} · −${formatCountdown(next.diffMs)}
                </span>`
              : html`<span class="next-pill">Nessun evento orario in attesa</span>`}
          </div>
          <div class="row">
            <vj-button variant="tonal" @click=${() => this.#loadPreset()}>Preset Capodanno</vj-button>
            <vj-button variant="text" @click=${() => this.#exportJson()}>Esporta JSON</vj-button>
            <vj-button variant="text" @click=${() => this.renderRoot.querySelector<HTMLInputElement>("#import-file")?.click()}>
              Importa
            </vj-button>
            <input id="import-file" type="file" accept=".json,application/json" @change=${(e: Event) => void this.#importJson(e)} />
          </div>
        </div>

        <div class="transport">
          <div class="row">
            <button type="button" class="go-btn" ?disabled=${!this.rundown.cues.length} @click=${() => this.#goNext()}>GO</button>
            <vj-button variant="tonal" ?disabled=${this.currentIndex <= 0} @click=${() => this.#goPrev()}>Indietro</vj-button>
            <vj-button variant="outlined" @click=${() => this.#rearm()}>Ri-arma</vj-button>
          </div>
          <div class="row">
            <vj-switch
              label="Automazioni orarie attive"
              .checked=${this.rundown.armed}
              @change=${(e: Event) => void this.#commit({ ...this.rundown, armed: (e.target as HTMLInputElement).checked })}
            ></vj-switch>
            <vj-switch
              label="HOLD (blocca trigger)"
              .checked=${this.rundown.hold}
              @change=${(e: Event) => void this.#commit({ ...this.rundown, hold: (e.target as HTMLInputElement).checked })}
            ></vj-switch>
          </div>
        </div>

        <div class="editor-grid">
          <label class="field">Titolo Cue
            <input type="text" placeholder="es. Conto alla rovescia" .value=${this.newLabel} @input=${(e: Event) => (this.newLabel = (e.target as HTMLInputElement).value)} />
          </label>
          <label class="field">Contenuto
            <select .value=${this.newSource} @change=${(e: Event) => (this.newSource = (e.target as HTMLSelectElement).value)}>
              <option value=${ZONES_SOURCE_ID}>Zone Palco</option>
              <optgroup label="Animazioni Cinema">
                ${ANIMATIONS.map((anim) => html`<option value=${anim.id}>${anim.name}</option>`)}
              </optgroup>
              ${this.media.length
                ? html`<optgroup label="Foto & Video caricati">${this.media.map((m) => html`<option value=${mediaSourceId(m.name)}>${displayTitle(m.title, m.name)}</option>`)}</optgroup>`
                : ""}
            </select>
          </label>
          <label class="field">Modalità trigger
            <select .value=${this.newMode} @change=${(e: Event) => (this.newMode = (e.target as HTMLSelectElement).value as CueTriggerMode)}>
              ${(["clock", "follow", "manual"] as const).map((m) => html`<option value=${m} ?selected=${m === this.newMode}>${MODE_LABELS[m]}</option>`)}
            </select>
          </label>
          ${this.newMode === "clock"
            ? html`<label class="field">Data
                <input type="date" .value=${this.newDate} @change=${(e: Event) => (this.newDate = (e.target as HTMLInputElement).value)} />
              </label>
              <label class="field">Ora (HH:MM:SS)
                <input type="time" step="1" .value=${this.newTime} @change=${(e: Event) => (this.newTime = (e.target as HTMLInputElement).value)} />
              </label>`
            : html`<label class="field">Durata (sec)
                <input type="number" min="1" max="86400" .value=${String(this.newSeconds)} @change=${(e: Event) => (this.newSeconds = Math.max(1, Number((e.target as HTMLInputElement).value) || 15))} />
              </label>`}
          <label class="field">Transizione
            <select .value=${String(this.newTransitionMs)} @change=${(e: Event) => (this.newTransitionMs = Number((e.target as HTMLSelectElement).value))}>
              <option value="0">Taglio secco (0s)</option>
              <option value="500">Dissolvenza 0,5s</option>
              <option value="1000">Dissolvenza 1s</option>
              <option value="2000">Dissolvenza 2s</option>
              <option value="3000">Dissolvenza 3s</option>
            </select>
          </label>
          <label class="field">Destinazione
            <select .value=${this.newTargetNode} @change=${(e: Event) => (this.newTargetNode = (e.target as HTMLSelectElement).value)}>
              ${this.nodes.map((node) => html`<option value=${node.id} ?selected=${node.id === this.newTargetNode}>${node.name}</option>`)}
            </select>
          </label>
          <label class="field">Note regia / luci / audio
            <input type="text" placeholder="es. Strobo + microfono" .value=${this.newNotes} @input=${(e: Event) => (this.newNotes = (e.target as HTMLInputElement).value)} />
          </label>
          <div class="row" style="align-items:end">
            <vj-button variant="filled" @click=${() => this.#addCue()}>Aggiungi Cue</vj-button>
          </div>
        </div>

        ${(() => {
          const conflicts = this.#conflicts();
          const clockCount = this.rundown.cues.filter((c) => c.triggerMode === "clock").length;
          return html`<p class="meta">
              Totale: <strong>${this.rundown.cues.length}</strong> cue (${clockCount} ad orario)${conflicts.size
                ? html` · <strong style="color:#f59e0b">⚠ ${conflicts.size} conflitto/i orario!</strong>`
                : ""}
            </p>
            <div class="list">
              ${this.rundown.cues.map((cue, idx) => {
                const st = this.#cueState(cue, idx, armedIdx);
                const key = `${cue.scheduledDate || todayIso()} ${cue.scheduledTime}`;
                const hasConflict = cue.enabled && cue.triggerMode === "clock" && conflicts.has(key);
                const targetName = this.nodes.find((n) => n.id === cue.targetNode)?.name ?? cue.targetNode;
                return html`<div class="cue-row" data-state=${st}>
                  <div class="cue-top">
                    <div class="cue-info">
                      <span class="state-chip" data-state=${st}>${this.#stateLabel(st)}</span>
                      ${cue.triggerMode === "clock"
                        ? html`<span class="time-chip">${cue.scheduledDate ? `${cue.scheduledDate} ` : ""}${cue.scheduledTime}</span>`
                        : html`<span class="time-chip">${cue.triggerMode === "follow" ? `AUTO ${cue.seconds}s` : "MANUALE"}</span>`}
                      <strong>${idx + 1}. ${cue.label || sourceName(cue.sourceId, this.media)}</strong>
                      <span>→ ${cue.blackout ? "BLACKOUT" : sourceName(cue.sourceId, this.media)} · ${targetName}</span>
                      ${hasConflict ? html`<span style="color:#f59e0b;font-weight:700">⚠ stesso orario</span>` : ""}
                    </div>
                    <div class="row">
                      <vj-button variant="text" @click=${() => this.#move(idx, -1)}>↑</vj-button>
                      <vj-button variant="text" @click=${() => this.#move(idx, 1)}>↓</vj-button>
                      <vj-button variant="text" @click=${() => this.#duplicate(cue, idx)}>Duplica</vj-button>
                      <vj-button variant="text" @click=${() => this.#toggleEnabled(cue.id)}>${cue.enabled ? "Off" : "On"}</vj-button>
                      <vj-button variant="tonal" ?disabled=${!cue.enabled} @click=${() => this.#trigger(idx)}>Vai</vj-button>
                      <vj-button variant="text" @click=${() => this.#remove(cue.id)}>Rimuovi</vj-button>
                    </div>
                  </div>
                  ${cue.notes ? html`<p class="meta">Nota: ${cue.notes}</p>` : ""}
                </div>`;
              })}
            </div>`;
        })()}
        ${this.status ? html`<p class="meta" role="status">${this.status}</p>` : ""}
      </div>
    </vj-card>`;
  }
}

customElements.define("vj-cue-list", VjCueList);

declare global {
  interface HTMLElementTagNameMap {
    "vj-cue-list": VjCueList;
  }
}
