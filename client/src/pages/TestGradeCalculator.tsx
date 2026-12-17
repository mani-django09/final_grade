import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import NumInput from "@/components/NumInput";
import CalcPage, { FaqList, appSchema, faqSchema } from "@/components/CalcPage";
import { useSeo } from "@/hooks/useSeo";
import { useCountUp } from "@/hooks/useCountUp";
import { useHighlightOnChange } from "@/hooks/useHighlightOnChange";
import { scoreFromQuestions, scoreFromPoints, buildGradingChart, type LetterScale } from "@shared/gradeMath";

/** Question counts teachers reach for most often. */
const QUICK_COUNTS = [10, 20, 25, 30, 50, 100];

/** Rounding choices for the printed score, as decimal places. */
const ROUNDING: { decimals: number; label: string }[] = [
  { decimals: 0, label: "1%" },
  { decimals: 1, label: "0.1%" },
  { decimals: 2, label: "0.01%" },
];

type Mode = "questions" | "points";

const faqData = [
  {
    question: "How do I use the grading chart?",
    answer: "Enter the number of questions on the test and the chart fills in every possible outcome. Mark a paper, count the wrong answers, then read the score straight off the chart. You never have to recalculate for the next paper — one chart covers the whole stack.",
  },
  {
    question: "What's the difference between this and the Grade Calculator?",
    answer: "This one scores a single test: you give it questions and wrong answers, it gives you a percentage. The Grade Calculator works out your grade across a whole course by combining assignments, tests, and projects with their weights. Use this to mark one paper, use that to see where you stand in the class.",
  },
  {
    question: "Can I enter partial credit or half points?",
    answer: "Yes. In Questions mode you can enter half a wrong answer, like 2.5, when a question got half credit. For anything finer, switch to Points mode and enter the points earned and the points possible. It accepts decimals, so 17.5 out of 20 works fine.",
  },
  {
    question: "What if a student scores above 100% with extra credit?",
    answer: "Points mode handles it. Enter points earned above the total — 55 out of 50 shows as 110%. The calculator deliberately doesn't cap the result, because clamping it would hide the bonus points you meant to award.",
  },
  {
    question: "Which grading scale does this use?",
    answer: "By default the US plus/minus scale: A is 93% and above, A- 90%, B+ 87%, B 83%, and so on down to F below 60%. Switch the Scale option to A–F for the plain version: A 90%+, B 80%+, C 70%+, D 60%+, F below 60%. The letter is read from the rounded score, so pick the rounding you print on papers.",
  },
  {
    question: "Does it work for quizzes with a lot of questions?",
    answer: "Yes. For tests up to 100 questions the chart lists every single outcome. Beyond that it steps through evenly so the table stays readable, and the score at the top is always exact for whatever you typed in.",
  },
];

const letterStyle = (letter: string) => {
  if (letter.startsWith("A")) return { background: "#dcfce7", color: "#166534" };
  if (letter.startsWith("B")) return { background: "#dbeafe", color: "#1e40af" };
  if (letter.startsWith("C")) return { background: "#fef3c7", color: "#92400e" };
  if (letter.startsWith("D")) return { background: "#ffedd5", color: "#9a3412" };
  return { background: "#fee2e2", color: "#991b1b" };
};

export default function TestGradeCalculator() {
  useSeo({
    title: "Test Grade Calculator – Test Score Percentage & Grading Chart",
    description: "Free test grade calculator: enter the number of questions and how many were wrong to get the test score percentage, letter grade and a full grading chart.",
    path: "/test-grade-calculator",
    keywords: "test grade calculator, test score calculator, ez grader, grading chart, test score calculator, quiz grade calculator, teacher grading scale",
  });

  const [mode, setMode] = useState<Mode>("questions");
  const [totalQuestions, setTotalQuestions] = useState<number>(20);
  const [wrong, setWrong] = useState<number>(3);
  const [earned, setEarned] = useState<number>(43);
  const [totalPoints, setTotalPoints] = useState<number>(50);
  const [scale, setScale] = useState<LetterScale>("plusminus");
  const [decimals, setDecimals] = useState(2);

  const opts = { scale, decimals };
  const result = mode === "questions"
    ? scoreFromQuestions(totalQuestions, wrong, opts)
    : scoreFromPoints(earned, totalPoints, opts);

  const chart = buildGradingChart(mode === "questions" ? totalQuestions : 0, 101, opts);

  const animatedPct = useCountUp(result.percentage);
  const flash = useHighlightOnChange(result.percentage, 950);

  // Keep the highlighted chart row visible — scrolling only the chart box,
  // never the page, so load and stepper clicks don't yank the viewport.
  const chartScrollRef = useRef<HTMLDivElement>(null);
  const currentRowRef = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    const box = chartScrollRef.current, row = currentRowRef.current;
    if (!box || !row) return;
    const head = 44;
    const top = row.offsetTop - head, bottom = row.offsetTop + row.offsetHeight;
    if (top < box.scrollTop) box.scrollTo({ top, behavior: "smooth" });
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTo({ top: bottom - box.clientHeight, behavior: "smooth" });
  }, [result.wrong, totalQuestions]);

  /** Nudges the wrong-answer count, staying inside 0..total. */
  const stepWrong = (delta: number) =>
    setWrong(w => Math.min(Math.max(w + delta, 0), totalQuestions));

  const perQuestion = totalQuestions > 0 ? Math.round((100 / totalQuestions) * 100) / 100 : 0;

  return (
    <CalcPage
      path="/test-grade-calculator"
      title="Test Grade Calculator"
      headerPage="test-grade-calculator"
      lead={<>Score a test in seconds. Enter how many questions it had and how many were wrong, and the test grade
        calculator shows the percentage and letter grade, plus a grading chart for marking a whole stack of papers.</>}
      related={["/grade-calculator", "/", "/gpa-calculator"]}
      toc={[
        { id: "calculator", label: "Test grade calculator" },
        { id: "chart", label: "Grading chart" },
        { id: "formula", label: "Test score formula" },
        { id: "examples", label: "Worked examples" },
        { id: "scales", label: "Grading scales" },
        { id: "faq", label: "FAQ" },
      ]}
      schema={[
        appSchema("Test Grade Calculator", "/test-grade-calculator", "Score a test from the number of questions missed, with a grading chart for marking a set of papers."),
        faqSchema(faqData),
      ]}
    >
      <style>{`
        .tg-label { display: block; font-size: 0.8rem; font-weight: 400; color: #6b7280; margin-bottom: 6px; }
        .tg-input { font-size: 1.05rem; font-weight: 600; text-align: center; font-variant-numeric: tabular-nums; }
        .input-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
        .tg-opts { display: flex; flex-wrap: wrap; gap: 12px 20px; margin-top: 16px; }

        .quick-row { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; }
        .quick-btn {
          flex: 1; min-width: 40px; min-height: 32px; border-radius: 8px; border: 1px solid #d1d5db;
          background: #fff; color: #374151; font-size: 0.8rem; font-weight: 600;
          cursor: pointer; transition: background 0.15s; font-variant-numeric: tabular-nums;
        }
        .quick-btn:hover:not(.on) { background: #f9fafb; border-color: #d1d5db; }
        .quick-btn.on { background: #111; border-color: #111; color: #fff; }

        .stepper { display: flex; gap: 8px; }
        .step-btn {
          width: 40px; flex-shrink: 0; border-radius: 8px; border: 1px solid #d1d5db;
          background: #fff; color: #111; cursor: pointer;
          display: flex; align-items: center; justify-content: center; transition: transform 0.1s, opacity 0.15s;
        }
        .step-btn:active:not(:disabled) { transform: scale(0.94); }
        .step-btn:disabled { opacity: 0.35; cursor: not-allowed; }

        .chart-wrap { padding: 0; overflow: hidden; border: 1px solid #e5e7eb; border-radius: 10px; margin: 6px 0 10px; }
        .chart-scroll { max-height: 520px; overflow-y: auto; position: relative; }
        .chart-table { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
        .chart-table thead th {
          position: sticky; top: 0; z-index: 1; background: #f6f4ee; color: #374151; border-bottom: 1px solid #e7e2d6;
          text-align: left; padding: 10px 16px; font-size: 0.85rem; font-weight: 600;
        }
        .chart-table td { padding: 8px 16px; border-bottom: 1px solid #f0eee8; color: #333; font-variant-numeric: tabular-nums; }
        .chart-table tbody tr:last-child td { border-bottom: none; }
        .chart-table tbody tr:hover { background: #faf8f3; }
        .chart-table tbody tr.current { background: #fef9c3; }
        .chart-table tbody tr.current td { font-weight: 700; color: #111; }
        .letter-tag { display: inline-block; min-width: 36px; text-align: center; border-radius: 6px; padding: 3px 8px; font-weight: 800; font-size: 0.8rem; }


        @media (max-width: 640px) {
          .input-grid { grid-template-columns: 1fr; }
        }
      `}</style>

      <section id="calculator" style={{ scrollMarginTop: 80 }}>
        <div className="dc-panel">
          <div className="dc-panel-head">
            <h2 className="dc-panel-title">Score a test</h2>
            <div className="dc-seg" role="group" aria-label="Scoring mode">
              <button className={mode === "questions" ? "on" : ""} onClick={() => setMode("questions")} aria-pressed={mode === "questions"}>Questions</button>
              <button className={mode === "points" ? "on" : ""} onClick={() => setMode("points")} aria-pressed={mode === "points"}>Points</button>
            </div>
          </div>

          <div className="input-grid">
            {mode === "questions" ? (
              <>
                <div>
                  <label className="tg-label" htmlFor="total-q">Total questions</label>
                  <NumInput
                    id="total-q" inputMode="numeric" min="1" max="1000" step="1" className="dc-input tg-input"
                    value={totalQuestions} blankZero integer
                    onValue={setTotalQuestions}
                  />
                </div>
                <div>
                  <label className="tg-label" htmlFor="wrong-q">Wrong answers</label>
                  {/* Steppers beat typing when you're working through a stack. */}
                  <div className="stepper">
                    <button className="step-btn" onClick={() => stepWrong(-1)} disabled={wrong <= 0} aria-label="One fewer wrong answer">
                      <Minus style={{ width: 16, height: 16 }} />
                    </button>
                    <NumInput
                      id="wrong-q" inputMode="decimal" min="0" max={totalQuestions} step="0.5"
                      className="dc-input tg-input" style={{ minWidth: 0 }}
                      value={wrong}
                      onValue={setWrong}
                    />
                    <button className="step-btn" onClick={() => stepWrong(1)} disabled={wrong >= totalQuestions} aria-label="One more wrong answer">
                      <Plus style={{ width: 16, height: 16 }} />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="tg-label" htmlFor="earned-p">Points earned</label>
                  <NumInput
                    id="earned-p" inputMode="decimal" min="0" step="0.5" className="dc-input tg-input"
                    value={earned}
                    onValue={setEarned}
                  />
                </div>
                <div>
                  <label className="tg-label" htmlFor="total-p">Out of</label>
                  <NumInput
                    id="total-p" inputMode="decimal" min="1" step="0.5" className="dc-input tg-input"
                    value={totalPoints} blankZero
                    onValue={setTotalPoints}
                  />
                </div>
              </>
            )}
          </div>

          {mode === "questions" && (
            <div className="quick-row" role="group" aria-label="Common question counts">
              {QUICK_COUNTS.map(n => (
                <button key={n} className={`quick-btn ${totalQuestions === n ? "on" : ""}`} onClick={() => setTotalQuestions(n)} aria-pressed={totalQuestions === n}>
                  {n}
                </button>
              ))}
            </div>
          )}

          <div className="tg-opts">
            <div>
              <span className="tg-label" id="scale-lbl">Scale</span>
              <div className="dc-seg" role="group" aria-labelledby="scale-lbl">
                <button className={scale === "plusminus" ? "on" : ""} onClick={() => setScale("plusminus")} aria-pressed={scale === "plusminus"}>A+, A, A-…</button>
                <button className={scale === "simple" ? "on" : ""} onClick={() => setScale("simple")} aria-pressed={scale === "simple"}>A–F</button>
              </div>
            </div>
            <div>
              <span className="tg-label" id="round-lbl">Round to</span>
              <div className="dc-seg" role="group" aria-labelledby="round-lbl">
                {ROUNDING.map(r => (
                  <button key={r.decimals} className={decimals === r.decimals ? "on" : ""} onClick={() => setDecimals(r.decimals)} aria-pressed={decimals === r.decimals}>{r.label}</button>
                ))}
              </div>
            </div>
          </div>

          <div className={`dc-result ${flash}`} aria-live="polite">
            <div className="dc-res-top">
              <div>
                <p className="dc-res-label">Test score</p>
                <p className="dc-res-big">{animatedPct.toFixed(result.percentage % 1 === 0 ? 0 : decimals)}<small>%</small></p>
              </div>
              <div className="dc-letter"><b>{result.letter}</b><span>letter grade</span></div>
            </div>
            <div className="dc-track"><div className="dc-fill" style={{ width: `${Math.min(Math.max(result.percentage, 0), 100)}%` }} /></div>
            <div className="dc-chips">
              <div className="dc-chip"><b>{result.correct}</b><span>{mode === "questions" ? "Correct" : "Earned"}</span></div>
              <div className="dc-chip"><b>{result.wrong}</b><span>{mode === "questions" ? "Wrong" : "Lost"}</span></div>
              <div className="dc-chip">
                <b>{mode === "questions" ? `${perQuestion}%` : totalPoints}</b>
                <span>{mode === "questions" ? "Per question" : "Out of"}</span>
              </div>
            </div>
          </div>
        </div>
        <p className="dc-micro">Nothing is stored. Everything is worked out in your browser.</p>
      </section>

      <h2 id="chart">Test grading chart</h2>
      {mode === "questions" && chart.length > 0 ? (
        <>
          <p>
            Every possible score for a {totalQuestions}-question test. Mark a paper, count the wrong answers, and read the
            grade off the row. The row for the numbers above is highlighted.
          </p>
          <div className="chart-wrap">
            <div className="chart-scroll" ref={chartScrollRef}>
              <table className="chart-table">
                <thead>
                  <tr>
                    <th>Wrong</th>
                    <th>Correct</th>
                    <th>Score</th>
                    <th>Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {chart.map(row => (
                    <tr
                      key={row.wrong}
                      ref={row.wrong === result.wrong ? currentRowRef : undefined}
                      className={row.wrong === result.wrong ? "current" : ""}
                    >
                      <td>{row.wrong}</td>
                      <td>{row.correct}</td>
                      <td>{row.percentage}%</td>
                      <td><span className="letter-tag" style={letterStyle(row.letter)}>{row.letter}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {chart.length < totalQuestions + 1 && (
        <p style={{ color: "#666", fontSize: "0.8rem", marginTop: 14, textAlign: "center" }}>
          Long test — the chart steps through evenly to stay readable. The score above is exact.
        </p>
      )}
        </>
      ) : (
        <p>Switch the calculator to <strong>Questions</strong> mode to see a grading chart for every possible number of wrong answers.</p>
      )}

      <h2 id="formula">How to calculate a test score</h2>
      <p>
        A test score is the share of the test you got right, written as a percentage. Subtract the wrong answers from the
        total, divide by the total, and multiply by 100:
      </p>
      <div className="fgc-formula">
        Score = (Total − Wrong) ÷ Total × 100
        <small>For points: Score = Points earned ÷ Points possible × 100</small>
      </div>
      <p>
        Each question on a test worth equal marks is worth 100 ÷ Total percent. On a 25-question test that's 4% a question,
        so every miss costs 4 points. On a 40-question test a miss costs only 2.5.
      </p>

      <h3 id="examples">Example: a 25-question quiz</h3>
      <div className="fgc-steps">
        <p>4 wrong out of 25 → (25 − 4) ÷ 25 × 100 = 21 ÷ 25 × 100 = 84% (B)</p>
        <p>4½ wrong (one answer half right) → 20.5 ÷ 25 × 100 = 82% (B-)</p>
      </div>
      <p>
        Half credit is a common sticking point. Type 4.5 in the wrong-answers box and the test grade calculator scores it
        for you, so you don't need a separate rule for partly right answers.
      </p>

      <h3>Example: a test graded in points</h3>
      <p>
        When questions carry different marks, switch to <strong>Points</strong>. A student who earns 43 of 50 points scores
        43 ÷ 50 × 100 = <strong>86%</strong>, a B. Extra credit works the same way: 53 out of 50 is 106%, and the
        calculator leaves it uncapped so the bonus isn't lost.
      </p>

      <h3>Example: grading a class set</h3>
      <p>
        Say you're marking thirty 20-question tests. Enter 20 once and keep the chart open. Each question is worth 5%, so
        0 wrong is 100%, 3 wrong is 85% (B), and 6 wrong is 70% (C-). Count each paper's misses and read the grade, with
        no arithmetic per student.
      </p>

      <h2 id="scales">Grading scales</h2>
      <p>The <strong>Scale</strong> option switches the letter between the two scales US schools use most:</p>
      <div className="fgc-table-wrap">
        <table className="fgc-table">
          <thead><tr><th>Score</th><th>Plus/minus scale</th><th>A–F scale</th></tr></thead>
          <tbody>
            <tr><td>93 – 100%</td><td>A</td><td>A</td></tr>
            <tr><td>90 – 92%</td><td>A-</td><td>A</td></tr>
            <tr><td>87 – 89%</td><td>B+</td><td>B</td></tr>
            <tr><td>83 – 86%</td><td>B</td><td>B</td></tr>
            <tr><td>80 – 82%</td><td>B-</td><td>B</td></tr>
            <tr><td>77 – 79%</td><td>C+</td><td>C</td></tr>
            <tr><td>73 – 76%</td><td>C</td><td>C</td></tr>
            <tr><td>70 – 72%</td><td>C-</td><td>C</td></tr>
            <tr><td>60 – 69%</td><td>D+ / D / D-</td><td>D</td></tr>
            <tr><td>Below 60%</td><td>F</td><td>F</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        The letter is taken from the rounded score, so a raw 89.6% rounded to whole numbers shows 90% and an A-. Pick the
        rounding you print on papers and the letters will match.
      </p>

      <h2 id="faq">Frequently asked questions</h2>
      <FaqList items={faqData} />
    </CalcPage>
  );
}
