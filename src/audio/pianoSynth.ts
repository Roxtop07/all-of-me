// Lush felt grand piano ballad accompaniment in F minor / Ab major ("All of Me" mood)

export interface SynthState {
  barIndex: number;
  chordName: string;
  section: string;
}

interface BalladBar {
  chord: string;
  section: string;
  bass: number;
  arp: number[];
  melody: { beat: number; midi: number; dur: number }[];
}

const BARS: BalladBar[] = [
  // Verse / Chorus cycle: Fm7 -> Dbmaj7 -> Ab -> Eb
  {
    chord: 'Fm7',
    section: 'Chorus',
    bass: 41,
    arp: [53, 60, 63, 68, 63, 60],
    melody: [{ beat: 0, midi: 75, dur: 2.2 }, { beat: 2.5, midi: 72, dur: 1.4 }],
  },
  {
    chord: 'Dbmaj7',
    section: 'Chorus',
    bass: 37,
    arp: [49, 56, 60, 65, 60, 56],
    melody: [{ beat: 0, midi: 73, dur: 2.2 }, { beat: 2.5, midi: 72, dur: 1.4 }],
  },
  {
    chord: 'Ab',
    section: 'Chorus',
    bass: 44,
    arp: [56, 60, 63, 68, 63, 60],
    melody: [{ beat: 0, midi: 75, dur: 2.6 }, { beat: 3.0, midi: 77, dur: 0.9 }],
  },
  {
    chord: 'Eb',
    section: 'Chorus',
    bass: 39,
    arp: [51, 55, 58, 63, 58, 55],
    melody: [{ beat: 0, midi: 75, dur: 2.4 }, { beat: 2.5, midi: 72, dur: 1.3 }],
  },
  // Emotional bridge (3:10 climax feel): Bbm7 -> Cm7 -> Dbmaj7 -> Eb6
  {
    chord: 'Bbm7',
    section: 'Bridge (3:10)',
    bass: 46,
    arp: [58, 61, 65, 68, 65, 61],
    melody: [{ beat: 0, midi: 77, dur: 2.0 }, { beat: 2.5, midi: 75, dur: 1.4 }],
  },
  {
    chord: 'Cm7',
    section: 'Bridge (3:10)',
    bass: 48,
    arp: [60, 63, 67, 70, 67, 63],
    melody: [{ beat: 0, midi: 79, dur: 2.2 }, { beat: 2.5, midi: 75, dur: 1.4 }],
  },
  {
    chord: 'Dbmaj7',
    section: 'Climax',
    bass: 49,
    arp: [61, 65, 68, 72, 68, 65],
    melody: [{ beat: 0, midi: 80, dur: 2.4 }, { beat: 2.5, midi: 77, dur: 1.4 }],
  },
  {
    chord: 'Eb6',
    section: 'Climax',
    bass: 51,
    arp: [63, 67, 70, 72, 70, 67],
    melody: [{ beat: 0, midi: 79, dur: 3.4 }],
  },
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class PianoBalladSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private timerId: number | null = null;
  private nextBarTime = 0;
  private currentBar = 4; // Start on the 3:10 bridge!
  private running = false;
  private volume = 0.72;
  private onBarChange?: (state: SynthState) => void;

  private readonly bpm = 63;
  private readonly beatSec = 60 / this.bpm;

  public ensureContext(): { ctx: AudioContext; analyser: AnalyserNode } {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.85;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.ratio.value = 3;

      this.masterGain.connect(compressor);
      compressor.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    return { ctx: this.ctx, analyser: this.analyser! };
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public start(onBarChange?: (state: SynthState) => void, startBarIndex?: number) {
    this.onBarChange = onBarChange;
    const { ctx } = this.ensureContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (typeof startBarIndex === 'number' && !this.running) {
      this.currentBar = startBarIndex % BARS.length;
    }
    if (this.running) return;
    this.running = true;
    this.nextBarTime = ctx.currentTime + 0.06;
    this.scheduler();
  }

  public stop() {
    this.running = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private scheduler = () => {
    if (!this.running || !this.ctx) return;

    const lookahead = 0.35;
    while (this.nextBarTime < this.ctx.currentTime + lookahead) {
      const barIdx = this.currentBar % BARS.length;
      const bar = BARS[barIdx];
      this.scheduleBar(bar, this.nextBarTime);

      const scheduledBar = barIdx;
      const delayMs = Math.max(0, (this.nextBarTime - this.ctx.currentTime) * 1000);
      window.setTimeout(() => {
        if (this.running) {
          this.onBarChange?.({
            barIndex: scheduledBar,
            chordName: bar.chord,
            section: bar.section,
          });
        }
      }, delayMs);

      this.nextBarTime += this.beatSec * 4;
      this.currentBar += 1;
    }

    this.timerId = window.setTimeout(this.scheduler, 100);
  };

  private scheduleBar(bar: BalladBar, startTime: number) {
    // Deep warm piano octave bass
    this.playPianoNote(bar.bass, startTime, this.beatSec * 3.8, 0.24);
    this.playPianoNote(bar.bass + 12, startTime + 0.02, this.beatSec * 3.5, 0.14);

    // Flowing romantic arpeggio across 4 beats
    const arpStep = (this.beatSec * 4) / bar.arp.length;
    bar.arp.forEach((midi, idx) => {
      this.playPianoNote(
        midi,
        startTime + idx * arpStep,
        arpStep * 1.9,
        0.13
      );
    });

    // Expressive top ballad melody
    bar.melody.forEach((note) => {
      this.playPianoNote(
        note.midi,
        startTime + note.beat * this.beatSec,
        note.dur * this.beatSec,
        0.16
      );
    });
  }

  private playPianoNote(midi: number, time: number, dur: number, level: number) {
    if (!this.ctx || !this.masterGain) return;
    const freq = midiToFreq(midi);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);
    osc2.detune.setValueAtTime(3.5, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, time);
    filter.frequency.exponentialRampToValueAtTime(520, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.05);
    osc2.stop(time + dur + 0.05);
  }
}
