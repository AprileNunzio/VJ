import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export type DmxProtocol = "artnet" | "sacn" | "enttec";

export interface DmxDevice {
  readonly id: string;
  readonly kind: string;
  readonly name: string;
  readonly config: { readonly protocol?: DmxProtocol; readonly target?: string; readonly port?: string; readonly universe?: number };
}

export interface DmxDraft {
  readonly id: string;
  readonly name: string;
  readonly protocol: DmxProtocol;
  readonly target: string;
  readonly universe: number;
}

const encode = encodeURIComponent;

export const listDmxDevices = async (): Promise<DmxDevice[]> => {
  const devices = await apiJson<DmxDevice[]>("/devices");
  return devices.filter((device) => device.kind === "dmx");
};

export const saveDmxDevice = async (draft: DmxDraft): Promise<void> => {
  const config =
    draft.protocol === "artnet"
      ? { protocol: "artnet", target: draft.target, universe: draft.universe }
      : draft.protocol === "enttec"
        ? { protocol: "enttec", port: draft.target, universe: draft.universe }
        : { protocol: "sacn", universe: draft.universe };
  await apiFetch(`/devices/${encode(draft.id)}`, {
    method: "PUT",
    body: JSON.stringify({ id: draft.id, kind: "dmx", name: draft.name, config }),
  });
};

export const removeDmxDevice = async (id: string): Promise<void> => {
  await apiFetch(`/devices/${encode(id)}`, { method: "DELETE" });
};

export const sendFrame = async (id: string, slots: readonly number[]): Promise<void> => {
  await apiFetch(`/dmx/${encode(id)}/frame`, { method: "POST", body: JSON.stringify({ slots }) });
};
