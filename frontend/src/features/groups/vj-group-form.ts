import { LitElement, css, html } from "lit";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import { formStyles } from "../../design-system/components/form/form-styles.ts";
import { formatAddress } from "../lights/fixtures.service.ts";
import { type LightsState, lightsStore } from "../lights/lights.store.ts";
import { GROUP_NAME_MAX, type LightGroup, groupId } from "./groups.service.ts";
import { type GroupsState, groupsStore } from "./groups.store.ts";

export class VjGroupForm extends LitElement {
  static override properties = {
    groupId: { attribute: "group-id" },
    name: { state: true },
    members: { state: true },
    lights: { state: true },
    groups: { state: true },
    busy: { state: true },
  };

  static override styles = [
    formStyles,
    css`
      :host {
        display: grid;
        align-content: start;
        gap: var(--vj-space-3);
        max-width: 40rem;
      }
      h2 {
        margin: 0;
        font: var(--md-sys-typescale-title-large);
      }
      label.field {
        display: grid;
        gap: var(--vj-space-1);
        font: var(--md-sys-typescale-label-medium);
        color: var(--md-sys-color-on-surface-variant);
      }
      p {
        margin: 0;
        font: var(--md-sys-typescale-body-medium);
        color: var(--md-sys-color-on-surface-variant);
      }
      .members {
        display: grid;
        gap: var(--vj-space-1);
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
      }
      .member {
        display: flex;
        align-items: center;
        gap: var(--vj-space-2);
        min-height: var(--vj-control-height);
        padding-inline: var(--vj-space-3);
        border: 1px solid var(--md-sys-color-outline-variant);
        border-radius: var(--md-sys-shape-corner-medium);
        background: var(--md-sys-color-surface-container-high);
        font: var(--md-sys-typescale-body-medium);
        cursor: pointer;
      }
      .member:has(input:checked) {
        border-color: var(--md-sys-color-primary);
        background: var(--md-sys-color-primary-container);
      }
      .member small {
        margin-inline-start: auto;
        font: var(--md-sys-typescale-mono);
        color: var(--md-sys-color-on-surface-variant);
      }
      input[type="checkbox"] {
        accent-color: var(--md-sys-color-primary);
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--vj-space-2);
      }
    `,
  ];

  declare groupId: string;
  declare name: string;
  declare members: readonly string[];
  declare lights: LightsState;
  declare groups: GroupsState;
  declare busy: boolean;
  #unsubscribe: (() => void)[] = [];

  constructor() {
    super();
    this.groupId = "";
    this.name = "";
    this.members = [];
    this.lights = lightsStore.state;
    this.groups = groupsStore.state;
    this.busy = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribe = [lightsStore.subscribe((state) => (this.lights = state)), groupsStore.subscribe((state) => (this.groups = state))];
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unsubscribe.forEach((stop) => stop());
    this.#unsubscribe = [];
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has("groupId")) return;
    const existing = groupsStore.group(this.groupId);
    this.name = existing?.name ?? "";
    this.members = existing?.members ?? [];
  }

  #toggle(id: string, on: boolean): void {
    this.members = on ? [...new Set([...this.members, id])] : this.members.filter((member) => member !== id);
  }

  async #save(): Promise<void> {
    const name = this.name.trim();
    if (!name) return;
    const group: LightGroup = { id: this.groupId || groupId(name, this.groups.groups), name, members: this.members };
    this.busy = true;
    try {
      await groupsStore.upsert(group);
      globalThis.location.hash = `/stage/group/${group.id}`;
    } catch (cause) {
      errorChannel.report(cause);
    } finally {
      this.busy = false;
    }
  }

  override render() {
    const valid = this.name.trim().length > 0;
    return html`<h2>${this.groupId ? "Modifica gruppo" : "Nuovo gruppo"}</h2>
      <label class="field"
        >Nome del gruppo
        <input
          type="text"
          maxlength=${GROUP_NAME_MAX}
          autocomplete="off"
          placeholder="Fronte palco"
          .value=${this.name}
          @input=${(event: Event) => (this.name = (event.target as HTMLInputElement).value.slice(0, GROUP_NAME_MAX))}
      /></label>
      <p>Scegli le luci che fanno parte del gruppo. Una luce può stare in più gruppi.</p>
      ${this.lights.fixtures.length
        ? html`<div class="members">
            ${this.lights.fixtures.map(
              (fixture) => html`<label class="member"
                ><input type="checkbox" .checked=${this.members.includes(fixture.id)} @change=${(event: Event) => this.#toggle(fixture.id, (event.target as HTMLInputElement).checked)} />
                ${fixture.name}<small>${formatAddress(fixture.address)}</small></label
              >`,
            )}
          </div>`
        : html`<p>Prima aggiungi almeno una luce.</p>`}
      <div class="actions">
        <vj-button ?disabled=${!valid || this.busy} @click=${() => void this.#save()}>Salva gruppo</vj-button>
        <vj-button variant="text" @click=${() => (globalThis.location.hash = this.groupId ? `/stage/group/${this.groupId}` : "/stage/lights")}>Annulla</vj-button>
      </div>`;
  }
}

customElements.define("vj-group-form", VjGroupForm);

declare global {
  interface HTMLElementTagNameMap {
    "vj-group-form": VjGroupForm;
  }
}
