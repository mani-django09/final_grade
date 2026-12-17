import { useState } from "react";
import { Link } from "wouter";
import NumInput from "@/components/NumInput";
import { Plus, X, ChevronDown, Target, GraduationCap, RefreshCw, ArrowRight } from "lucide-react";
import { useSeo } from "@/hooks/useSeo";
import { useCountUp } from "@/hooks/useCountUp";
import { useHighlightOnChange } from "@/hooks/useHighlightOnChange";
import {
  calculateGpa, calculateCumulativeGpa, letterForGpa, gradePointsFor, letterForPercentage,
  GRADE_OPTIONS, GRADE_POINTS, LEVEL_LABELS,
  type CourseLevel, type GpaCourse,
} from "@shared/gradeMath";
import CalcPage, { FaqList, appSchema, faqSchema } from "@/components/CalcPage";

interface CourseRow extends GpaCourse {
  id: string;
  name: string;
  level: CourseLevel;
  /** Percent grade as typed, used in Percent mode. */
  pct: string;
}

type GradeMode = "letter" | "percent";

/** Pass / no-pass grades earn credit but no grade points, so GPA skips them. */
const PASS_FAIL = ["P", "NP"];


const blankRow = (): CourseRow => ({
  id: Math.random().toString(36).slice(2, 9),
  name: "",
  grade: "",
  credits: 3,
  level: "regular",
  pct: "",
});

const faqData = [
  {
    question: "What's the difference between weighted and unweighted GPA?",
    answer: "An unweighted GPA caps out at 4.0 and treats every class the same — an A is 4.0 whether it's gym or AP Calculus. A weighted GPA adds bonus points for harder courses: usually +0.5 for Honors and +1.0 for AP or IB, so an A in AP Calc is worth 5.0. That's why weighted GPAs can go above 4.0.",
  },
  {
    question: "How do credit hours affect my GPA?",
    answer: "Heavily. A 4-credit course counts roughly four times as much as a 1-credit course. That's why one bad grade in a big lecture class hurts far more than a bad grade in a one-credit lab. Enter the real credit value from your transcript rather than assuming every class is 3 credits.",
  },
  {
    question: "How do I calculate my cumulative GPA?",
    answer: "Enter this term's courses, then fill in your prior GPA and the total credits you'd already earned before this term. The calculator combines them and shows your new cumulative GPA. You'll find both numbers on your latest transcript or student portal.",
  },
  {
    question: "Is an A+ worth more than an A?",
    answer: "At most schools, no — both are 4.0 on an unweighted scale. A handful of universities award 4.3 for an A+, but it's uncommon. Check your registrar's grading scale if the distinction matters for you; this calculator uses the standard 4.0 for both.",
  },
  {
    question: "Do pass/fail courses count toward my GPA?",
    answer: "Usually not. Pass/fail (or credit/no-credit) courses typically earn credit toward graduation but carry no grade points, so they're left out of the GPA calculation entirely. Pick P or NP as the grade and the calculator skips that course for you.",
  },
  {
    question: "What's considered a good GPA?",
    answer: "It depends on where you're headed. A 3.0 is generally solid, 3.5+ is strong, and 3.7+ is competitive for graduate programs and selective scholarships. Many employers screen at 3.0, and most schools require around 2.0 to stay in good academic standing.",
  },
];

export default function GpaCalculator() {
  useSeo({
    title: "GPA Calculator – Weighted & Unweighted GPA in Seconds",
    description: "Free GPA calculator for high school and college. Enter your grades and credit hours to get your weighted, unweighted, or cumulative GPA instantly.",
    path: "/gpa-calculator",
    keywords: "gpa calculator, college gpa calculator, semester gpa calculator, grade point average calculator",
  });

  const [weighted, setWeighted] = useState(false);
  const [gradeMode, setGradeMode] = useState<GradeMode>("letter");
  const [courses, setCourses] = useState<CourseRow[]>([blankRow(), blankRow(), blankRow(), blankRow()]);
  const [useCumulative, setUseCumulative] = useState(false);
  const [priorGpa, setPriorGpa] = useState<number>(0);
  const [priorCredits, setPriorCredits] = useState<number>(0);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  // In Percent mode each typed percent becomes its letter (93+ A, 90+ A-, …).
  const gradeOf = (c: CourseRow) => {
    if (gradeMode === "letter") return c.grade;
    const p = c.pct.trim() === "" ? NaN : parseFloat(c.pct);
    return Number.isFinite(p) ? letterForPercentage(p) : "";
  };
  const effective = courses.map(c => ({ ...c, grade: gradeOf(c) }));
  const passFail = effective.filter(c => PASS_FAIL.includes(c.grade)).length;

  // Recomputed on every keystroke — it's pure arithmetic in the browser.
  const result = calculateGpa(effective, weighted);
  const cumulative = calculateCumulativeGpa(priorGpa, priorCredits, result);

  const maxScale = weighted ? 5.0 : 4.0;
  const hasResult = result.countedCourses > 0;

  // Visible feedback that the number just moved.
  const animatedGpa = useCountUp(result.gpa);
  const animatedCumulative = useCountUp(cumulative.gpa);
  const flash = useHighlightOnChange(`${result.gpa}|${cumulative.gpa}`, 950);

  const update = (id: string, patch: Partial<CourseRow>) =>
    setCourses(cs => cs.map(c => (c.id === id ? { ...c, ...patch } : c)));
  const addCourse = () => setCourses(cs => [...cs, blankRow()]);
  const removeCourse = (id: string) =>
    setCourses(cs => (cs.length > 1 ? cs.filter(c => c.id !== id) : cs));
  const reset = () => {
    setCourses([blankRow(), blankRow(), blankRow(), blankRow()]);
    setPriorGpa(0);
    setPriorCredits(0);
  };

  const gridCols = weighted ? "2fr 1.1fr 1.1fr 0.8fr 62px 38px" : "2.4fr 1.2fr 0.9fr 62px 38px";
  const smCols = weighted ? "1fr 1.3fr 50px 30px" : "1fr 1fr 30px";

  return (
    <CalcPage
      path="/gpa-calculator"
      title="GPA Calculator"
      headerPage="gpa-calculator"
      lead={<>Add each course with its grade and credit hours and the GPA calculator works out your grade point average as
        you type: unweighted on the 4.0 scale, weighted for Honors and AP, or combined with your earlier terms for a
        cumulative GPA.</>}
      related={["/cumulative-gpa-calculator", "/weighted-gpa-calculator", "/high-school-gpa-calculator"]}
      toc={[
        { id: "calculator", label: "GPA calculator" },
        { id: "formula", label: "How GPA is calculated" },
        { id: "examples", label: "Worked examples" },
        { id: "scale", label: "GPA scale" },
        { id: "tips", label: "Getting an accurate GPA" },
        { id: "faq", label: "FAQ" },
      ]}
      schema={[appSchema("GPA Calculator", "/gpa-calculator", "Calculate weighted, unweighted and cumulative GPA from course grades and credit hours."), faqSchema(faqData)]}
    >
      <style>{`
        .row-points {
          display: inline-block; text-align: center; border-radius: 10px; padding: 9px 0;
          font-size: 0.82rem; font-weight: 700; color: #713f12; background: #fef9c3;
          font-variant-numeric: tabular-nums;
        }
        .row-points.empty { color: #9ca3af; background: #f3f4f6; font-weight: 600; }
        .cum-toggle {
          display: flex; align-items: center; gap: 10px; cursor: pointer;
          font-size: 0.85rem; font-weight: 600; color: #111;
          padding: 11px 14px; background: #fafaf9; border: 1px solid #eeeeec; border-radius: 10px;
        }
        .cum-toggle input { width: 18px; height: 18px; accent-color: #111; cursor: pointer; }
        .cum-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px; }
        .cum-banner {
          margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: #fefce8; border: 1px solid #fde68a; color: #713f12;
          display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
        }
        .cum-banner small { display: block; font-size: 0.68rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0.7; }
        @media (max-width: 720px) { .row-points { display: none !important; } }
      `}</style>

      <section id="calculator" style={{ scrollMarginTop: 80 }}>
        <div className="dc-panel">
          <div className="dc-panel-head">
            <div>
              <h2 className="dc-panel-title">Add your courses</h2>
              {weighted && <p className="dc-hint">Honors adds +0.5 and AP, IB or college classes add +1.0 to each course's grade points.</p>}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <div className="dc-seg" role="group" aria-label="Grade format">
                <button className={gradeMode === "letter" ? "on" : ""} onClick={() => setGradeMode("letter")} aria-pressed={gradeMode === "letter"}>Letters</button>
                <button className={gradeMode === "percent" ? "on" : ""} onClick={() => setGradeMode("percent")} aria-pressed={gradeMode === "percent"}>Percent</button>
              </div>
              <div className="dc-seg" role="group" aria-label="GPA scale">
                <button className={!weighted ? "on" : ""} onClick={() => setWeighted(false)} aria-pressed={!weighted}>Unweighted (4.0)</button>
                <button className={weighted ? "on" : ""} onClick={() => setWeighted(true)} aria-pressed={weighted}>Weighted (5.0)</button>
              </div>
            </div>
          </div>

          <div className="dc-col-heads" style={{ display: "grid", gridTemplateColumns: gridCols, gap: 10, padding: "0 14px 8px" }}>
            <span className="dc-col-head">Course</span>
            <span className="dc-col-head">Grade</span>
            {weighted && <span className="dc-col-head">Level</span>}
            <span className="dc-col-head">Credits</span>
            <span className="dc-col-head" style={{ textAlign: "center" }}>Points</span>
            <span />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {effective.map((c, i) => (
              <div key={c.id} className="dc-row">
                <div className="dc-row-grid" style={{ display: "grid", gridTemplateColumns: gridCols, gap: 10, alignItems: "center", ["--sm-cols" as string]: smCols }}>
                  <input
                    type="text" className="dc-input dc-full"
                    placeholder={`Course ${i + 1}`}
                    value={c.name}
                    onChange={e => update(c.id, { name: e.target.value })}
                    aria-label={`Course ${i + 1} name`}
                  />

                  {gradeMode === "letter" ? (
                    <select
                      className="dc-select" value={c.grade}
                      onChange={e => update(c.id, { grade: e.target.value })}
                      aria-label={`Course ${i + 1} grade`}
                    >
                      <option value="">Grade</option>
                      {GRADE_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
                      <optgroup label="Pass / no pass (not in GPA)">
                        <option value="P">P</option>
                        <option value="NP">NP</option>
                      </optgroup>
                    </select>
                  ) : (
                    <div style={{ position: "relative" }}>
                      <input
                        type="number" inputMode="decimal" min="0" max="110" step="0.1" className="dc-input"
                        placeholder="90" value={c.pct} style={{ paddingRight: 30 }}
                        onChange={e => update(c.id, { pct: e.target.value })}
                        aria-label={`Course ${i + 1} grade percent`}
                        title={c.grade ? `${c.pct}% counts as ${c.grade}` : undefined}
                      />
                      <span className="dc-suffix">%</span>
                    </div>
                  )}

                  {weighted && (
                    <select
                      className="dc-select" value={c.level}
                      onChange={e => update(c.id, { level: e.target.value as CourseLevel })}
                      aria-label={`Course ${i + 1} level`}
                    >
                      {(Object.keys(LEVEL_LABELS) as CourseLevel[]).map(l => (
                        <option key={l} value={l}>{LEVEL_LABELS[l]}</option>
                      ))}
                    </select>
                  )}

                  <NumInput
                    inputMode="decimal" min="0" max="12" step="0.5" className="dc-input"
                    placeholder="3" value={c.credits} blankZero
                    onValue={n => update(c.id, { credits: n })}
                    aria-label={`Course ${i + 1} credits`}
                  />

                  {/* Live contribution — what this row adds to the total. */}
                  {c.grade in GRADE_POINTS && c.credits > 0 ? (
                    <span className="row-points" title={`${gradeMode === "percent" ? `${c.grade} · ` : ""}${gradePointsFor(c.grade, c.level, weighted)} points × ${c.credits} credits`}>
                      {(gradePointsFor(c.grade, c.level, weighted) * c.credits).toFixed(1)}
                    </span>
                  ) : (
                    <span className="row-points empty" title={PASS_FAIL.includes(c.grade) ? "Pass/no-pass: not counted in GPA" : undefined}>{PASS_FAIL.includes(c.grade) ? c.grade : "—"}</span>
                  )}

                  <button
                    onClick={() => removeCourse(c.id)}
                    disabled={courses.length === 1}
                    className="dc-del"
                    aria-label={`Remove course ${i + 1}`}
                  >
                    <X style={{ width: 15, height: 15 }} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="dc-actions">
            <button onClick={addCourse} className="dc-add"><Plus style={{ width: 15, height: 15 }} />Add course</button>
            <button onClick={reset} className="dc-clear">Clear all</button>
          </div>

          <label className="cum-toggle">
            <input type="checkbox" checked={useCumulative} onChange={e => setUseCumulative(e.target.checked)} />
            Include my prior GPA to get a cumulative GPA
          </label>

          {useCumulative && (
            <div className="cum-grid">
              <div>
                <label className="dc-col-head" style={{ display: "block", marginBottom: 6 }} htmlFor="prior-gpa">Prior GPA</label>
                <NumInput
                  id="prior-gpa" inputMode="decimal" min="0" max="5" step="0.01" className="dc-input"
                  placeholder="3.20" value={priorGpa} blankZero
                  onValue={setPriorGpa}
                />
              </div>
              <div>
                <label className="dc-col-head" style={{ display: "block", marginBottom: 6 }} htmlFor="prior-credits">Credits earned so far</label>
                <NumInput
                  id="prior-credits" inputMode="decimal" min="0" step="0.5" className="dc-input"
                  placeholder="30" value={priorCredits} blankZero
                  onValue={setPriorCredits}
                />
              </div>
            </div>
          )}

          {hasResult ? (
            <div className={`dc-result ${flash}`} aria-live="polite">
              <div className="dc-res-top">
                <div>
                  <p className="dc-res-label">{weighted ? "Weighted GPA" : "Your GPA"}</p>
                  <p className="dc-res-big">{animatedGpa.toFixed(2)}<small> / {maxScale.toFixed(1)}</small></p>
                </div>
                <div className="dc-letter"><b>{letterForGpa(result.gpa)}</b><span>average</span></div>
              </div>
              <div className="dc-track">
                <div className="dc-fill" style={{ width: `${Math.min((result.gpa / maxScale) * 100, 100)}%` }} />
              </div>
              <div className="dc-chips">
                <div className="dc-chip"><b>{result.countedCourses}</b><span>Courses</span></div>
                <div className="dc-chip"><b>{result.totalCredits}</b><span>Credits</span></div>
                <div className="dc-chip"><b>{result.qualityPoints.toFixed(1)}</b><span>Quality pts</span></div>
              </div>

              {passFail > 0 && (
                <p className="dc-res-note">{passFail} pass/no-pass {passFail === 1 ? "course isn't" : "courses aren't"} counted, as registrars leave them out of GPA.</p>
              )}
              {useCumulative && priorCredits > 0 && (
                <div className="cum-banner">
                  <div>
                    <small>New cumulative GPA</small>
                    <b style={{ fontSize: "1.4rem", fontWeight: 800, lineHeight: 1 }}>{animatedCumulative.toFixed(2)}</b>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <small>Across</small>
                    <b>{cumulative.totalCredits} credits</b>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="dc-empty">
              Pick a grade and enter credit hours for at least one course to see your GPA.
            </div>
          )}
        </div>
        <p className="dc-micro">Nothing is stored. Everything is worked out in your browser.</p>
      </section>

      <h2 id="formula">How GPA is calculated</h2>
      <p>
        Your grade point average weighs every class by its credit hours. Each letter grade is turned into grade points
        (A = 4.0, B = 3.0 and so on), multiplied by the course's credits to give its <strong>quality points</strong>, and
        the total is divided by the credits you attempted:
      </p>
      <div className="fgc-formula">
        GPA = (points₁ × credits₁ + points₂ × credits₂ + …) ÷ (credits₁ + credits₂ + …)
        <small>points = grade points for the letter · credits = credit hours for the course</small>
      </div>
      <p>
        Credits are why a 4-credit lab science moves your GPA more than a 1-credit seminar. The GPA calculator does the
        multiplying for you, so you only need the letter and the credit hours from your schedule or transcript.
      </p>

      <h3 id="examples">Example: one college semester</h3>
      <div className="fgc-table-wrap">
        <table className="fgc-table">
          <thead><tr><th>Course</th><th>Grade</th><th>Credits</th><th>Quality points</th></tr></thead>
          <tbody>
            <tr><td>Biology with lab</td><td>A (4.0)</td><td>4</td><td>16.0</td></tr>
            <tr><td>English Composition</td><td>B (3.0)</td><td>3</td><td>9.0</td></tr>
            <tr><td>Intro to Psychology</td><td>B+ (3.3)</td><td>3</td><td>9.9</td></tr>
            <tr><td>Statistics</td><td>C (2.0)</td><td>3</td><td>6.0</td></tr>
            <tr><td><strong>Total</strong></td><td></td><td><strong>13</strong></td><td><strong>40.9</strong></td></tr>
          </tbody>
        </table>
      </div>
      <div className="fgc-steps"><p>GPA = 40.9 ÷ 13 = 3.15</p></div>
      <p>
        A plain average of the four grade points would give 3.08. The real GPA is a little higher because the A came in
        the 4-credit class.
      </p>

      <h3>Example: adding this term to your cumulative GPA</h3>
      <p>
        Suppose that student already has a 3.40 over 30 credits. Tick <strong>Include previous GPA</strong>, enter 3.40
        and 30, and the GPA calculator combines them by credits:
      </p>
      <div className="fgc-steps">
        <p>(3.40 × 30 + 40.9) ÷ (30 + 13) = (102 + 40.9) ÷ 43 = 142.9 ÷ 43 = 3.32</p>
      </div>
      <p>
        One weaker semester pulled a 3.40 down to 3.32. The more credits you already have, the less any single term
        moves the cumulative number, for better or worse.
      </p>

      <h3>Example: a weighted high school GPA</h3>
      <p>
        On a weighted scale, Honors classes usually earn an extra 0.5 and AP, IB or dual-enrollment classes an extra 1.0.
        An A in AP Chemistry (5.0), a B in Honors English (3.5) and an A in Spanish (4.0), each worth 1 credit, gives
        (5.0 + 3.5 + 4.0) ÷ 3 = <strong>4.17 weighted</strong>, against 3.67 unweighted.
      </p>

      <h2 id="scale">GPA scale: letter grades to grade points</h2>
      <p>The standard 4.0 scale used by most US high schools and colleges, with the usual weighted bonuses:</p>
      <div className="fgc-table-wrap">
        <table className="fgc-table">
          <thead><tr><th>Letter</th><th>Percent</th><th>Unweighted</th><th>Honors (+0.5)</th><th>AP / IB (+1.0)</th></tr></thead>
          <tbody>
            {([
              ["A+ / A", "93 – 100%", 4.0], ["A-", "90 – 92%", 3.7], ["B+", "87 – 89%", 3.3], ["B", "83 – 86%", 3.0],
              ["B-", "80 – 82%", 2.7], ["C+", "77 – 79%", 2.3], ["C", "73 – 76%", 2.0], ["C-", "70 – 72%", 1.7],
              ["D+", "67 – 69%", 1.3], ["D", "63 – 66%", 1.0], ["D-", "60 – 62%", 0.7], ["F", "Below 60%", 0.0],
            ] as [string, string, number][]).map(([letter, pct, pts]) => (
              <tr key={letter}>
                <td>{letter}</td><td>{pct}</td><td>{pts.toFixed(1)}</td>
                <td>{pts === 0 ? "0.0" : (pts + 0.5).toFixed(1)}</td>
                <td>{pts === 0 ? "0.0" : (pts + 1.0).toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>An F stays at 0.0 on every scale: a harder class never turns a failing grade into points.</p>

      <h2 id="tips">Getting an accurate GPA</h2>
      <ul>
        <li><strong>Use final grades</strong>, not midterm or progress grades, if you want the number on your transcript.</li>
        <li><strong>Pass/fail classes</strong> (P or NP) count toward credits earned but not toward GPA, so the calculator skips them.</li>
        <li><strong>Retaken courses</strong> are handled differently by each school. Many replace the old grade; enter only the one your school counts.</li>
        <li><strong>Only have percentages?</strong> Switch to Percent mode and the calculator converts each one to a letter first.</li>
      </ul>

      <h2 id="faq">Frequently asked questions</h2>
      <FaqList items={faqData} />
    </CalcPage>
  );
}
