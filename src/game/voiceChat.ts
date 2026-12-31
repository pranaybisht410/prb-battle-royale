export interface VoiceStatus {
  micActive: boolean;
  micLevel: number; // 0..1
  micError: string | null;
}

const SIMULATED_SQUAD_LINES = [
  'Drop near the Valley Houses! High-tier helmets inside!',
  'I see enemies crossing the river bridge!',
  'Watch out, sniper on the rooftop!',
  'Cover me, grabbing a Level 3 Vest inside this house!',
  'Zone is moving in two minutes, rotate toward the hills!',
  'Nice shot! Stay tight as a Trio!',
];

export class SquadVoiceController {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArr: Uint8Array<ArrayBuffer> | null = null;
  private micEnabled = false;
  private speakerEnabled = true;
  private micError: string | null = null;
  private simTimer: number | null = null;
  private onSpeakingChange?: (speaker: string | null, line: string | null) => void;

  constructor(onSpeakingChange?: (speaker: string | null, line: string | null) => void) {
    this.onSpeakingChange = onSpeakingChange;
  }

  public async setMicEnabled(enabled: boolean): Promise<VoiceStatus> {
    this.micEnabled = enabled;
    this.micError = null;
    if (!enabled) {
      this.stopMicStream();
      return this.getStatus();
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.micError = 'Microphone API unavailable in this browser';
      return this.getStatus();
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.audioCtx = new AudioCtx();
        const source = this.audioCtx.createMediaStreamSource(this.stream);
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 256;
        source.connect(this.analyser);
        this.dataArr = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      }
    } catch {
      this.micError = 'Mic permission blocked — voice UI ready';
    }
    return this.getStatus();
  }

  public setSpeakerEnabled(enabled: boolean): void {
    this.speakerEnabled = enabled;
    if (!enabled) {
      this.stopSimulatedChatter();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      this.onSpeakingChange?.(null, null);
    }
  }

  public startSimulatedChatter(squadNames: string[]): void {
    this.stopSimulatedChatter();
    if (!this.speakerEnabled || squadNames.length === 0) return;

    this.simTimer = window.setInterval(() => {
      if (!this.speakerEnabled || Math.random() > 0.36) return;
      const name = squadNames[Math.floor(Math.random() * squadNames.length)];
      const line = SIMULATED_SQUAD_LINES[Math.floor(Math.random() * SIMULATED_SQUAD_LINES.length)];
      this.onSpeakingChange?.(name, line);

      // Optional subtle speech synthesis if allowed by browser
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && Math.random() > 0.45) {
        try {
          const utter = new SpeechSynthesisUtterance(line);
          utter.volume = 0.25;
          utter.rate = 1.08;
          utter.pitch = 1.0;
          window.speechSynthesis.speak(utter);
        } catch {
          // Ignore blocked TTS
        }
      }

      window.setTimeout(() => {
        this.onSpeakingChange?.(null, null);
      }, 3200);
    }, 11000);
  }

  public stopSimulatedChatter(): void {
    if (this.simTimer !== null) {
      window.clearInterval(this.simTimer);
      this.simTimer = null;
    }
  }

  public getStatus(): VoiceStatus {
    let micLevel = 0;
    if (this.micEnabled && this.analyser && this.dataArr) {
      this.analyser.getByteTimeDomainData(this.dataArr);
      let sum = 0;
      for (let i = 0; i < this.dataArr.length; i++) {
        const v = (this.dataArr[i] - 128) / 128;
        sum += v * v;
      }
      micLevel = Math.min(1, Math.sqrt(sum / this.dataArr.length) * 3.8);
    }
    return {
      micActive: this.micEnabled,
      micLevel,
      micError: this.micError,
    };
  }

  private stopMicStream(): void {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    this.dataArr = null;
  }

  public dispose(): void {
    this.stopSimulatedChatter();
    this.stopMicStream();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }
}
