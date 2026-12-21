import { apiJson } from "../../core/ipc/http-bridge.ts";

export type WifiSecurity = "wpa2" | "wpa3" | "open";
export type WifiBackend = "nmcli" | "wpa_supplicant" | "none";

export interface LiveWifiState {
  readonly backend: WifiBackend;
  readonly interface: string | null;
  readonly ethernetInterface: string | null;
  readonly ethernetConnected: boolean;
  readonly connectedSsid: string | null;
  readonly signal: number | null;
  readonly ipAddress: string | null;
}

export interface ScannedWifiNetwork {
  readonly ssid: string;
  readonly signal: number;
  readonly security: string;
  readonly active: boolean;
}

export interface WifiProfileView {
  readonly id: string;
  readonly ssid: string;
  readonly hasPassword: boolean;
  readonly priority: number;
  readonly hidden: boolean;
  readonly autoConnect: boolean;
  readonly security: WifiSecurity;
}

export interface WifiStatusView {
  readonly live: LiveWifiState;
  readonly failoverEnabled: boolean;
  readonly preferEthernet: boolean;
  readonly country: string;
  readonly headHash: string;
  readonly profiles: readonly WifiProfileView[];
}

export interface SaveWifiProfileInput {
  readonly id?: string;
  readonly ssid: string;
  readonly psk?: string;
  readonly priority: number;
  readonly hidden: boolean;
  readonly autoConnect: boolean;
  readonly security: WifiSecurity;
}

export interface SaveWifiConfigPayload {
  readonly failoverEnabled: boolean;
  readonly preferEthernet: boolean;
  readonly country: string;
  readonly profiles: readonly SaveWifiProfileInput[];
  readonly applyNow: boolean;
  readonly syncNow: boolean;
}

export interface WifiConnectPayload {
  readonly profileId?: string;
  readonly ssid?: string;
  readonly psk?: string;
  readonly priority?: number;
  readonly hidden?: boolean;
  readonly security?: WifiSecurity;
  readonly saveAndShare?: boolean;
}

export const getWifiStatus = (): Promise<WifiStatusView> => apiJson<WifiStatusView>("/wifi/status");

export const scanWifiNetworks = (): Promise<ScannedWifiNetwork[]> => apiJson<ScannedWifiNetwork[]>("/wifi/scan");

export const saveWifiConfig = (payload: SaveWifiConfigPayload): Promise<{ headHash: string; applied?: string; syncedPeers?: number }> =>
  apiJson("/wifi/config", { method: "PUT", body: JSON.stringify(payload) });

export const connectWifi = (payload: WifiConnectPayload): Promise<{ connected: boolean; message: string }> =>
  apiJson("/wifi/connect", { method: "POST", body: JSON.stringify(payload) });

export const applyWifiConfig = (): Promise<{ ok: boolean; message: string }> =>
  apiJson("/wifi/apply", { method: "POST" });

export const deleteWifiProfile = (id: string): Promise<{ headHash: string }> =>
  apiJson(`/wifi/profiles/${encodeURIComponent(id)}`, { method: "DELETE" });

export const syncWifiAcrossMesh = (): Promise<unknown> =>
  apiJson("/mesh/sync", { method: "POST" });
