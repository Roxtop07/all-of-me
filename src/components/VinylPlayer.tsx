import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Upload,
  Disc3,
  ExternalLink,
  Music2,
  Info,
  Clock,
} from 'lucide-react';
import {
  BALLAD_CHANGES,
  DEFAULT_SONG_START_SEC,
  EXTERNAL_STREAM_LINKS,
  type SongTrack,
} from '../data/tracks';
import { PianoBalladSynth, type SynthState } from '../audio/pianoSynth';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  loadVideoById: (opts: { videoId: string; startSeconds?: number }) => void;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId: string;
          width?: string | number;
          height?: string | number;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
            onError?: () => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve();
  }
  if (!ytApiPromise) {
    ytApiPromise = new Promise<void>((resolve) => {
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        resolve();
      };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    });
  }
  return ytApiPromise;
}

interface VinylPlayerProps {
  tracks: SongTrack[];
  activeTrackIndex: number;
  onSelectTrack: (index: number) => void;
  onAddCustomTrack: (file: File) => void;
  isPlaying: boolean;
  onPlayingChange: (playing: boolean) => void;
  energyRef: React.MutableRefObject<number>;
  startCueSec: number;
  onToggleStartCue: () => void;
  compact?: boolean;
}

export function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const VinylPlayer: React.FC<VinylPlayerProps> = ({
  tracks,
  activeTrackIndex,
  onSelectTrack,
  onAddCustomTrack,
  isPlaying,
  onPlayingChange,
  energyRef,
  startCueSec,
  onToggleStartCue,
  compact = false,
}) => {
  const activeTrack = tracks[activeTrackIndex] ?? tracks[0];
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const synthRef = useRef<PianoBalladSynth | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef<boolean>(false);

  const mediaCtxRef = useRef<AudioContext | null>(null);
  const mediaAnalyserRef = useRef<AnalyserNode | null>(null);
  const connectedElementRef = useRef<HTMLAudioElement | null>(null);
  const pendingSeekRef = useRef<number | null>(DEFAULT_SONG_START_SEC);

  const userPausedRef = useRef<boolean>(false);
  const hasStartedOnceRef = useRef<boolean>(false);
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;

  const [currentTime, setCurrentTime] = useState(DEFAULT_SONG_START_SEC);
  const [duration, setDuration] = useState(307);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [awaitingGesture, setAwaitingGesture] = useState(true);
  const [bars, setBars] = useState<number[]>(() => Array(24).fill(0.12));
  const [synthState, setSynthState] = useState<SynthState>({
    barIndex: 4,
    chordName: 'Bbm7',
    section: 'Bridge (3:10)',
  });
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [showLinerNotes, setShowLinerNotes] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const getSynth = () => {
    if (!synthRef.current) {
      synthRef.current = new PianoBalladSynth();
    }
    return synthRef.current;
  };

  const ensureMediaAnalyser = (audioEl: HTMLAudioElement) => {
    if (connectedElementRef.current === audioEl) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!mediaCtxRef.current) {
        mediaCtxRef.current = new AudioCtx();
      }
      const ctx = mediaCtxRef.current;
      const src = ctx.createMediaElementSource(audioEl);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.8;
      src.connect(analyser);
      analyser.connect(ctx.destination);
      mediaAnalyserRef.current = analyser;
      connectedElementRef.current = audioEl;
    } catch {
      // Safe fallback
    }
  };

  // Sync volume across all three engines
  useEffect(() => {
    const effectiveVol = muted ? 0 : volume;
    if (audioRef.current) {
      audioRef.current.volume = effectiveVol;
    }
    synthRef.current?.setVolume(effectiveVol);
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        if (muted || effectiveVol === 0) {
          ytPlayerRef.current.mute();
        } else {
          ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume(Math.round(effectiveVol * 100));
        }
      } catch {
        // Ignore transient YT state errors
      }
    }
  }, [volume, muted]);

  // Initialize / tear down YouTube Player when YouTube track is active
  useEffect(() => {
    if (activeTrack.kind !== 'youtube' || !activeTrack.youtubeId) {
      ytReadyRef.current = false;
      ytPlayerRef.current?.destroy();
      ytPlayerRef.current = null;
      return;
    }

    let cancelled = false;
    const videoId = activeTrack.youtubeId;
    const initialStart = startCueSec;

    void loadYouTubeIframeApi().then(() => {
      if (cancelled || !ytContainerRef.current || !window.YT) return;

      // Clear previous host element contents cleanly
      ytContainerRef.current.innerHTML = '';
      const playerMount = document.createElement('div');
      ytContainerRef.current.appendChild(playerMount);

      ytPlayerRef.current = new window.YT.Player(playerMount, {
        videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          start: initialStart,
          controls: 1,
          rel: 0,
          playsinline: 1,
          modestbranding: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            if (cancelled) return;
            ytReadyRef.current = true;
            const dur = e.target.getDuration();
            if (dur > 0) setDuration(dur);
            e.target.seekTo(initialStart, true);
            if (muted) {
              e.target.mute();
            } else {
              e.target.unMute();
              e.target.setVolume(Math.round(volume * 100));
            }
            if (!userPausedRef.current) {
              e.target.playVideo();
              window.setTimeout(() => {
                if (cancelled) return;
                try {
                  const st = e.target.getPlayerState();
                  if (st === 1 || st === 3) {
                    hasStartedOnceRef.current = true;
                    setAwaitingGesture(false);
                    onPlayingChange(true);
                  }
                } catch {
                  // Ignore
                }
              }, 450);
            }
          },
          onStateChange: (e) => {
            if (cancelled) return;
            // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
            if (e.data === 1) {
              hasStartedOnceRef.current = true;
              userPausedRef.current = false;
              setAwaitingGesture(false);
              onPlayingChange(true);
            } else if (e.data === 2) {
              onPlayingChange(false);
            } else if (e.data === 0) {
              e.target.seekTo(startCueSec, true);
              e.target.playVideo();
            }
          },
          onError: () => {
            if (cancelled) return;
            const synthIndex = tracks.findIndex((t) => t.kind === 'synth');
            setStatusNote(
              'YouTube stream unavailable — switched to built-in All of Me piano.'
            );
            if (synthIndex >= 0) {
              onSelectTrack(synthIndex);
              onPlayingChange(true);
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
      ytReadyRef.current = false;
      ytPlayerRef.current?.destroy();
      ytPlayerRef.current = null;
    };
    // Only recreate YT player when switching to a youtube track ID
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTrack.id, activeTrack.kind, activeTrack.youtubeId]);

  // Auto-start playback at 3:10 on first click, tap, key press, or scroll!
  const triggerStartFromGesture = useCallback(
    (isTrustedClick: boolean) => {
      if (userPausedRef.current || hasStartedOnceRef.current || isPlayingRef.current) {
        return;
      }

      if (activeTrack.kind === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.seekTo(startCueSec, true);
          if (!muted) {
            ytPlayerRef.current.unMute();
            ytPlayerRef.current.setVolume(Math.round(volume * 100));
          }
          ytPlayerRef.current.playVideo();
          if (isTrustedClick) {
            hasStartedOnceRef.current = true;
            setAwaitingGesture(false);
            onPlayingChange(true);
          }
        } catch {
          // Wait for trusted click
        }
      } else if (activeTrack.kind === 'synth') {
        if (isTrustedClick) {
          hasStartedOnceRef.current = true;
          setAwaitingGesture(false);
          onPlayingChange(true);
        }
      } else if (activeTrack.kind === 'custom' && audioRef.current) {
        ensureMediaAnalyser(audioRef.current);
        void audioRef.current
          .play()
          .then(() => {
            hasStartedOnceRef.current = true;
            setAwaitingGesture(false);
            onPlayingChange(true);
          })
          .catch(() => {
            // Wait for trusted click
          });
      }
    },
    [activeTrack.kind, muted, onPlayingChange, startCueSec, volume]
  );

  useEffect(() => {
    if (!awaitingGesture) return;

    const onTrustedGesture = () => triggerStartFromGesture(true);
    const onScrollAttempt = () => triggerStartFromGesture(false);

    window.addEventListener('pointerdown', onTrustedGesture, { passive: true });
    window.addEventListener('keydown', onTrustedGesture, { passive: true });
    window.addEventListener('wheel', onScrollAttempt, { passive: true });
    window.addEventListener('touchstart', onTrustedGesture, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', onTrustedGesture);
      window.removeEventListener('keydown', onTrustedGesture);
      window.removeEventListener('wheel', onScrollAttempt);
      window.removeEventListener('touchstart', onTrustedGesture);
    };
  }, [awaitingGesture, triggerStartFromGesture]);

  // Sync play/pause & cue for all track engines
  useEffect(() => {
    const audioEl = audioRef.current;
    const synth = getSynth();
    setStatusNote(null);

    if (activeTrack.kind === 'youtube') {
      synth.stop();
      audioEl?.pause();
      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          if (isPlaying) {
            if (!muted) ytPlayerRef.current.unMute();
            ytPlayerRef.current.playVideo();
          } else {
            ytPlayerRef.current.pauseVideo();
          }
        } catch {
          // Ignore transient YT error
        }
      }
    } else if (activeTrack.kind === 'synth') {
      audioEl?.pause();
      if (isPlaying) {
        const startBar = startCueSec >= 180 ? 4 : 0;
        synth.start((st) => setSynthState(st), startBar);
      } else {
        synth.stop();
      }
    } else {
      synth.stop();
      if (audioEl && activeTrack.audioUrl) {
        const srcChanged = audioEl.getAttribute('src') !== activeTrack.audioUrl;
        if (srcChanged) {
          setCurrentTime(startCueSec);
          setDuration(0);
          pendingSeekRef.current = startCueSec;
          audioEl.setAttribute('src', activeTrack.audioUrl);
        }
        if (isPlaying) {
          if (mediaCtxRef.current?.state === 'suspended') {
            void mediaCtxRef.current.resume();
          }
          if (
            pendingSeekRef.current !== null &&
            audioEl.readyState >= 1 &&
            Number.isFinite(audioEl.duration)
          ) {
            const cue = pendingSeekRef.current;
            pendingSeekRef.current = null;
            if (audioEl.duration > cue + 2) {
              audioEl.currentTime = cue;
            } else {
              audioEl.currentTime = 0;
            }
          }
          void audioEl.play().catch((err: unknown) => {
            if (err instanceof DOMException && err.name === 'AbortError') return;
            onPlayingChange(false);
          });
        } else {
          audioEl.pause();
        }
      }
    }
  }, [activeTrack, isPlaying, muted, onPlayingChange, startCueSec]);

  // Poll YouTube scrubber position cleanly while playing
  useEffect(() => {
    if (activeTrack.kind !== 'youtube') return;
    const timer = window.setInterval(() => {
      if (!ytPlayerRef.current || !ytReadyRef.current) return;
      try {
        const cur = ytPlayerRef.current.getCurrentTime();
        const dur = ytPlayerRef.current.getDuration();
        if (Number.isFinite(cur)) setCurrentTime(cur);
        if (Number.isFinite(dur) && dur > 0) setDuration(dur);
      } catch {
        // Ignore
      }
    }, 300);
    return () => window.clearInterval(timer);
  }, [activeTrack.kind]);

  useEffect(() => {
    return () => {
      synthRef.current?.stop();
    };
  }, []);

  // Spectrum bar animation
  useEffect(() => {
    let rafId = 0;
    const freqData = new Uint8Array(64);
    let phase = 0;

    const updateMeter = () => {
      phase += 0.08;
      if (!isPlaying) {
        energyRef.current *= 0.88;
        setBars((prev) => prev.map((v) => Math.max(0.08, v * 0.85)));
        return;
      }

      let analyser: AnalyserNode | null = null;
      if (activeTrack.kind === 'synth' && synthRef.current) {
        analyser = synthRef.current.ensureContext().analyser;
      } else if (mediaAnalyserRef.current) {
        analyser = mediaAnalyserRef.current;
      }

      if (analyser) {
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        const nextBars: number[] = [];
        for (let i = 0; i < 24; i++) {
          const val = freqData[i % analyser.frequencyBinCount] / 255;
          sum += val;
          nextBars.push(Math.max(0.1, Math.min(1, val * 1.15)));
        }
        const avg = sum / 24;
        if (avg < 0.01) {
          const pulse = 0.25 + 0.14 * Math.sin(phase * 1.4);
          energyRef.current = pulse;
          setBars(
            Array.from({ length: 24 }, (_, idx) =>
              Math.max(
                0.12,
                Math.min(0.95, 0.24 + 0.42 * Math.abs(Math.sin(phase + idx * 0.35)))
              )
            )
          );
        } else {
          energyRef.current = avg;
          setBars(nextBars);
        }
      } else {
        const pulse = 0.26 + 0.16 * Math.sin(phase * 1.4);
        energyRef.current = pulse;
        setBars(
          Array.from({ length: 24 }, (_, idx) =>
            Math.max(0.12, 0.24 + 0.42 * Math.abs(Math.sin(phase + idx * 0.38)))
          )
        );
      }

      rafId = requestAnimationFrame(updateMeter);
    };

    if (isPlaying) {
      rafId = requestAnimationFrame(updateMeter);
    } else {
      energyRef.current = 0;
      setBars(Array(24).fill(0.1));
    }

    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, activeTrack.kind, energyRef]);

  const handleTogglePlay = () => {
    const next = !isPlaying;
    userPausedRef.current = !next;
    hasStartedOnceRef.current = true;
    setAwaitingGesture(false);

    if (next && activeTrack.kind === 'custom' && audioRef.current) {
      ensureMediaAnalyser(audioRef.current);
      if (mediaCtxRef.current?.state === 'suspended') {
        void mediaCtxRef.current.resume();
      }
    }
    if (next && activeTrack.kind === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
      try {
        if (currentTime < startCueSec && startCueSec > 0) {
          ytPlayerRef.current.seekTo(startCueSec, true);
        }
        if (!muted) ytPlayerRef.current.unMute();
        ytPlayerRef.current.playVideo();
      } catch {
        // Ignore
      }
    }
    onPlayingChange(next);
  };

  const handleJumpToCue = () => {
    onToggleStartCue();
    const nextCue = startCueSec > 0 ? 0 : DEFAULT_SONG_START_SEC;
    if (activeTrack.kind === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.seekTo(nextCue, true);
        setCurrentTime(nextCue);
      } catch {
        // Ignore
      }
    } else if (activeTrack.kind === 'custom' && audioRef.current) {
      audioRef.current.currentTime = nextCue;
      setCurrentTime(nextCue);
    }
  };

  const handlePrev = () => {
    userPausedRef.current = false;
    onSelectTrack((activeTrackIndex - 1 + tracks.length) % tracks.length);
  };

  const handleNext = () => {
    userPausedRef.current = false;
    onSelectTrack((activeTrackIndex + 1) % tracks.length);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const t = Number(e.target.value);
    pendingSeekRef.current = null;
    setCurrentTime(t);
    if (activeTrack.kind === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.seekTo(t, true);
      } catch {
        // Ignore
      }
    } else if (audioRef.current) {
      audioRef.current.currentTime = t;
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      userPausedRef.current = false;
      onAddCustomTrack(file);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('audio/')) {
      userPausedRef.current = false;
      onAddCustomTrack(file);
    }
  };

  return (
    <section
      id="vinyl-player"
      className={`vinyl-dock glass-panel ${compact ? 'is-compact-dock' : ''} ${
        isDraggingFile ? 'is-drag-over' : ''
      }`}
      aria-label="John Legend All of Me Music Player"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
    >
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        preload="none"
        onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime ?? 0)}
        onLoadedMetadata={() => {
          const audioEl = audioRef.current;
          if (!audioEl) return;
          setDuration(audioEl.duration ?? 0);
          if (pendingSeekRef.current !== null) {
            const cue = pendingSeekRef.current;
            pendingSeekRef.current = null;
            if (audioEl.duration > cue + 2) {
              audioEl.currentTime = cue;
              setCurrentTime(cue);
            }
          }
        }}
        onEnded={handleNext}
      />

      <div className="vinyl-main-row">
        {activeTrack.kind === 'youtube' ? (
          <div className="yt-frame-box" title="John Legend — All of Me">
            <div ref={ytContainerRef} className="yt-mount" />
          </div>
        ) : (
          <div
            className="turntable-wrap"
            onClick={handleTogglePlay}
            role="button"
            tabIndex={0}
            aria-label={isPlaying ? 'Pause music' : 'Play All of Me'}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleTogglePlay();
              }
            }}
          >
            <div className={`vinyl-disc ${isPlaying ? 'is-spinning' : ''}`}>
              <div className="vinyl-grooves" />
              <div className="vinyl-center-label">
                <span>ALL OF</span>
                <strong>ME</strong>
              </div>
            </div>
            <div className={`tonearm ${isPlaying ? 'is-engaged' : ''}`} aria-hidden="true">
              <div className="tonearm-pivot" />
              <div className="tonearm-rod" />
              <div className="tonearm-head" />
            </div>
          </div>
        )}

        <div className="vinyl-details">
          <div className="vinyl-top-meta">
            <div>
              <div className="track-kicker">
                <Disc3 size={13} />
                <span>{activeTrack.sourceLabel} · {activeTrack.era}</span>
              </div>
              <h2 className="track-title">
                {activeTrack.title} — <span>{activeTrack.artist}</span>
              </h2>
            </div>

            <div className="spectrum-bars" aria-hidden="true">
              {bars.map((val, idx) => (
                <span
                  key={idx}
                  className="spectrum-bar"
                  style={{ height: `${Math.round(val * 100)}%` }}
                />
              ))}
            </div>
          </div>

          {activeTrack.kind === 'synth' ? (
            <div className="chord-strip" aria-label="Live piano chord progression">
              <span className="chord-badge">
                {synthState.section} · <strong>{synthState.chordName}</strong>
              </span>
              <div className="chord-pills">
                {BALLAD_CHANGES.map((step, i) => (
                  <span
                    key={`${step.chord}-${i}`}
                    className={`chord-chip ${
                      synthState.chordName === step.chord ? 'is-lit' : ''
                    }`}
                  >
                    {step.chord}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="scrubber-row">
              <span className="time-label">{formatTime(currentTime)}</span>
              <input
                type="range"
                min={0}
                max={duration || 307}
                value={currentTime}
                onChange={handleSeek}
                className="rose-slider"
                aria-label="Seek song position"
              />
              <span className="time-label">
                {duration ? formatTime(duration) : '5:07'}
              </span>
            </div>
          )}

          {awaitingGesture && !isPlaying && (
            <p className="player-status-note">
              Click anywhere or press Play to start “All of Me” at {formatTime(startCueSec)}
            </p>
          )}
          {statusNote && <p className="player-status-note">{statusNote}</p>}

          <div className="controls-row">
            <div className="transport-btns">
              <button
                type="button"
                className="icon-btn"
                onClick={handlePrev}
                aria-label="Previous audio source"
                title="Previous source"
              >
                <SkipBack size={16} />
              </button>
              <button
                type="button"
                className="play-btn"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause size={18} /> : <Play size={18} className="play-offset" />}
                <span>{isPlaying ? 'Pause' : `Play (${formatTime(startCueSec)})`}</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={handleNext}
                aria-label="Next audio source"
                title="Next source"
              >
                <SkipForward size={16} />
              </button>
            </div>

            <div className="utility-controls">
              <button
                type="button"
                className={`pill-action-btn ${startCueSec > 0 ? 'is-active' : ''}`}
                onClick={handleJumpToCue}
                title="Toggle start timestamp between 3:10 and 0:00"
              >
                <Clock size={14} />
                <span>Start: {formatTime(startCueSec)}</span>
              </button>

              <div className="volume-group">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                >
                  {muted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={muted ? 0 : volume}
                  onChange={(e) => {
                    setMuted(false);
                    setVolume(Number(e.target.value));
                  }}
                  className="rose-slider volume-slider"
                  aria-label="Volume"
                />
              </div>

              <button
                type="button"
                className="pill-action-btn"
                onClick={() => fileInputRef.current?.click()}
                title="Upload your own MP3/WAV (starts at 3:10 if longer)"
              >
                <Upload size={14} />
                <span>Your MP3</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                className="sr-only"
                onChange={handleFileChange}
              />

              <button
                type="button"
                className={`pill-action-btn ${showLinerNotes ? 'is-active' : ''}`}
                onClick={() => setShowLinerNotes((s) => !s)}
                aria-expanded={showLinerNotes}
              >
                <Info size={14} />
                <span>Sources</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {showLinerNotes && (
        <div className="liner-notes-drawer">
          <div className="version-pills" role="tablist" aria-label="Choose audio source">
            {tracks.map((track, idx) => (
              <button
                key={track.id}
                type="button"
                role="tab"
                aria-selected={idx === activeTrackIndex}
                className={`version-pill ${idx === activeTrackIndex ? 'is-active' : ''}`}
                onClick={() => {
                  userPausedRef.current = false;
                  onSelectTrack(idx);
                  if (!isPlaying) onPlayingChange(true);
                }}
              >
                <Music2 size={13} />
                <span>{track.artist}</span>
              </button>
            ))}
          </div>

          <div className="liner-grid">
            <div className="liner-story">
              <p>{activeTrack.notes}</p>
              <p className="liner-tip">
                Tip: Drop any local <code>.mp3</code> or <code>.wav</code> file onto this
                player to play it from <strong>{formatTime(startCueSec)}</strong>.
              </p>
            </div>
            <div className="external-links">
              <span className="external-label">Open Song Directly:</span>
              <div className="external-link-list">
                {EXTERNAL_STREAM_LINKS.map((link) => (
                  <a
                    key={link.label}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="external-chip"
                  >
                    <span>{link.label}</span>
                    <ExternalLink size={12} />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
