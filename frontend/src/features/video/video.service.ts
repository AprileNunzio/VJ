import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export interface MediaFile {
  readonly name: string;
  readonly bytes: number;
}

export type Pattern = "smpte" | "ball" | "snow" | "checkers";

export type LayerSource =
  | { readonly kind: "file"; readonly name: string }
  | { readonly kind: "testPattern"; readonly pattern: Pattern };

export interface Layer {
  readonly source: LayerSource;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly alpha: number;
}

export type VideoSource =
  | LayerSource
  | { readonly kind: "layers"; readonly layers: readonly Layer[] }
  | { readonly kind: "mixer"; readonly inputs: readonly LayerSource[] };

export type VideoOutput =
  | { readonly kind: "display" }
  | { readonly kind: "srt"; readonly host: string; readonly port: number; readonly latencyMs: number; readonly bitrateKbps: number }
  | { readonly kind: "rtmp"; readonly url: string; readonly bitrateKbps: number }
  | { readonly kind: "ndi"; readonly name: string }
  | { readonly kind: "whip"; readonly url: string }
  | { readonly kind: "hls"; readonly name: string; readonly bitrateKbps: number };

export interface Blend {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly gammaTenths: number;
}

export interface Mesh {
  readonly columns: number;
  readonly rows: number;
  readonly points: readonly { readonly x: number; readonly y: number }[];
}

export interface Mapping {
  readonly mesh?: Mesh;
  readonly blend?: Blend;
  readonly corners?: readonly { readonly x: number; readonly y: number }[];
  readonly rotate: number;
  readonly flipHorizontal: boolean;
  readonly flipVertical: boolean;
}

export interface PipelineSpec {
  readonly source: VideoSource;
  readonly output: VideoOutput;
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly mapping: Mapping;
}

export interface JobStatus {
  readonly id: string;
  readonly state: "running" | "finished" | "failed";
  readonly spec: PipelineSpec;
  readonly mixer?: { readonly program: number; readonly preview: number };
}

const encode = encodeURIComponent;

export const listMedia = (): Promise<MediaFile[]> => apiJson<MediaFile[]>("/video/media");

export const listJobs = (): Promise<JobStatus[]> => apiJson<JobStatus[]>("/video/jobs");

export const uploadMedia = async (file: File): Promise<void> => {
  await apiFetch(`/video/media/${encode(file.name)}`, { method: "PUT", body: file });
};

export const deleteMedia = async (name: string): Promise<void> => {
  await apiFetch(`/video/media/${encode(name)}`, { method: "DELETE" });
};

export const startJob = async (id: string, spec: PipelineSpec): Promise<void> => {
  await apiFetch(`/video/jobs/${encode(id)}`, { method: "PUT", body: JSON.stringify(spec) });
};

export const stopJob = async (id: string): Promise<void> => {
  await apiFetch(`/video/jobs/${encode(id)}`, { method: "DELETE" });
};

export const castPlay = async (address: string, url: string): Promise<void> => {
  await apiFetch("/cast/play", { method: "POST", body: JSON.stringify({ address, url }) });
};

export const castStop = async (address: string): Promise<void> => {
  await apiFetch("/cast/stop", { method: "POST", body: JSON.stringify({ address }) });
};

export type MixerCommand =
  | { readonly cmd: "program"; readonly input: number; readonly ms: number }
  | { readonly cmd: "preview"; readonly input: number }
  | { readonly cmd: "take"; readonly ms: number };

export const mixerCommand = async (id: string, command: MixerCommand): Promise<void> => {
  await apiFetch(`/video/jobs/${encode(id)}/mixer`, { method: "POST", body: JSON.stringify(command) });
};

export const mixerPreview = async (id: string): Promise<Blob> => {
  const response = await apiFetch(`/video/jobs/${encode(id)}/preview`);
  return response.blob();
};
