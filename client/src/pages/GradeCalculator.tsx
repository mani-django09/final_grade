import { useState, useRef } from "react";
import { Plus, Loader2, Calculator, AlertTriangle, X } from "lucide-react";
import CalcPage, { FaqList, LetterGradeTable, appSchema, faqSchema } from "@/components/CalcPage";
import { useSeo } from "@/hooks/useSeo";
import { useCountUp } from "@/hooks/useCountUp";
import { useHighlightOnChange } from "@/hooks/useHighlightOnChange";
import { calculateOverallGrade, letterForPercentage, gradeNeededForTarget } from "@shared/gradeMath";

type GradeType = "percentage" | "letters" | "points";
// Everything is kept as the raw input string so a blank field and a real 0
// (e.g. 0/50 on a missed quiz) stay distinguishable.
// `on` is the row's checkbox: an unticked row stays on screen but is left
// out of the average, for trying "what if I drop this quiz".
interface GradeEntry { id: string; name: string; grade: string; weight: string; points: string; maxPoints: string; on: boolean; }

const letterGradeValues: { [key: string]: number } = { "A+": 97, "A": 95, "A-": 92, "B+": 89, "B": 85, "B-": 82, "C+": 79, "C": 75, "C-": 72, "D+": 69, "D": 65, "D-": 62, "F": 50 };
const letterGradeOptions = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "D-", "F"];
const LETTER_CUTOFFS: [number, string][] = [[60, "D-"], [63, "D"], [67, "D+"], [70, "C-"], [73, "C"], [77, "C+"], [80, "B-"], [83, "B"], [87, "B+"], [90, "A-"], [93, "A"]];

const blankRow = (): GradeEntry => ({ id: Math.random().toString(36).slice(2, 9), name: "", grade: "", weight: "", points: "", maxPoints: "", on: true });
const freshRows = () => [blankRow(), blankRow(), blankRow(), blankRow(), blankRow()];
const num = (s: string) => (s.trim() === "" ? NaN : parseFloat(s));

interface TargetInfo { target: number; needed: number | null; remaining: number; }
interface Result { overall: number; letter: string; counted: number; skipped: number; weightUsed: number; equalWeights: boolean; byPoints: boolean; goal: TargetInfo | null; }

const faqData = [
  { question: "Does it matter if my percentages don't equal 100?", answer: "Not really. Maybe your prof hasn't posted every grade yet, or you're checking mid-semester before everything's due. The calculator divides by whatever weight you've entered so far, so the result is your current average on the work that's been graded." },
  { question: "What if my class doesn't use weights?", answer: "Leave every weight box empty. When no weights are entered, each assignment counts equally and you get a plain average. If you fill in weights for some rows but not others, the rows without a weight are left out — the result card tells you how many." },
  { question: "Should I put in every single homework or just the average?", answer: "Either works. Got ten homework assignments? You can list each one separately or just average them and enter that number once with the category's weight. You'll end up with the same grade either way." },
  { question: "What's different about this versus the final exam one?", answer: "This shows your overall grade right now. The final exam calculator tells you what score you need on your final to hit whatever grade you're shooting for. Use this all semester, use that one during finals week." },
  { question: "Can I throw in grades that are above 100 from extra credit?", answer: "Yes. If you ended up with 107% on something, enter 107. The math takes care of it without any problem." },
  { question: "Do my grades get saved anywhere?", answer: "No. As soon as you close this page, everything is gone. Nothing is stored — it all lives in your browser while you're using it." },
];

export default function GradeCalculator() {
  useSeo({
    title: "Grade Calculator – Weighted Average Grade for Any Class",
    description: "Free grade calculator: add assignments, quizzes and tests as percents, letters or points with their weights to get your weighted class grade and letter.",
    path: "/grade-calculator",
    keywords: "grade calculator, weighted grade calculator, course grade calculator, assignment grade calculator, class grade calculator",
  });

  const [gradeType, setGradeType] = useState<GradeType>("percentage");
  const [grades, setGrades] = useState<GradeEntry[]>(freshRows);
  const [isCalculating, setIsCalculating] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [calcCount, setCalcCount] = useState(0);
  const [barWidth, setBarWidth] = useState(0);
  const [noInput, setNoInput] = useState(false);
  const [target, setTarget] = useState("");
  const resultRef = useRef<HTMLDivElement>(null);

  // Percentage for a row, or null when the row isn't filled in yet.
  const rowPercent = (e: GradeEntry): number | null => {
    if (gradeType === "letters") return e.grade ? letterGradeValues[e.grade] : null;
    if (gradeType === "points") {
      const pts = num(e.points), max = num(e.maxPoints);
      return !isNaN(pts) && max > 0 ? (pts / max) * 100 : null;
    }
    const g = num(e.grade);
    return isNaN(g) ? null : g;
  };

  const handleCalculate = async () => {
    const graded = grades
      .filter(g => g.on)
      .map(g => ({ pct: rowPercent(g), weight: num(g.weight), max: num(g.maxPoints) }))
      .filter((g): g is { pct: number; weight: number; max: number } => g.pct !== null);
    if (!graded.length) { setNoInput(true); setResult(null); return; }
    setNoInput(false);
    setIsCalculating(true);
    await new Promise(r => setTimeout(r, 250));

    // No weights at all → a plain average. Otherwise only weighted rows count.
    // In points mode an unweighted average is total earned ÷ total possible
    // (18/20 + 42/50 + 85/100 = 145/170 = 85.29%), so each row weighs its max.
    const equalWeights = graded.every(g => !(g.weight > 0));
    const used = equalWeights
      ? graded.map(g => ({ grade: g.pct, weight: gradeType === "points" ? g.max : 1 }))
      : graded.filter(g => g.weight > 0).map(g => ({ grade: g.pct, weight: g.weight }));
    const { overallGrade, totalWeight } = calculateOverallGrade(used);

    // Target only makes sense with real percent weights: it's the average
    // needed on whatever share of the course hasn't been graded yet.
    const t = num(target);
    const goal = !isNaN(t) && !equalWeights
      ? { target: t, needed: gradeNeededForTarget(overallGrade, totalWeight, t), remaining: Math.round((100 - totalWeight) * 100) / 100 }
      : null;

    setResult({
      overall: overallGrade,
      letter: letterForPercentage(overallGrade),
      counted: used.length,
      skipped: graded.length - used.length,
      weightUsed: equalWeights ? 0 : totalWeight,
      equalWeights,
      byPoints: equalWeights && gradeType === "points",
      goal,
    });
    setIsCalculating(false);
    setCalcCount(c => c + 1);
    setBarWidth(0);
    setTimeout(() => { setBarWidth(Math.min(Math.max(overallGrade, 0), 100)); resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, 60);
  };

  const addGrade = () => setGrades(gs => [...gs, blankRow()]);
  const removeGrade = (id: string) => setGrades(gs => (gs.length > 1 ? gs.filter(g => g.id !== id) : gs));
  const toggleRow = (id: string) => setGrades(gs => gs.map(g => (g.id === id ? { ...g, on: !g.on } : g)));
  const updateGrade = (id: string, field: Exclude<keyof GradeEntry, "on">, value: string) => setGrades(gs => gs.map(g => (g.id === id ? { ...g, [field]: value } : g)));
  const handleReset = () => { setGrades(freshRows()); setTarget(""); setResult(null); setBarWidth(0); setNoInput(false); };

  const totalWeight = grades.reduce((s, g) => s + (g.on ? num(g.weight) || 0 : 0), 0);
  const animatedOverall = useCountUp(result?.overall ?? 0);
  const flash = useHighlightOnChange(calcCount, 950);

  const nextLetter = result ? LETTER_CUTOFFS.find(([cut]) => cut > result.overall) : undefined;
  const gridCols = gradeType === "points" ? "2fr 1fr 1fr 1fr 38px" : "2fr 1.4fr 1.1fr 38px";
  const smCols = gradeType === "points" ? "1fr 1fr 1fr 30px" : "1fr 1fr 30px";

  return (
    <CalcPage
      path="/grade-calculator"
      title="Grade Calculator"
      headerPage="grade-calculator"
      lead={<>Work out where you stand in a class. Add each assignment, quiz or test with its grade and weight, as a
        percentage, a letter or points, and the grade calculator gives you your weighted average and letter grade.</>}
      related={["/", "/test-grade-calculator", "/gpa-calculator"]}
      toc={[
        { id: "calculator", label: "Grade calculator" },
        { id: "formula", label: "How grades are weighted" },
        { id: "examples", label: "Worked examples" },
        { id: "weights", label: "Weights under 100%" },
        { id: "letter-grades", label: "Letter grade table" },
        { id: "faq", label: "FAQ" },
      ]}
      schema={[
        appSchema("Grade Calculator", "/grade-calculator", "Weighted grade calculator for assignments, quizzes and tests in percents, letters or points."),
        faqSchema(faqData),
      ]}
    >
      <section id="calculator" style={{ scrollMarginTop: 80 }}>
        <div className="dc-panel">
          <div className="dc-panel-head">
            <h2 className="dc-panel-title">Add your grades</h2>
            <div className="dc-seg" role="group" aria-label="Grade format">
              {[{ id: "percentage", label: "Percent" }, { id: "letters", label: "Letters" }, { id: "points", label: "Points" }].map(t => (
                <button key={t.id} onClick={() => setGradeType(t.id as GradeType)} className={gradeType === t.id ? "on" : ""} aria-pressed={gradeType === t.id}>{t.label}</button>
              ))}
            </div>
          </div>

          <div className="dc-col-heads" style={{ display: "grid", gridTemplateColumns: gridCols, gap: 10, padding: "0 14px 8px" }}>
            <span className="dc-col-head" style={{ paddingLeft: 26 }}>Assignment</span>
            {gradeType === "points" ? <><span className="dc-col-head">Earned</span><span className="dc-col-head">Out of</span></> : <span className="dc-col-head">Grade</span>}
            <span className="dc-col-head">Weight %</span>
            <span />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {grades.map((grade, index) => (
              <div key={grade.id} className="dc-row" style={grade.on ? undefined : { opacity: 0.5 }}>
                <div className="dc-row-grid" style={{ display: "grid", gridTemplateColumns: gridCols, gap: 10, alignItems: "center", ["--sm-cols" as string]: smCols }}>
                  <div className="dc-full gc-name">
                    <input type="checkbox" checked={grade.on} onChange={() => toggleRow(grade.id)} className="gc-check"
                      title={grade.on ? "Counted. Untick to leave this row out." : "Left out. Tick to count it."}
                      aria-label={`Count assignment ${index + 1}`} />
                    <input type="text" placeholder={`Assignment ${index + 1}`} value={grade.name} onChange={e => updateGrade(grade.id, "name", e.target.value)} className="dc-input" style={{ flex: 1, minWidth: 0 }} aria-label={`Assignment ${index + 1} name`} />
                  </div>

                  {gradeType === "percentage" && (
                    <div style={{ position: "relative" }}>
                      <input type="number" inputMode="decimal" min="0" max="150" step="0.1" placeholder="85" value={grade.grade} onChange={e => updateGrade(grade.id, "grade", e.target.value)} className="dc-input" style={{ paddingRight: 30 }} aria-label={`Assignment ${index + 1} grade percent`} />
                      <span className="dc-suffix">%</span>
                    </div>
                  )}

                  {gradeType === "letters" && (
                    <select value={grade.grade} onChange={e => updateGrade(grade.id, "grade", e.target.value)} className="dc-select" aria-label={`Assignment ${index + 1} letter grade`}>
                      <option value="">Grade</option>
                      {letterGradeOptions.map(l => <option key={l} value={l}>{l}</option>)}
                    </select>
                  )}

                  {gradeType === "points" && (
                    <>
                      <input type="number" inputMode="decimal" min="0" step="0.1" placeholder="45" value={grade.points} onChange={e => updateGrade(grade.id, "points", e.target.value)} className="dc-input" aria-label={`Assignment ${index + 1} points earned`} />
                      <input type="number" inputMode="decimal" min="0" step="0.1" placeholder="50" value={grade.maxPoints} onChange={e => updateGrade(grade.id, "maxPoints", e.target.value)} className="dc-input" aria-label={`Assignment ${index + 1} points possible`} />
                    </>
                  )}

                  <div style={{ position: "relative" }}>
                    <input type="number" inputMode="decimal" min="0" max="100" step="1" placeholder="20" value={grade.weight} onChange={e => updateGrade(grade.id, "weight", e.target.value)} className="dc-input" style={{ paddingRight: 30 }} aria-label={`Assignment ${index + 1} weight percent`} />
                    <span className="dc-suffix">%</span>
                  </div>

                  <button onClick={() => removeGrade(grade.id)} disabled={grades.length === 1} className="dc-del" aria-label={`Remove assignment ${index + 1}`}>
                    <X style={{ width: 15, height: 15 }} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="dc-actions">
            <button onClick={addGrade} className="dc-add"><Plus style={{ width: 15, height: 15 }} />Add assignment</button>
            <button onClick={handleReset} className="dc-clear">Clear all</button>
          </div>

          {totalWeight > 100 && (
            <div className="dc-note bad">
              <AlertTriangle style={{ width: 16, height: 16, flexShrink: 0, marginTop: 2, color: "#ef4444" }} />
              <span><b>Weights add up to {totalWeight}%.</b> They should total 100% or less — double-check your syllabus.</span>
            </div>
          )}
          {totalWeight > 0 && totalWeight < 100 && (
            <div className="dc-note warn">
              <AlertTriangle style={{ width: 16, height: 16, flexShrink: 0, marginTop: 2, color: "#f59e0b" }} />
              <span><b>Weights so far: {totalWeight}%.</b> That's fine mid-semester — the result is your average on what's been graded.</span>
            </div>
          )}
          <div className="gc-target">
            <label htmlFor="gc-target">Target course grade <span>(optional)</span></label>
            <div style={{ position: "relative", width: 120 }}>
              <input id="gc-target" type="number" inputMode="decimal" min="0" max="100" step="0.1" placeholder="85"
                value={target} onChange={e => setTarget(e.target.value)} className="dc-input" style={{ paddingRight: 30 }} />
              <span className="dc-suffix">%</span>
            </div>
            <p>Shows the average you need on the weight that's still ungraded.</p>
          </div>

          {noInput && (
            <div className="dc-note warn">
              <AlertTriangle style={{ width: 16, height: 16, flexShrink: 0, marginTop: 2, color: "#f59e0b" }} />
              <span>Enter a grade for at least one assignment first.</span>
            </div>
          )}

          <button className="dc-btn" onClick={handleCalculate} disabled={isCalculating}>
            {isCalculating
              ? <><span className="dc-spin"><Loader2 style={{ width: 18, height: 18 }} /></span>Calculating…</>
              : <><Calculator style={{ width: 18, height: 18 }} />Calculate my grade</>}
          </button>

          {result && (
            <div ref={resultRef} className={`dc-result ${flash}`} aria-live="polite">
              <div className="dc-res-top">
                <div>
                  <p className="dc-res-label">Your overall grade</p>
                  <p className="dc-res-big">{animatedOverall.toFixed(animatedOverall % 1 === 0 ? 0 : 2)}<small>%</small></p>
                </div>
                <div className="dc-letter"><b>{result.letter}</b><span>letter grade</span></div>
              </div>
              <div className="dc-track"><div className="dc-fill" style={{ width: `${barWidth}%` }} /></div>
              <div className="dc-chips">
                <div className="dc-chip"><b>{result.counted}</b><span>Items counted</span></div>
                <div className="dc-chip"><b>{result.byPoints ? "By points" : result.equalWeights ? "Equal" : `${result.weightUsed}%`}</b><span>Weight used</span></div>
                <div className="dc-chip"><b>{nextLetter ? `${nextLetter[1]} at ${nextLetter[0]}%` : "Top grade"}</b><span>Next letter</span></div>
              </div>
              {result.equalWeights && result.counted > 1 && (
                <p className="dc-res-note">{result.byPoints
                  ? "No weights entered, so this is total points earned ÷ total points possible."
                  : "No weights entered, so every assignment counts the same."}</p>
              )}
              {result.goal && (
                result.goal.needed === null ? (
                  <p className="dc-res-note">Your weights cover the whole course, so {result.overall}% is final. There's nothing left to raise it toward {result.goal.target}%.</p>
                ) : (
                  <div className={`dc-note ${result.goal.needed > 100 ? "bad" : ""}`} style={{ marginTop: 12, marginBottom: 0 }}>
                    <span>{result.goal.needed > 100
                      ? <>To reach <b>{result.goal.target}%</b> you'd need <b>{result.goal.needed}%</b> on the remaining {result.goal.remaining}% of the course, which isn't possible without extra credit.</>
                      : result.goal.needed <= 0
                      ? <>You've already locked in <b>{result.goal.target}%</b>: even 0% on the remaining {result.goal.remaining}% keeps you there.</>
                      : <>You need an average of <b>{result.goal.needed}%</b> on the remaining {result.goal.remaining}% of the course to finish at <b>{result.goal.target}%</b>.</>}</span>
                  </div>
                )
              )}
              {result.equalWeights && target.trim() !== "" && (
                <p className="dc-res-note">Add weights (in %) to see what you need for your {target}% target.</p>
              )}
              {result.skipped > 0 && (
                <p className="dc-res-note">{result.skipped} {result.skipped === 1 ? "row has" : "rows have"} a grade but no weight, so {result.skipped === 1 ? "it was" : "they were"} left out.</p>
              )}
            </div>
          )}
        </div>
        <p className="dc-micro">Nothing is stored. Everything is worked out in your browser.</p>
      </section>

      <h2 id="formula">How a weighted grade is calculated</h2>
      <p>
        Most classes don't count every piece of work the same. A midterm worth 30% moves your grade far more than a
        homework set worth 5%. A grade calculator handles this with a weighted average: multiply each grade by its
        weight, add those up, and divide by the total weight you've entered.
      </p>
      <div className="fgc-formula">
        Grade = (g₁ × w₁ + g₂ × w₂ + … + gₙ × wₙ) ÷ (w₁ + w₂ + … + wₙ)
        <small>g = each grade in percent · w = its weight</small>
      </div>
      <p>
        When the weights add up to exactly 100%, the bottom of the fraction is just 100, so your grade is simply the sum
        of each grade times its weight. Leave every weight blank and each grade counts equally, which gives a plain average.
      </p>

      <h3 id="examples">Example: a class graded by category</h3>
      <p>Priya's biology class has four categories. She's halfway through the term, so the final hasn't happened yet:</p>
      <div className="fgc-table-wrap">
        <table className="fgc-table">
          <thead><tr><th>Category</th><th>Grade</th><th>Weight</th></tr></thead>
          <tbody>
            <tr><td>Labs</td><td>91%</td><td>25%</td></tr>
            <tr><td>Quizzes</td><td>84%</td><td>15%</td></tr>
            <tr><td>Midterm</td><td>76%</td><td>30%</td></tr>
            <tr><td>Final exam</td><td>not taken</td><td>30%</td></tr>
          </tbody>
        </table>
      </div>
      <div className="fgc-steps">
        <p>Grade = (91 × 25 + 84 × 15 + 76 × 30) ÷ (25 + 15 + 30)</p>
        <p>Grade = (2275 + 1260 + 2280) ÷ 70 = 5815 ÷ 70 = 83.07%</p>
      </div>
      <p>
        That's a B on what's been graded so far. If Priya types 85 into the target box, the grade calculator tells her she
        needs to average <strong>89.5%</strong> on the remaining 30% to get there: (100 × 85 − 5815) ÷ 30 = 89.5.
      </p>

      <h3>Example: a class graded in points</h3>
      <p>
        Some teachers just add up points. Switch the calculator to <strong>Points</strong> and leave the weights empty.
        It then divides total points earned by total points possible, which is how a points-based gradebook works:
      </p>
      <div className="fgc-steps">
        <p>Quiz 27/30 · Project 44/50 · Test 71/80</p>
        <p>(27 + 44 + 71) ÷ (30 + 50 + 80) = 142 ÷ 160 = 88.75% (B+)</p>
      </div>
      <p>
        Notice the test counts for more than the quiz simply because it's worth more points. If your syllabus gives the
        categories fixed percentages instead, fill in the weights and each row's percentage is weighted by them.
      </p>

      <h3>Example: letter grades</h3>
      <p>
        In <strong>Letters</strong> mode each letter is turned into a set percentage (A = 95%, B+ = 89%, C = 75% and so
        on), and those are averaged with your weights. An A on a 40% project, a B+ on a 35% exam and a C on 25% of
        homework works out to 0.40 × 95 + 0.35 × 89 + 0.25 × 75 = <strong>87.9%</strong>, a B+.
      </p>

      <h2 id="weights">What if my weights don't add up to 100%?</h2>
      <p>
        That's normal partway through a term. The grade calculator divides by the weight you've entered, so the result is
        your average on the work graded so far, which is the same number your teacher's gradebook shows. A few things to watch:
      </p>
      <ul>
        <li><strong>Over 100%</strong> usually means a typo or a category counted twice. Check your syllabus.</li>
        <li><strong>Rows with a grade but no weight</strong> are left out once other rows have weights. The result tells you how many.</li>
        <li><strong>Unticked rows</strong> stay on screen but don't count, which is handy for testing "what if this quiz gets dropped?"</li>
      </ul>

      <h2 id="letter-grades">Letter grades and percentages</h2>
      <p>The letter shown with your result uses this common US scale. If your school's cut-offs differ, go by your syllabus.</p>
      <LetterGradeTable />

      <h2 id="faq">Frequently asked questions</h2>
      <FaqList items={faqData} />
    </CalcPage>
  );
}
