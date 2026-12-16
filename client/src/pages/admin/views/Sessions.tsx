import type { SessionSummary, StoredEvent } from "@shared/analytics";
import { SOURCE_KINDS } from "@shared/analytics";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Card, clock, countryName, Empty, flag, fmtDur, pageName, Skeleton, srcColor, useAdminQuery } from "../ui";
import { describe, EVENT_META } from "./Live";

const shift = (day: string, d: number) => {
  const x = new Date(day + "T12:00:00Z");
  x.setUTCDate(x.getUTCDate() + d);
  return x.toISOString().slice(0, 10);
};

export function Sessions({ today, timezone }: { today: string; timezone: string }) {
  const [day, setDay] = useState(today);
  const [source, setSource] = useState("");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const params = new URLSearchParams({ day, ...(source && { source }), ...(debounced && { q: debounced }) });
  const query = useAdminQuery<{ day: string; total: number; sessions: SessionSummary[] }>(
    ["sessions", day, source, debounced],
    `/api/admin/sessions?${params}`,
    day === today ? 15_000 : undefined
  );
  const data = query.data;

  return (
    <>
      <div className="adm-toolbar">
        <div className="adm-seg">
          <button aria-label="Previous day" onClick={() => setDay(shift(day, -1))}>
            <ChevronLeft size={14} />
          </button>
          <input
            className="adm-date"
            style={{ border: 0, height: 26 }}
            type="date"
            value={day}
            max={today}
            onChange={e => e.target.value && setDay(e.target.value)}
            aria-label="Day"
          />
          <button aria-label="Next day" disabled={day >= today} onClick={() => day < today && setDay(shift(day, 1))}>
            <ChevronRight size={14} />
          </button>
        </div>
        <div className="adm-seg" role="group" aria-label="Source filter">
          <button aria-pressed={!source} onClick={() => setSource("")}>
            All
          </button>
          {SOURCE_KINDS.map(s => (
            <button key={s} aria-pressed={source === s} onClick={() => setSource(s)}>
              <span className="adm-dot" style={{ background: srcColor(s), display: "inline-block", marginRight: 6 }} />
              {s}
            </button>
          ))}
        </div>
        <input
          className="adm-input"
          placeholder="Search page, country, browser, referrer…"
          value={q}
          onChange={e => setQ(e.target.value)}
          aria-label="Search sessions"
        />
        <span className="adm-note" style={{ marginLeft: "auto" }}>
          {data ? `${data.total} session${data.total === 1 ? "" : "s"}` : ""}
        </span>
      </div>

      <Card>
        {!data ? (
          <Skeleton h={300} />
        ) : data.sessions.length ? (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Visitor</th>
                  <th style={{ textAlign: "left" }}>Source</th>
                  <th style={{ textAlign: "left" }}>Landing → exit</th>
                  <th>Pages</th>
                  <th>Inputs</th>
                  <th>Duration</th>
                  <th>Started</th>
                </tr>
              </thead>
              <tbody>
                {data.sessions.map(s => (
                  <tr key={s.sid} className="clickable" onClick={() => setOpen(s.sid)}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span className="adm-flag" style={{ fontSize: 18 }}>{flag(s.country)}</span>
                        <div>
                          <div>
                            {countryName(s.country)}{" "}
                            {s.live && <span className="adm-pulse" style={{ display: "inline-block", marginLeft: 4 }} />}{" "}
                            {s.newVisitor && <span className="adm-chip new">new</span>}
                          </div>
                          <div className="adm-note">
                            {s.device} · {s.browser} · {s.os}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ textAlign: "left" }}>
                      <div className="adm-session-src">
                        <span className="adm-dot" style={{ background: srcColor(s.source) }} />
                        <div>
                          <div>{s.sourceName}</div>
                          <div className="adm-note">{s.utmCampaign ? `campaign: ${s.utmCampaign}` : s.source}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ textAlign: "left" }}>
                      <span className="adm-path">{s.landing}</span>
                      {s.exit !== s.landing && (
                        <>
                          <span className="adm-muted"> → </span>
                          <span className="adm-path">{s.exit}</span>
                        </>
                      )}
                    </td>
                    <td>{s.pageviews}</td>
                    <td>{s.interactions}</td>
                    <td>{fmtDur(s.durationSec)}</td>
                    <td className="adm-muted">{clock(s.start, timezone)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty text="No sessions match" />
        )}
      </Card>
      {open && <SessionDrawer sid={open} day={day} timezone={timezone} onClose={() => setOpen(null)} />}
    </>
  );
}

interface Detail {
  summary: SessionSummary;
  context: StoredEvent | null;
  events: StoredEvent[];
  visitorSessionsToday: number;
}

export function SessionDrawer({ sid, day, timezone, onClose }: { sid: string; day?: string; timezone: string; onClose: () => void }) {
  const url = `/api/admin/session/${sid}${day ? `?day=${day}` : ""}`;
  const q = useAdminQuery<Detail>(["session", sid, day], url, 10_000);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const d = q.data;
  const ctx = d?.context;
  const events = (d?.events ?? []).filter(e => e.type !== "heartbeat");

  return (
    <>
      <motion.div className="adm-scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
      <motion.aside
        className="adm-drawer"
        role="dialog"
        aria-label="Session journey"
        initial={{ x: 60, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 34 }}
      >
        <div className="adm-drawer-head">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div className="adm-note">Session journey</div>
            <button className="adm-iconbtn" style={{ height: 30 }} onClick={onClose} aria-label="Close">
              <X />
            </button>
          </div>
          {d ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
                <span style={{ fontSize: 28 }}>{flag(d.summary.country)}</span>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.02em" }}>
                    {countryName(d.summary.country)} visitor
                  </div>
                  <div className="adm-note">
                    {d.summary.device} · {d.summary.browser} · {d.summary.os}
                    {ctx?.screen && ` · ${ctx.screen}`}
                    {ctx?.lang && ` · ${ctx.lang}`}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
                <span className="adm-chip">
                  <span className="adm-dot" style={{ background: srcColor(d.summary.source) }} />
                  {d.summary.source}
                  {d.summary.sourceName !== d.summary.source && ` · ${d.summary.sourceName}`}
                </span>
                {d.summary.refHost && <span className="adm-chip">via {d.summary.refHost}</span>}
                {ctx?.utmCampaign && <span className="adm-chip">campaign {ctx.utmCampaign}</span>}
                {ctx?.utmMedium && <span className="adm-chip">medium {ctx.utmMedium}</span>}
                {ctx?.utmTerm && <span className="adm-chip">term {ctx.utmTerm}</span>}
                {d.summary.newVisitor ? <span className="adm-chip new">first visit</span> : <span className="adm-chip">returning</span>}
                {d.summary.live && <span className="adm-chip new">● online</span>}
                {ctx?.tz && <span className="adm-chip">{ctx.tz}</span>}
              </div>
              <div className="adm-facts">
                <div className="adm-fact">
                  <span>Duration</span>
                  <b>{fmtDur(d.summary.durationSec)}</b>
                </div>
                <div className="adm-fact">
                  <span>Pages</span>
                  <b>{d.summary.pageviews}</b>
                </div>
                <div className="adm-fact">
                  <span>Calculator inputs</span>
                  <b>{d.summary.interactions}</b>
                </div>
              </div>
            </>
          ) : (
            <Skeleton h={130} />
          )}
        </div>
        <div className="adm-drawer-body">
          {ctx?.ref && (
            <div className="adm-note" style={{ marginBottom: 14, wordBreak: "break-all" }}>
              Referrer: {ctx.ref}
            </div>
          )}
          {d && !events.length && <Empty />}
          <div className="adm-tl">
            {events.map((e, i) => {
              const M = EVENT_META[e.type] ?? EVENT_META.heartbeat;
              const gap = i ? (e.t - events[i - 1].t) / 1000 : 0;
              return (
                <div key={i} className={`adm-tl-item ${e.type === "pageview" ? "pv" : ""}`}>
                  <div className="adm-tl-dot">
                    <M.icon />
                  </div>
                  <div className="adm-tl-title">{describe(e)}</div>
                  <div className="adm-tl-meta">
                    {clock(e.t, timezone)}
                    {gap >= 1 && ` · +${fmtDur(gap)}`}
                    {e.type === "pageview" && ` · ${e.path}`}
                  </div>
                </div>
              );
            })}
          </div>
          {d && (
            <div className="adm-note" style={{ marginTop: 8 }}>
              Visitor {d.summary.vid.slice(0, 8)} · {d.visitorSessionsToday} session{d.visitorSessionsToday === 1 ? "" : "s"} that day
            </div>
          )}
        </div>
      </motion.aside>
    </>
  );
}
