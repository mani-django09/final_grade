import type { Overview } from "@shared/analytics";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import type { Range } from "../Admin";
import { BarList, Card, countryName, flag, fmtNum, fmtPct, useAdminQuery } from "../ui";
import { Loading } from "./Overview";

const DEVICE_ICON = { Desktop: Monitor, Mobile: Smartphone, Tablet } as const;
const langName = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["en"], { type: "language" }) : null;

export function Audience({ range }: { range: Range }) {
  const q = useAdminQuery<Overview>(["overview", range.from, range.to], `/api/admin/overview?from=${range.from}&to=${range.to}`, 60_000);
  const d = q.data;
  if (!d) return <Loading />;
  const devTotal = d.devices.reduce((a, r) => a + r.count, 0) || 1;
  const nv = d.kpis.newVisitorRate;

  return (
    <div className="adm-grid">
      <Card className="c-7" title="Countries" sub="From the visitor's time zone (or the CDN's country header, when present)">
        <BarList
          rows={d.countries}
          limit={20}
          color="var(--s-ai)"
          render={r => (
            <>
              <span className="adm-flag">{flag(r.key)}</span>
              <span>{countryName(r.key)}</span>
            </>
          )}
        />
      </Card>

      <div className="c-5" style={{ display: "grid", gap: 16, alignContent: "start" }}>
        <Card title="Devices">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {(["Desktop", "Mobile", "Tablet"] as const).map(k => {
              const n = d.devices.find(r => r.key === k)?.count ?? 0;
              const Icon = DEVICE_ICON[k];
              return (
                <div key={k} className="adm-fact" style={{ padding: 14 }}>
                  <Icon size={18} color="var(--ink-2)" />
                  <b style={{ display: "block", fontSize: 24, marginTop: 8, letterSpacing: "-0.03em" }}>{fmtPct(n / devTotal)}</b>
                  <span>
                    {k} · {fmtNum(n)}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
        <Card title="New vs returning" sub="Share of sessions">
          <div style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", gap: 2 }}>
            <div style={{ width: `${nv * 100}%`, background: "var(--accent)", borderRadius: 4 }} />
            <div style={{ flex: 1, background: "var(--s-organic)", borderRadius: 4 }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 13 }}>
            <span>
              <span className="adm-dot" style={{ background: "var(--accent)", display: "inline-block", marginRight: 6 }} />
              New <b>{fmtPct(nv)}</b>
            </span>
            <span>
              <span className="adm-dot" style={{ background: "var(--s-organic)", display: "inline-block", marginRight: 6 }} />
              Returning <b>{fmtPct(1 - nv)}</b>
            </span>
          </div>
        </Card>
        <Card title="Languages">
          <BarList
            rows={d.languages}
            limit={5}
            color="var(--s-paid)"
            render={r => <span>{langName?.of(r.key) ?? r.key}</span>}
          />
        </Card>
      </div>

      <Card className="c-4" title="Browsers">
        <BarList rows={d.browsers} color="var(--s-organic)" />
      </Card>
      <Card className="c-4" title="Operating systems">
        <BarList rows={d.os} color="var(--s-referral)" />
      </Card>
      <Card className="c-4" title="Screen sizes">
        <BarList rows={d.screens} color="var(--s-social)" />
      </Card>
    </div>
  );
}
