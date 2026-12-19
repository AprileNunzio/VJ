let sharedContext: AudioContext | undefined;

const context = (): AudioContext => (sharedContext ??= new AudioContext());

export interface ToneOptions {
  readonly type?: OscillatorType;
  readonly gain?: number;
  readonly delay?: number;
}

export class AudioBus {
  #output: GainNode | undefined;
  #enabled = false;

  get enabled(): boolean {
    return this.#enabled;
  }

  setEnabled(enabled: boolean): void {
    this.#enabled = enabled;
    if (enabled) this.#ensure();
    if (this.#output) this.#output.gain.value = enabled ? 0.6 : 0;
  }

  dispose(): void {
    this.#output?.disconnect();
    this.#output = undefined;
    this.#enabled = false;
  }

  tone(frequency: number, duration: number, { type = "sine", gain = 0.3, delay = 0 }: ToneOptions = {}): void {
    const target = this.#target();
    if (!target) return;
    const ctx = target.context;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain, start + 0.01);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope).connect(target);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  bell(frequency: number, delay = 0): void {
    [1, 2.76, 5.4].forEach((ratio, index) => {
      this.tone(frequency * ratio, 1.6 / (index + 1), { gain: 0.22 / (index + 1), delay });
    });
  }

  noise(duration: number, { gain = 0.3, delay = 0, cutoff = 1800 } = {}): void {
    const target = this.#target();
    if (!target) return;
    const ctx = target.context;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const envelope = ctx.createGain();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    envelope.gain.value = gain;
    source.buffer = buffer;
    source.connect(filter).connect(envelope).connect(target);
    source.start(ctx.currentTime + delay);
  }

  #ensure(): GainNode {
    if (!this.#output) {
      const ctx = context();
      this.#output = ctx.createGain();
      this.#output.connect(ctx.destination);
      this.#output.gain.value = this.#enabled ? 0.6 : 0;
    }
    if (sharedContext?.state === "suspended") void sharedContext.resume();
    return this.#output;
  }

  #target(): GainNode | undefined {
    return this.#enabled ? this.#ensure() : undefined;
  }
}
