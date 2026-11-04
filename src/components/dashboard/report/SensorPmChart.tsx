'use client';

import {useEffect, useRef} from 'react';
import type {Chart as ChartJs, Plugin} from 'chart.js';
import type {HeatPoint, PmPoint} from '@/lib/runs/compare-data';
import {binMedians, clock} from '@/lib/runs/report-analysis';

/** 45-second medians: smooth enough to read, short enough to keep spikes. */
export const CHART_BIN_MS = 45_000;
/** The axis stops here when a sensor goes higher; ▲ marks the higher values. */
const Y_CAP = 100;

export type ChartHotspotWindow = {from: number; to: number; rank: number};

/**
 * One sensor's PM2.5 over time (with its paired heat logger, when there is
 * one). Every sensor of a run shares `xMin`/`xMax`, so the charts line up.
 */
export function SensorPmChart({
  points,
  heat,
  xMin,
  xMax,
  windows,
  label,
  emptyLabel,
}: {
  points: PmPoint[];
  heat: HeatPoint[];
  xMin: number;
  xMax: number;
  windows: ChartHotspotWindow[];
  label: string;
  emptyLabel: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || points.length < 2) return;
    let chart: ChartJs<'line'> | null = null;
    let disposed = false;

    void (async () => {
      const {default: Chart} = await import('chart.js/auto');
      if (disposed || !canvasRef.current) return;
      const pm = binMedians(points, CHART_BIN_MS).map((p) => ({x: p.t, y: Math.round(p.v * 10) / 10}));
      const maxPm = pm.reduce((m, p) => Math.max(m, p.y), 0);
      const capped = maxPm > Y_CAP;
      const temperature = heat.map((p) => ({x: p.t, y: p.temp}));
      const humidity = heat.map((p) => ({x: p.t, y: p.hum}));

      const marks: Plugin<'line'> = {
        id: 'reportMarks',
        beforeDatasetsDraw(c) {
          const {ctx, chartArea, scales} = c;
          ctx.save();
          for (const w of windows) {
            const x1 = scales.x.getPixelForValue(w.from);
            const x2 = scales.x.getPixelForValue(w.to);
            ctx.fillStyle = w.rank === 1 ? 'rgba(243,114,46,0.16)' : 'rgba(1,19,67,0.08)';
            ctx.fillRect(x1, chartArea.top, Math.max(3, x2 - x1), chartArea.bottom - chartArea.top);
          }
          ctx.restore();
        },
        afterDatasetsDraw(c) {
          const {ctx, chartArea, scales} = c;
          ctx.save();
          ctx.font = '700 10px Inter, sans-serif';
          ctx.textAlign = 'center';
          for (const w of windows) {
            const x1 = scales.x.getPixelForValue(w.from);
            const x2 = scales.x.getPixelForValue(w.to);
            const cx = x1 + Math.max(3, x2 - x1) / 2;
            ctx.fillStyle = w.rank === 1 ? '#F3722E' : '#011343';
            ctx.beginPath();
            ctx.arc(cx, chartArea.bottom - 9, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.fillText(String(w.rank), cx, chartArea.bottom - 5.5);
          }
          if (capped) {
            ctx.fillStyle = '#7E1F2D';
            ctx.textAlign = 'left';
            let last = -Infinity;
            let cluster: {x: number; y: number} | null = null;
            const flush = () => {
              if (!cluster) return;
              const px = scales.x.getPixelForValue(cluster.x);
              ctx.beginPath();
              ctx.moveTo(px, chartArea.top - 9);
              ctx.lineTo(px - 4, chartArea.top - 3);
              ctx.lineTo(px + 4, chartArea.top - 3);
              ctx.closePath();
              ctx.fill();
              ctx.fillText(String(Math.round(cluster.y)), px + 6, chartArea.top - 3);
            };
            for (const p of pm) {
              if (p.y <= Y_CAP) continue;
              const px = scales.x.getPixelForValue(p.x);
              if (cluster && px - last < 30) {
                if (p.y > cluster.y) cluster = p;
              } else {
                flush();
                cluster = p;
              }
              last = px;
            }
            flush();
          }
          ctx.restore();
        },
      };

      chart = new Chart(canvasRef.current, {
        type: 'line',
        data: {
          datasets: [
            {
              label: 'PM2.5',
              yAxisID: 'y',
              data: pm,
              borderColor: '#011343',
              borderWidth: 1.8,
              pointRadius: 0,
              pointHitRadius: 8,
              tension: 0.2,
            },
            ...(temperature.length > 1
              ? [
                  {
                    label: 'Temperature',
                    yAxisID: 'yTemp',
                    data: temperature,
                    borderColor: '#c2410c',
                    borderWidth: 1.5,
                    pointRadius: 0,
                    pointHitRadius: 8,
                    tension: 0.25,
                  },
                ]
              : []),
            ...(humidity.length > 1
              ? [
                  {
                    label: 'Humidity',
                    yAxisID: 'yHum',
                    data: humidity,
                    borderColor: '#0f8fa5',
                    borderDash: [5, 4],
                    borderWidth: 1.5,
                    pointRadius: 0,
                    pointHitRadius: 8,
                    tension: 0.25,
                  },
                ]
              : []),
          ],
        },
        plugins: [marks],
        options: {
          responsive: true,
          maintainAspectRatio: false,
          parsing: false,
          animation: false,
          layout: {padding: {top: capped ? 12 : 0}},
          interaction: {intersect: false, mode: 'nearest', axis: 'x'},
          plugins: {
            legend: {display: temperature.length > 1 || humidity.length > 1, labels: {boxWidth: 12, font: {size: 11}}},
            tooltip: {
              callbacks: {
                title: (items) => clock(items[0]?.parsed.x ?? Number.NaN),
                label: (context) => {
                  const name = context.dataset.label ?? '';
                  const unit = name === 'Humidity' ? '%' : name === 'Temperature' ? ' °C' : ' µg/m³';
                  return `${name}: ${context.parsed.y}${unit}`;
                },
              },
            },
          },
          scales: {
            x: {
              type: 'linear',
              min: xMin,
              max: xMax,
              grid: {display: false},
              ticks: {color: '#697386', maxTicksLimit: 6, maxRotation: 0, callback: (value) => clock(Number(value))},
            },
            y: {
              min: 0,
              max: capped ? Y_CAP : undefined,
              grid: {color: 'rgba(1, 19, 67, 0.08)'},
              ticks: {color: '#697386', maxTicksLimit: 5},
              title: {display: true, text: 'PM2.5 (µg/m³)', color: '#697386', font: {size: 10}},
            },
            yTemp: {
              position: 'right',
              display: temperature.length > 1,
              grid: {drawOnChartArea: false},
              ticks: {color: '#c2410c'},
            },
            yHum: {
              position: 'right',
              display: humidity.length > 1,
              grid: {drawOnChartArea: false},
              ticks: {color: '#0f8fa5'},
            },
          },
        },
      });
    })();

    return () => {
      disposed = true;
      chart?.destroy();
    };
  }, [points, heat, xMin, xMax, windows]);

  if (points.length < 2) {
    return (
      <div className="flex h-44 items-center justify-center rounded-2xl bg-navy/[0.025] text-sm text-navy/40">{emptyLabel}</div>
    );
  }
  return (
    <div className="h-48">
      <canvas ref={canvasRef} aria-label={label} role="img" />
    </div>
  );
}
