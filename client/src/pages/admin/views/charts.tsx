import type { SeriesPoint, SourceKind } from "@shared/analytics";
import { SOURCE_KINDS } from "@shared/analytics";
import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtNum, fmtPct, Seg, SOURCE_HEX } from "../ui";

const axis = { stroke: "#6c7383", fontSize: 11, tickLine: false, axisLine: false } as const;

function bucketLabel(b: string, long = false) {
  if (b.length > 10) {
    const h = Number(b.slice(11));
    const s = `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;
    return long ? `${s} – ${((h + 1) % 12) || 12}${h + 1 < 12 || h + 1 === 24 ? "am" : "pm"}` : s;
  }
  return new Date(b + "T12:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    weekday: long ? "short" : undefined,
    timeZone: "UTC",
  });
}

type Metric = "sources" | "pageviews" | "visitors";

export function TrafficChart({ series, height = 300 }: { series: SeriesPoint[]; height?: number }) {
  const [metric, setMetric] = useState<Metric>("sources");
  const present = useMemo(
    () => SOURCE_KINDS.filter(k => series.some(p => (p.bySource[k] ?? 0) > 0)),
    [series]
  );
  const [hidden, setHidden] = useState<Set<SourceKind>>(new Set());
  const data = series.map(p => ({
    bucket: p.bucket,
    pageviews: p.pageviews,
    visitors: p.visitors,
    sessions: p.sessions,
    ...Object.fromEntries(SOURCE_KINDS.map(k => [k, hidden.has(k) ? 0 : p.bySource[k] ?? 0])),
  }));
  const shown = present.filter(k => !hidden.has(k));

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        {metric === "sources" ? (
          <div className="adm-legend">
            {present.map(k => (
              <button
                key={k}
                aria-pressed={!hidden.has(k)}
                onClick={() => {
                  const next = new Set(hidden);
                  if (next.has(k)) next.delete(k);
                  else next.add(k);
                  setHidden(next);
                }}
              >
                <span className="adm-dot" style={{ background: SOURCE_HEX[k] }} />
                {k}
              </button>
            ))}
            {!present.length && <span className="adm-muted">Sessions by source</span>}
          </div>
        ) : (
          <div className="adm-legend">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span className="adm-dot" style={{ background: "#c8f560" }} />
              {metric === "pageviews" ? "Pageviews" : "Unique visitors"}
            </span>
          </div>
        )}
        <Seg<Metric>
          value={metric}
          onChange={setMetric}
          options={[
            { value: "sources", label: "Sessions by source" },
            { value: "pageviews", label: "Pageviews" },
            { value: "visitors", label: "Visitors" },
          ]}
        />
      </div>
      <div style={{ height }}>
        <ResponsiveContainer>
          <AreaChart data={data} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
            <defs>
              {SOURCE_KINDS.map(k => (
                <linearGradient key={k} id={`g-${k.replace(/\s/g, "")}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor={SOURCE_HEX[k]} stopOpacity={0.55} />
                  <stop offset="1" stopColor={SOURCE_HEX[k]} stopOpacity={0.12} />
                </linearGradient>
              ))}
              <linearGradient id="g-single" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#c8f560" stopOpacity={0.35} />
                <stop offset="1" stopColor="#c8f560" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#262b36" vertical={false} />
            <XAxis dataKey="bucket" tickFormatter={b => bucketLabel(b)} minTickGap={24} {...axis} />
            <YAxis allowDecimals={false} tickFormatter={fmtNum} width={48} {...axis} />
            <Tooltip
              cursor={{ stroke: "#a3a9b6", strokeDasharray: "3 3" }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as (typeof data)[number];
                return (
                  <div className="adm-tip">
                    <div className="adm-tip-title">{bucketLabel(String(label), true)}</div>
                    {metric === "sources" ? (
                      <>
                        {[...shown].reverse().map(k => (
                          <div className="adm-tip-row" key={k}>
                            <span className="adm-dot" style={{ background: SOURCE_HEX[k] }} />
                            {k}
                            <b>{fmtNum((row as unknown as Record<string, number>)[k] ?? 0)}</b>
                          </div>
                        ))}
                        <div className="adm-tip-row adm-tip-total">
                          Sessions <b>{fmtNum(row.sessions)}</b>
                        </div>
                      </>
                    ) : (
                      <div className="adm-tip-row">
                        <span className="adm-dot" style={{ background: "#c8f560" }} />
                        {metric === "pageviews" ? "Pageviews" : "Visitors"}
                        <b>{fmtNum(row[metric])}</b>
                      </div>
                    )}
                  </div>
                );
              }}
            />
            {metric === "sources" ? (
              shown.map(k => (
                <Area
                  key={k}
                  type="monotone"
                  dataKey={k}
                  stackId="1"
                  stroke={SOURCE_HEX[k]}
                  strokeWidth={2}
                  fill={`url(#g-${k.replace(/\s/g, "")})`}
                  animationDuration={700}
                />
              ))
            ) : (
              <Area type="monotone" dataKey={metric} stroke="#c8f560" strokeWidth={2} fill="url(#g-single)" animationDuration={700} />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function MinuteBars({ values }: { values: number[] }) {
  const data = values.map((v, i) => ({ m: values.length - 1 - i, v }));
  return (
    <div style={{ height: 120 }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap={2}>
          <XAxis dataKey="m" hide reversed={false} />
          <Tooltip
            cursor={{ fill: "rgba(255,255,255,0.04)" }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <div className="adm-tip" style={{ minWidth: 0 }}>
                  <div className="adm-tip-title">{payload[0].payload.m === 0 ? "This minute" : `${payload[0].payload.m} min ago`}</div>
                  <div className="adm-tip-row">
                    Pageviews <b>{payload[0].value as number}</b>
                  </div>
                </div>
              ) : null
            }
          />
          <Bar dataKey="v" fill="#c8f560" radius={[4, 4, 0, 0]} minPointSize={2} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SEQ = ["#191d26", "#16243a", "#1b3f6e", "#1f5fa8", "#338ced", "#84b9f3"];

export function Heatmap({ heat }: { heat: number[][] }) {
  const max = Math.max(1, ...heat.flat());
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null);
  const hourLbl = (h: number) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`;
  return (
    <div>
      <div className="adm-heat" onMouseLeave={() => setHover(null)}>
        <div />
        {Array.from({ length: 24 }, (_, h) => (
          <div key={h} className="adm-heat-hr">
            {h % 3 === 0 ? hourLbl(h) : ""}
          </div>
        ))}
        {heat.map((row, d) => (
          <Row key={d} d={d} row={row} max={max} onHover={setHover} />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12, gap: 12 }}>
        <span className="adm-note">
          {hover
            ? `${DAYS[hover.d]} ${hourLbl(hover.h)}m – ${hourLbl((hover.h + 1) % 24)}m · ${heat[hover.d][hover.h]} sessions`
            : "Hover a cell for the exact count"}
        </span>
        <span className="adm-note" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          Fewer
          {SEQ.slice(1).map(c => (
            <i key={c} style={{ width: 12, height: 12, borderRadius: 3, background: c, display: "inline-block" }} />
          ))}
          More
        </span>
      </div>
    </div>
  );
}
function Row({ d, row, max, onHover }: { d: number; row: number[]; max: number; onHover: (x: { d: number; h: number }) => void }) {
  return (
    <>
      <div className="adm-heat-lbl">{DAYS[d]}</div>
      {row.map((v, h) => {
        const level = v === 0 ? 0 : Math.min(5, 1 + Math.floor((v / max) * 4.999));
        return (
          <div
            key={h}
            className="adm-heat-cell"
            style={{ background: SEQ[level] }}
            onMouseEnter={() => onHover({ d, h })}
            aria-label={`${DAYS[d]} ${h}:00, ${v} sessions`}
          />
        );
      })}
    </>
  );
}

export function Funnel({ steps }: { steps: { label: string; count: number }[] }) {
  const top = steps[0]?.count || 0;
  return (
    <div className="adm-funnel">
      {steps.map((s, i) => {
        const pct = top ? s.count / top : 0;
        const prev = i ? steps[i - 1].count : 0;
        return (
          <div className="adm-funnel-row" key={s.label}>
            <div className="adm-funnel-label">{s.label}</div>
            <div className="adm-funnel-track">
              <div className="adm-funnel-fill" style={{ width: `${Math.max(pct * 100, s.count ? 4 : 0)}%`, opacity: 1 - i * 0.14 }}>
                {pct >= 0.18 ? fmtPct(pct) : ""}
              </div>
            </div>
            <div className="adm-funnel-val">
              {fmtNum(s.count)}
              <small>{i ? (prev ? `${fmtPct(s.count / prev)} of prev` : "—") : "100%"}</small>
            </div>
          </div>
        );
      })}
    </div>
  );
}
