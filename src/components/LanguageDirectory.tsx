import React, { useState } from 'react';
import { Volume2, Copy, Check, Heart } from 'lucide-react';
import type { LovePhrase } from '../data/loveLanguages';

interface LanguageDirectoryProps {
  phrases: LovePhrase[];
  speechSupported: boolean;
  onSpeakPhrase: (phrase: LovePhrase) => void;
  onHighlightInHeart: (phrase: LovePhrase) => void;
}

export const LanguageDirectory: React.FC<LanguageDirectoryProps> = ({
  phrases,
  speechSupported,
  onSpeakPhrase,
  onHighlightInHeart,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (phrase: LovePhrase) => {
    try {
      await navigator.clipboard.writeText(phrase.nativeScript);
      setCopiedId(phrase.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard blocked in non-secure context
    }
  };

  if (phrases.length === 0) {
    return (
      <div className="directory-empty glass-panel">
        <p>No languages matched your filter. Try clearing your search.</p>
      </div>
    );
  }

  return (
    <div className="directory-grid" role="list" aria-label={`All ${phrases.length} love phrases directory`}>
      {phrases.map((phrase) => (
        <article key={phrase.id} className="directory-card glass-panel" role="listitem">
          <div className="directory-card-top">
            <div>
              <h3 className="directory-lang">{phrase.language}</h3>
              <span className="directory-region">{phrase.region}</span>
            </div>
            <div className="directory-card-actions">
              {speechSupported && (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => onSpeakPhrase(phrase)}
                  title={`Hear ${phrase.language}`}
                  aria-label={`Pronounce in ${phrase.language}`}
                >
                  <Volume2 size={14} />
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                onClick={() => handleCopy(phrase)}
                title="Copy phrase"
                aria-label={`Copy ${phrase.language} phrase`}
              >
                {copiedId === phrase.id ? <Check size={14} /> : <Copy size={14} />}
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => onHighlightInHeart(phrase)}
                title="Find in scrolling heart"
                aria-label={`Show ${phrase.language} in heart`}
              >
                <Heart size={14} />
              </button>
            </div>
          </div>

          <p className="directory-script">{phrase.nativeScript}</p>
          <p className="directory-translit">Pronounced: {phrase.transliteration}</p>
          {phrase.note && <p className="directory-note">{phrase.note}</p>}
        </article>
      ))}
    </div>
  );
};
