import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Sparkles } from 'lucide-react';
import type { LovePhrase, Region } from '../data/loveLanguages';
import { getHeartSvgPath, type PlacedPhrase } from '../utils/heartLayout';

interface ScrollHeartStageProps {
  placedPhrases: PlacedPhrase[];
  totalLanguages: number;
  activePhrase: LovePhrase | null;
  spotlightId: string | null;
  searchQuery: string;
  regionFilter: Region | 'All';
  paletteMode: 'rose' | 'velvet';
  voiceStatus: string | null;
  onSelectPhrase: (phrase: LovePhrase) => void;
  onHoverPhrase: (phrase: LovePhrase | null) => void;
  onSpeakPhrase: (phrase: LovePhrase) => void;
  speechSupported: boolean;
  topSlot: React.ReactNode;
  bottomPlayerSlot: React.ReactNode;
}

const HEART_PATH = getHeartSvgPath();

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const ScrollHeartStage: React.FC<ScrollHeartStageProps> = ({
  placedPhrases,
  totalLanguages,
  activePhrase,
  spotlightId,
  searchQuery,
  regionFilter,
  paletteMode,
  voiceStatus,
  onSelectPhrase,
  onHoverPhrase,
  onSpeakPhrase,
  speechSupported,
  topSlot,
  bottomPlayerSlot,
}) => {
  const targetProgressRef = useRef(0);
  const smoothProgressRef = useRef(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const computeScrollTarget = () => {
      const scrollable = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const scrolled = clamp(window.scrollY, 0, scrollable);
      targetProgressRef.current = scrolled / scrollable;
      if (prefersReducedMotion) {
        smoothProgressRef.current = targetProgressRef.current;
        setProgress(targetProgressRef.current);
      }
    };

    computeScrollTarget();
    window.addEventListener('scroll', computeScrollTarget, { passive: true });
    window.addEventListener('resize', computeScrollTarget);

    let rafId = 0;
    const tick = () => {
      const diff = targetProgressRef.current - smoothProgressRef.current;
      if (Math.abs(diff) > 0.0005) {
        smoothProgressRef.current += diff * 0.14;
        setProgress(smoothProgressRef.current);
      }
      rafId = requestAnimationFrame(tick);
    };

    if (!prefersReducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', computeScrollTarget);
      window.removeEventListener('resize', computeScrollTarget);
    };
  }, []);

  const query = searchQuery.trim().toLowerCase();
  const hasFilter = query.length > 0 || regionFilter !== 'All';

  const matchesFilter = (p: LovePhrase) => {
    if (regionFilter !== 'All' && p.region !== regionFilter) return false;
    if (!query) return true;
    return (
      p.language.toLowerCase().includes(query) ||
      p.nativeScript.toLowerCase().includes(query) ||
      p.transliteration.toLowerCase().includes(query) ||
      p.region.toLowerCase().includes(query)
    );
  };

  // Words gather smoothly across 0 -> 0.92 scroll; heart locks completely stationary once formed
  const gatherSpan = clamp(progress / 0.92, 0, 1);
  const heartFormOpacity = clamp((progress - 0.36) / 0.48, 0, 1);

  const phaseLabel =
    progress < 0.08
      ? `All ${totalLanguages} languages visible — scroll to form the heart in the center`
      : gatherSpan < 0.98
      ? 'Moving each language into its place inside the heart...'
      : `Heart formed with all ${totalLanguages} languages — tap any word to hear it`;

  const jumpToProgress = (fraction: number) => {
    const scrollable = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    window.scrollTo({ top: scrollable * fraction, behavior: 'smooth' });
  };

  return (
    <>
      {/* Native scroll distance driving the in-screen animation */}
      <div className="scroll-runway-spacer" aria-hidden="true" />

      {/* Pinned 100vh main screen — never scrolls out of view */}
      <div className="scroll-screen-fixed">
        <div className="scroll-top-slot">{topSlot}</div>

        <div className="scroll-stage-hud">
          <div className="scroll-stage-caption">
            <span className="scroll-pct">{Math.round(gatherSpan * 100)}%</span>
            <span>{phaseLabel}</span>
          </div>
          <div className="scroll-stage-jumps">
            <button
              type="button"
              className={`mini-jump-btn ${progress < 0.15 ? 'is-active' : ''}`}
              onClick={() => jumpToProgress(0)}
            >
              Spread Words
            </button>
            <button
              type="button"
              className={`mini-jump-btn ${gatherSpan >= 0.95 ? 'is-active' : ''}`}
              onClick={() => jumpToProgress(1)}
            >
              Form Heart
            </button>
          </div>
        </div>

        {/* Stationary Centered Heart Stage (only the words travel into position) */}
        <div className="scroll-heart-perspective">
          <div
            className="heart-aura"
            style={{
              opacity: 0.35 + heartFormOpacity * 0.65,
              transform: 'translate(-50%, -50%)',
            }}
            aria-hidden="true"
          />

          <div className="scroll-heart-mover">
            <svg
              viewBox="-165 -15 1330 960"
              className="scroll-heart-svg"
              role="img"
              aria-label={`Scroll-animated heart containing ${totalLanguages} languages saying I love you`}
            >
              <defs>
                <radialGradient id="scrollHeartSilk" cx="50%" cy="44%" r="55%">
                  <stop
                    offset="0%"
                    stopColor={
                      paletteMode === 'velvet'
                        ? 'rgba(110, 24, 56, 0.42)'
                        : 'rgba(255, 240, 243, 0.85)'
                    }
                  />
                  <stop
                    offset="65%"
                    stopColor={
                      paletteMode === 'velvet'
                        ? 'rgba(64, 12, 34, 0.34)'
                        : 'rgba(251, 224, 231, 0.48)'
                    }
                  />
                  <stop
                    offset="100%"
                    stopColor={
                      paletteMode === 'velvet'
                        ? 'rgba(32, 6, 18, 0.12)'
                        : 'rgba(244, 198, 211, 0.14)'
                    }
                  />
                </radialGradient>
                <linearGradient id="scrollHeartRim" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(235, 132, 166, 0.56)" />
                  <stop offset="50%" stopColor="rgba(244, 196, 178, 0.38)" />
                  <stop offset="100%" stopColor="rgba(200, 75, 118, 0.52)" />
                </linearGradient>
                <filter id="velvetGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow
                    dx="0"
                    dy="0"
                    stdDeviation="6"
                    floodColor="#ff89b0"
                    floodOpacity="0.68"
                  />
                </filter>
              </defs>

              <path
                d={HEART_PATH}
                fill="url(#scrollHeartSilk)"
                stroke="url(#scrollHeartRim)"
                strokeWidth="2"
                style={{ opacity: heartFormOpacity }}
              />

              {placedPhrases.map((item) => {
                const localT = clamp(
                  (gatherSpan - item.stagger) / (1 - 0.22),
                  0,
                  1
                );
                const t = easeInOutCubic(localT);

                const arc = Math.sin(t * Math.PI) * item.arcOffset;
                const cx = item.startX + (item.x - item.startX) * t + arc;
                const cy =
                  item.startY +
                  (item.y - item.startY) * t -
                  Math.sin(t * Math.PI) * Math.abs(item.arcOffset) * 0.22;
                const ang = item.startAngle + (item.angle - item.startAngle) * t;
                const curScale = item.startScale + (1 - item.startScale) * t;

                const isMatched = matchesFilter(item.phrase);
                const isSelected =
                  activePhrase?.id === item.phrase.id ||
                  spotlightId === item.phrase.id;

                let wordOpacity = item.opacity;
                if (hasFilter) {
                  wordOpacity = isMatched ? 1 : 0.14;
                } else if (activePhrase && !isSelected) {
                  wordOpacity = item.opacity * 0.58;
                }

                const fontStack =
                  item.fontFamily === 'serif'
                    ? "'Cormorant Garamond', 'Playfair Display', Georgia, serif"
                    : "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";

                const activeFill =
                  paletteMode === 'velvet' ? '#FFFFFF' : '#750F30';

                return (
                  <g
                    key={item.phrase.id}
                    transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(
                      1
                    )}) rotate(${ang.toFixed(2)}) scale(${curScale.toFixed(3)})`}
                    className={`heart-word-group ${isSelected ? 'is-active' : ''}`}
                    style={{ opacity: wordOpacity }}
                    tabIndex={0}
                    role="button"
                    aria-label={`${item.phrase.language}: ${item.phrase.nativeScript}. Pronunciation: ${item.phrase.transliteration}`}
                    onMouseEnter={() => onHoverPhrase(item.phrase)}
                    onMouseLeave={() => onHoverPhrase(null)}
                    onFocus={() => onHoverPhrase(item.phrase)}
                    onBlur={() => onHoverPhrase(null)}
                    onClick={() => onSelectPhrase(item.phrase)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectPhrase(item.phrase);
                      }
                    }}
                  >
                    <rect
                      x={-item.width * 0.54}
                      y={-item.height * 0.54}
                      width={item.width * 1.08}
                      height={item.height * 1.08}
                      rx="6"
                      fill="transparent"
                    />
                    <text
                      x="0"
                      y="0"
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isSelected ? activeFill : item.color}
                      filter={isSelected ? 'url(#velvetGlow)' : undefined}
                      style={{
                        fontFamily: fontStack,
                        fontSize: `${item.fontSize.toFixed(1)}px`,
                        fontStyle: item.italic ? 'italic' : 'normal',
                        fontWeight: isSelected ? 700 : item.fontWeight,
                        transform: isSelected ? 'scale(1.06)' : 'scale(1)',
                        transformOrigin: 'center',
                        transition: 'transform 180ms ease, fill 180ms ease',
                        userSelect: 'none',
                      }}
                    >
                      {item.phrase.nativeScript}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Bottom Dock: Whisper Card + Compact Vinyl Player right inside main screen */}
        <div className="main-bottom-bar">
          <div className="whisper-dock scroll-whisper" aria-live="polite">
            {activePhrase ? (
              <div className="whisper-card glass-panel">
                <div className="whisper-meta">
                  <span className="whisper-lang">{activePhrase.language}</span>
                  <span className="whisper-dot" aria-hidden="true">·</span>
                  <span className="whisper-region">{activePhrase.region}</span>
                </div>
                <div className="whisper-main">
                  <span className="whisper-script">{activePhrase.nativeScript}</span>
                  <span className="whisper-pronunciation">
                    Pronounced: “{activePhrase.transliteration}”
                  </span>
                </div>
                {activePhrase.note && (
                  <p className="whisper-note">{activePhrase.note}</p>
                )}
                {speechSupported && (
                  <div className="whisper-voice-row">
                    <button
                      type="button"
                      className="whisper-speak-btn"
                      onClick={() => onSpeakPhrase(activePhrase)}
                      title={`Hear ${activePhrase.language} pronunciation`}
                    >
                      <Volume2 size={14} />
                      <span>Pronounce</span>
                    </button>
                    {voiceStatus && (
                      <span className="whisper-voice-status">{voiceStatus}</span>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="whisper-card whisper-placeholder glass-panel">
                <Sparkles size={15} className="whisper-icon" />
                <span>
                  Scroll to build the heart · Hover or tap any word to hear its pronunciation
                </span>
              </div>
            )}
          </div>

          <div className="main-player-slot">{bottomPlayerSlot}</div>
        </div>
      </div>
    </>
  );
};
