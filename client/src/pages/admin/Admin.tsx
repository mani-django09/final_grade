import { excludeThisBrowser, isBrowserExcluded } from "@/lib/tracker";
import type { LiveSnapshot } from "@shared/analytics";
import { useQueryClient } from "@tanstack/react-query";
import { Command } from "cmdk";
import {
  Activity,
  Command as CmdIcon,
  Download,
  FileText,
  KeyRound,
  Globe2,
  LayoutDashboard,
  LogOut,
  Radio,
  RefreshCw,
  Route as RouteIcon,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import "./admin.css";
import { Acquisition } from "./views/Acquisition";
import { Audience } from "./views/Audience";
import { Live } from "./views/Live";
import { OverviewView } from "./views/Overview";
import { PagesView } from "./views/Pages";
import { Sessions } from "./views/Sessions";
import { api, AuthError, fmtNum, useAdminQuery } from "./ui";

type View = "overview" | "live" | "acquisition" | "pages" | "sessions" | "audience";
const VIEWS: { id: View; label: string; icon: typeof Activity; sub: string }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, sub: "Everything at a glance" },
  { id: "live", label: "Live", icon: Radio, sub: "Who's on the site right now" },
  { id: "acquisition", label: "Traffic sources", icon: RouteIcon, sub: "Where visitors come from" },
  { id: "pages", label: "Pages & behavior", icon: FileText, sub: "What they read, click and calculate" },
  { id: "sessions", label: "Visitor journeys", icon: Users, sub: "Every session, step by step" },
  { id: "audience", label: "Audience", icon: Globe2, sub: "Countries, devices and browsers" },
];

export type Range = { from: string; to: string; preset: string };
const PRESETS = [
  { id: "today", label: "Today", days: 0 },
  { id: "yesterday", label: "Yesterday", days: -1 },
  { id: "7d", label: "7D", days: 6 },
  { id: "30d", label: "30D", days: 29 },
  { id: "90d", label: "90D", days: 89 },
];
const shift = (day: string, d: number) => {
  const x = new Date(day + "T12:00:00Z");
  x.setUTCDate(x.getUTCDate() + d);
  return x.toISOString().slice(0, 10);
};
function presetRange(id: string, today: string): Range {
  if (id === "yesterday") return { from: shift(today, -1), to: shift(today, -1), preset: id };
  const p = PRESETS.find(p => p.id === id) ?? PRESETS[2];
  return { from: shift(today, -p.days), to: today, preset: p.id };
}

interface Me {
  authed: boolean;
  configured: boolean;
  timezone: string;
  today: string;
}

export default function Admin() {
  const [me, setMe] = useState<Me | null>(null);
  const refreshMe = useCallback(() => api<Me>("/api/admin/me").then(setMe), []);
  useEffect(() => {
    document.title = "Admin · Final Grade Calculators";
    refreshMe().catch(() => setMe({ authed: false, configured: true, timezone: "", today: "" }));
  }, [refreshMe]);

  if (!me) return <div className="adm" />;
  if (!me.authed) return <Login configured={me.configured} onDone={refreshMe} />;
  return <Dashboard me={me} onLogout={() => setMe({ ...me, authed: false })} />;
}

function Login({ configured, onDone }: { configured: boolean; onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: pw }),
      });
      excludeThisBrowser(true);
      onDone();
    } catch (e) {
      setErr(e instanceof AuthError ? "Wrong password." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="adm">
      <div className="adm-login">
        <form className="adm-login-card" onSubmit={submit}>
          <div className="adm-brand-mark">FG</div>
          <h1>Mission control</h1>
          <p>Visitor activity for finalgradecalculators.us</p>
          {configured ? (
            <>
              <input
                type="password"
                autoFocus
                autoComplete="current-password"
                placeholder="Admin password"
                aria-label="Admin password"
                value={pw}
                onChange={e => setPw(e.target.value)}
              />
              <button className="adm-btn" disabled={busy || !pw}>
                {busy ? "Checking…" : "Enter dashboard"}
              </button>
              {err && <div className="adm-err">{err}</div>}
            </>
          ) : (
            <div className="adm-err">
              The admin panel is switched off. Add <code>ADMIN_PASSWORD=…</code> to the server's environment and restart it.
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

function Dashboard({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const [view, setViewState] = useState<View>(() => {
    const h = location.hash.slice(1) as View;
    return VIEWS.some(v => v.id === h) ? h : "overview";
  });
  const setView = (v: View) => {
    setViewState(v);
    history.replaceState(null, "", `#${v}`);
    window.scrollTo({ top: 0 });
  };
  const [range, setRange] = useState<Range>(() => presetRange("7d", me.today));
  const [cmdOpen, setCmdOpen] = useState(false);
  const [excluded, setExcluded] = useState(isBrowserExcluded());
  const [pwOpen, setPwOpen] = useState(false);
  const qc = useQueryClient();

  const liveQ = useAdminQuery<LiveSnapshot>(["live"], "/api/admin/live", 5000);
  useEffect(() => {
    if (liveQ.error instanceof AuthError) onLogout();
  }, [liveQ.error, onLogout]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen(o => !o);
        return;
      }
      if (e.key === "Escape") setCmdOpen(false);
      const t = e.target as HTMLElement;
      if (t.closest("input,textarea,select,[contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const i = Number(e.key) - 1;
      if (i >= 0 && i < VIEWS.length) setView(VIEWS[i].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function logout() {
    await api("/api/admin/logout", { method: "POST" }).catch(() => {});
    qc.removeQueries({ queryKey: ["admin"] });
    onLogout();
  }
  const exportUrl = `/api/admin/export?from=${range.from}&to=${range.to}`;
  const current = VIEWS.find(v => v.id === view)!;
  const live = liveQ.data;
  const showRange = view !== "live" && view !== "sessions";

  const rangeLabel = useMemo(() => {
    const f = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    return range.from === range.to ? f(range.from) : `${f(range.from)} – ${f(range.to)}`;
  }, [range]);

  return (
    <div className="adm">
      <aside className="adm-rail">
        <div className="adm-brand">
          <div className="adm-brand-mark">FG</div>
          <div>
            <b>Mission control</b>
            <span>finalgradecalculators.us</span>
          </div>
        </div>
        <div className="adm-nav-label">Analytics</div>
        {VIEWS.map((v, i) => (
          <button key={v.id} className="adm-nav" aria-current={view === v.id ? "page" : undefined} onClick={() => setView(v.id)}>
            <v.icon />
            {v.label}
            {v.id === "live" && live ? (
              <span className={`adm-pulse ${live.activeVisitors ? "" : "idle"}`} style={{ marginLeft: "auto" }} />
            ) : (
              <kbd>{i + 1}</kbd>
            )}
          </button>
        ))}
        <div className="adm-rail-foot">
          <div className="adm-toggle" title="Your own visits to the public site are left out of every number">
            Ignore my visits
            <button
              className="adm-switch"
              role="switch"
              aria-checked={excluded}
              aria-label="Ignore my own visits"
              onClick={() => {
                excludeThisBrowser(!excluded);
                setExcluded(!excluded);
              }}
            />
          </div>
          <button className="adm-nav" onClick={() => setPwOpen(true)}>
            <KeyRound />
            Change password
          </button>
          <a className="adm-nav" href={exportUrl} download>
            <Download />
            Export raw events
          </a>
          <button className="adm-nav" onClick={logout}>
            <LogOut />
            Sign out
          </button>
        </div>
      </aside>

      <main className="adm-main">
        <div className="adm-top">
          <div className="adm-title">
            <h1>{current.label}</h1>
            <p>
              {current.sub}
              {showRange && <> · {rangeLabel}</>} · times in {me.timezone}
            </p>
          </div>
          <div className="adm-top-right">
            {showRange && (
              <>
                <div className="adm-seg" role="group" aria-label="Date range">
                  {PRESETS.map(p => (
                    <button key={p.id} aria-pressed={range.preset === p.id} onClick={() => setRange(presetRange(p.id, me.today))}>
                      {p.label}
                    </button>
                  ))}
                </div>
                <input
                  className="adm-date"
                  type="date"
                  aria-label="From"
                  value={range.from}
                  max={range.to}
                  onChange={e => e.target.value && setRange({ ...range, from: e.target.value, preset: "custom" })}
                />
                <input
                  className="adm-date"
                  type="date"
                  aria-label="To"
                  value={range.to}
                  min={range.from}
                  max={me.today}
                  onChange={e => e.target.value && setRange({ ...range, to: e.target.value, preset: "custom" })}
                />
              </>
            )}
            <button className="adm-iconbtn" aria-label="Refresh" title="Refresh" onClick={() => qc.invalidateQueries({ queryKey: ["admin"] })}>
              <RefreshCw />
            </button>
            <button className="adm-iconbtn" onClick={() => setCmdOpen(true)} title="Command menu (Ctrl+K)">
              <CmdIcon /> K
            </button>
            <button className="adm-live-pill" onClick={() => setView("live")}>
              <span className={`adm-pulse ${live?.activeVisitors ? "" : "idle"}`} />
              <span className="num">{fmtNum(live?.activeVisitors ?? 0)}</span> online
            </button>
          </div>
        </div>

        {view === "overview" && <OverviewView range={range} live={live} onOpen={setView} />}
        {view === "live" && <Live data={live} timezone={me.timezone} />}
        {view === "acquisition" && <Acquisition range={range} />}
        {view === "pages" && <PagesView range={range} />}
        {view === "sessions" && <Sessions today={me.today} timezone={me.timezone} />}
        {view === "audience" && <Audience range={range} />}
      </main>

      {pwOpen && <PasswordDialog onClose={() => setPwOpen(false)} />}

      {cmdOpen && (
        <>
          <div className="adm-scrim" onClick={() => setCmdOpen(false)} />
          <Command className="adm-cmd" label="Command menu" loop>
            <Command.Input autoFocus placeholder="Jump to a view, change the range…" />
            <Command.List>
              <Command.Empty>Nothing matches.</Command.Empty>
              <Command.Group heading="Views">
                {VIEWS.map(v => (
                  <Command.Item
                    key={v.id}
                    value={`${v.label} ${v.sub}`}
                    onSelect={() => {
                      setView(v.id);
                      setCmdOpen(false);
                    }}
                  >
                    <v.icon /> {v.label}
                  </Command.Item>
                ))}
              </Command.Group>
              <Command.Group heading="Date range">
                {PRESETS.map(p => (
                  <Command.Item
                    key={p.id}
                    value={`range ${p.label} ${p.id}`}
                    onSelect={() => {
                      setRange(presetRange(p.id, me.today));
                      setCmdOpen(false);
                    }}
                  >
                    <Activity /> Show {p.id === "today" || p.id === "yesterday" ? p.label.toLowerCase() : `last ${p.days + 1} days`}
                  </Command.Item>
                ))}
              </Command.Group>
              <Command.Group heading="Actions">
                <Command.Item
                  onSelect={() => {
                    location.href = exportUrl;
                    setCmdOpen(false);
                  }}
                >
                  <Download /> Export raw events for this range
                </Command.Item>
                <Command.Item onSelect={logout}>
                  <LogOut /> Sign out
                </Command.Item>
              </Command.Group>
            </Command.List>
          </Command>
        </>
      )}
    </div>
  );
}

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== confirm) return setMsg({ ok: false, text: "The new passwords don't match." });
    if (next.length < 6) return setMsg({ ok: false, text: "Use at least 6 characters." });
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/admin/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current, next }),
      });
      setMsg({ ok: true, text: "Password changed. Use the new one next time you sign in." });
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="adm-scrim" onClick={onClose} />
      <form className="adm-login-card adm-dialog" onSubmit={submit} role="dialog" aria-label="Change password">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="adm-brand-mark">
            <KeyRound size={15} />
          </div>
          <h1 style={{ margin: 0, fontSize: 19 }}>Change password</h1>
        </div>
        <p style={{ marginTop: 10 }}>Signs out every other browser that is logged in.</p>
        <div style={{ display: "grid", gap: 10 }}>
          <input type="password" autoFocus autoComplete="current-password" placeholder="Current password" aria-label="Current password" value={current} onChange={e => setCurrent(e.target.value)} />
          <input type="password" autoComplete="new-password" placeholder="New password (6+ characters)" aria-label="New password" value={next} onChange={e => setNext(e.target.value)} />
          <input type="password" autoComplete="new-password" placeholder="Repeat new password" aria-label="Repeat new password" value={confirm} onChange={e => setConfirm(e.target.value)} />
        </div>
        <button className="adm-btn" disabled={busy || !current || !next || !confirm}>
          {busy ? "Saving…" : "Save new password"}
        </button>
        {msg && (
          <div className="adm-err" style={msg.ok ? { color: "var(--good)" } : undefined}>
            {msg.text}
          </div>
        )}
        <button type="button" className="adm-btn" style={{ background: "var(--surface-3)", color: "var(--ink)" }} onClick={onClose}>
          Close
        </button>
      </form>
    </>
  );
}
