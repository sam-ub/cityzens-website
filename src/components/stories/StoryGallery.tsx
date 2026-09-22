'use client';

import {useState} from 'react';
import type {StoryPhoto} from '@/lib/api';

export function StoryGallery({photos}: {photos: StoryPhoto[]}) {
  const [selected, setSelected] = useState(0);
  const active = photos[selected];
  if (!active) return null;
  return <div>
    <figure className="overflow-hidden rounded-3xl bg-navy/5">
      {/* Backend media URLs redirect to short-lived S3 downloads. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={active.url} alt={active.alt_text} className="max-h-[70vh] min-h-72 w-full object-contain"/>
      {active.caption && <figcaption className="bg-white px-5 py-4 text-sm text-navy/70">{active.caption}</figcaption>}
    </figure>
    {photos.length > 1 && <div role="group" aria-label="Story photos" className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-6 md:grid-cols-8">{photos.map((photo, index) => <button key={photo.id} type="button" onClick={() => setSelected(index)} aria-label={`Show photo ${index + 1}: ${photo.alt_text}`} aria-pressed={index === selected} className={`aspect-square overflow-hidden rounded-xl border-2 ${index === selected ? 'border-orange' : 'border-transparent'}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.url} alt="" className="h-full w-full object-cover"/>
    </button>)}</div>}
    <p className="mt-3 text-right text-xs text-navy/45">{selected + 1} / {photos.length}</p>
  </div>;
}
