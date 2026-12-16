import type { LiveSnapshot, StoredEvent } from "@shared/analytics";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Copy,
  Eye,
  Heart,
  LogIn,
  LogOut as Leave,
  MousePointerClick,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BarList, Card, countryName, Empty, flag, fmtDur, fmtNum, pageName, Skeleton, srcColor, timeAgo } from "../ui";
import { MinuteBars } from "./charts";
import { SessionDrawer } from "./Sessions";

export const EVENT_META: Record<string, { icon: typeof Eye; verb: string }> = {
  session_start: { icon: LogIn, verb: "Arrived" },
  pageview: { icon: Eye, verb: "Viewed" },
  page_leave: { icon: Leave, verb: "Left" },
  click: { icon: MousePointerClick, verb: "Clicked" },
  interact: { icon: SlidersHorizontal, verb: "Changed" },
  copy: { icon: Copy, verb: "Copied" },
  error: { icon: AlertTriangle, verb: "Error" },
  heartbeat: { icon: Heart, verb: "Active" },
};

export function describe(e: StoredEvent) {
  switch (e.type) {
    case "session_start":
      return `Arrived from ${e.sourceName || "Direct"}${e.refHost && e.refHost !== e.sourceName ? ` (${e.refHost})` : ""}`;
    case "pageview":
      return `Viewed ${pageName(e.path)}`;
    case "page_leave":
      return `Left ${pageName(e.path)} after ${fmtDur((e.activeMs ?? 0) / 1000)} · scrolled ${e.scroll ?? 0}%`;
    case "click":
      return e.outbound ? `Opened external link ${e.href}` : `Clicked “${e.label || e.href}”`;
    case "interact":
      return `Set ${e.label}${e.value ? ` → ${e.value}` : ""}`;
    case "copy":
      return `Copied “${e.label}”`;
    case "error":
      return `JS error: ${e.label}`;
    default:
      return "Still on the page";
  }
}

export function Live({ data, timezone }: { data?: LiveSnapshot; timezone: string }) {
  const [, tick] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const t = setInterval(() => tick(x => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (!data) return <Skeleton h={400} />;

  return (
    <div className="adm-grid">
      <Card className="c-5">
        <div className="adm-live-hero">
          <div className="adm-orb">
            <div>
              <AnimatePresence mode="popLayout">
                <motion.b
                  key={data.activeVisitors}
                  initial={{ y: 14, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -14, opacity: 0 }}
                  style={{ display: "block", textAlign: "center" }}
                  className="num"
                >
                  {data.activeVisitors}
                </motion.b>
              </AnimatePresence>
              <span>online now</span>
            </div>
          </div>
          <div>
            <div className="adm-note">Today so far</div>
            <div style={{ display: "flex", gap: 22, margin: "4px 0 16px" }}>
              <div>
                <div className="adm-kpi-value num" style={{ fontSize: 26 }}>{fmtNum(data.todayVisitors)}</div>
                <div className="adm-note">visitors</div>
              </div>
              <div>
                <div className="adm-kpi-value num" style={{ fontSize: 26 }}>{fmtNum(data.todayPageviews)}</div>
                <div className="adm-note">pageviews</div>
              </div>
            </div>
            <div className="adm-note" style={{ marginBottom: 6 }}>Pageviews per minute · last 30 min</div>
            <MinuteBars values={data.perMinute} />
          </div>
        </div>
      </Card>

      <Card className="c-4" title="Active pages" sub="Where online visitors are">
        <BarList rows={data.pages} color="var(--accent)" render={r => <span>{pageName(r.key)}</span>} empty="Nobody online right now" />
      </Card>
      <Card className="c-3" title="Arrived via" sub="Online visitors">
        <BarList
          rows={data.sources}
          colorOf={r => srcColor(r.key)}
          render={r => (
            <>
              <span className="adm-dot" style={{ background: srcColor(r.key) }} />
              <span>{r.key}</span>
            </>
          )}
          empty="—"
        />
      </Card>

      <Card className="c-7" title="Activity stream" sub="Every action, newest first · updates every 5 s">
        {data.feed.length ? (
          <div className="adm-feed">
            <AnimatePresence initial={false}>
              {data.feed.map(e => {
                const M = EVENT_META[e.type] ?? EVENT_META.heartbeat;
                return (
                  <motion.div
                    layout
                    key={`${e.sid}-${e.t}-${e.type}-${e.label ?? ""}`}
                    initial={{ opacity: 0, y: -8, backgroundColor: "rgba(200,245,96,0.08)" }}
                    animate={{ opacity: 1, y: 0, backgroundColor: "rgba(200,245,96,0)" }}
                    transition={{ duration: 0.5 }}
                    className="adm-feed-item"
                    style={{ cursor: "pointer" }}
                    onClick={() => setOpen(e.sid)}
                  >
                    <div className="adm-feed-ico" style={e.type === "error" ? { color: "var(--bad)" } : undefined}>
                      <M.icon />
                    </div>
                    <div className="adm-feed-main">
                      <div>{describe(e)}</div>
                      <div>
                        {flag(e.country)} {countryName(e.country)} · {e.device ?? "?"} ·{" "}
                        <span style={{ color: srcColor(e.source ?? "Direct") }}>●</span> {e.source ?? "Direct"} ·{" "}
                        <span className="adm-path" style={{ fontSize: 11 }}>{e.path}</span>
                      </div>
                    </div>
                    <div className="adm-feed-time">{timeAgo(e.t)}</div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        ) : (
          <Empty text="No activity in the last 30 minutes" />
        )}
      </Card>

      <Card className="c-5" title="Online sessions" sub="Click one to replay the journey">
        {data.activeSessions.length ? (
          <div className="adm-feed">
            {data.activeSessions.map(s => (
              <div key={s.sid} className="adm-feed-item" style={{ cursor: "pointer" }} onClick={() => setOpen(s.sid)}>
                <div className="adm-feed-ico" style={{ fontSize: 16 }}>{flag(s.country)}</div>
                <div className="adm-feed-main">
                  <div>
                    {pageName(s.exit)} {s.newVisitor && <span className="adm-chip new">new</span>}
                  </div>
                  <div>
                    <span style={{ color: srcColor(s.source) }}>●</span> {s.sourceName} · {s.device} · {s.browser} · {s.pageviews} pages ·{" "}
                    {s.interactions} inputs
                  </div>
                </div>
                <div className="adm-feed-time">{fmtDur(s.durationSec)}</div>
              </div>
            ))}
          </div>
        ) : (
          <Empty text="Nobody online right now" />
        )}
      </Card>
      {open && <SessionDrawer sid={open} day={undefined} timezone={timezone} onClose={() => setOpen(null)} />}
    </div>
  );
}
