'use client';

import {useEffect, useRef, useState} from 'react';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import './data-portal.css';
import {initDataPortal, type DataPortalController} from './initPortal';

type DataPortalProps = {
  /** Null until the filter bar's Submit button applies a run. */
  runId: number | null;
};

type PortalStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * The dashboard shell is mounted once and kept alive across run changes: the
 * map animates from its zoomed-out idle view into the selected run, which it
 * couldn't do if a new run remounted Leaflet from scratch.
 */
export function DataPortal({runId}: DataPortalProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const portalRef = useRef<Promise<DataPortalController> | null>(null);
  const [status, setStatus] = useState<PortalStatus>('idle');

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const abort = new AbortController();
    const portal = initDataPortal(root, abort.signal);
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
    setStatus(runId == null ? 'idle' : 'loading');

    void (async () => {
      try {
        const controller = await portal;
        if (cancelled) return;
        if (runId == null) {
          controller.reset();
          return;
        }
        await controller.loadRun(runId);
        if (!cancelled) setStatus('ready');
      } catch (error) {
        if (cancelled) return;
        console.error('[data-portal] failed to load run', runId, error);
        setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [runId]);

  return (
    <div
      className={`data-portal${status === 'ready' ? '' : ' is-dimmed'}`}
      ref={rootRef}
    >
      <div className="dash">
        <div className="panel kpi">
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
            <div className="sensor-legend" id="sensorLegend" hidden>
              <div className="sl-head" id="sensorLegendTitle">
                AirBeam sensors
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
                </div>
              </div>
              <div className="sl-body" id="sensorLegendBody" />
              <div className="sl-note">One sensor shown at a time</div>
            </div>
          </div>
        </section>

        <aside className="panel insight">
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

        <section className="panel chart-panel">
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
