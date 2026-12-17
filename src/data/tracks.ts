export interface SongTrack {
  id: string;
  title: string;
  artist: string;
  era: string;
  sourceLabel: string;
  kind: 'youtube' | 'synth' | 'custom';
  youtubeId?: string;
  audioUrl?: string;
  defaultStartSec?: number;
  notes: string;
}

export const DEFAULT_SONG_START_SEC = 190; // 3:10

export const SONG_TRACKS: SongTrack[] = [
  {
    id: 'john-legend-all-of-me',
    title: 'All of Me',
    artist: 'John Legend',
    era: 'Official Ballad · Starts at 3:10',
    sourceLabel: 'YouTube Official',
    kind: 'youtube',
    youtubeId: '450p7goxZqg',
    defaultStartSec: DEFAULT_SONG_START_SEC,
    notes:
      'John Legend’s iconic piano ballad cued directly to the emotional 3:10 bridge and climax.',
  },
  {
    id: 'piano-ballad-synth',
    title: 'All of Me (Piano Ballad)',
    artist: '2am Velvet Grand Piano',
    era: 'Built-in Live Acoustic Piano',
    sourceLabel: 'Built-in Piano',
    kind: 'synth',
    defaultStartSec: DEFAULT_SONG_START_SEC,
    notes:
      'Always-available warm felt piano arpeggio in F minor / Ab major (Fm7 · Db · Ab · Eb).',
  },
];

export const EXTERNAL_STREAM_LINKS = [
  {
    label: 'John Legend — Spotify',
    url: 'https://open.spotify.com/search/John%20Legend%20All%20of%20Me',
  },
  {
    label: 'John Legend — YouTube',
    url: 'https://www.youtube.com/watch?v=450p7goxZqg&t=190s',
  },
];

export interface ProgressionStep {
  chord: string;
  section: string;
}

export const BALLAD_CHANGES: ProgressionStep[] = [
  { chord: 'Fm7', section: 'Verse' },
  { chord: 'Dbmaj7', section: 'Verse' },
  { chord: 'Ab', section: 'Verse' },
  { chord: 'Eb', section: 'Verse' },
  { chord: 'Bbm7', section: 'Bridge' },
  { chord: 'Cm7', section: 'Bridge' },
  { chord: 'Dbmaj7', section: 'Climax' },
  { chord: 'Eb6', section: 'Climax' },
];
