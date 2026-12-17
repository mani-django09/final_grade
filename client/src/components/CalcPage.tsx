import type { ReactNode } from "react";
import { Link } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { ALL_CALCULATORS } from "@/components/CalculatorLinks";
import "@/styles/design-c.css";
import "@/styles/calc-page.css";

type HeaderPage = "final-grade" | "grade-calculator" | "gpa-calculator" | "test-grade-calculator";

export interface TocItem { id: string; label: string; }
export interface Faq { question: string; answer: string; }

const pillLabel = (href: string) => {
  const label = ALL_CALCULATORS.find(c => c.href === href)?.label ?? href;
  return label.replace(/ Calculator$/, " calculator").replace(" Score ", " score ");
};

/**
 * Shared shell for every calculator page: one reading column (title, intro,
 * related-tool pills, then the page's calculator and article), and a slim
 * sidebar listing all the tools and the page's sections.
 */
export default function CalcPage({ path, title, lead, related, toc, headerPage, schema, crumbs, children }: {
  /** This page's path, e.g. "/grade-calculator". */
  path: string;
  /** The H1, which carries the page's target keyword. */
  title: string;
  lead: ReactNode;
  /** Paths of related calculators shown as pills after this page's own; empty for none. */
  related: string[];
  toc: TocItem[];
  headerPage?: HeaderPage;
  /** JSON-LD objects rendered into the page (and baked in by the prerender). */
  schema: object[];
  /** Optional breadcrumb shown above the title. */
  crumbs?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="fgc-page dc-page" style={{ background: "#fff" }}>
      {schema.map((s, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(s) }} />
      ))}

      <Header activePage={headerPage} />

      <div className="fgc-wrap">
        <main className="fgc-main">
          {crumbs}
          <h1 className="fgc-h1">{title}</h1>
          <p className="fgc-lead">{lead}</p>
          {related.length > 0 && (
            <nav className="fgc-pills" aria-label="Related calculators">
              {[path, ...related].map(href => (
                <Link key={href} href={href} className={`fgc-pill${href === path ? " on" : ""}`}>{pillLabel(href)}</Link>
              ))}
            </nav>
          )}
          {children}
        </main>

        <aside className="fgc-side">
          <div className="fgc-side-box">
            <h2>Grade calculators</h2>
            <ul>
              {ALL_CALCULATORS.map(calc => (
                <li key={calc.href}><Link href={calc.href} className={calc.href === path ? "on" : ""}>{calc.label}</Link></li>
              ))}
            </ul>
          </div>
          <div className="fgc-side-box">
            <h2>On this page</h2>
            <ul>
              {toc.map(t => <li key={t.id}><a href={`#${t.id}`}>{t.label}</a></li>)}
            </ul>
          </div>
        </aside>
      </div>

      <Footer />
    </div>
  );
}

/** Native, crawlable FAQ list: every answer is in the HTML, opened on click. */
export function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="fgc-faq">
      {items.map(f => (
        <details key={f.question}>
          <summary>{f.question}</summary>
          <p>{f.answer}</p>
        </details>
      ))}
    </div>
  );
}

/** schema.org helpers so each page states its app and FAQ the same way. */
export const appSchema = (name: string, path: string, description: string) => ({
  "@context": "https://schema.org/",
  "@type": "WebApplication",
  name,
  url: `https://finalgradecalculators.us${path}`,
  description,
  applicationCategory: "EducationalApplication",
  operatingSystem: "Any",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
});

export const faqSchema = (items: Faq[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map(f => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
});

/** The site's US letter-grade scale, as a plain reference table. */
export function LetterGradeTable() {
  const rows = [
    ["A", "93 – 100%", "4.0"], ["A-", "90 – 92%", "3.7"], ["B+", "87 – 89%", "3.3"], ["B", "83 – 86%", "3.0"],
    ["B-", "80 – 82%", "2.7"], ["C+", "77 – 79%", "2.3"], ["C", "73 – 76%", "2.0"], ["C-", "70 – 72%", "1.7"],
    ["D+", "67 – 69%", "1.3"], ["D", "63 – 66%", "1.0"], ["D-", "60 – 62%", "0.7"], ["F", "Below 60%", "0.0"],
  ];
  return (
    <div className="fgc-table-wrap">
      <table className="fgc-table">
        <thead><tr><th>Letter grade</th><th>Percentage</th><th>GPA points</th></tr></thead>
        <tbody>{rows.map(([l, p, g]) => <tr key={l}><td>{l}</td><td>{p}</td><td>{g}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
