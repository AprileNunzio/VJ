import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export type PeerDecision = "pending" | "accepted" | "rejected";

export interface DiscoveredPeer {
  readonly nodeId: string;
  readonly name: string;
  readonly url: string;
  readonly fingerprint: string;
  readonly lastSeenMs: number;
  readonly status: PeerDecision;
}

export interface MeshStateSummary {
  readonly headHash: string;
  readonly entryCount: number;
  readonly blackout: boolean;
}

export interface PeerSyncOutcome {
  readonly nodeId: string;
  readonly pulled: number;
  readonly pushed: boolean;
  readonly error: string | null;
}

export const listDiscoveredPeers = (): Promise<DiscoveredPeer[]> =>
  apiJson<DiscoveredPeer[]>("/mesh/discovered");

export const acceptDiscoveredPeer = async (nodeId: string, token?: string): Promise<DiscoveredPeer> => {
  const payload = token?.trim() ? { token: token.trim() } : {};
  return apiJson<DiscoveredPeer>(`/mesh/discovered/${encodeURIComponent(nodeId)}/accept`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
};

export const rejectDiscoveredPeer = (nodeId: string): Promise<DiscoveredPeer> =>
  apiJson<DiscoveredPeer>(`/mesh/discovered/${encodeURIComponent(nodeId)}/reject`, {
    method: "POST",
  });

export const getMeshState = (): Promise<MeshStateSummary> => apiJson<MeshStateSummary>("/mesh/state");

export const triggerMeshSync = (): Promise<PeerSyncOutcome[]> =>
  apiJson<PeerSyncOutcome[]>("/mesh/sync", { method: "POST" });

export const setMeshBlackout = async (active: boolean): Promise<void> => {
  await apiFetch("/mesh/blackout", {
    method: "POST",
    body: JSON.stringify({ active }),
  });
};

export interface PairingInfo {
  readonly nodeId: string;
  readonly fingerprint: string;
  readonly pairingCode: string;
}

export const getPairingInfo = (): Promise<PairingInfo> => apiJson<PairingInfo>("/mesh/pairing-info");
