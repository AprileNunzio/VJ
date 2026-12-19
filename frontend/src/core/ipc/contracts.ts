export type ModuleKind =
  | "dmxInterface"
  | "controller"
  | "videoOutput"
  | "mediaSource"
  | "networkProtocol";

export type ModuleState =
  | "registered"
  | "starting"
  | "running"
  | "stopping"
  | "stopped"
  | "faulted";

export interface MatrixDimensions {
  readonly rows: number;
  readonly columns: number;
}

export interface ModuleManifest {
  readonly id: string;
  readonly name: string;
  readonly kind: ModuleKind;
  readonly version: string;
  readonly matrix: MatrixDimensions;
}

export interface ModuleDescriptor {
  readonly manifest: ModuleManifest;
  readonly state: ModuleState;
}

export interface SystemInfo {
  readonly version: string;
  readonly platform: string;
  readonly architecture: string;
}

export type ZoneCommand =
  | { readonly kind: "play" }
  | { readonly kind: "pause" }
  | { readonly kind: "next" }
  | { readonly kind: "previous" }
  | { readonly kind: "setAudio"; readonly enabled: boolean };

export type KernelEvent =
  | { readonly type: "moduleRegistered"; readonly module: string }
  | { readonly type: "moduleStateChanged"; readonly module: string; readonly state: ModuleState }
  | {
      readonly type: "cellTriggered";
      readonly module: string;
      readonly cell: { readonly row: number; readonly column: number };
      readonly level: number;
    }
  | { readonly type: "moduleFault"; readonly module: string; readonly message: string }
  | { readonly type: "zoneCommand"; readonly zone: string; readonly command: ZoneCommand }
  | { readonly type: "zonesChanged" };

export interface CommandMap {
  readonly system_info: { readonly args: Record<string, never>; readonly result: SystemInfo };
  readonly modules_list: { readonly args: Record<string, never>; readonly result: ModuleDescriptor[] };
  readonly modules_start: { readonly args: { readonly id: string }; readonly result: null };
  readonly modules_stop: { readonly args: { readonly id: string }; readonly result: null };
}

export const KERNEL_EVENT_CHANNEL = "kernel://event";
