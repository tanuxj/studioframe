export type TypewriterKey = "letter" | "space" | "erase" | "return";

/** A small, local mechanical sound bed: no downloads, recorded audio, or typing data. */
export class TypewriterAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private voices = new Set<AudioScheduledSourceNode>();
  private muted = true;
  private generation = 0;
  private stroke = 0;

  unlock(): boolean {
    try {
      if (!this.context) {
        const Context =
          window.AudioContext ??
          (window as Window & { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!Context) return false;
        this.context = new Context({ latencyHint: "interactive" });
        this.master = this.context.createGain();
        this.master.gain.value = 0.22;
        this.master.connect(this.context.destination);
        this.noise = this.context.createBuffer(
          1,
          Math.ceil(this.context.sampleRate * 0.25),
          this.context.sampleRate,
        );
        const samples = this.noise.getChannelData(0);
        for (let index = 0; index < samples.length; index++)
          samples[index] = Math.random() * 2 - 1;
      }
      this.muted = false;
      this.master!.gain.setTargetAtTime(0.22, this.context.currentTime, 0.004);
      if (this.context.state === "suspended")
        void this.context.resume().catch(() => {});
      return this.context.state !== "closed";
    } catch {
      return false;
    }
  }

  play(kind: TypewriterKey) {
    if (!this.unlock() || !this.context) return;
    const context = this.context,
      generation = this.generation;
    const strike = () => {
      if (
        this.muted ||
        this.context !== context ||
        generation !== this.generation ||
        context.state !== "running"
      )
        return;
      const at = context.currentTime;
      // Tiny pitch changes keep fast typing from sounding like a repeating alert.
      const variation = [0.98, 1.045, 0.94, 1.02, 1.07, 0.97][
        this.stroke++ % 6
      ];
      this.strike(
        at,
        kind === "space"
          ? 0.62
          : kind === "erase"
            ? 0.76
            : kind === "return"
              ? 0.65
              : 1,
        variation * (kind === "erase" ? 0.8 : 1),
      );
      if (kind === "return") {
        this.strike(at + 0.075, 0.38, 0.66);
        this.tone(at + 0.018, 245, 115, 0.085, 0.055);
      }
    };
    if (context.state === "suspended")
      void context
        .resume()
        .then(strike)
        .catch(() => {});
    else strike();
  }

  private strike(at: number, weight: number, pitch: number) {
    const context = this.context!;
    const source = context.createBufferSource(),
      filter = context.createBiquadFilter(),
      envelope = context.createGain();
    source.buffer = this.noise;
    filter.type = "bandpass";
    filter.frequency.value = 2550 * pitch;
    filter.Q.value = 0.68;
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(0.38 * weight, at + 0.0015);
    envelope.gain.exponentialRampToValueAtTime(0.045 * weight, at + 0.014);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.047);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.master!);
    this.voices.add(source);
    source.onended = () => {
      this.voices.delete(source);
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
    source.start(at, Math.random() * 0.12, 0.05);
    this.tone(at + 0.002, 740 * pitch, 460 * pitch, 0.035, 0.08 * weight);
  }

  private tone(
    at: number,
    from: number,
    to: number,
    duration: number,
    weight: number,
  ) {
    const context = this.context!,
      source = context.createOscillator(),
      envelope = context.createGain();
    source.type = "triangle";
    source.frequency.setValueAtTime(from, at);
    source.frequency.exponentialRampToValueAtTime(to, at + duration);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(weight, at + 0.002);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(envelope);
    envelope.connect(this.master!);
    this.voices.add(source);
    source.onended = () => {
      this.voices.delete(source);
      source.disconnect();
      envelope.disconnect();
    };
    source.start(at);
    source.stop(at + duration + 0.005);
  }

  mute() {
    this.muted = true;
    this.generation++;
    for (const source of this.voices) {
      try {
        source.stop();
      } catch {
        /* Already ended. */
      }
    }
    this.voices.clear();
    if (this.context?.state === "running") {
      this.master?.gain.setTargetAtTime(0, this.context.currentTime, 0.004);
      void this.context.suspend().catch(() => {});
    }
  }

  dispose() {
    this.mute();
    if (this.context && this.context.state !== "closed")
      void this.context.close().catch(() => {});
    this.context = null;
    this.master = null;
    this.noise = null;
  }
}
