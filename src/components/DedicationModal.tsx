import React, { useState } from 'react';
import { X, Heart, Link2, Check } from 'lucide-react';

export interface DedicationData {
  enabled: boolean;
  to: string;
  from: string;
  note: string;
}

interface DedicationModalProps {
  isOpen: boolean;
  value: DedicationData;
  onSave: (next: DedicationData) => void;
  onClose: () => void;
}

export const DedicationModal: React.FC<DedicationModalProps> = ({
  isOpen,
  value,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<DedicationData>(value);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const buildShareUrl = (data: DedicationData) => {
    const url = new URL(window.location.href);
    url.search = '';
    if (!data.enabled) {
      url.searchParams.set('banner', '0');
    } else {
      if (data.to.trim()) url.searchParams.set('to', data.to.trim());
      if (data.from.trim()) url.searchParams.set('from', data.from.trim());
      if (data.note.trim()) url.searchParams.set('note', data.note.trim());
    }
    return url.toString();
  };

  const handleCopyLink = async () => {
    onSave(draft);
    const shareUrl = buildShareUrl(draft);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      window.history.replaceState(null, '', shareUrl);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="dedication-title">
      <div className="modal-card glass-panel">
        <div className="modal-header">
          <div className="modal-title-wrap">
            <Heart size={18} className="modal-heart-icon" />
            <h2 id="dedication-title">Personalize Dedication</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="toggle-row">
            <span>Show dedication banner above the heart</span>
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
            />
          </label>

          <div className={`modal-fields ${!draft.enabled ? 'is-disabled' : ''}`}>
            <label className="field-group">
              <span>Dedicated To</span>
              <input
                type="text"
                placeholder="e.g. Elena, My Love, or Forever"
                maxLength={48}
                disabled={!draft.enabled}
                value={draft.to}
                onChange={(e) => setDraft({ ...draft, to: e.target.value })}
              />
            </label>

            <label className="field-group">
              <span>Personal Note (Optional)</span>
              <textarea
                rows={2}
                placeholder="e.g. Every song reminds me of you, in every language."
                maxLength={140}
                disabled={!draft.enabled}
                value={draft.note}
                onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              />
            </label>

            <label className="field-group">
              <span>Signed By</span>
              <input
                type="text"
                placeholder="e.g. Yours always"
                maxLength={48}
                disabled={!draft.enabled}
                value={draft.from}
                onChange={(e) => setDraft({ ...draft, from: e.target.value })}
              />
            </label>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="pill-action-btn"
              onClick={handleCopyLink}
            >
              {copied ? <Check size={14} /> : <Link2 size={14} />}
              <span>{copied ? 'Link Copied!' : 'Save & Copy Share Link'}</span>
            </button>
            <button type="submit" className="play-btn">
              <span>Apply Dedication</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
