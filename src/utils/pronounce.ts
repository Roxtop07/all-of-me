import type { LovePhrase } from '../data/loveLanguages';

export interface PronounceResult {
  supported: boolean;
  mode: 'native' | 'phonetic' | 'unavailable';
  detail: string;
}

let cachedVoices: SpeechSynthesisVoice[] = [];

export function initVoices(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const load = () => {
    cachedVoices = window.speechSynthesis.getVoices();
  };
  load();
  window.speechSynthesis.addEventListener?.('voiceschanged', load);
}

function pickBestVoice(langTag?: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = cachedVoices.length > 0 ? cachedVoices : window.speechSynthesis.getVoices();
  if (!voices.length || !langTag) return null;

  const target = langTag.toLowerCase();
  const base = target.split('-')[0];

  const exact = voices.find((v) => v.lang.toLowerCase() === target);
  if (exact) return exact;

  const prefix = voices.find((v) => v.lang.toLowerCase().split('-')[0] === base);
  if (prefix) return prefix;

  return null;
}

function normalizePhoneticForSpeech(phrase: LovePhrase): string {
  const raw = phrase.spokenPhonetic || phrase.transliteration || phrase.nativeScript;
  // Take primary variant before '/' and turn hyphenated syllables into gentle readable cadence
  const primary = raw.split('/')[0].trim();
  return primary.replace(/-/g, ' ');
}

export function pronouncePhrase(phrase: LovePhrase): PronounceResult {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return {
      supported: false,
      mode: 'unavailable',
      detail: 'Speech synthesis unavailable in this browser',
    };
  }

  try {
    window.speechSynthesis.cancel();
    const nativeVoice = pickBestVoice(phrase.speechLang);

    if (nativeVoice) {
      const utter = new SpeechSynthesisUtterance(phrase.nativeScript);
      utter.voice = nativeVoice;
      utter.lang = nativeVoice.lang;
      utter.rate = 0.86;
      utter.pitch = 1.02;
      window.speechSynthesis.speak(utter);
      return {
        supported: true,
        mode: 'native',
        detail: `Native voice (${nativeVoice.name})`,
      };
    }

    // Fallback: speak the phonetic pronunciation guide clearly instead of failing silently
    const fallbackText = normalizePhoneticForSpeech(phrase);
    const utter = new SpeechSynthesisUtterance(fallbackText);
    const voices = cachedVoices.length > 0 ? cachedVoices : window.speechSynthesis.getVoices();
    const enVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('en') && v.localService) ??
      voices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
      null;
    if (enVoice) {
      utter.voice = enVoice;
      utter.lang = enVoice.lang;
    } else {
      utter.lang = 'en-US';
    }
    utter.rate = 0.82;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);

    return {
      supported: true,
      mode: 'phonetic',
      detail: 'Phonetic pronunciation voice',
    };
  } catch {
    return {
      supported: false,
      mode: 'unavailable',
      detail: 'Could not start speech output',
    };
  }
}
