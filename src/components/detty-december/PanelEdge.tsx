'use client';

import {useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react';
import {ChevronLeft, ChevronRight} from 'lucide-react';
import {cn} from '@/lib/utils';

export type Side = 'left' | 'right';

const LIMITS: Record<Side, {min: number; max: number; initial: number}> = {
  left: {min: 260, max: 560, initial: 340},
  right: {min: 320, max: 760, initial: 420},
};
/** The map never gets narrower than this while a panel is dragged wider. */
const MAP_MIN = 360;
const STORAGE_KEY = 'dd-panels';
const KEY_STEP = 24;

type Layout = {left: number; right: number; leftOpen: boolean; rightOpen: boolean};
const INITIAL: Layout = {left: LIMITS.left.initial, right: LIMITS.right.initial, leftOpen: true, rightOpen: true};

/** Widths and open state of the explorer's two side panels (desktop only),
    remembered in this browser. */
export function usePanelLayout() {
  const [layout, setLayout] = useState<Layout>(INITIAL);
  const loaded = useRef(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Layout> | null;
      if (saved) {
        const width = (side: Side, value: unknown) =>
          typeof value === 'number' && Number.isFinite(value)
            ? Math.min(LIMITS[side].max, Math.max(LIMITS[side].min, value))
            : LIMITS[side].initial;
        setLayout({
          left: width('left', saved.left),
          right: width('right', saved.right),
          leftOpen: saved.leftOpen !== false,
          rightOpen: saved.rightOpen !== false,
        });
      }
    } catch {
      // A broken or blocked store just means the default layout.
    }
    loaded.current = true;
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
    } catch {
      // Not remembered; nothing else depends on it.
    }
  }, [layout]);

  const resize = useCallback((side: Side, width: number) => {
    setLayout((cur) => {
      const other = side === 'left' ? (cur.rightOpen ? cur.right : 0) : cur.leftOpen ? cur.left : 0;
      const max = Math.max(LIMITS[side].min, Math.min(LIMITS[side].max, window.innerWidth - other - MAP_MIN));
      return {...cur, [side]: Math.round(Math.min(max, Math.max(LIMITS[side].min, width)))};
    });
  }, []);
  const setOpen = useCallback((side: Side, open: boolean) => {
    setLayout((cur) => ({...cur, [side === 'left' ? 'leftOpen' : 'rightOpen']: open}));
  }, []);
  const reset = useCallback((side: Side) => {
    setLayout((cur) => ({...cur, [side]: LIMITS[side].initial}));
  }, []);

  const columns = `${layout.leftOpen ? layout.left : 0}px minmax(0, 1fr) ${layout.rightOpen ? layout.right : 0}px`;
  return {layout, columns, resize, setOpen, reset};
}

/** The edge of a side panel, drawn on the map's side: drag it to resize the
    panel, double-click it to reset, or use the tab to hide and show the panel. */
export function PanelEdge({
  side,
  open,
  width,
  onResize,
  onReset,
  onToggle,
  resizeLabel,
  hideLabel,
  showLabel,
}: {
  side: Side;
  open: boolean;
  width: number;
  onResize: (width: number) => void;
  onReset: () => void;
  onToggle: () => void;
  resizeLabel: string;
  hideLabel: string;
  showLabel: string;
}) {
  const drag = useRef<{x: number; width: number} | null>(null);
  const [dragging, setDragging] = useState(false);
  // Dragging right widens the left panel and narrows the right one.
  const sign = side === 'left' ? 1 : -1;

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {x: event.clientX, width};
    setDragging(true);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current) onResize(drag.current.width + sign * (event.clientX - drag.current.x));
  };
  const endDrag = () => {
    drag.current = null;
    setDragging(false);
  };
  useEffect(() => {
    if (!dragging) return;
    const body = document.body.style;
    const before = [body.cursor, body.userSelect];
    body.cursor = 'col-resize';
    body.userSelect = 'none';
    return () => {
      [body.cursor, body.userSelect] = before;
    };
  }, [dragging]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      onResize(width + sign * (event.key === 'ArrowRight' ? KEY_STEP : -KEY_STEP));
    } else if (event.key === 'Home') {
      event.preventDefault();
      onReset();
    }
  };

  const Chevron = (side === 'left') === open ? ChevronLeft : ChevronRight;
  return (
    <div className={cn('absolute inset-y-0 z-[700] hidden lg:block', side === 'left' ? 'left-0' : 'right-0')}>
      {open ? (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={resizeLabel}
          aria-valuenow={width}
          aria-valuemin={LIMITS[side].min}
          aria-valuemax={LIMITS[side].max}
          tabIndex={0}
          title={resizeLabel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onDoubleClick={onReset}
          onKeyDown={onKeyDown}
          className={cn(
            'group absolute inset-y-0 w-2.5 cursor-col-resize touch-none outline-none',
            side === 'left' ? 'left-0' : 'right-0',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'absolute inset-y-0 w-[3px] transition-colors group-hover:bg-cyan group-focus-visible:bg-cyan',
              side === 'left' ? 'left-0' : 'right-0',
              dragging ? 'bg-cyan' : 'bg-transparent',
            )}
          />
        </div>
      ) : null}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={open ? hideLabel : showLabel}
        title={open ? hideLabel : showLabel}
        className={cn(
          'absolute top-1/2 flex h-14 w-6 -translate-y-1/2 items-center justify-center bg-white text-navy shadow-md ring-1 ring-navy/15 hover:bg-navy/5',
          side === 'left' ? 'left-0 rounded-r-lg' : 'right-0 rounded-l-lg',
        )}
      >
        <Chevron size={16} aria-hidden />
      </button>
    </div>
  );
}
