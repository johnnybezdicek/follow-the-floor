"use client";
import { useEffect, useRef, useState } from "react";

export interface Series { name: string; color: string; values: number[]; dashed?: boolean }

/** Line chart with a snapping crosshair + one tooltip listing every series. */
export function LineChart({
  x, series, xFmt, yFmt, height = 260, shadeBefore, markers = [], ariaLabel,
}: {
  x: number[]; series: Series[]; xFmt: (v: number) => string; yFmt: (v: number) => string; height?: number;
  shadeBefore?: { x: number; label: string }; markers?: { x: number; label: string }[]; ariaLabel: string;
}) {
  // Size the SVG to its container so text stays legible on phones.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 480 ? Math.round(height * 0.85) : height, m = { t: 16, r: 12, b: 28, l: 44 };
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const all = series.flatMap((s) => s.values).filter((v) => Number.isFinite(v));
  let lo = Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo) * 0.08 || 0.05; lo -= pad; hi += pad;
  const x0 = Math.min(...x), x1 = Math.max(...x);
  const sx = (v: number) => m.l + ((v - x0) / (x1 - x0 || 1)) * (W - m.l - m.r);
  const sy = (v: number) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
  const ticks = niceTicks(lo, hi, 5);
  const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${sx(x[i]).toFixed(1)},${sy(v).toFixed(1)}`).join("");

  function onMove(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    x.forEach((xv, i) => { const d = Math.abs(sx(xv) - px); if (d < bd) { bd = d; best = i; } });
    setHover(best);
  }
  const hx = hover !== null ? sx(x[hover]) : 0;
  return (
    <div ref={box} style={{ position: "relative" }}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={ariaLabel}
        onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {shadeBefore && shadeBefore.x > x0 && (
          <g>
            <rect x={m.l} y={m.t} width={sx(shadeBefore.x) - m.l} height={H - m.t - m.b} fill="var(--pre)" />
            {sx(shadeBefore.x) - m.l > 130 && <text x={m.l + 6} y={m.t + 14}>{shadeBefore.label}</text>}
          </g>
        )}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={sy(t)} y2={sy(t)} stroke="var(--hair)" strokeWidth={1} />
            <text x={m.l - 8} y={sy(t) + 4} textAnchor="end">{yFmt(t)}</text>
          </g>
        ))}
        {markers.map((mk) => (
          <g key={mk.label}>
            <line x1={sx(mk.x)} x2={sx(mk.x)} y1={m.t} y2={H - m.b} stroke="var(--axis)" strokeDasharray="3 3" />
            <text x={sx(mk.x)} y={H - 10}
              textAnchor={sx(mk.x) > W - m.r - 40 ? "end" : sx(mk.x) < m.l + 40 ? "start" : "middle"}>{mk.label}</text>
          </g>
        ))}
        {!markers.length && [x0, x1].map((v, i) => (
          <text key={i} x={sx(v)} y={H - 10} textAnchor={i ? "end" : "start"}>{xFmt(v)}</text>
        ))}
        {series.map((s) => (
          <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2}
            strokeDasharray={s.dashed ? "5 4" : undefined} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {series.map((s) => {
          const v = s.values[s.values.length - 1];
          return <circle key={s.name + "end"} cx={sx(x[x.length - 1])} cy={sy(v)} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} />;
        })}
        {hover !== null && (
          <g>
            <line x1={hx} x2={hx} y1={m.t} y2={H - m.b} stroke="var(--ink-2)" strokeWidth={1} />
            {series.map((s) => (
              <circle key={s.name} cx={hx} cy={sy(s.values[hover])} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
            ))}
          </g>
        )}
        <rect x={m.l} y={m.t} width={W - m.l - m.r} height={H - m.t - m.b} fill="transparent" />
      </svg>
      {hover !== null && (
        <div className="tooltip" style={{ left: `${Math.min(Math.max((hx / W) * 100, 12), 78)}%`, top: 8, transform: "translateX(-50%)" }}>
          <div style={{ fontWeight: 600 }}>{xFmt(x[hover])}</div>
          {series.map((s) => (
            <div key={s.name} className="tnum">
              <i style={{ display: "inline-block", width: 10, height: 3, background: s.color, marginRight: 6, verticalAlign: "middle" }} />
              {s.name}: {yFmt(s.values[hover])}
            </div>
          ))}
        </div>
      )}
      <div className="legend" style={{ marginTop: ".4rem" }}>
        {series.map((s) => (
          <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>
        ))}
      </div>
    </div>
  );
}

/** Horizontal bars around zero with optional 95% CI whiskers. HTML (not SVG) so
 *  labels stay readable at phone width; each row is its own hover/focus target. */
export function ZeroBars({
  rows, fmt, ariaLabel,
}: {
  rows: { label: string; value: number | null; ci?: [number, number] | null; note?: string; highlight?: boolean }[];
  fmt: (v: number) => string; ariaLabel: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = rows.flatMap((r) => [r.value ?? 0, ...(r.ci ?? [])]);
  const ext = Math.max(0.005, ...vals.map(Math.abs)) * 1.1;
  const pos = (v: number) => ((v + ext) / (2 * ext)) * 100;
  return (
    <div role="figure" aria-label={ariaLabel} className="zbars">
      {rows.map((r, i) => {
        const v = r.value ?? 0;
        const color = r.highlight ? "var(--brand)" : v >= 0 ? "var(--series-stock)" : "var(--series-spy)";
        return (
          <div key={r.label} className={"zrow" + (hover === i ? " on" : "")} tabIndex={0}
            onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(i)} onBlur={() => setHover(null)}>
            <div className="zlabel">{r.label}</div>
            <div className="ztrack">
              <div className="zzero" style={{ left: pos(0) + "%" }} />
              {r.value !== null && (
                <div className="zbar" style={{ left: Math.min(pos(0), pos(v)) + "%", width: Math.max(Math.abs(pos(v) - pos(0)), 0.6) + "%", background: color }} />
              )}
              {r.ci && (
                <div className="zci" style={{ left: pos(r.ci[0]) + "%", width: pos(r.ci[1]) - pos(r.ci[0]) + "%" }} />
              )}
            </div>
            <div className="zval tnum">{r.value === null ? "n/a" : fmt(r.value)}</div>
            {hover === i && (r.ci || r.note) && (
              <div className="tooltip" style={{ right: 0, top: "100%" }}>
                {r.ci && <div className="tnum">95% CI: {fmt(r.ci[0])} to {fmt(r.ci[1])}</div>}
                {r.note && <div className="muted">{r.note}</div>}
              </div>
            )}
          </div>
        );
      })}
      <div className="zrow axis"><div className="zlabel" /><div className="ztrack"><span style={{ left: pos(0) + "%" }}>0 = same as SPY</span></div><div className="zval" /></div>
    </div>
  );
}

function niceTicks(lo: number, hi: number, n: number): number[] {
  const span = hi - lo, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => span / s <= n) ?? raw;
  const out: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) out.push(+t.toFixed(10));
  return out;
}
