import React, { useState, useMemo } from 'react';
import { X, Loader2, Music, Sparkles } from 'lucide-react';
import { MemoryShard } from '../types';

interface Props {
  onComplete: (shard: MemoryShard) => void;
  onCancel: () => void;
}

type Mood = MemoryShard['mood'];

const moodOptions: { value: Mood; label: string; hint: string }[] = [
  { value: 'dreamy', label: 'Dreamy', hint: 'soft, nostalgic, shimmering' },
  { value: 'calm', label: 'Calm', hint: 'warm, steady, gentle' },
  { value: 'sad', label: 'Sad', hint: 'rainy, reflective, tender' },
  { value: 'energetic', label: 'Energetic', hint: 'bright, punchy, moving' },
];

const moodColor: Record<Mood, string> = {
  dreamy: '#a78bfa',
  calm: '#60a5fa',
  sad: '#94a3b8',
  energetic: '#f59e0b',
};

export const DiaryCreator: React.FC<Props> = ({ onComplete, onCancel }) => {
  const [diaryText, setDiaryText] = useState('');
  const [mood, setMood] = useState<Mood>('dreamy');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canGenerate = useMemo(() => diaryText.trim().length >= 20 && !isGenerating, [diaryText, isGenerating]);

  const dispatchMood = (m: Mood) => {
    window.dispatchEvent(new CustomEvent('ambience:mood', { detail: m }));
  };

  const generateShard = async () => {
    if (!canGenerate) return;
    setIsGenerating(true);
    setError(null);

    try {
      // update ambience mood immediately while user waits
      dispatchMood(mood);

const res = await fetch("http://localhost:8000/api/shards", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ diaryText, mood }),
});


      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || 'Failed to generate shard');
      }

      const shard = (await res.json()) as MemoryShard;
      onComplete(shard);
    } catch (e: any) {
      console.error(e);
      setError(e?.message || 'Something went wrong');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] bg-black/98 backdrop-blur-3xl flex flex-col animate-in fade-in zoom-in-95 duration-500">
      {/* Header */}
      <div className="flex justify-between items-center px-12 h-24 border-b border-white/10 relative z-[1010]">
        <span className="text-[10px] uppercase tracking-[0.8em] font-bold">New Memory Shard</span>
        <button
          onClick={onCancel}
          className="text-white/40 hover:text-white transition-all p-4 bg-white/5 hover:bg-white/10 rounded-full flex items-center justify-center pointer-events-auto"
          aria-label="Close"
        >
          <X className="w-8 h-8" />
        </button>
      </div>

      <div className="flex-1 w-full max-w-4xl mx-auto px-8 py-12">
        <div className="space-y-10">
          <div className="space-y-3">
            <h2 className="text-3xl font-light tracking-wide">Write a memory</h2>
            <p className="text-white/50 leading-relaxed">
              Your entry will be transformed into a shard: a cover image + a generated audio clip that you can replay later.
            </p>
          </div>

          {/* Mood selector */}
          <div className="space-y-3">
            <div className="flex items-center gap-3 text-white/70">
              <Music className="w-4 h-4" />
              <span className="text-[11px] uppercase tracking-[0.6em]">Ambience mood</span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {moodOptions.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => { setMood(opt.value); dispatchMood(opt.value); }}
                  className={`p-4 rounded-2xl border transition-all text-left
                    ${mood === opt.value ? 'border-white/40 bg-white/10' : 'border-white/10 bg-white/5 hover:bg-white/10'}
                  `}
                >
                  <div className="flex items-center justify-between">
                    <div className="text-sm">{opt.label}</div>
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: moodColor[opt.value], opacity: 0.9 }} />
                  </div>
                  <div className="mt-2 text-xs text-white/40">{opt.hint}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Diary text */}
          <div className="space-y-3">
            <div className="flex items-center gap-3 text-white/70">
              <Sparkles className="w-4 h-4" />
              <span className="text-[11px] uppercase tracking-[0.6em]">Diary entry</span>
            </div>

            <textarea
              value={diaryText}
              onChange={(e) => setDiaryText(e.target.value)}
              placeholder="Write what happened, how it felt, the details you don't want to forget… (min 20 characters)"
              className="w-full h-56 p-5 rounded-2xl bg-white/5 border border-white/10 focus:border-white/30 focus:outline-none resize-none leading-relaxed"
            />

            <div className="flex items-center justify-between text-xs text-white/40">
              <span>{diaryText.trim().length} chars</span>
              <span>Tip: add sensory details (sounds, places, people) for better mood matching.</span>
            </div>
          </div>

          {error && (
            <div className="p-4 rounded-2xl border border-red-500/30 bg-red-500/10 text-red-200 text-sm">
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-4 pt-2">
            <button
              onClick={onCancel}
              className="px-6 py-3 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition-all text-white/70"
            >
              Cancel
            </button>

            <button
              onClick={generateShard}
              disabled={!canGenerate}
              className="px-6 py-3 rounded-full bg-white text-black font-medium hover:scale-[1.02] active:scale-[0.99] transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-3"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating…
                </>
              ) : (
                <>
                  <Music className="w-4 h-4" />
                  Create shard
                </>
              )}
            </button>
          </div>

          <div className="text-xs text-white/30 leading-relaxed pt-6">
            Runs locally. No cloud APIs.
          </div>
        </div>
      </div>
    </div>
  );
};
