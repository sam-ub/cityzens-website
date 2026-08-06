'use client';

import {useEffect, useRef} from 'react';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import './data-portal.css';
import {initDataPortal} from './initPortal';

export function DataPortal() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const controller = new AbortController();
    let cleanup: (() => void) | undefined;

    void (async () => {
      const destroy = await initDataPortal(root, controller.signal);
      if (controller.signal.aborted) {
        destroy();
        return;
      }
      cleanup = destroy;
    })();

    return () => {
      controller.abort();
      cleanup?.();
    };
  }, []);

  return (
    <div className="data-portal" ref={rootRef}>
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
          </div>
        </section>

        <aside className="panel insight">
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
            <span className="hint">
              Real AirBeam data · one line per sensor · US EPA AQI bands — hover
              to trace on map
            </span>
          </div>
          <div className="chart-wrap" id="chartWrap">
            <canvas id="pmChart" />
          </div>
        </section>
      </div>
    </div>
  );
}
