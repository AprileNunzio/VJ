import { LitElement, html } from "lit";
import { ArrowDown, ArrowUp, Cable, Lock, RefreshCw, Share2, Trash2, Wifi } from "lucide";
import { errorChannel } from "../../core/errors/error-channel.ts";
import "../../design-system/components/button/vj-button.ts";
import "../../design-system/components/card/vj-card.ts";
import "../../design-system/components/icon/vj-icon.ts";
import "../../design-system/components/switch/vj-switch.ts";
import "../../design-system/components/text-field/vj-text-field.ts";
import { wifiPanelStyles } from "./wifi-panel-styles.ts";
import {
  type ScannedWifiNetwork,
  type WifiProfileView,
  type WifiSecurity,
  type WifiStatusView,
  applyWifiConfig,
  connectWifi,
  deleteWifiProfile,
  getWifiStatus,
  saveWifiConfig,
  scanWifiNetworks,
  syncWifiAcrossMesh,
} from "./wifi.service.ts";

const SECURITY_OPTIONS: readonly { readonly value: WifiSecurity; readonly label: string }[] = [
  { value: "wpa2", label: "WPA2-PSK" },
  { value: "wpa3", label: "WPA3-SAE" },
  { value: "open", label: "Aperta" },
];

export class VjWifiPanel extends LitElement {
  static override properties = {
    view: { state: true },
    networks: { state: true },
    scanning: { state: true },
    busy: { state: true },
    ssid: { state: true },
    psk: { state: true },
    priority: { state: true },
    security: { state: true },
    hidden: { state: true },
    autoConnect: { state: true },
    country: { state: true },
    status: { state: true },
  };

  static override styles = wifiPanelStyles;

  declare view: WifiStatusView | null;
  declare networks: readonly ScannedWifiNetwork[];
  declare scanning: boolean;
  declare busy: boolean;
  declare ssid: string;
  declare psk: string;
  declare priority: string;
  declare security: WifiSecurity;
  declare hidden: boolean;
  declare autoConnect: boolean;
  declare country: string;
  declare status: string;

  constructor() {
    super();
    this.view = null;
    this.networks = [];
    this.scanning = false;
    this.busy = false;
    this.ssid = "";
    this.psk = "";
    this.priority = "100";
    this.security = "wpa2";
    this.hidden = false;
    this.autoConnect = true;
    this.country = "IT";
    this.status = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#refresh();
  }

  async #run(action: () => Promise<void>, okMessage = ""): Promise<void> {
    this.busy = true;
    try {
      await action();
      if (okMessage) this.status = okMessage;
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    } finally {
      this.busy = false;
    }
  }

  async #refresh(): Promise<void> {
    await this.#run(async () => {
      const view = await getWifiStatus();
      this.view = view;
      this.country = view.country || "IT";
    });
  }

  async #scan(): Promise<void> {
    this.scanning = true;
    try {
      this.networks = await scanWifiNetworks();
      this.status = this.networks.length
        ? `Trovate ${this.networks.length} reti Wi-Fi.`
        : "Nessuna rete Wi-Fi rilevata (verifica che il nodo abbia una scheda Wi-Fi).";
    } catch (cause) {
      this.status = errorChannel.report(cause).message;
    } finally {
      this.scanning = false;
    }
  }

  async #savePolicy(failoverEnabled: boolean, preferEthernet: boolean, country = this.country): Promise<void> {
    if (!this.view) return;
    const profiles = this.view.profiles.map((p) => ({
      id: p.id,
      ssid: p.ssid,
      priority: p.priority,
      hidden: p.hidden,
      autoConnect: p.autoConnect,
      security: p.security,
    }));
    await this.#run(async () => {
      await saveWifiConfig({
        failoverEnabled,
        preferEthernet,
        country: country.trim().toUpperCase() || "IT",
        profiles,
        applyNow: true,
        syncNow: true,
      });
      await this.#refresh();
    }, "Politica Wi-Fi salvata e condivisa con la rete mesh.");
  }

  async #addAndConnect(connectNow: boolean): Promise<void> {
    const ssid = this.ssid.trim();
    if (!ssid) {
      this.status = "Inserisci il nome della rete Wi-Fi (SSID).";
      return;
    }
    if (this.security !== "open" && !this.psk) {
      this.status = "Inserisci la password della rete Wi-Fi.";
      return;
    }
    const priority = Math.max(0, Math.min(999, Math.trunc(Number(this.priority)) || 100));
    await this.#run(async () => {
      if (connectNow) {
        const res = await connectWifi({
          ssid,
          psk: this.psk,
          priority,
          hidden: this.hidden,
          security: this.security,
          saveAndShare: true,
        });
        this.status = res.message;
      } else {
        const current = this.view?.profiles ?? [];
        const others = current.filter((p) => p.ssid !== ssid).map((p) => ({
          id: p.id,
          ssid: p.ssid,
          priority: p.priority,
          hidden: p.hidden,
          autoConnect: p.autoConnect,
          security: p.security,
        }));
        await saveWifiConfig({
          failoverEnabled: this.view?.failoverEnabled ?? true,
          preferEthernet: this.view?.preferEthernet ?? true,
          country: this.country.trim().toUpperCase() || "IT",
          profiles: [
            ...others,
            {
              ssid,
              psk: this.psk,
              priority,
              hidden: this.hidden,
              autoConnect: this.autoConnect,
              security: this.security,
            },
          ],
          applyNow: true,
          syncNow: true,
        });
        this.status = "Rete Wi-Fi salvata e condivisa con tutti i nodi.";
      }
      this.ssid = "";
      this.psk = "";
      this.view = await getWifiStatus();
    });
  }

  async #movePriority(profile: WifiProfileView, delta: number): Promise<void> {
    if (!this.view) return;
    const profiles = this.view.profiles.map((p) => ({
      id: p.id,
      ssid: p.ssid,
      priority: p.id === profile.id ? Math.max(0, Math.min(999, p.priority + delta)) : p.priority,
      hidden: p.hidden,
      autoConnect: p.autoConnect,
      security: p.security,
    }));
    await this.#run(async () => {
      await saveWifiConfig({
        failoverEnabled: this.view!.failoverEnabled,
        preferEthernet: this.view!.preferEthernet,
        country: this.view!.country,
        profiles,
        applyNow: true,
        syncNow: true,
      });
      this.view = await getWifiStatus();
    }, `Priorità aggiornata per ${profile.ssid}.`);
  }

  async #connectSaved(profile: WifiProfileView): Promise<void> {
    await this.#run(async () => {
      const res = await connectWifi({ profileId: profile.id, saveAndShare: false });
      this.status = res.message;
      this.view = await getWifiStatus();
    });
  }

  async #remove(profile: WifiProfileView): Promise<void> {
    await this.#run(async () => {
      await deleteWifiProfile(profile.id);
      this.view = await getWifiStatus();
    }, `Rete ${profile.ssid} rimossa e sincronizzata.`);
  }

  async #applyNow(): Promise<void> {
    await this.#run(async () => {
      const res = await applyWifiConfig();
      this.status = res.message;
    });
  }

  async #syncAll(): Promise<void> {
    await this.#run(async () => {
      await syncWifiAcrossMesh();
      this.view = await getWifiStatus();
    }, "Credenziali Wi-Fi sincronizzate su tutti i nodi abbinati.");
  }

  #prefill(net: ScannedWifiNetwork): void {
    this.ssid = net.ssid;
    const upper = net.security.toUpperCase();
    this.security = upper.includes("WPA3") || upper.includes("SAE") ? "wpa3" : upper.includes("OPEN") ? "open" : "wpa2";
    this.status = `Selezionata "${net.ssid}". Inserisci la password e premi Connetti o Salva e condividi.`;
  }

  override render() {
    const live = this.view?.live;
    const profiles = this.view?.profiles ?? [];
    return html`<section>
      <div class="grid">
        <vj-card>
          <h3 slot="headline">Stato connessione nodo</h3>
          <div slot="supporting" class="row">
            <span class="badge ${live?.ethernetConnected ? "ok" : "warn"}">
              <vj-icon .icon=${Cable}></vj-icon>
              Ethernet: ${live?.ethernetConnected ? `Connesso (${live.ethernetInterface ?? "LAN"})` : "Disconnesso"}
            </span>
            <span class="badge ${live?.connectedSsid ? "ok" : ""}">
              <vj-icon .icon=${Wifi}></vj-icon>
              Wi-Fi: ${live?.connectedSsid ? `${live.connectedSsid}${live.signal != null ? ` (${live.signal}%)` : ""}` : live?.interface ? "In attesa" : "Non presente"}
            </span>
          </div>
          <p>
            IP: <strong>${live?.ipAddress ?? "—"}</strong> · Gestore: <strong>${live?.backend ?? "—"}</strong>
          </p>
          <div slot="actions" class="row">
            <vj-button variant="tonal" ?disabled=${this.busy} @click=${() => void this.#applyNow()}>Applica ora</vj-button>
            <vj-button variant="tonal" ?disabled=${this.busy} @click=${() => void this.#syncAll()}>
              <vj-icon .icon=${Share2}></vj-icon> Condividi sui nodi
            </vj-button>
          </div>
        </vj-card>

        <vj-card>
          <h3 slot="headline">Failover automatico & priorità</h3>
          <div class="toggles">
            <vj-switch
              label="Connetti automaticamente al Wi-Fi se il cavo viene scollegato"
              .checked=${this.view?.failoverEnabled ?? true}
              @change=${(e: Event) =>
                void this.#savePolicy((e.target as HTMLInputElement).checked, this.view?.preferEthernet ?? true)}
            ></vj-switch>
            <vj-switch
              label="Preferisci rete cablata quando disponibile"
              .checked=${this.view?.preferEthernet ?? true}
              @change=${(e: Event) =>
                void this.#savePolicy(this.view?.failoverEnabled ?? true, (e.target as HTMLInputElement).checked)}
            ></vj-switch>
          </div>
          <div class="row">
            <vj-text-field
              label="Paese Wi-Fi"
              maxlength="2"
              .value=${this.country}
              @valuechange=${(e: CustomEvent<string>) => (this.country = e.detail.toUpperCase())}
            ></vj-text-field>
            <vj-button
              variant="text"
              ?disabled=${this.busy}
              @click=${() => void this.#savePolicy(this.view?.failoverEnabled ?? true, this.view?.preferEthernet ?? true)}
            >Salva Paese</vj-button>
          </div>
        </vj-card>
      </div>

      <vj-card>
        <div class="between" slot="headline">
          <span>Reti Wi-Fi nelle vicinanze</span>
          <vj-button variant="tonal" ?disabled=${this.scanning} @click=${() => void this.#scan()}>
            <vj-icon .icon=${RefreshCw}></vj-icon> ${this.scanning ? "Scansione..." : "Cerca reti"}
          </vj-button>
        </div>
        ${this.networks.length
          ? html`<div class="list">${this.networks.map(
              (net) => html`<div class="item">
                <div class="meta">
                  <strong>${net.ssid}</strong>
                  <span>Segnale ${net.signal}% · ${net.security}${net.active ? " · Attiva" : ""}</span>
                </div>
                <vj-button variant="tonal" @click=${() => this.#prefill(net)}>Usa rete</vj-button>
              </div>`,
            )}</div>`
          : html`<p>Premi «Cerca reti» per rilevare le reti Wi-Fi disponibili su questo nodo.</p>`}
      </vj-card>

      <vj-card>
        <h3 slot="headline">Credenziali Wi-Fi condivise sulla mesh (per priorità)</h3>
        ${profiles.length
          ? html`<div class="list">${profiles.map(
              (p) => html`<div class="item">
                <div class="meta">
                  <strong>${p.ssid} · Priorità ${p.priority}</strong>
                  <span>
                    ${p.security.toUpperCase()}
                    ${p.hasPassword ? " · Password salvata" : " · Senza password"}
                    ${p.hidden ? " · Nascosta" : ""}
                    ${p.autoConnect ? " · Auto-connect" : " · Manuale"}
                  </span>
                </div>
                <div class="row">
                  <vj-button variant="text" ?disabled=${this.busy} @click=${() => void this.#movePriority(p, 10)}>
                    <vj-icon .icon=${ArrowUp}></vj-icon>
                  </vj-button>
                  <vj-button variant="text" ?disabled=${this.busy} @click=${() => void this.#movePriority(p, -10)}>
                    <vj-icon .icon=${ArrowDown}></vj-icon>
                  </vj-button>
                  <vj-button variant="tonal" ?disabled=${this.busy} @click=${() => void this.#connectSaved(p)}>Connetti</vj-button>
                  <vj-button variant="text" ?disabled=${this.busy} @click=${() => void this.#remove(p)}>
                    <vj-icon .icon=${Trash2}></vj-icon>
                  </vj-button>
                </div>
              </div>`,
            )}</div>`
          : html`<p>Nessuna rete Wi-Fi condivisa. Aggiungine una qui sotto per distribuirla automaticamente a tutti i nodi.</p>`}
      </vj-card>

      <vj-card>
        <h3 slot="headline">Aggiungi / connetti rete Wi-Fi e condividi</h3>
        <form @submit=${(e: Event) => e.preventDefault()}>
          <div class="grid">
            <vj-text-field
              label="Nome rete (SSID)"
              .value=${this.ssid}
              @valuechange=${(e: CustomEvent<string>) => (this.ssid = e.detail)}
            ></vj-text-field>
            ${this.security === "open"
              ? ""
              : html`<vj-text-field
                  label="Password Wi-Fi"
                  type="password"
                  .value=${this.psk}
                  @valuechange=${(e: CustomEvent<string>) => (this.psk = e.detail)}
                ></vj-text-field>`}
            <vj-text-field
              label="Priorità (0-999)"
              .value=${this.priority}
              @valuechange=${(e: CustomEvent<string>) => (this.priority = e.detail)}
            ></vj-text-field>
            <label class="field">Sicurezza
              <select .value=${this.security} @change=${(e: Event) => (this.security = (e.target as HTMLSelectElement).value as WifiSecurity)}>
                ${SECURITY_OPTIONS.map((opt) => html`<option value=${opt.value} ?selected=${opt.value === this.security}>${opt.label}</option>`)}
              </select>
            </label>
          </div>
          <div class="row">
            <vj-switch
              label="Rete nascosta"
              .checked=${this.hidden}
              @change=${(e: Event) => (this.hidden = (e.target as HTMLInputElement).checked)}
            ></vj-switch>
            <vj-switch
              label="Connessione automatica"
              .checked=${this.autoConnect}
              @change=${(e: Event) => (this.autoConnect = (e.target as HTMLInputElement).checked)}
            ></vj-switch>
            <span class="badge"><vj-icon .icon=${Lock}></vj-icon> Cifrata in archivio locale e sincronizzata via mesh</span>
          </div>
          <div class="row">
            <vj-button ?disabled=${this.busy} @click=${() => void this.#addAndConnect(false)}>Salva e condividi su tutti i nodi</vj-button>
            <vj-button variant="tonal" ?disabled=${this.busy} @click=${() => void this.#addAndConnect(true)}>Connetti ora e condividi</vj-button>
          </div>
        </form>
      </vj-card>

      ${this.status ? html`<p role="status">${this.status}</p>` : ""}
    </section>`;
  }
}

customElements.define("vj-wifi-panel", VjWifiPanel);

declare global {
  interface HTMLElementTagNameMap {
    "vj-wifi-panel": VjWifiPanel;
  }
}
