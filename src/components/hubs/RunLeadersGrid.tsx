'use client';

import {useState} from 'react';
import type {HubPagePerson} from '@/lib/hub-page';
import {PersonPhoto} from './HubImage';

/** Run leaders, 4 per row. The first 8 show; the rest open on request. */
export function RunLeadersGrid({
  people,
  labels,
  initial = 8,
}: {
  people: HubPagePerson[];
  labels: {showAll: string; showFewer: string};
  initial?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? people : people.slice(0, initial);
  return (
    <div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((person) => (
          <li
            key={person.id ?? person.name}
            className="flex items-center gap-3 rounded-2xl border border-navy/10 bg-white p-4"
          >
            <PersonPhoto src={person.photo_url} initials={person.initials} className="h-14 w-14 text-base" />
            <div className="min-w-0">
              <p className="truncate font-semibold text-navy">{person.name}</p>
              <p className="text-xs font-medium uppercase tracking-eyebrow text-cyan-700">{person.role}</p>
              {person.bio ? <p className="mt-1 line-clamp-2 text-xs text-navy/60">{person.bio}</p> : null}
            </div>
          </li>
        ))}
      </ul>
      {people.length > initial ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="mt-6 rounded-full border border-navy/20 px-5 py-2.5 text-sm font-semibold text-navy transition-colors hover:bg-navy/5"
        >
          {expanded ? labels.showFewer : labels.showAll}
        </button>
      ) : null}
    </div>
  );
}
