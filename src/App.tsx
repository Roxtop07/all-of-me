import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Heart,
  Search,
  Sparkles,
  Download,
  PenLine,
  Grid,
  X,
  Play,
  Pause,
  Moon,
  Sun,
  Volume2,
  SlidersHorizontal,
} from 'lucide-react';
import { LOVE_PHRASES, type LovePhrase, type Region } from './data/loveLanguages';
import {
  DEFAULT_SONG_START_SEC,
  SONG_TRACKS,
  type SongTrack,
} from './data/tracks';
import { computeHeartLayout, type PlacedPhrase } from './utils/heartLayout';
import { downloadKeepsakePng } from './utils/exportKeepsake';
import { initVoices, pronouncePhrase } from './utils/pronounce';
import { PetalCanvas } from './components/PetalCanvas';
import { ScrollHeartStage } from './components/ScrollHeartStage';
import { VinylPlayer, formatTime } from './components/VinylPlayer';
import { DedicationModal, type DedicationData } from './components/DedicationModal';
import { LanguageDirectory } from './components/LanguageDirectory';

const REGIONS: (Region | 'All')[] = [
  'All',
  'Europe',
  'Asia',
  'Middle East & Africa',
  'Americas & Pacific',
];

const TOTAL_LANGUAGES = LOVE_PHRASES.length;
const STORAGE_KEY = 'ember_all_of_me_dedication_v2';

function getInitialDedication(): DedicationData {
  const params = new URLSearchParams(window.location.search);
  const bannerParam = params.get('banner');
  const to = params.get('to');
  const from = params.get('from');
  const note = params.get('note');

  if (bannerParam === '0') {
    return { enabled: false, to: '', from: '', note: '' };
  }
  if (to || from || note) {
    return {
      enabled: true,
      to: to ?? '',
      from: from ?? '',
      note: note ?? '',
    };
  }

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      return JSON.parse(saved) as DedicationData;
    }
  } catch {
    // Ignore storage access errors
  }

  return {
    enabled: true,
    to: 'You',
    from: '',
    note: `All ${TOTAL_LANGUAGES} languages gathered into one heart — paired with All of Me at 3:10.`,
  };
}

export function App() {
  const [paletteMode, setPaletteMode] = useState<'rose' | 'velvet'>('velvet');
  const [placedPhrases, setPlacedPhrases] = useState<PlacedPhrase[]>(() =>
    computeHeartLayout(LOVE_PHRASES, 'velvet')
  );
  const [tracks, setTracks] = useState<SongTrack[]>(SONG_TRACKS);
  const [activeTrackIndex, setActiveTrackIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [startCueSec, setStartCueSec] = useState<number>(DEFAULT_SONG_START_SEC);

  const [hoveredPhrase, setHoveredPhrase] = useState<LovePhrase | null>(null);
  const [selectedPhrase, setSelectedPhrase] = useState<LovePhrase | null>(null);
  const [spotlightPhrase, setSpotlightPhrase] = useState<LovePhrase | null>(null);
  const [tourActive, setTourActive] = useState<boolean>(true);
  const [autoVoice, setAutoVoice] = useState<boolean>(false);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [regionFilter, setRegionFilter] = useState<Region | 'All'>('All');
  const [viewMode, setViewMode] = useState<'scroll' | 'directory'>('scroll');

  const [dedication, setDedication] = useState<DedicationData>(getInitialDedication);
  const [modalOpen, setModalOpen] = useState<boolean>(false);

  const energyRef = useRef<number>(0);

  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    initVoices();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = paletteMode;
    setPlacedPhrases(computeHeartLayout(LOVE_PHRASES, paletteMode));
  }, [paletteMode]);

  useEffect(() => {
    let cancelled = false;
    if (document.fonts && document.fonts.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) {
          setPlacedPhrases(computeHeartLayout(LOVE_PHRASES, paletteMode));
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [paletteMode]);

  useEffect(() => {
    if (!tourActive || hoveredPhrase || selectedPhrase || viewMode === 'directory') {
      return;
    }
    let idx = 0;
    const pool = placedPhrases.map((p) => p.phrase);
    if (pool.length === 0) return;

    const timer = window.setInterval(() => {
      idx = (idx + 7) % pool.length;
      const nextPhrase = pool[idx];
      setSpotlightPhrase(nextPhrase);
      setVoiceStatus(null);
    }, 3400);

    return () => window.clearInterval(timer);
  }, [tourActive, hoveredPhrase, selectedPhrase, placedPhrases, viewMode]);

  const filteredPhrases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return LOVE_PHRASES.filter((p) => {
      if (regionFilter !== 'All' && p.region !== regionFilter) return false;
      if (!q) return true;
      return (
        p.language.toLowerCase().includes(q) ||
        p.nativeScript.toLowerCase().includes(q) ||
        p.transliteration.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, regionFilter]);

  const handleSaveDedication = (next: DedicationData) => {
    setDedication(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const handleSpeakPhrase = useCallback((phrase: LovePhrase) => {
    const res = pronouncePhrase(phrase);
    setVoiceStatus(res.supported ? res.detail : null);
  }, []);

  const handleSelectHeartPhrase = useCallback(
    (phrase: LovePhrase) => {
      setSelectedPhrase((prev) => {
        const next = prev?.id === phrase.id ? null : phrase;
        if (next && autoVoice) {
          const res = pronouncePhrase(next);
          setVoiceStatus(res.supported ? res.detail : null);
        } else {
          setVoiceStatus(null);
        }
        return next;
      });
      setTourActive(false);
    },
    [autoVoice]
  );

  const handleAddCustomTrack = (file: File) => {
    const objectUrl = URL.createObjectURL(file);
    const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
    const customTrack: SongTrack = {
      id: `custom-${Date.now()}`,
      title: 'All of Me',
      artist: cleanTitle,
      era: `Uploaded Recording · Starts at ${formatTime(startCueSec)}`,
      sourceLabel: 'Your Device',
      kind: 'custom',
      audioUrl: objectUrl,
      defaultStartSec: startCueSec,
      notes: 'Playing your own chosen recording directly on the vinyl turntable.',
    };
    setTracks((prev) => [customTrack, ...prev]);
    setActiveTrackIndex(0);
    setIsPlaying(true);
  };

  const activeWhisper =
    hoveredPhrase ?? selectedPhrase ?? (tourActive ? spotlightPhrase : null);

  const hasActiveFilters = searchQuery.trim().length > 0 || regionFilter !== 'All';

  const renderTopHeader = (compact: boolean) => (
    <div className={`main-header-cluster ${compact ? 'is-compact' : ''}`}>
      <header className="top-bar">
        <div className="brand-mark">
          <span className="brand-badge">
            <Heart size={14} fill="currentColor" />
          </span>
          <div>
            <span className="brand-title">All of Me</span>
            <span className="brand-sub">
              {placedPhrases.length} of {TOTAL_LANGUAGES} Languages · 2am Velvet
            </span>
          </div>
        </div>

        {compact && (
          <div className="inline-dedication" title={dedication.note || undefined}>
            <h1 className="inline-dedication-title">
              {dedication.enabled
                ? dedication.to.trim()
                  ? `For ${dedication.to}`
                  : 'For My Everything'
                : `I Love You in ${TOTAL_LANGUAGES} Languages`}
            </h1>
            {dedication.enabled && dedication.from.trim() && (
              <span className="inline-dedication-from">— {dedication.from}</span>
            )}
          </div>
        )}

        <div className="top-actions">
          <button
            type="button"
            className="pill-action-btn primary-tint"
            onClick={() => setIsPlaying((p) => !p)}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            <span>{isPlaying ? 'Pause' : `Play (${formatTime(startCueSec)})`}</span>
          </button>

          {speechSupported && (
            <button
              type="button"
              className={`pill-action-btn ${autoVoice ? 'is-active' : ''}`}
              onClick={() => setAutoVoice((v) => !v)}
              title="Automatically pronounce any word you click inside the heart"
            >
              <Volume2 size={14} />
              <span>{autoVoice ? 'Voice: On' : 'Tap Voice'}</span>
            </button>
          )}

          {viewMode === 'scroll' && (
            <button
              type="button"
              className={`pill-action-btn ${filtersOpen || hasActiveFilters ? 'is-active' : ''}`}
              onClick={() => setFiltersOpen((o) => !o)}
              title="Search or filter languages inside the heart"
            >
              <SlidersHorizontal size={14} />
              <span>Filter</span>
            </button>
          )}

          {viewMode === 'scroll' && (
            <button
              type="button"
              className={`pill-action-btn ${tourActive ? 'is-active' : ''}`}
              onClick={() => {
                setSelectedPhrase(null);
                setTourActive((t) => !t);
              }}
              title="Automatically spotlight different languages"
            >
              <Sparkles size={14} />
              <span>Spotlight</span>
            </button>
          )}

          <button
            type="button"
            className={`pill-action-btn ${viewMode === 'directory' ? 'is-active' : ''}`}
            onClick={() => setViewMode((m) => (m === 'scroll' ? 'directory' : 'scroll'))}
          >
            {viewMode === 'scroll' ? <Grid size={14} /> : <Heart size={14} />}
            <span>
              {viewMode === 'scroll'
                ? `Directory (${filteredPhrases.length})`
                : `Scrolling Heart (${placedPhrases.length})`}
            </span>
          </button>

          <button
            type="button"
            className="pill-action-btn"
            onClick={() => setPaletteMode((m) => (m === 'velvet' ? 'rose' : 'velvet'))}
            title="Switch between 2am Velvet and Rose & Cream mood"
          >
            {paletteMode === 'velvet' ? <Sun size={14} /> : <Moon size={14} />}
          </button>

          <button
            type="button"
            className="pill-action-btn"
            onClick={() => setModalOpen(true)}
            title="Personalize dedication"
          >
            <PenLine size={14} />
          </button>

          <button
            type="button"
            className="pill-action-btn"
            onClick={() =>
              downloadKeepsakePng({
                placedPhrases,
                dedicationTo: dedication.to,
                dedicationFrom: dedication.from,
                dedicationNote: dedication.note,
                showDedication: dedication.enabled,
              })
            }
            title="Save PNG Keepsake"
          >
            <Download size={14} />
          </button>
        </div>
      </header>

      {(filtersOpen || viewMode === 'directory') && (
        <section
          className={`heart-toolbar glass-panel ${
            compact ? 'is-overlay-toolbar' : ''
          }`}
          aria-label="Explore languages"
        >
          <div className="search-box">
            <Search size={15} className="search-icon" />
            <input
              type="search"
              placeholder="Search language or script (e.g. French, Arabic, 사랑해)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search languages"
            />
            {searchQuery && (
              <button
                type="button"
                className="clear-search-btn"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="region-chips" role="group" aria-label="Filter by region">
            {REGIONS.map((region) => (
              <button
                key={region}
                type="button"
                className={`region-chip ${regionFilter === region ? 'is-active' : ''}`}
                onClick={() => setRegionFilter(region)}
              >
                {region}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );

  const playerNode = (compact: boolean) => (
    <VinylPlayer
      tracks={tracks}
      activeTrackIndex={activeTrackIndex}
      onSelectTrack={(idx) => setActiveTrackIndex(idx)}
      onAddCustomTrack={handleAddCustomTrack}
      isPlaying={isPlaying}
      onPlayingChange={setIsPlaying}
      energyRef={energyRef}
      startCueSec={startCueSec}
      onToggleStartCue={() =>
        setStartCueSec((prev) => (prev > 0 ? 0 : DEFAULT_SONG_START_SEC))
      }
      compact={compact}
    />
  );

  return (
    <div className="app-shell">
      <PetalCanvas energyRef={energyRef} isPlaying={isPlaying} />

      <div className={`page-container ${viewMode === 'scroll' ? 'is-fullbleed-hero' : ''}`}>
        {viewMode === 'scroll' ? (
          <main className="main-stage">
            <ScrollHeartStage
              placedPhrases={placedPhrases}
              totalLanguages={TOTAL_LANGUAGES}
              activePhrase={activeWhisper}
              spotlightId={activeWhisper?.id ?? null}
              searchQuery={searchQuery}
              regionFilter={regionFilter}
              paletteMode={paletteMode}
              voiceStatus={voiceStatus}
              topSlot={renderTopHeader(true)}
              bottomPlayerSlot={playerNode(true)}
              onHoverPhrase={(p) => {
                setHoveredPhrase(p);
                if (p) setVoiceStatus(null);
              }}
              onSelectPhrase={handleSelectHeartPhrase}
              onSpeakPhrase={handleSpeakPhrase}
              speechSupported={speechSupported}
            />
          </main>
        ) : (
          <>
            {renderTopHeader(false)}
            <main className="main-stage">
              <LanguageDirectory
                phrases={filteredPhrases}
                speechSupported={speechSupported}
                onSpeakPhrase={handleSpeakPhrase}
                onHighlightInHeart={(phrase) => {
                  setSearchQuery('');
                  setRegionFilter('All');
                  setSelectedPhrase(phrase);
                  setTourActive(false);
                  setViewMode('scroll');
                  window.setTimeout(() => {
                    window.scrollTo({
                      top: Math.max(
                        0,
                        document.documentElement.scrollHeight - window.innerHeight
                      ),
                      behavior: 'smooth',
                    });
                  }, 60);
                }}
              />
            </main>
            <div className="lower-deck">
              {playerNode(false)}
              <footer className="site-footer">
                <p>
                  “All of Me” — John Legend · Scrolling Heart of {TOTAL_LANGUAGES} World
                  Languages
                </p>
              </footer>
            </div>
          </>
        )}
      </div>

      <DedicationModal
        isOpen={modalOpen}
        value={dedication}
        onSave={handleSaveDedication}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}

export default App;
