'use client';

import {useEffect, useState} from 'react';
import {X} from 'lucide-react';
import {cn} from '@/lib/utils';

/**
 * Emoji and symbols for blog posts, picked for what Cityzens write about:
 * walks, air, heat, streets and data. Each one is plain text, so it is saved
 * and shown like any other character; no images, no extra package.
 */
const GROUPS: Array<{key: string; label: string; items: string[]}> = [
  {key: 'faces', label: '😊 Faces', items: ['😀', '😊', '😂', '🙂', '😉', '😍', '🥰', '🤔', '😮', '😢', '😡', '😷', '🤒', '🥵', '🥶', '😴', '😎', '🤯', '😅', '🙃']},
  {key: 'people', label: '👏 People', items: ['👍', '👎', '👏', '🙌', '🙏', '💪', '✊', '👋', '🤝', '✌️', '👀', '🚶', '🏃', '🚴', '👟', '🧒', '👥', '🧑‍🤝‍🧑', '🗣️', '❤️']},
  {key: 'nature', label: '🌍 Climate', items: ['🌍', '🌎', '🌏', '🌳', '🌱', '🌿', '🍃', '☀️', '🌤️', '🌧️', '⛈️', '🌊', '💧', '🔥', '💨', '🌫️', '🌡️', '♻️', '🌈', '❄️']},
  {key: 'city', label: '🏙️ City', items: ['🏙️', '🏘️', '🏭', '🏗️', '🚗', '🚌', '🚕', '🛵', '🚦', '🛣️', '🚧', '🗑️', '🚮', '🏫', '🏥', '🏪', '🚰', '⚡', '📍', '🗺️']},
  {key: 'data', label: '📊 Data', items: ['📊', '📈', '📉', '🔬', '🧪', '📏', '⏱️', '📷', '📱', '💡', '📝', '📣', '📢', '🏆', '🎉', '✅', '❌', '⚠️', '❗', '❓']},
  {key: 'science', label: 'µ Science', items: ['°', '°C', 'µ', 'µg/m³', '²', '³', '≈', '≠', '≤', '≥', '±', '×', '÷', '%', '‰', '½', '¼', '¾', '∑', 'Δ']},
  {key: 'text', label: '“ Text', items: ['→', '←', '↑', '↓', '•', '·', '…', '—', '–', '“', '”', '‘', '’', '«', '»', '©', '®', '™', '§', '✓', '★', '♥']},
  {key: 'money', label: '₦ Money', items: ['₦', '₵', '€', '£', '$', '¥', '₹', '₩', 'KSh', 'R', 'CFA', 'Br']},
];

export function SymbolPicker({id, onPick, onClose}: {id: string; onPick: (text: string) => void; onClose: () => void}) {
  const [group, setGroup] = useState(GROUPS[0].key);
  const current = GROUPS.find((g) => g.key === group) ?? GROUPS[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div id={id} role="dialog" aria-label="Emoji and symbols" className="border-b border-navy/10 bg-white px-3 pb-3 pt-2">
      <div className="flex items-center gap-2">
        <div role="tablist" aria-label="Groups" className="no-scrollbar flex flex-1 gap-1 overflow-x-auto">
          {GROUPS.map((g) => (
            <button
              key={g.key}
              type="button"
              role="tab"
              aria-selected={g.key === group}
              onClick={() => setGroup(g.key)}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                g.key === group ? 'bg-navy text-white' : 'bg-[#F5F7FA] text-navy hover:bg-[#EEF2F7]',
              )}
            >
              {g.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} aria-label="Close emoji and symbols" className="shrink-0 rounded-full p-1.5 text-navy/60 hover:bg-navy/5">
          <X size={16} aria-hidden />
        </button>
      </div>
      <div role="tabpanel" aria-label={current.label} className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1">
        {current.items.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => onPick(item)}
            title={`Insert ${item}`}
            aria-label={`Insert ${item}`}
            className="flex h-10 items-center justify-center rounded-lg text-xl text-navy hover:bg-cyan-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
          >
            <span className={item.length > 2 && !/\p{Extended_Pictographic}/u.test(item) ? 'text-sm font-semibold' : undefined}>{item}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11.5px] leading-snug text-navy/50">
        Click to add at the cursor. Need something else, or one in the title or tags? Press <kbd className="font-sans font-semibold">Windows + .</kbd> on Windows or{' '}
        <kbd className="font-sans font-semibold">Control + Command + Space</kbd> on a Mac; phones have emoji on the keyboard.
      </p>
    </div>
  );
}
