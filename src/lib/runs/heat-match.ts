/** Pair heat-logger rows with AirBeam coordinates. Matching stays in the browser. */

export const HEAT_MATCH_WINDOW_MS = 30_000;

export type CoordReading = {
  at: number;
  time: string;
  latitude: number;
  longitude: number;
};

export type HeatCsvRow = {
  recordedAt: string;
  temperature: number;
  humidity: number;
};

export type MatchedHeatPoint = {
  recorded_at: string;
  latitude: number;
  longitude: number;
  temperature: number;
  humidity: number;
};

export type HeatPreviewRow = {
  recorded_at: string;
  airbeam_time: string | null;
  temperature: number;
  humidity: number;
  latitude: number | null;
  longitude: number | null;
  matched: boolean;
};

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim())) rows.push(row.map((cell) => cell.trim()));
      row = [];
    } else if (char !== '\r') {
      field += char;
    }
  }
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row.map((cell) => cell.trim()));
  return rows;
}

export function parseMeasure(value: string): number | null {
  const text = value.trim().replace(/\s/g, '');
  if (!text) return null;
  const normalised = text.includes('.') ? text.replace(/,/g, '') : text.replace(',', '.');
  const number = Number(normalised);
  return Number.isFinite(number) ? number : null;
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

/** Slash dates are day-first when the day and month are both 12 or under. */
export function wallClock(dateText: string, timeText: string): string | null {
  const date = dateText.trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/)
    ?? dateText.trim().match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  const time = timeText.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!date || !time) return null;

  let year: number;
  let month: number;
  let day: number;
  if (date[1].length === 4) {
    year = Number(date[1]);
    month = Number(date[2]);
    day = Number(date[3]);
  } else {
    year = Number(date[3]);
    const first = Number(date[1]);
    const second = Number(date[2]);
    if (first > 12) {
      day = first;
      month = second;
    } else if (second > 12) {
      month = first;
      day = second;
    } else {
      day = first;
      month = second;
    }
  }
  const hour = Number(time[1]);
  const minute = Number(time[2]);
  const second = Number(time[3] ?? 0);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}`;
}

export function clockMillis(value: string): number | null {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/);
  if (!match) return null;
  return Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6]),
  );
}

function nearestReading(readings: CoordReading[], at: number): CoordReading | null {
  let low = 0;
  let high = readings.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (readings[mid].at < at) low = mid + 1;
    else high = mid - 1;
  }
  const candidates = [readings[low - 1], readings[low]].filter(
    (reading): reading is CoordReading => Boolean(reading),
  );
  let best: CoordReading | null = null;
  let bestDiff = HEAT_MATCH_WINDOW_MS + 1;
  for (const candidate of candidates) {
    const diff = Math.abs(candidate.at - at);
    if (diff < bestDiff) {
      best = candidate;
      bestDiff = diff;
    }
  }
  return bestDiff <= HEAT_MATCH_WINDOW_MS ? best : null;
}

export function matchHeatCoordinates(
  rows: HeatCsvRow[],
  readings: CoordReading[],
): {matched: MatchedHeatPoint[]; rows: HeatPreviewRow[]} {
  const ordered = [...readings].sort((left, right) => left.at - right.at);
  const matched: MatchedHeatPoint[] = [];
  const preview: HeatPreviewRow[] = [];
  for (const row of rows) {
    const at = clockMillis(row.recordedAt);
    const reading = at == null ? null : nearestReading(ordered, at);
    if (!reading) {
      preview.push({
        recorded_at: row.recordedAt,
        airbeam_time: null,
        temperature: row.temperature,
        humidity: row.humidity,
        latitude: null,
        longitude: null,
        matched: false,
      });
      continue;
    }
    const point: MatchedHeatPoint = {
      recorded_at: row.recordedAt,
      latitude: reading.latitude,
      longitude: reading.longitude,
      temperature: row.temperature,
      humidity: row.humidity,
    };
    matched.push(point);
    preview.push({...point, airbeam_time: reading.time, matched: true});
  }
  return {matched, rows: preview};
}
