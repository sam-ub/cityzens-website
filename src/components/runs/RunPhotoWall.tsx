'use client';

import {useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {cn} from '@/lib/utils';
import {MosaicTile, PhotoMosaic, mosaicSlots} from '@/components/ui/PhotoMosaic';
import type {MosaicPhoto} from '@/components/ui/PhotoMosaic';
import type {RunPhoto} from '@/lib/run-experience';

/* The lived-experience photos on a run's page. Five or more become the
   mosaic (photos swap in one tile at a time when there are more than fit);
   fewer sit as a plain row. Leader-uploaded photos arrive first in `photos`
   once they exist, so they take the lead tile. */

const MOSAIC_MIN = 5;
const GRID_STEP = 24;

type Labels = {seeAll: string; showMore: string; hide: string; photoAlt: string};

function toMosaic(photo: RunPhoto, alt: string): MosaicPhoto {
  const meta = [...photo.tags.slice(0, 2).map((tag) => tag.label), photo.time].filter(Boolean).join(' · ');
  return {
    id: photo.id,
    src: photo.src,
    alt,
    title: photo.note || undefined,
    meta: meta || undefined,
    // Observation photos live on Spotteron's media host, which next/image is not set up for.
    optimize: false,
  };
}

export function RunPhotoWall({photos, labels}: {photos: RunPhoto[]; labels: Labels}) {
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(GRID_STEP);

  if (!photos.length) return null;
  const items = photos.map((photo) => toMosaic(photo, labels.photoAlt));
  const mosaic = items.length >= MOSAIC_MIN;
  const hasMore = mosaic && items.length > mosaicSlots(items.length);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-8 px-4 md:px-8 lg:px-12">
      {mosaic ? (
        <div className="w-full">
          <PhotoMosaic photos={items} />
        </div>
      ) : (
        <div
          className={cn(
            'grid w-full gap-4',
            items.length === 1 ? 'max-w-2xl' : 'sm:grid-cols-2',
            items.length === 3 && 'lg:grid-cols-3',
            items.length === 4 && 'lg:grid-cols-4',
          )}
        >
          {items.map((photo) => (
            <MosaicTile
              key={photo.id}
              photo={photo}
              lead={items.length === 1}
              sizes="(min-width: 1024px) 400px, 100vw"
              className="aspect-[4/3]"
            />
          ))}
        </div>
      )}

      {hasMore ? (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="inline-flex min-h-[54px] items-center gap-2 rounded-full bg-[#140A04] px-7 text-base font-extrabold text-white transition-colors hover:bg-navy"
          >
            {open ? labels.hide : labels.seeAll}
            {open ? null : <ArrowRight size={16} aria-hidden />}
          </button>

          {open ? (
            <>
              <div className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {items.slice(0, visible).map((photo) => (
                  <MosaicTile key={photo.id} photo={photo} sizes="(min-width: 1024px) 300px, 100vw" className="aspect-[4/3]" />
                ))}
              </div>
              {visible < items.length ? (
                <button
                  type="button"
                  onClick={() => setVisible((value) => value + GRID_STEP)}
                  className="inline-flex min-h-12 items-center rounded-full border-2 border-[#140A04] px-6 text-base font-extrabold text-[#140A04] transition-colors hover:bg-[#140A04] hover:text-white"
                >
                  {labels.showMore}
                </button>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
