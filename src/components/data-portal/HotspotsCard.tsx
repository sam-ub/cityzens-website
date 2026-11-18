'use client';

import {useState} from 'react';
import {pm25Band} from '@/lib/aqi';
import {heatBand} from '@/lib/heat-index';
import {
  HEAT_HOTSPOT_SETTINGS,
  HOTSPOT_SETTINGS,
  hotspotsToCsv,
  hotspotsToGeoJson,
  type Hotspot,
  type RunHotspots,
} from '@/lib/runs/hotspots';

type HotspotsCardProps = {
  result: RunHotspots;
  selected: number | null;
  names: Array<string | null>;
  /** Download file names start with this ("run-29", "session-1972731"). */
  fileStem: string;
  canDownload: boolean;
  onSelect: (index: number | null) => void;
};

const LIST_LIMIT = 5;

const KIND_LABEL: Record<Hotspot['kind'], string> = {
  spot: 'Spot',
  stretch: 'Stretch',
  slowed: 'Group slowed',
};

const clock = (t: number) => (Number.isFinite(t) ? new Date(t).toTimeString().slice(0, 5) : '');
const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
const minutes = (value: number) => (value < 1 ? '<1 min' : `${value < 10 ? value.toFixed(1) : Math.round(value)} min`);

export function hotspotName(result: RunHotspots, index: number, names: Array<string | null>) {
  const h = result.hotspots[index];
  return names[index] || `Hotspot ${h.rank} · ${km(h.startM)} in`;
}

/** PM2.5 (µg/m³) or heat (Heat Index, °C): the words, colours and rules that differ. */
function measureOf(result: RunHotspots) {
  const heat = result.measure === 'heat';
  return {
    heat,
    settings: heat ? HEAT_HOTSPOT_SETTINGS : HOTSPOT_SETTINGS,
    band: (value: number) => {
      const band = heat ? heatBand(value) : pm25Band(value);
      return {label: band.label, text: band.text, tint: band.tint, color: band.color};
    },
    value: (value: number) => (heat ? `${value.toFixed(1)} °C` : `${Math.round(value)}`),
    /** How much a hotspot stood out: "2.4×" or "+3.1 °C". */
    excess: (h: Hotspot) => (heat ? `+${h.ratio.toFixed(1)} °C` : `${h.ratio.toFixed(1)}×`),
    noun: heat ? 'Heat hotspot' : 'Hotspot',
  };
}

function download(filename: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function HotspotDetail({result, h}: {result: RunHotspots; h: Hotspot}) {
  const m = measureOf(result);
  const mean = m.band(h.mean);
  const peak = m.band(h.peak);
  const scaleMax = Math.max(h.peak, h.baseline, 1);
  const notPassed = result.sensors.map((s) => s.label).filter((label) => !h.passedBy.includes(label));
  const passedNotSeen = h.passedBy.filter((label) => !h.seenBy.includes(label));

  return (
    <div className="hs-detail">
      <div className="hs-chips">
        <span className="hs-chip" style={{background: 'rgba(220,59,42,0.12)', color: '#C62D1E'}}>
          {m.heat ? `${m.excess(h)} hotter than around it` : `${m.excess(h)} typical here`}
        </span>
        <span className="hs-chip" style={{background: mean.tint, color: mean.text}}>
          {m.heat ? 'Felt like' : 'Average'} {m.value(h.mean)} · {mean.label}
        </span>
        <span className="hs-chip" style={{background: peak.tint, color: peak.text}}>
          {m.heat ? 'Hottest' : 'Peak'} {m.value(h.peak)} · {peak.label}
        </span>
      </div>

      <div className="hs-bars" aria-label={m.heat ? 'Heat index here compared with the rest of the run' : 'PM2.5 here compared with the rest of the run'}>
        <span>Typical around it</span>
        <span className="hs-bar-track"><span className="hs-bar" style={{width: `${(h.baseline / scaleMax) * 100}%`, background: '#a3aec0'}} /></span>
        <b>{m.value(h.baseline)}</b>
        <span>This hotspot</span>
        <span className="hs-bar-track"><span className="hs-bar" style={{width: `${(h.mean / scaleMax) * 100}%`, background: mean.color}} /></span>
        <b>{m.value(h.mean)}</b>
        <span>{m.heat ? 'Hottest' : 'Peak'} ({m.settings.pieceM} m)</span>
        <span className="hs-bar-track"><span className="hs-bar" style={{width: '100%', background: peak.color}} /></span>
        <b>{m.value(h.peak)}</b>
      </div>

      <div className="hs-sensors">
        <b>
          {h.confirmed
            ? `Seen by ${h.seenBy.length} of ${h.passedBy.length} ${m.heat ? 'heat logger' : 'sensor'}${h.passedBy.length === 1 ? '' : 's'}`
            : m.heat
              ? 'One heat logger only'
              : 'One sensor only'}
        </b>
        {h.seenBy.map((label) => (
          <span key={label} className="hs-chip hs-ok">✓ {label}</span>
        ))}
        {passedNotSeen.map((label) => (
          <span key={label} className="hs-chip hs-off">{label} didn&apos;t flag it</span>
        ))}
        {notPassed.length ? <span className="hs-muted">{notPassed.join(', ')} didn&apos;t pass here</span> : null}
      </div>

      {h.kind === 'slowed' ? (
        <p className="hs-note">
          The group moved slowly here ({km(h.lengthM)} in {minutes(h.durationMin)}), so people were {m.heat ? 'in this heat' : 'breathing this air'} for longer.
        </p>
      ) : null}
      {!h.confirmed ? (
        <p className="hs-note">Only one {m.heat ? 'heat logger' : 'sensor'} passed here, so treat it as a lead to check on the next run.</p>
      ) : null}
      {h.absoluteOnly ? (
        <p className="hs-note">
          {m.heat
            ? 'Flagged because it felt like Extreme caution or worse and was still hotter than the route around it, even though the whole walk was hot.'
            : 'Flagged because the level itself was Unhealthy and clearly above the route around it, even though the whole area was high.'}
        </p>
      ) : null}
      {h.humid ? (
        <p className="hs-note">Humidity was about {h.humidity}% here, which can push AirBeam PM2.5 readings up.</p>
      ) : null}

      <div className="hs-obs">
        <b>
          {h.observations.length
            ? `What Cityzens saw nearby · ${h.observations.length} observation${h.observations.length === 1 ? '' : 's'}`
            : 'No observations logged nearby'}
        </b>
        {h.observations.length ? (
          <div className="hs-chips">
            {h.observations.slice(0, 8).map((o, i) => (
              <span key={`${o.t}-${i}`} className={`hs-chip hs-obs-${o.kind}`}>
                <span className="hs-dot" aria-hidden />
                {o.tags.length ? o.tags.join(', ') : 'Untagged'} · {clock(o.t)}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function HotspotsCard({result, selected, names, fileStem, canDownload, onSelect}: HotspotsCardProps) {
  const [showAll, setShowAll] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const list = result.hotspots;
  const shown = (showAll ? list : list.slice(0, LIST_LIMIT)).slice();
  // A hotspot picked on the map beyond the first five still gets its row.
  if (selected != null && selected >= shown.length && list[selected]) shown.push(list[selected]);
  const m = measureOf(result);
  const S = m.settings;
  const typicalBand = m.band(result.typical);
  const prefix = `${fileStem}-${result.measure === 'heat' ? 'heat-hotspots' : 'hotspots'}`;
  const plainNames = list.map((_, i) => names[i] ?? '');

  return (
    <section className="hotspots" aria-labelledby="hotspotsTitle">
      <div className="p-head">
        <h2 id="hotspotsTitle">{m.heat ? 'Heat hotspots on this route' : 'Hotspots on this route'}</h2>
        <button type="button" className="hs-link" aria-expanded={howOpen} onClick={() => setHowOpen((v) => !v)}>
          How we find hotspots
        </button>
      </div>

      {howOpen && m.heat ? (
        <ol className="hs-how">
          <li>Each heat-logger reading becomes its heat index: how hot the air felt, from temperature and humidity (US National Weather Service method).</li>
          <li>We cut the route into {S.pieceM} m pieces and take each logger&apos;s average in every piece.</li>
          <li>We compare each piece with the typical level along the route around it ({S.localM / 1000} km either side). The walk typically felt like {result.typical.toFixed(1)} °C.</li>
          <li>A piece is a heat hotspot when it is at least {S.ratio} °C hotter than that and at least Caution ({S.floor} °C). Extreme caution or worse ({S.absolute} °C) is shown when it is still {S.absoluteRatio} °C above its surroundings.</li>
          <li>Loggers vote. It&apos;s confirmed when most loggers that passed agree. One logger alone is drawn dashed.</li>
          <li>Neighbouring hot pieces join into one hotspot of at most {S.maxLengthM / 1000} km.</li>
        </ol>
      ) : null}
      {howOpen && !m.heat ? (
        <ol className="hs-how">
          <li>We cut the route into {HOTSPOT_SETTINGS.pieceM} m pieces and take each sensor&apos;s average reading in every piece, so a long stop counts once.</li>
          <li>We compare each piece with the typical level along the route around it ({HOTSPOT_SETTINGS.localM / 1000} km either side). A hazy day doesn&apos;t make the whole route look bad, and a long route is judged area by area. The typical level along this route was {result.typical.toFixed(1)} µg/m³.</li>
          <li>A piece is a hotspot when it&apos;s at least {HOTSPOT_SETTINGS.ratio}× that level and above {HOTSPOT_SETTINGS.floor} µg/m³ (the top of Good). Unhealthy air that is still clearly above the route around it is always shown.</li>
          <li>Sensors vote. It&apos;s confirmed when most sensors that passed agree. One sensor alone is drawn dashed.</li>
          <li>Neighbouring high pieces join into one hotspot of at most {HOTSPOT_SETTINGS.maxLengthM / 1000} km.</li>
          <li>The first {HOTSPOT_SETTINGS.warmupMs / 60_000} minutes of each sensor are left out while it warms up.</li>
        </ol>
      ) : null}

      {!list.length ? (
        <p className="hs-empty">
          {m.heat
            ? `No stretch stood out. It felt about the same along the whole route (${typicalBand.label}, typically ${result.typical.toFixed(1)} °C).`
            : `No spot stood out. The air was fairly even (${typicalBand.label}, typical ${result.typical.toFixed(1)} µg/m³) along the whole route.`}
        </p>
      ) : (
        <>
          <div className="hs-summary">
            <p>
              <b className="hs-count">
                {list.length} {m.heat ? 'heat hotspot' : 'hotspot'}{list.length === 1 ? '' : 's'}
              </b>{' '}
              {m.heat ? (
                <>
                  · hottest: <b>{hotspotName(result, 0, names)}</b>, {m.excess(list[0])} hotter than the route around it and felt like {list[0].peak.toFixed(0)} °C. The walk typically felt like {result.typical.toFixed(0)} °C.
                </>
              ) : (
                <>
                  · worst: <b>{hotspotName(result, 0, names)}</b>, {list[0].ratio.toFixed(1)}× the typical level around it. Typical along this route: {result.typical.toFixed(0)} µg/m³.
                </>
              )}
            </p>
            <div className="hs-ribbon" role="group" aria-label="Where the hotspots are along the route">
              <span className="hs-ribbon-line" />
              {list.map((h, index) => (
                <button
                  key={h.rank}
                  type="button"
                  className={`hs-ribbon-seg${index === selected ? ' is-selected' : ''}`}
                  style={{
                    left: `${(h.startM / result.routeM) * 100}%`,
                    width: `${Math.max(1.2, ((h.endM - h.startM) / result.routeM) * 100)}%`,
                    background: m.band(h.mean).color,
                  }}
                  aria-label={`${m.noun} ${h.rank}, ${km(h.startM)} into the route`}
                  onClick={() => onSelect(index)}
                />
              ))}
            </div>
            <div className="hs-ribbon-axis">
              <span>Start</span>
              <span>{km(result.routeM / 2)}</span>
              <span>Finish · {km(result.routeM)}</span>
            </div>
          </div>

          <ol className="hs-list">
            {shown.map((h) => {
              const index = h.rank - 1;
              const isSelected = index === selected;
              return (
                <li key={h.rank} className={`hs-item${isSelected ? ' is-selected' : ''}`}>
                  <button
                    type="button"
                    className="hs-row"
                    aria-expanded={isSelected}
                    onClick={() => onSelect(isSelected ? null : index)}
                  >
                    <span className="hs-num">{h.rank}</span>
                    <span className="hs-row-main">
                      <span className="hs-row-title">
                        <span className="hs-name">{hotspotName(result, index, names)}</span>
                        <span className="hs-kind">{KIND_LABEL[h.kind]}</span>
                        {!h.confirmed ? <span className="hs-kind hs-kind-weak">{m.heat ? '1 logger' : '1 sensor'}</span> : null}
                      </span>
                      <span className="hs-row-sub">
                        <b>{m.excess(h)}</b> · {m.heat ? 'felt like' : 'peak'} {m.value(h.peak)} · {km(h.lengthM)}
                        {Number.isFinite(h.windowStart) ? ` · ${clock(h.windowStart)}–${clock(h.windowEnd)}` : ''}
                        {isSelected ? '' : ` · ${h.observations.length} obs`}
                      </span>
                    </span>
                  </button>
                  {isSelected ? <HotspotDetail result={result} h={h} /> : null}
                </li>
              );
            })}
          </ol>
          {list.length > LIST_LIMIT ? (
            <button type="button" className="hs-link hs-more" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Show the worst five' : `Show all ${list.length} ${m.heat ? 'heat hotspots' : 'hotspots'}`}
            </button>
          ) : null}
        </>
      )}

      {result.skipped.length ? (
        <p className="hs-muted" style={{margin: 0}}>
          Left out: {result.skipped.map((sk) => `${sk.label} (${sk.reason})`).join(', ')}.
        </p>
      ) : null}

      <div className="hs-foot">
        <span>
          {m.heat
            ? `${S.pieceM} m pieces · ≥${S.ratio} °C above typical nearby, from Caution (${S.floor} °C)`
            : `${S.pieceM} m pieces · ≥${S.ratio}× typical nearby and above ${S.floor} µg/m³`}
        </span>
        {canDownload && list.length ? (
          <span className="hs-downloads">
            Download {m.heat ? 'heat hotspots' : 'hotspots'}:
            <button
              type="button"
              className="hs-link"
              onClick={() => download(`${prefix}.csv`, hotspotsToCsv(result, plainNames), 'text/csv;charset=utf-8')}
            >
              CSV
            </button>
            <button
              type="button"
              className="hs-link"
              onClick={() =>
                download(
                  `${prefix}.geojson`,
                  JSON.stringify(hotspotsToGeoJson(result, plainNames), null, 2),
                  'application/geo+json'
                )
              }
            >
              GeoJSON
            </button>
          </span>
        ) : null}
      </div>
    </section>
  );
}
