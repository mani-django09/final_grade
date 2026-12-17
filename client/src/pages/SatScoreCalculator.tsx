import { useState } from "react";
import { type Faq } from "@/components/GpaShared";
import { useSeo } from "@/hooks/useSeo";
import { useCountUp } from "@/hooks/useCountUp";
import { useHighlightOnChange } from "@/hooks/useHighlightOnChange";
import {
  SAT_SECTIONS, SECTION_MARGIN, estimateSatScore, estimateSectionScore,
  type SatPath, type SatSectionId,
} from "@shared/satScore";
import CalcPage, { FaqList, appSchema, faqSchema } from "@/components/CalcPage";

const PATH = "/sat-score-calculator";
const SECTION_IDS: SatSectionId[] = ["rw", "math"];

const faqs: Faq[] = [
  {
    question: "How is the digital SAT scored?",
    answer: "The digital SAT has two sections, Reading & Writing and Math, each split into two modules. Each section is scored from 200 to 800 and the two add up to a total of 400 to 1600. There is no penalty for wrong answers, so a blank answer scores nothing and a guess can only help.",
  },
  {
    question: "Is the digital SAT adaptive?",
    answer: "Yes, section by section. How you do on Module 1 decides whether Module 2 is easier or harder. A harder Module 2 opens up the top of the score range, while an easier one lowers the ceiling. That's why the same number of correct answers can give different scores, and why this calculator asks how Module 2 felt.",
  },
  {
    question: "How accurate is this SAT score calculator?",
    answer: "It's an estimate, and the result is shown as a range for that reason. College Board doesn't publish a raw-to-scaled conversion for the digital SAT because the exact conversion comes from equating and varies by test form. This calculator uses approximate conversions drawn from published samples, so expect to land within roughly 30 points per section. For an official number, take a full practice test in College Board's Bluebook app.",
  },
  {
    question: "How many questions can I miss and still get a 1500?",
    answer: "Roughly 10 to 12 questions across the whole test, for example about 6 missed in Reading & Writing and 5 in Math, assuming you got the harder Module 2 in both sections. Run your practice numbers through the calculator above to see where you land. Treat anything within 30 points of a target as a toss-up.",
  },
  {
    question: "What is a good SAT score?",
    answer: "The national average is around 1000 to 1050. A 1200 puts you comfortably above average, 1400 or more is competitive at many selective colleges, and 1500 or more is common among admits to the most selective schools. What counts as good depends on the colleges you're applying to, so check the middle 50% range on each school's admissions page.",
  },
  {
    question: "Does a harder Module 2 mean I did well?",
    answer: "Usually it means you did well on Module 1, since that's what routes you to the harder module. It raises your score ceiling, but you still have to answer its questions correctly. How College Board weights individual questions isn't public, so this calculator simply uses a higher score curve for the harder path. Use Auto, or pick the module you actually got.",
  },
];

export default function SatScoreCalculator() {
  useSeo({
    title: "SAT Score Calculator – Estimate Your Digital SAT Score",
    description: "Free SAT score calculator for the digital SAT. Enter correct answers per module for Reading & Writing and Math to estimate your 400–1600 score as a range.",
    path: PATH,
    keywords: "sat score calculator, digital sat score calculator, sat calculator, sat raw score to scaled score, how is the sat scored",
  });

  const [m1, setM1] = useState<Record<SatSectionId, string>>({ rw: "", math: "" });
  const [m2, setM2] = useState<Record<SatSectionId, string>>({ rw: "", math: "" });
  const [path, setPath] = useState<Record<SatSectionId, SatPath>>({ rw: "auto", math: "auto" });

  const n = (s: string) => (s.trim() === "" ? 0 : parseFloat(s) || 0);
  const hasInput = SECTION_IDS.some(id => m1[id].trim() !== "" || m2[id].trim() !== "");

  const rw = estimateSectionScore("rw", n(m1.rw), n(m2.rw), path.rw);
  const math = estimateSectionScore("math", n(m1.math), n(m2.math), path.math);
  const total = estimateSatScore(rw, math);

  const animTotal = useCountUp(total.total);
  const flash = useHighlightOnChange(`${total.total}`, 950);
  const est = { rw, math };

  const reset = () => { setM1({ rw: "", math: "" }); setM2({ rw: "", math: "" }); setPath({ rw: "auto", math: "auto" }); };

  return (
    <CalcPage
      path="/sat-score-calculator"
      title="SAT Score Calculator"
      lead={<>Enter how many questions you got right in each module of a digital SAT practice test. The SAT score calculator
        estimates your Reading and Writing and Math section scores and your 400–1600 total, with a realistic range.</>}
      related={["/ap-score-calculator", "/high-school-gpa-calculator", "/gpa-calculator"]}
      toc={[
        { id: "calculator", label: "SAT score calculator" },
        { id: "formula", label: "How the SAT is scored" },
        { id: "examples", label: "Worked example" },
        { id: "adaptive", label: "Why Module 1 matters" },
        { id: "benchmarks", label: "What a score means" },
        { id: "faq", label: "FAQ" },
      ]}
      schema={[appSchema("SAT Score Calculator", PATH, "Estimate a digital SAT score from correct answers in each Reading and Writing and Math module."), faqSchema(faqs)]}
    >
      <style>{`
        .sat-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
        .sat-card { background: #fafaf9; border: 1px solid #eeeeec; border-radius: 12px; padding: 14px; }
        .sat-card h3 { margin: 0 0 12px; font-size: 0.95rem; font-weight: 700; color: #111; }
        .sat-card label { display: block; font-size: 0.72rem; font-weight: 600; color: #6b7280; margin-bottom: 6px; }
        .sat-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
        .sat-sec-score { background: #fff; border: 1px solid #eeeeec; border-radius: 10px; padding: 8px 12px; }
        .sat-sec-score b { display: block; font-size: 1.15rem; font-weight: 700; font-variant-numeric: tabular-nums; color: #111; }
        .sat-sec-score span { font-size: 0.64rem; color: #6b7280; text-transform: uppercase; letter-spacing: 0.04em; }
        .sat-total { font-size: 2.5rem; font-weight: 800; line-height: 1; letter-spacing: -0.04em; margin: 0; font-variant-numeric: tabular-nums; }
        .sat-total small { font-size: 0.95rem; font-weight: 600; color: #9ca3af; margin-left: 4px; letter-spacing: 0; }
        @media (max-width: 720px) { .sat-grid { grid-template-columns: 1fr; } .sat-total { font-size: 2.1rem; } }
      `}</style>

      <section id="calculator" style={{ scrollMarginTop: 80 }}>
        <div className="dc-panel">
          <div className="dc-panel-head">
            <div>
              <h2 className="dc-panel-title">Correct answers per module</h2>
              <p className="dc-hint">Reading &amp; Writing: 27 questions per module · Math: 22 per module</p>
            </div>
          </div>

          <div className="sat-grid">
            {SECTION_IDS.map(id => {
              const q = SAT_SECTIONS[id].moduleQuestions;
              const e = est[id];
              return (
                <div key={id} className="sat-card">
                  <h3>{SAT_SECTIONS[id].label}</h3>
                  <div className="sat-fields">
                    <div>
                      <label htmlFor={`${id}-m1`}>Module 1 (of {q})</label>
                      <input id={`${id}-m1`} type="number" inputMode="numeric" min="0" max={q} step="1" className="dc-input" placeholder="0"
                        value={m1[id]} onChange={ev => setM1(s => ({ ...s, [id]: ev.target.value }))} />
                    </div>
                    <div>
                      <label htmlFor={`${id}-m2`}>Module 2 (of {q})</label>
                      <input id={`${id}-m2`} type="number" inputMode="numeric" min="0" max={q} step="1" className="dc-input" placeholder="0"
                        value={m2[id]} onChange={ev => setM2(s => ({ ...s, [id]: ev.target.value }))} />
                    </div>
                  </div>
                  <label htmlFor={`${id}-path`}>Module 2 difficulty</label>
                  <select id={`${id}-path`} className="dc-select" value={path[id]} onChange={ev => setPath(s => ({ ...s, [id]: ev.target.value as SatPath }))}>
                    <option value="auto">Auto (from Module 1)</option>
                    <option value="harder">Harder module</option>
                    <option value="easier">Easier module</option>
                  </select>
                  {hasInput && (
                    <div className="sat-sec-score" style={{ marginTop: 12 }}>
                      <b>{e.score}</b>
                      <span>Est. section score · {e.correct}/{e.total} correct · {e.path} Module 2</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="dc-actions">
            <button onClick={reset} className="dc-clear" style={{ flex: 1 }}>Clear scores</button>
          </div>

          {hasInput ? (
            <div className={`dc-result ${flash}`} aria-live="polite">
              <div className="dc-res-top">
                <div>
                  <p className="dc-res-label">Estimated SAT score</p>
                  <p className="sat-total">{Math.round(animTotal)}<small>/ 1600</small></p>
                </div>
                <div className="dc-letter" style={{ flexDirection: "column", alignItems: "flex-start", gap: 2 }}>
                  <b style={{ fontSize: "1rem" }}>{total.low}–{total.high}</b>
                  <span>likely range</span>
                </div>
              </div>
              <div className="dc-track">
                <div className="dc-fill" style={{ width: `${((total.total - 400) / 1200) * 100}%` }} />
              </div>
              <div className="dc-chips" style={{ gridTemplateColumns: "1fr 1fr" }}>
                <div className="dc-chip"><b>{rw.score}</b><span>Reading &amp; Writing</span></div>
                <div className="dc-chip"><b>{math.score}</b><span>Math</span></div>
              </div>
              <p className="dc-res-note">
                An estimate, not an official score: College Board doesn't publish raw-to-scaled conversions. Each section is shown ±{SECTION_MARGIN} points.
              </p>
            </div>
          ) : (
            <div className="dc-empty">Enter your correct answers for at least one module to see your estimated SAT score.</div>
          )}
        </div>
        <p className="dc-micro">Nothing is stored. Everything is worked out in your browser.</p>
      </section>

      <h2 id="formula">How the digital SAT is scored</h2>
      <p>
        The digital SAT has two sections, each split into two modules. Each section is scored from 200 to 800 and the two
        are added for your total. There's no penalty for wrong answers, so only the number you get right counts.
      </p>
      <div className="fgc-formula">Total score = Reading and Writing (200–800) + Math (200–800)</div>
      <div className="fgc-table-wrap">
        <table className="fgc-table">
          <thead><tr><th>Section</th><th>Modules</th><th>Questions</th><th>Score</th></tr></thead>
          <tbody>
            <tr><td>Reading and Writing</td><td>2</td><td>27 + 27 = 54</td><td>200–800</td></tr>
            <tr><td>Math</td><td>2</td><td>22 + 22 = 44</td><td>200–800</td></tr>
            <tr><td>Total</td><td>4</td><td>98</td><td>400–1600</td></tr>
          </tbody>
        </table>
      </div>

      <h3 id="examples">Example: the Math section</h3>
      <div className="fgc-steps">
        <p>Module 1: 19 of 22 correct → routed to the harder Module 2</p>
        <p>Module 2: 17 of 22 correct</p>
        <p>36 of 44 correct overall → estimated Math score of about 730</p>
      </div>
      <p>
        College Board doesn't publish an exact raw-to-scaled table for the adaptive test, so the SAT score calculator
        gives an estimate and a range. Expect the real score to land within a few dozen points of it.
      </p>

      <h2 id="adaptive">Why Module 1 matters so much</h2>
      <p>
        Your Module 1 result decides how hard Module 2 is. Do well and you get the harder second module, which raises the
        ceiling on your score. Miss too many and you get the easier one, which caps it. Two students with the same number
        of correct answers can end up with different scores for this reason, so treat Module 1 as the part of the test you
        can least afford to rush.
      </p>

      <h2 id="benchmarks">What an SAT score means</h2>
      <div className="fgc-table-wrap">
        <table className="fgc-table">
          <thead><tr><th>Total score</th><th>Roughly means</th></tr></thead>
          <tbody>
            <tr><td>1500+</td><td>Common among admits to the most selective colleges</td></tr>
            <tr><td>1400–1490</td><td>Competitive at many selective colleges</td></tr>
            <tr><td>1200–1390</td><td>Well above the national average</td></tr>
            <tr><td>1000–1190</td><td>Around the national average</td></tr>
            <tr><td>Below 1000</td><td>Room to grow; many colleges are test-optional</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        Compare your estimate with the middle 50% SAT range on each college's own admissions page, since expectations
        vary a lot from school to school.
      </p>

      <h2 id="faq">Frequently asked questions</h2>
      <FaqList items={faqs} />
    </CalcPage>
  );
}
