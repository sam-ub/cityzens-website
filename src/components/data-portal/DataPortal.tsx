'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import 'leaflet/dist/leaflet.css';
import './data-portal.css';
import {initDataPortal, type DataPortalController, type PortalTarget, type RouteColorMode} from './initPortal';
import {HotspotsCard} from './HotspotsCard';
import type {RunHotspots} from '@/lib/runs/hotspots';
import {reversePlaceName} from '@/lib/maps/reverse-geocode';

type DataPortalProps = {
  /** The run or session on screen; null until the filter bar's Submit button applies one. */
  target: PortalTarget | null;
  /** Signed-in users with download rights also get the hotspot files. */
  canDownload?: boolean;
  /** Rank of a hotspot to select once the run's hotspots are worked out. */
  focusHotspot?: number | null;
};

type PortalStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * The dashboard shell is mounted once and kept alive across run changes: the
 * map animates from its zoomed-out idle view into the selected run, which it
 * couldn't do if a new run remounted Leaflet from scratch.
 */
export function DataPortal({target, canDownload = false, focusHotspot = null}: DataPortalProps) {
  // Effects key on this string: a new object for the same target mustn't reload it.
  const targetKey = target ? `${target.kind}:${target.id}` : null;
  const rootRef = useRef<HTMLDivElement>(null);
  const portalRef = useRef<Promise<DataPortalController> | null>(null);
  const [status, setStatus] = useState<PortalStatus>('idle');
  // Hotspot state is owned by the map/chart controller and mirrored here so
  // the card, the KPI tile and the map switch can render it.
  const [hotspots, setHotspots] = useState<RunHotspots | null>(null);
  const [selectedHotspot, setSelectedHotspot] = useState<number | null>(null);
  const [hotspotsVisible, setHotspotsVisible] = useState(false);
  const [hotspotNames, setHotspotNames] = useState<Array<string | null>>([]);
  // The route colouring decides which hotspots the switch shows: air (PM2.5) or heat (Heat index).
  const [colorMode, setColorMode] = useState<RouteColorMode>('pm');

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const abort = new AbortController();
    const portal = initDataPortal(root, abort.signal, {
      onHotspots: setHotspots,
      onHotspotSelect: setSelectedHotspot,
      onHotspotsVisible: setHotspotsVisible,
      onColorMode: setColorMode,
    });
    portalRef.current = portal;

    return () => {
      abort.abort();
      portalRef.current = null;
      void portal.then((controller) => controller.destroy()).catch(() => {});
    };
  }, []);

  useEffect(() => {
    const portal = portalRef.current;
    if (!portal) return;

    let cancelled = false;
    setStatus(targetKey == null ? 'idle' : 'loading');

    void (async () => {
      try {
        const controller = await portal;
        if (cancelled) return;
        if (targetKey == null) {
          controller.reset();
          return;
        }
        const [kind, id] = targetKey.split(':');
        await controller.load({kind: kind as PortalTarget['kind'], id: Number(id)});
        if (!cancelled) setStatus('ready');
      } catch (error) {
        if (cancelled) return;
        console.error('[data-portal] failed to load', targetKey, error);
        setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [targetKey]);

  // Street names for the hotspot pins, one at a time (Nominatim's rate limit).
  useEffect(() => {
    setHotspotNames([]);
    if (!hotspots?.hotspots.length) return;
    const abort = new AbortController();
    const names: Array<string | null> = hotspots.hotspots.map(() => null);
    void (async () => {
      for (let i = 0; i < hotspots.hotspots.length && i < 20; i++) {
        const [lat, lon] = hotspots.hotspots[i].pin;
        const name = await reversePlaceName(lat, lon, abort.signal);
        if (abort.signal.aborted) return;
        names[i] = name;
        setHotspotNames([...names]);
        void portalRef.current?.then((controller) => controller.setHotspotNames([...names]));
      }
    })();
    return () => abort.abort();
  }, [hotspots]);

  // Arriving from the compare page (or a link) on a particular hotspot.
  const focusedRef = useRef<string | null>(null);
  useEffect(() => {
    if (focusHotspot == null || !hotspots?.hotspots.length) return;
    const index = Math.min(Math.max(focusHotspot, 1), hotspots.hotspots.length) - 1;
    const key = `${targetKey}:${focusHotspot}:${hotspots.routeM}`;
    if (focusedRef.current === key) return;
    focusedRef.current = key;
    void portalRef.current?.then((controller) => controller.selectHotspot(index, {zoom: true}));
  }, [focusHotspot, hotspots, targetKey]);

  const selectHotspot = useCallback((index: number | null) => {
    void portalRef.current?.then((controller) => controller.selectHotspot(index, {zoom: index != null}));
  }, []);

  const toggleHotspots = useCallback(() => {
    void portalRef.current?.then((controller) => controller.setHotspotsVisible(!hotspotsVisible));
  }, [hotspotsVisible]);

  const hotspotCount = hotspots?.hotspots.length ?? 0;
  const showHotspots = status === 'ready' && hotspots != null;
  const heatView = colorMode === 'heat' && hotspots?.measure === 'heat';
  // Temperature and humidity alone have no hotspots.
  const hotspotsApply = colorMode === 'pm' || colorMode === 'heat';
  const hotspotNoun = heatView ? 'Heat hotspots' : 'Air hotspots';

  return (
    <div
      className={`data-portal${status === 'ready' ? '' : ' is-dimmed'}`}
      ref={rootRef}
    >
      <div className="dash">
        <div className="panel kpi" data-tour="portal-kpis">
          <div className="k-label">Avg PM2.5</div>
          <div className="k-value" id="kAvg">
            —<span className="u">µg/m³</span>
          </div>
          <div className="k-sub" id="kAvgSub">
            vs WHO 15
          </div>
        </div>
        <div className="panel kpi">
          <div className="k-label">Peak PM2.5</div>
          <div className="k-value" id="kPeak">
            —<span className="u">µg/m³</span>
          </div>
          <div className="k-sub" id="kPeakSub">
            worst segment
          </div>
        </div>
        <div className="panel kpi">
          <div className="k-label">Min PM2.5</div>
          <div className="k-value" id="kMin">
            —<span className="u">µg/m³</span>
          </div>
          <div className="k-sub" id="kMinSub">
            cleanest segment
          </div>
        </div>
        <div className="panel kpi">
          <div className="k-label">Air quality</div>
          <div className="k-value" id="kWho">
            —
          </div>
          <div className="k-sub" id="kWhoSub">
            US EPA AQI
          </div>
        </div>
        <div className="panel kpi">
          <div className="k-label">
            <span className="k-full">Observations</span>
            <span className="k-short">Obs</span>
          </div>
          <div className="k-value" id="kObs">
            —
          </div>
          <div className="k-sub" id="kObsSub">
            livability features
          </div>
        </div>
        <div className="panel kpi">
          <div className="k-label">
            <span className="k-full">Sensor spread</span>
            <span className="k-short">Spread</span>
          </div>
          <div className="k-value" id="kSpread">
            —<span className="u">µg/m³</span>
          </div>
          <div className="k-sub">
            <span className="k-full">max sensor disagreement</span>
            <span className="k-short">max Δ</span>
          </div>
        </div>
        <div className={`panel kpi kpi-hotspots${showHotspots && hotspotCount ? ' has-hotspots' : ''}`}>
          <div className="k-label">{heatView ? 'Heat hotspots' : 'Hotspots'}</div>
          <div className="k-value">{showHotspots ? hotspotCount : '—'}</div>
          <div className="k-sub">
            {!showHotspots
              ? 'places that stood out'
              : hotspotCount
                ? heatView
                  ? `hottest +${hotspots?.hotspots[0]?.ratio.toFixed(1)} °C`
                  : `worst ${hotspots?.hotspots[0]?.ratio.toFixed(1)}× typical`
                : 'none stood out'}
          </div>
        </div>
        {/* Filled by initPortal once the open (OpenAQ, AirQo) sensors near the run load. */}
        <div className="panel kpi kpi-static" title="Open fixed sensors (OpenAQ, AirQo) within 5 km of the route: their hourly average while the run was on">
          <div className="k-label">
            <span className="k-full">Static sensors · 5 km</span>
            <span className="k-short">Static · 5 km</span>
          </div>
          <div className="k-value" id="kStatic">
            —<span className="u">µg/m³</span>
          </div>
          <div className="k-sub" id="kStaticSub">
            open sensors nearby
          </div>
        </div>

        <section className="panel map-panel">
          <div className="p-head">
            <h2>Route &amp; observations</h2>
            <span className="hint">Click a marker for detail</span>
          </div>
          <div className="map-wrap">
            <div id="map" />
            <div className="map-filter collapsed" id="mapFilter">
              <button
                type="button"
                className="mf-toggle"
                id="mapFilterToggle"
                aria-expanded="false"
              >
                Filter categories
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              <div className="mf-body" id="mapFilterBody" />
            </div>
            <div className="sensor-legend" id="sensorLegend" data-tour="portal-route" hidden>
              <div className="sl-pick">
                <span className="sl-pick-label" id="sensorLegendTitle">
                  AirBeam sensors
                </span>
                <button
                  type="button"
                  className="sl-pick-btn"
                  id="sensorPickToggle"
                  aria-expanded="false"
                  aria-controls="sensorLegendBody"
                >
                  <span className="sl-pick-current" id="sensorPickCurrent" />
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
                <div className="sl-body" id="sensorLegendBody" hidden />
              </div>
              <div className="sl-color" id="sensorColorMode">
                <span className="sl-color-label">Colour route by</span>
                <div className="sl-color-row">
                  <button type="button" className="sl-mode active" data-mode="pm">
                    PM2.5
                  </button>
                  <button type="button" className="sl-mode" data-mode="temp">
                    Temperature
                  </button>
                  <button type="button" className="sl-mode" data-mode="humidity">
                    Humidity
                  </button>
                  <button type="button" className="sl-mode" data-mode="heat" title="Heat index: how hot it felt, from temperature and humidity">
                    Heat index
                  </button>
                </div>
              </div>
              {showHotspots ? (
                <div className="sl-hotspots" data-tour="portal-hotspots">
                  <div className="sl-hs-row">
                    <span className="sl-hs-title">
                      {hotspotNoun}{' '}
                      <span>
                        ·{' '}
                        {!hotspotsApply
                          ? 'for PM2.5 and Heat index'
                          : hotspotCount
                            ? `${hotspotCount} found`
                            : 'none found'}
                      </span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      className="sl-switch"
                      aria-checked={hotspotsApply && hotspotsVisible && hotspotCount > 0}
                      aria-label={`Show ${hotspotNoun.toLowerCase()} on the map and chart`}
                      title={hotspotsApply ? undefined : 'Hotspots are shown for PM2.5 and Heat index'}
                      disabled={!hotspotCount || !hotspotsApply}
                      onClick={toggleHotspots}
                    >
                      <span />
                    </button>
                  </div>
                  {hotspotsApply && hotspotsVisible && hotspotCount ? (
                    <div className="sl-hs-legend">
                      <span><i className="sl-hs-swatch" />Confirmed · most {heatView ? 'heat loggers' : 'sensors'} agree</span>
                      <span><i className="sl-hs-swatch is-dashed" />One {heatView ? 'heat logger' : 'sensor'} only</span>
                      <span><i className="sl-hs-swatch is-rest" />Rest of the route</span>
                      <span className="sl-hs-note">
                        {heatView ? 'Line colour = how hot it felt (heat index) in the hotspot' : 'Line colour = average PM2.5 in the hotspot'}
                      </span>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </section>

        <aside className="panel insight">
          {showHotspots && hotspots ? (
            <HotspotsCard
              result={hotspots}
              selected={selectedHotspot}
              names={hotspotNames}
              fileStem={target ? `${target.kind}-${target.id}` : 'portal'}
              canDownload={canDownload}
              onSelect={selectHotspot}
            />
          ) : null}
          <div className="heat-cards" id="heatCards" hidden>
            <div className="p-head">
              <h2>Temperature</h2>
            </div>
            <div className="heat-card-grid">
              <div className="heat-card"><span>Temp points</span><b id="heatPoints">—</b></div>
              <div className="heat-card"><span>Mean temp</span><b id="heatMean">—</b></div>
              <div className="heat-card"><span>Min temp</span><b id="heatMin">—</b></div>
              <div className="heat-card"><span>Max temp</span><b id="heatMax">—</b></div>
            </div>
            <div className="p-head heat-next">
              <h2>Humidity</h2>
            </div>
            <div className="heat-card-grid">
              <div className="heat-card"><span>Hum points</span><b id="heatHumPoints">—</b></div>
              <div className="heat-card"><span>Mean humidity</span><b id="heatHumMean">—</b></div>
              <div className="heat-card"><span>Min humidity</span><b id="heatHumMin">—</b></div>
              <div className="heat-card"><span>Max humidity</span><b id="heatHumMax">—</b></div>
            </div>
            <div className="p-head heat-next">
              <h2>Heat index (feels like)</h2>
            </div>
            <div className="heat-card-grid">
              <div className="heat-card"><span>Typical</span><b id="heatIdxTypical">—</b></div>
              <div className="heat-card"><span>Hottest</span><b id="heatIdxMax">—</b></div>
              <div className="heat-card"><span>Level most of the walk</span><b id="heatIdxLevel">—</b></div>
              <div className="heat-card"><span>Extreme caution or worse</span><b id="heatIdxExtreme">—</b></div>
            </div>
            <p className="heat-note">The heat index is how hot it feels in the shade. In direct sun it can feel several degrees hotter.</p>
          </div>
          <div className="p-head">
            <h2>Air quality (US EPA AQI)</h2>
            <span className="hint">PM2.5 categories</span>
          </div>

          <div className="gauge">
            <div className="g-caption">
              <span>Route average</span>
              <b id="gaugeVal">—</b>
            </div>
            <div className="g-scale-wrap">
              <div className="g-scale" id="gaugeScale" />
              <div className="g-axis" id="gaugeAxis" />
            </div>
          </div>

          <div className="meta-row">
            <span className="m-label">Route category mix</span>
            <span className="m-val" id="mExceed">
              —
            </span>
          </div>
          <div className="meta-row">
            <span className="m-label">Sensors deployed</span>
            <span className="m-val" id="mSensors">
              —
            </span>
          </div>
          <div className="meta-row">
            <span className="m-label">Sample points</span>
            <span className="m-val" id="mPoints">
              —
            </span>
          </div>
          <div className="meta-row">
            <span className="m-label">Route length</span>
            <span className="m-val" id="mRoute">
              —
            </span>
          </div>

          <div className="p-head obs-head">
            <h2>Cityzens App Observations</h2>
          </div>

          <div className="ratio">
            <div className="r-bar">
              <div className="r-pos" id="rPos" style={{width: '33%'}} />
              <div className="r-neg" id="rNeg" style={{width: '33%'}} />
              <div className="r-neu" id="rNeu" style={{width: '34%'}} />
            </div>
            <div className="r-legend">
              <span>
                <span className="dot pos" />
                Positive <b id="rPosN">0</b>
              </span>
              <span>
                <span className="dot neg" />
                Negative <b id="rNegN">0</b>
              </span>
              <span>
                <span className="dot neu" />
                Neutral <b id="rNeuN">0</b>
              </span>
            </div>
          </div>

          <div className="breakdown">
            <div className="p-head">
              <h2>Observations by category</h2>
              <span className="hint">positive · negative · neutral · total</span>
            </div>
            <div id="issueBars" />
          </div>
        </aside>

        <section className="panel chart-panel" data-tour="portal-chart">
          <div className="p-head">
            <h2>PM2.5 along the route</h2>
            <span className="hint" id="chartHint">
              Real AirBeam data · one line per sensor · US EPA AQI bands — hover
              to trace on map
            </span>
          </div>
          <div className="chart-wrap" id="chartWrap">
            <canvas id="pmChart" />
          </div>
        </section>
      </div>

      {status === 'ready' ? null : (
        <div className="portal-overlay" role="status" aria-live="polite">
          <div className="po-card">
            {status === 'loading' ? (
              <>
                <span className="po-spinner" aria-hidden />
                <h2>Loading run data…</h2>
                <p>Fetching air quality readings and app observations.</p>
              </>
            ) : status === 'error' ? (
              <>
                <h2>This run could not be loaded</h2>
                <p>
                  Check that the backend is running, then submit the run again.
                </p>
              </>
            ) : (
              <>
                <h2>Select a run to view data summary</h2>
                <p>
                  Use the filters on the left to choose a hub, year, and run.
                  The air quality and livability summary will appear here.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
