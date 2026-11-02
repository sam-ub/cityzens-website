# Sessions endpoints: `GET /aircast-sessions`

The data portal's **All sensor data** tab lists AirCasting sessions for a city
and date range, including personal recordings that are not linked to an
organised run. Turn the tab on with `NEXT_PUBLIC_PORTAL_SESSIONS=true`.
Backend: `app/modules/aircast_sessions/` in cityzen_backend.

All three endpoints are public, like `/runs/{id}/readings`. They serve every
AirCasting session: UrbanBetter owns the AirBeam sensors, so all data they
collected is shown, whether or not it was contributed to AirCasting's public
map.

## `GET /aircast-sessions/cities`

Cities that have sessions, busiest first. The portal's city picker uses
this, so cities with sessions but no organised runs (Bogotá, Addis Ababa) are
reachable.

```json
[{"key": "lagos", "label": "Lagos", "sessions": 412}, {"key": "addis ababa", "label": "Addis Ababa", "sessions": 19}]
```

## `GET /aircast-sessions`

```
GET /aircast-sessions?city=lagos&from=2026-01-01&to=2026-10-29&time_of_day=morning&limit=500&offset=0
```

| Param | Required | Notes |
|---|---|---|
| `city` | yes | Case-, accent- and separator-insensitive: `Addis Ababa`, `addis_ababa` and `addis ababa` all match. |
| `from`, `to` | yes | Inclusive local dates, compared with `start_time_local`. `from` after `to` is a 400. |
| `time_of_day` | no | `morning` 06–10, `day` 10–16, `evening` 16–20, `night` 20–06, on `start_time_local`. Omitted = all day. |
| `limit`, `offset` | no | Default 500, max 1000. |

Order: `start_time_local` descending.

```json
{
  "sessions": [
    {
      "id": 1975284,
      "title": "Run4CleanAir Unilag 3",
      "start_time_local": "2026-09-26T07:48:58",
      "end_time_local": "2026-09-26T08:51:03",
      "city": "lagos",
      "sensor_package_name": "AirBeam3:94e686f5c338",
      "measurements_count": 3683,
      "pm2_5_average_value": 18.4,
      "latitude": 6.5172,
      "longitude": 3.3854,
      "run_id": 29
    }
  ],
  "total": 53,
  "limit": 500,
  "offset": 0
}
```

`latitude` / `longitude`: where the session started (`start_latitude`, falling
back to `latitude`; null when neither is a real position). `run_id`: the run
the session belongs to, or `null` for a personal recording.

## `GET /aircast-sessions/{id}/readings`

The same shape as `GET /runs/{id}/readings` (`sessions[]` with `readings[]`,
`readings_total`, `limit`/`offset` or `per_session`), for one session, plus
`session_id` and a nullable `run_id`. The portal uses it to open a session on
the map, compare sessions and download a session's CSV.
