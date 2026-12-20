import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export interface SerialDevice {
  readonly port: string;
  readonly vendorId: number;
  readonly productId: number;
  readonly manufacturer: string;
  readonly product: string;
  readonly suggested: string | null;
}

export interface MidiDevice {
  readonly name: string;
  readonly module: string | null;
}

export interface Hardware {
  readonly serial: readonly SerialDevice[];
  readonly midi: readonly MidiDevice[];
}

export interface DeviceRecord {
  readonly id: string;
  readonly kind: string;
  readonly name: string;
  readonly config: Readonly<Record<string, unknown>>;
}

export type NetworkKind = "artnet" | "sacn" | "chromecast";

const encode = encodeURIComponent;

export const loadHardware = (): Promise<Hardware> => apiJson<Hardware>("/hardware");

export const listDevices = (): Promise<DeviceRecord[]> => apiJson<DeviceRecord[]>("/devices");

export const saveDevice = async (device: DeviceRecord): Promise<void> => {
  await apiFetch(`/devices/${encode(device.id)}`, { method: "PUT", body: JSON.stringify(device) });
};

export const removeDevice = async (id: string): Promise<void> => {
  await apiFetch(`/devices/${encode(id)}`, { method: "DELETE" });
};

export const idFor = (prefix: string, value: string): string =>
  `${prefix}-${value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}`.slice(0, 48);

export const networkDevice = (kind: NetworkKind, name: string, address: string, universe: number): DeviceRecord => {
  const id = idFor(kind, name || address);
  if (kind === "chromecast") return { id, kind, name, config: { address } };
  return {
    id,
    kind: "dmx",
    name,
    config: kind === "artnet" ? { protocol: "artnet", target: address, universe } : { protocol: "sacn", universe },
  };
};

export const serialAsDmx = (device: SerialDevice): DeviceRecord => ({
  id: idFor("dmx", device.port),
  kind: "dmx",
  name: device.product || `DMX ${device.port}`,
  config: { protocol: "enttec", port: device.port, universe: 0 },
});
