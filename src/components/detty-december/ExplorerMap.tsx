'use client';

import {useEffect, useRef, useState} from 'react';
import type {
  GeoJSON as LeafletGeoJSON,
  ImageOverlay,
  LatLng,
  LayerGroup,
  LeafletMouseEvent,
  Map as LeafletMap,
  Polyline,
  Rectangle,
  Tooltip,
} from 'leaflet';
import {useTranslations} from 'next-intl';
import {addBasemap} from '@/lib/maps/basemap';
import {pm25Band} from '@/lib/aqi';
import {observationIconSvg} from '@/lib/observation-icons';
import {featureLabel, type ObservationMatch} from '@/lib/scoping';
import {
  fetchPoint,
  imageUrl,
  rampColor,
  rangeFor,
  type AreaOut,
  type ColourScale,
  type GeoJsonGeometry,
  type Layer,
  type LayerImages,
  type LgaCollection,
  type Overview,
  type PointValues,
} from '@/lib/detty-december';

export type DrawMode = 'rectangle' | 'polygon' | 'point' | null;

type Props = {
  images: LayerImages;
  layer: Layer;
  scale: ColourScale;
  yearIndex: number;
  opacity: number;
  lgas: LgaCollection | null;
  showLgas: boolean;
  sites: Overview['sites'];
  showSites: boolean;
  observations: ObservationMatch[];
  area: AreaOut | null;
  drawMode: DrawMode;
  onDrawn: (geometry: GeoJsonGeometry) => void;
  onPoint: (lat: number, lon: number) => void;
  onDrawEnd: () => void;
  onPickLga: (id: string) => void;
  onPickSite: (id: string) => void;
};

const OBSERVATION_PX = 18;
/** Wait this long after the pointer stops before asking for the values under it. */
const READOUT_DELAY_MS = 60;

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c] ?? c);
}

/* The explorer's Leaflet map. The colour images for every year of a layer
   (on one colour scale) are added the first time that set is shown, then
   cross-faded by opacity, so playing the years never reloads anything. Panes keep the order fixed: heat, LGA outlines, the
   chosen area, then observations and monitors on top. */
export function ExplorerMap(props: Props) {
  const t = useTranslations('DettyDecember');
  const el = useRef<HTMLDivElement>(null);
  const L = useRef<typeof import('leaflet') | null>(null);
  const map = useRef<LeafletMap | null>(null);
  const overlays = useRef<Record<string, ImageOverlay[]>>({});
  const lgaLayer = useRef<LeafletGeoJSON | null>(null);
  const siteLayer = useRef<LayerGroup | null>(null);
  const observationLayer = useRef<LayerGroup | null>(null);
  const areaLayer = useRef<LeafletGeoJSON | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const [ready, setReady] = useState(false);
  const [polygonPoints, setPolygonPoints] = useState(0);
  const finishRef = useRef<(() => void) | null>(null);
  /** The LGA under the pointer (from the outlines, so its name shows at once). */
  const hoveredLga = useRef<string | null>(null);
  /** Redraws the hover readout, e.g. when the year changes under a still pointer. */
  const redrawReadout = useRef<(() => void) | null>(null);

  // ---------------------------------------------------------------- set-up
  useEffect(() => {
    let cancelled = false;
    const node = el.current;
    if (!node) return;
    void (async () => {
      const leaflet = (await import('leaflet')).default;
      if (cancelled || !el.current) return;
      L.current = leaflet;
      const m = leaflet.map(node, {zoomControl: false, scrollWheelZoom: true, minZoom: 8, maxZoom: 16});
      leaflet.control.zoom({position: 'topright'}).addTo(m);
      addBasemap(leaflet, m);
      // Open on the whole of Lagos State, whatever the screen size.
      m.fitBounds(latest.current.images.lst.bounds, {padding: [8, 8]});
      for (const [name, z] of [['ddHeat', 350], ['ddLgas', 410], ['ddArea', 420], ['ddDraw', 640]] as const) {
        m.createPane(name).style.zIndex = String(z);
      }
      m.getPane('ddHeat')!.style.pointerEvents = 'none';
      siteLayer.current = leaflet.layerGroup().addTo(m);
      observationLayer.current = leaflet.layerGroup().addTo(m);
      // Past this zoom a 30 m cell is several pixels wide: draw it as a crisp
      // square instead of blurring it, so the full detail is visible.
      const crisp = () => m.getContainer().classList.toggle('dd-crisp', m.getZoom() >= 14);
      m.on('zoomend', crisp);
      map.current = m;
      requestAnimationFrame(() => map.current === m && m.invalidateSize());
      setReady(true);
    })();
    const observer = new ResizeObserver(() => map.current?.invalidateSize());
    observer.observe(node);
    return () => {
      cancelled = true;
      observer.disconnect();
      map.current?.remove();
      map.current = null;
      overlays.current = {};
    };
  }, []);

  // ---------------------------------------------------------------- heat images
  useEffect(() => {
    const leaflet = L.current;
    const m = map.current;
    if (!ready || !leaflet || !m) return;
    const key = `${props.layer}-${props.scale}`;
    if (!overlays.current[key]) {
      const {layer, scale} = props;
      overlays.current[key] = props.images.years.map((year) =>
        leaflet
          .imageOverlay(imageUrl(layer, year, scale), props.images[layer].bounds, {
            pane: 'ddHeat',
            opacity: 0,
            className: 'dd-heat',
            interactive: false,
          })
          .addTo(m),
      );
    }
    for (const [setKey, set] of Object.entries(overlays.current)) {
      set.forEach((overlay, index) =>
        overlay.setOpacity(setKey === key && index === props.yearIndex ? props.opacity : 0),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, props.images, props.layer, props.scale, props.yearIndex, props.opacity]);

  // ---------------------------------------------------------------- LGAs
  useEffect(() => {
    const leaflet = L.current;
    const m = map.current;
    if (!ready || !leaflet || !m || !props.lgas) return;
    const base = {color: '#011343', weight: 1, opacity: 0.55, fillColor: '#011343', fillOpacity: 0.01};
    const layer = leaflet.geoJSON(props.lgas as unknown as GeoJSON.GeoJsonObject, {
      pane: 'ddLgas',
      style: () => base,
      onEachFeature: (feature, path) => {
        const {id, name} = feature.properties as {id: string; name: string};
        path.on('mouseover', () => {
          hoveredLga.current = name;
          if (!latest.current.drawMode) (path as unknown as Polyline).setStyle({weight: 2.5, fillOpacity: 0.08});
        });
        path.on('mouseout', () => {
          if (hoveredLga.current === name) hoveredLga.current = null;
          (path as unknown as Polyline).setStyle(base);
        });
        path.on('click', () => {
          if (!latest.current.drawMode) latest.current.onPickLga(id);
        });
      },
    });
    lgaLayer.current = layer;
    return () => {
      layer.remove();
      lgaLayer.current = null;
    };
  }, [ready, props.lgas]);

  useEffect(() => {
    const m = map.current;
    const layer = lgaLayer.current;
    if (!m || !layer) return;
    if (props.showLgas) layer.addTo(m);
    else layer.remove();
  }, [ready, props.lgas, props.showLgas]);

  // ---------------------------------------------------------------- hover readout
  // Under the pointer: the LGA, and the land surface and air temperature of
  // the cell there in the year on show. With a mouse it follows the pointer;
  // on a touch screen a tap shows it.
  useEffect(() => {
    const leaflet = L.current;
    const m = map.current;
    if (!ready || !leaflet || !m) return;
    const hover = window.matchMedia('(hover: hover)').matches;
    const tip: Tooltip = leaflet.tooltip({direction: 'top', offset: [0, -12], className: 'dd-tooltip dd-readout', opacity: 1});
    const cache = new Map<string, PointValues | null>();
    let at: LatLng | null = null;
    let key = '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | null = null;

    const hide = () => {
      at = null;
      key = '';
      clearTimeout(timer);
      request?.abort();
      tip.remove();
    };
    const draw = () => {
      if (!at) return;
      const {images, yearIndex, scale, layer} = latest.current;
      const values = cache.get(key);
      const lga = hoveredLga.current ?? values?.lga_name ?? null;
      const row = (which: Layer) => {
        const value = values ? values[which][yearIndex] : undefined;
        const swatch =
          value != null
            ? `<span class="dd-swatch" style="background:${rampColor(value, rangeFor(images, which, yearIndex, scale), images.stops)}"></span>`
            : '<span class="dd-swatch"></span>';
        const text = value === undefined ? '…' : value === null ? '–' : `${value.toFixed(1)} °C`;
        return `<div class="dd-row${which === layer ? ' dd-on' : ''}">${swatch}<span>${escapeHtml(t(`layers.${which}.short`))}</span><b>${text}</b></div>`;
      };
      const empty = values !== undefined && (values === null || (values.lst[yearIndex] == null && values.air[yearIndex] == null));
      if (empty && !lga) {
        tip.remove();
        return;
      }
      const head = `<div class="dd-head"><strong>${escapeHtml(lga ?? '')}</strong><span>${images.years[yearIndex]}</span></div>`;
      tip.setContent(empty ? `${head}<div class="dd-row">${escapeHtml(t('map.noData'))}</div>` : `${head}${row('lst')}${row('air')}`);
      tip.setLatLng(at);
      if (!m.hasLayer(tip)) tip.addTo(m);
    };
    const load = (point: LatLng, cellKey: string) => {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      fetchPoint(point.lat, point.lng, controller.signal)
        .then((values) => cache.set(cellKey, values))
        .catch(() => {
          if (!controller.signal.aborted) cache.set(cellKey, null);
        })
        .finally(() => {
          if (request === controller) request = null;
          if (cellKey === key) draw();
        });
    };
    const show = (point: LatLng) => {
      at = point;
      // About 11 m: finer than a 30 m LST cell, so nothing is missed.
      key = `${point.lat.toFixed(4)},${point.lng.toFixed(4)}`;
      if (cache.size > 2000) cache.clear();
      draw();
      clearTimeout(timer);
      if (cache.has(key)) return;
      const cellKey = key;
      timer = setTimeout(() => load(point, cellKey), READOUT_DELAY_MS);
    };
    const onMove = (event: LeafletMouseEvent) => {
      const target = event.originalEvent.target as Element | null;
      // Not over a monitor or observation (they have their own labels), and
      // not while the map is being dragged or a rectangle drawn.
      if (event.originalEvent.buttons || target?.closest?.('.dd-site, .dd-observation, .leaflet-control')) hide();
      else show(event.latlng);
    };
    const onTap = (event: LeafletMouseEvent) => show(event.latlng);
    const container = m.getContainer();
    if (hover) {
      m.on('mousemove', onMove);
      container.addEventListener('mouseleave', hide);
    } else {
      m.on('click', onTap);
    }
    m.on('dragstart zoomstart', hide);
    redrawReadout.current = draw;
    return () => {
      hide();
      m.off('mousemove', onMove);
      m.off('click', onTap);
      m.off('dragstart zoomstart', hide);
      container.removeEventListener('mouseleave', hide);
      redrawReadout.current = null;
    };
  }, [ready, t]);

  useEffect(() => {
    redrawReadout.current?.();
  }, [props.yearIndex, props.layer, props.scale]);

  // ---------------------------------------------------------------- monitors
  useEffect(() => {
    const leaflet = L.current;
    const group = siteLayer.current;
    if (!ready || !leaflet || !group) return;
    group.clearLayers();
    if (!props.showSites) return;
    for (const site of props.sites) {
      if (site.lat == null || site.lon == null || site.pm25_mean == null) continue;
      const band = pm25Band(site.pm25_mean);
      const marker = leaflet.circleMarker([site.lat, site.lon], {
        radius: 7,
        className: 'dd-site',
        color: site.unusual ? '#011343' : '#ffffff',
        weight: site.unusual ? 2.5 : 2,
        dashArray: site.unusual ? '3 2' : undefined,
        fillColor: band.color,
        fillOpacity: 1,
      });
      const unusual = site.unusual ? `<br><em>${escapeHtml(t('legend.unusual'))}</em>` : '';
      marker.bindTooltip(
        `<strong>${escapeHtml(site.name)}</strong><br>PM2.5 ${site.pm25_mean.toFixed(1)} µg/m³${unusual}`,
        {direction: 'top', className: 'dd-tooltip'},
      );
      marker.on('click', () => {
        if (!latest.current.drawMode) latest.current.onPickSite(site.id);
      });
      marker.addTo(group);
    }
  }, [ready, props.sites, props.showSites, t]);

  // ---------------------------------------------------------------- observations
  useEffect(() => {
    const leaflet = L.current;
    const group = observationLayer.current;
    if (!ready || !leaflet || !group) return;
    group.clearLayers();
    for (const match of props.observations) {
      const kind = match.negative.length ? 'negative' : 'positive';
      const tags = kind === 'negative' ? match.negative : match.positive;
      const o = match.observation;
      const icon = leaflet.divIcon({
        html: `<div style="line-height:0;filter:drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff)">${observationIconSvg(kind, tags, OBSERVATION_PX)}</div>`,
        className: 'dd-observation',
        iconSize: [OBSERVATION_PX, OBSERVATION_PX],
        iconAnchor: [OBSERVATION_PX / 2, OBSERVATION_PX / 2],
      });
      const labels = [...match.negative, ...match.positive].map(featureLabel).join(', ');
      const when = o.spotted_at ? new Date(o.spotted_at).toLocaleDateString() : '';
      const photo = o.image_url ? `<img src="${escapeHtml(o.image_url)}" alt="" style="width:200px;max-width:100%;border-radius:8px;margin-top:6px">` : '';
      const description = o.description ? `<div style="margin-top:4px">${escapeHtml(o.description)}</div>` : '';
      leaflet
        .marker([o.lat, o.lon], {icon, keyboard: false})
        .bindPopup(`<strong>${escapeHtml(labels)}</strong><div style="color:#5F7EA6">${escapeHtml(when)}</div>${description}${photo}`, {
          maxWidth: 240,
        })
        .addTo(group);
    }
  }, [ready, props.observations]);

  // ---------------------------------------------------------------- chosen area
  useEffect(() => {
    const leaflet = L.current;
    const m = map.current;
    if (!ready || !leaflet || !m) return;
    areaLayer.current?.remove();
    areaLayer.current = null;
    if (!props.area) return;
    const layer = leaflet
      .geoJSON(props.area.geometry as unknown as GeoJSON.GeoJsonObject, {
        pane: 'ddArea',
        interactive: false,
        style: {color: '#011343', weight: 2.5, dashArray: '6 5', fillColor: '#011343', fillOpacity: 0.07},
      })
      .addTo(m);
    areaLayer.current = layer;
    const [[s, w], [n, e]] = props.area.bounds;
    m.flyToBounds(
      [
        [s, w],
        [n, e],
      ],
      {padding: [40, 40], maxZoom: 14, duration: 0.8},
    );
  }, [ready, props.area]);

  // ---------------------------------------------------------------- drawing
  useEffect(() => {
    const leaflet = L.current;
    const m = map.current;
    if (!ready || !leaflet || !m || !props.drawMode) return;
    const mode = props.drawMode;
    const container = m.getContainer();
    container.style.cursor = 'crosshair';
    m.doubleClickZoom.disable();
    const finish = (ring: Array<[number, number]>) => {
      latest.current.onDrawn({type: 'Polygon', coordinates: [[...ring, ring[0]]]});
    };

    let rect: Rectangle | null = null;
    let start: LatLng | null = null;
    const points: LatLng[] = [];
    let line: Polyline | null = null;
    const vertices = leaflet.layerGroup().addTo(m);

    const onDown = (event: LeafletMouseEvent) => {
      if (mode !== 'rectangle') return;
      m.dragging.disable();
      start = event.latlng;
      rect = leaflet
        .rectangle(leaflet.latLngBounds(start, start), {pane: 'ddDraw', color: '#F3722E', weight: 2, fillOpacity: 0.1})
        .addTo(m);
    };
    const onMove = (event: LeafletMouseEvent) => {
      if (mode === 'rectangle' && start && rect) rect.setBounds(leaflet.latLngBounds(start, event.latlng));
      if (mode === 'polygon' && line && points.length) line.setLatLngs([...points, event.latlng]);
    };
    const onUp = (event: LeafletMouseEvent) => {
      if (mode !== 'rectangle' || !start) return;
      m.dragging.enable();
      const bounds = leaflet.latLngBounds(start, event.latlng);
      const a = m.latLngToContainerPoint(bounds.getSouthWest());
      const b = m.latLngToContainerPoint(bounds.getNorthEast());
      rect?.remove();
      rect = null;
      start = null;
      if (Math.abs(a.x - b.x) < 6 || Math.abs(a.y - b.y) < 6) return;
      const sw = bounds.getSouthWest();
      const ne = bounds.getNorthEast();
      finish([
        [sw.lng, sw.lat],
        [ne.lng, sw.lat],
        [ne.lng, ne.lat],
        [sw.lng, ne.lat],
      ]);
    };
    const closePolygon = () => {
      if (points.length >= 3) finish(points.map((p) => [p.lng, p.lat]));
    };
    const onClick = (event: LeafletMouseEvent) => {
      if (mode === 'point') {
        latest.current.onPoint(event.latlng.lat, event.latlng.lng);
        return;
      }
      if (mode !== 'polygon') return;
      if (points.length >= 3) {
        const first = m.latLngToContainerPoint(points[0]);
        if (first.distanceTo(m.latLngToContainerPoint(event.latlng)) < 14) {
          closePolygon();
          return;
        }
      }
      points.push(event.latlng);
      setPolygonPoints(points.length);
      leaflet
        .circleMarker(event.latlng, {pane: 'ddDraw', radius: points.length === 1 ? 7 : 5, color: '#F3722E', fillColor: '#ffffff', fillOpacity: 1, weight: 2})
        .addTo(vertices);
      if (!line) line = leaflet.polyline(points, {pane: 'ddDraw', color: '#F3722E', weight: 2, dashArray: '5 4'}).addTo(m);
      else line.setLatLngs(points);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') latest.current.onDrawEnd();
      if (event.key === 'Enter' && mode === 'polygon') closePolygon();
    };
    finishRef.current = closePolygon;

    m.on('mousedown', onDown);
    m.on('mousemove', onMove);
    m.on('mouseup', onUp);
    m.on('click', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      container.style.cursor = '';
      m.doubleClickZoom.enable();
      m.dragging.enable();
      m.off('mousedown', onDown);
      m.off('mousemove', onMove);
      m.off('mouseup', onUp);
      m.off('click', onClick);
      window.removeEventListener('keydown', onKey);
      rect?.remove();
      line?.remove();
      vertices.remove();
      finishRef.current = null;
      setPolygonPoints(0);
    };
  }, [ready, props.drawMode]);

  return (
    <div className="relative h-full w-full">
      <div ref={el} className="h-full w-full bg-[#dbe4ee]" aria-label={t('map.label')} role="region" />
      {props.drawMode ? (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-[700] flex justify-center px-3">
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-2xl bg-navy px-4 py-2 text-sm text-white shadow-lg">
            <span>
              {props.drawMode === 'rectangle'
                ? t('area.drawRectHint')
                : props.drawMode === 'polygon'
                  ? t('area.drawPolyHint')
                  : t('area.drawPointHint')}
            </span>
            {props.drawMode === 'polygon' ? (
              <button
                type="button"
                onClick={() => finishRef.current?.()}
                disabled={polygonPoints < 3}
                className="min-h-[36px] rounded-lg bg-orange px-3 font-semibold disabled:opacity-40"
              >
                {t('area.finish')}
              </button>
            ) : null}
            <button type="button" onClick={props.onDrawEnd} className="min-h-[36px] rounded-lg bg-white/15 px-3 font-semibold">
              {t('area.cancel')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
