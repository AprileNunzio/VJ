export interface AudioBands {
  readonly sub: number;
  readonly bass: number;
  readonly mid: number;
  readonly high: number;
  readonly level: number;
}

export class AudioReactiveService {
  #ctx: AudioContext | undefined;
  #analyser: AnalyserNode | undefined;
  #stream: MediaStream | undefined;
  #bins = new Uint8Array(128);

  get active(): boolean {
    return this.#ctx !== undefined && this.#analyser !== undefined;
  }

  async start(): Promise<void> {
    if (this.active) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.72;
    source.connect(analyser);
    this.#stream = stream;
    this.#ctx = ctx;
    this.#analyser = analyser;
    this.#bins = new Uint8Array(analyser.frequencyBinCount);
  }

  stop(): void {
    this.#stream?.getTracks().forEach((track) => track.stop());
    this.#stream = undefined;
    if (this.#ctx) {
      void this.#ctx.close();
      this.#ctx = undefined;
    }
    this.#analyser = undefined;
  }

  sample(): AudioBands {
    if (!this.#analyser) return { sub: 0, bass: 0, mid: 0, high: 0, level: 0 };
    this.#analyser.getByteFrequencyData(this.#bins);
    const avg = (from: number, to: number): number => {
      let sum = 0;
      let count = 0;
      for (let i = from; i < Math.min(to, this.#bins.length); i += 1) {
        sum += this.#bins[i] ?? 0;
        count += 1;
      }
      return count > 0 ? sum / (count * 255) : 0;
    };
    const sub = avg(0, 4);
    const bass = avg(4, 12);
    const mid = avg(12, 48);
    const high = avg(48, 128);
    const level = Math.max(sub, bass, mid * 0.8, high * 0.6);
    return { sub, bass, mid, high, level };
  }
}
