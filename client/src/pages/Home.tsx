import { useState } from "react";
import { Link } from "wouter";
import { Plus, X, Link2, Check, RotateCcw, Calculator } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { ALL_CALCULATORS } from "@/components/CalculatorLinks";
import { useSeo } from "@/hooks/useSeo";
import { calculateFinalGrade, projectCourseGrade, letterForPercentage, calculateOverallGrade } from "@shared/gradeMath";
import "@/styles/calc-page.css";

/* ── Helpers ──────────────────────────────────────────────── */

/** "" or junk → NaN, so a blank box never silently counts as 0. */
const num = (t: string) => (t.trim() === "" ? NaN : parseFloat(t));
const fmt = (n: number) => String(Math.round(n * 100) / 100);

/** Read a 0–100 number out of the query string (shared links), or fall back. */
function param(params: URLSearchParams | null, key: string, fallback: string) {
  const raw = params?.get(key);
  if (raw == null) return fallback;
  const n = parseFloat(raw);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? String(n) : fallback;
}

/** Lowest percentage for each letter on the site's scale, best first. */
const LETTER_CUTOFFS: [string, number][] = [
  ["A", 93], ["A-", 90], ["B+", 87], ["B", 83], ["B-", 80],
  ["C+", 77], ["C", 73], ["C-", 70], ["D", 63], ["D-", 60],
];

/** How a required final score reads: secured, a normal target, a stretch, or out of reach. */
function verdict(req: number) {
  if (req <= 0) return { tone: "ok", label: "Already secured" };
  if (req > 100) return { tone: "no", label: "Out of reach" };
  if (req > 90) return { tone: "hard", label: "Tough but possible" };
  return { tone: "ok", label: "Reachable" };
}

function PctField({ id, label, value, onChange, placeholder }: {
  id: string; label: string; value: string; onChange: (v: string) => void; placeholder: string;
}) {
  return (
    <div className="fgc-field">
      <label htmlFor={id}>{label}</label>
      <div className="fgc-pct">
        <input id={id} className="fgc-input" type="text" inputMode="decimal" autoComplete="off"
          placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />
        <span>%</span>
      </div>
    </div>
  );
}

interface Part { id: string; name: string; grade: string; weight: string; }
const newPart = (name = "", grade = "", weight = ""): Part => ({ id: Math.random().toString(36).slice(2, 9), name, grade, weight });

/* ── Content ──────────────────────────────────────────────── */

const faqData = [
  {
    question: "How does a final grade calculator work?",
    answer: "Your course grade is a weighted average. The final exam carries its own share of that average, and everything you've done so far carries the rest. The calculator takes the grade you want, subtracts what your current work already contributes, and divides what's left by the weight of the final. That leftover is the score you need on the exam.",
  },
  {
    question: "Where do I find how much my final exam is worth?",
    answer: "Look in the grading section of your syllabus, usually a short table near the start that lists homework, quizzes, midterms and the final with a percentage next to each. Your school's learning portal often shows the same breakdown under the course's grade settings. If you can't find it, a one-line email to your teacher will settle it.",
  },
  {
    question: "The calculator says I need more than 100%. What does that mean?",
    answer: "It means the final alone can't lift you to that target, even with a perfect score. That isn't the end of the road: check whether there's extra credit, a dropped lowest score, or a curve, and run the numbers again with a slightly lower target. The class grade calculator further down this page shows exactly where a perfect final would leave you.",
  },
  {
    question: "What if my teacher reports my grade in points instead of a percentage?",
    answer: "Turn it into a percentage first: divide the points you've earned so far by the points that were possible so far, then multiply by 100. For example, 412 out of 480 points is 85.8%. Use that as your current grade.",
  },
  {
    question: "Is the current grade in my student portal the right number to use?",
    answer: "Usually, yes, as long as the portal only counts work that's already been graded. Some portals count missing or upcoming assignments as zero, which drags the number down. If your grade looks oddly low, use the several-grades calculator instead and enter only the work that's been marked.",
  },
  {
    question: "My final can replace my lowest test score. How do I handle that?",
    answer: "Run the calculator twice: once as normal, and once with that low test left out of your current grade and its weight added to the final. Whichever result asks less of you is the one that applies, because the replacement only kicks in when it helps.",
  },
  {
    question: "Does a curve change the answer?",
    answer: "A curve can only lower what you need, so treat the number here as the worst case. If your teacher curves the final or the course grade, you'll likely need a bit less than the calculator shows. Planning around the uncurved number keeps you safe either way.",
  },
];

/* ── Page ─────────────────────────────────────────────────── */

export default function Home() {
  useSeo({
    title: "Final Grade Calculator – What Do I Need on My Final Exam?",
    description: "Free final grade calculator: enter your current grade, the grade you want and the final exam weight to see the exact score you need. Formula and examples included.",
    path: "/",
    keywords: "final grade calculator, final exam calculator, what do i need on my final, grade needed on final exam, final exam grade calculator",
  });

  // Shared links (?current=85&weight=25&goal=90) open pre-filled.
  const params = typeof window === "undefined" ? null : new URLSearchParams(window.location.search);

  /* 1 — Final exam grade needed */
  const [current, setCurrent] = useState(() => param(params, "current", ""));
  const [goal, setGoal] = useState(() => param(params, "goal", ""));
  const [weight, setWeight] = useState(() => param(params, "weight", ""));
  const [copied, setCopied] = useState(false);

  const c = num(current), g = num(goal), w = num(weight);
  const ready = [c, g, w].every(Number.isFinite) && w > 0 && w <= 100;
  const req = ready ? calculateFinalGrade(c, w, g).requiredGrade : NaN;
  const v = ready ? verdict(req) : null;

  const copyLink = async () => {
    const url = `${window.location.origin}/?current=${c}&weight=${w}&goal=${g}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this link:", url);
    }
  };

  /* 2 — Several grades */
  const [parts, setParts] = useState<Part[]>(() => [newPart(), newPart(), newPart()]);
  const [goal2, setGoal2] = useState("");
  const [weight2, setWeight2] = useState("");
  const updatePart = (id: string, patch: Partial<Part>) => setParts(ps => ps.map(p => (p.id === id ? { ...p, ...patch } : p)));

  const graded = parts.map(p => ({ g: num(p.grade), w: num(p.weight) })).filter(p => Number.isFinite(p.g));
  const equalWeights = graded.length > 0 && graded.every(p => !(p.w > 0));
  const used = equalWeights ? graded.map(p => ({ grade: p.g, weight: 1 })) : graded.filter(p => p.w > 0).map(p => ({ grade: p.g, weight: p.w }));
  const avg = used.length ? calculateOverallGrade(used) : null;
  const sumWeights = equalWeights ? 0 : used.reduce((s, p) => s + p.weight, 0);
  // With weights entered and the final's weight left blank, the final is whatever share is left.
  const w2Typed = num(weight2);
  const w2 = Number.isFinite(w2Typed) ? w2Typed : !equalWeights && sumWeights > 0 && sumWeights < 100 ? 100 - sumWeights : NaN;
  const g2 = num(goal2);
  const ready2 = !!avg && Number.isFinite(g2) && w2 > 0 && w2 <= 100;
  const req2 = ready2 ? calculateFinalGrade(avg!.overallGrade, w2, g2).requiredGrade : NaN;
  const v2 = ready2 ? verdict(req2) : null;
  const weightsOff = ready2 && !equalWeights && Math.abs(sumWeights + w2 - 100) > 0.01;

  /* 3 — Class grade from a final score */
  const [current3, setCurrent3] = useState("");
  const [score3, setScore3] = useState("");
  const [weight3, setWeight3] = useState("");
  const c3 = num(current3), s3 = num(score3), w3 = num(weight3);
  const ready3 = [c3, s3, w3].every(Number.isFinite) && w3 >= 0 && w3 <= 100;
  const course3 = ready3 ? projectCourseGrade(c3, w3, s3) : NaN;

  const resetAll1 = () => { setCurrent(""); setGoal(""); setWeight(""); };
  const reset2 = () => { setParts([newPart(), newPart(), newPart()]); setGoal2(""); setWeight2(""); };
  const reset3 = () => { setCurrent3(""); setScore3(""); setWeight3(""); };

  return (
    <div className="fgc-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
        "@context": "https://schema.org/",
        "@type": "WebApplication",
        name: "Final Grade Calculator",
        url: "https://finalgradecalculators.us/",
        description: "Work out the score you need on your final exam to finish a class with the grade you want.",
        applicationCategory: "EducationalApplication",
        operatingSystem: "Any",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      }) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqData.map(f => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
      }) }} />

      <Header activePage="final-grade" />

      <div className="fgc-wrap">
        <main className="fgc-main">
          <h1 className="fgc-h1">Final Grade Calculator</h1>
          <p className="fgc-lead">
            Find out what you need on your final exam. Enter your grade right now, the class grade you're aiming
            for and how much the final counts. The score you need appears as you type.
          </p>
          <nav className="fgc-pills" aria-label="Related calculators">
            <Link href="/" className="fgc-pill on">Final grade calculator</Link>
            <Link href="/grade-calculator" className="fgc-pill">Grade calculator</Link>
            <Link href="/gpa-calculator" className="fgc-pill">GPA calculator</Link>
            <Link href="/test-grade-calculator" className="fgc-pill">Test grade calculator</Link>
          </nav>

          {/* ── 1. Final exam grade needed ── */}
          <section id="calculator" className="fgc-box" aria-label="Final exam grade needed">
            <div className="fgc-fields">
              <PctField id="current" label="Current grade" value={current} onChange={setCurrent} placeholder="82" />
              <PctField id="goal" label="Grade you want" value={goal} onChange={setGoal} placeholder="85" />
              <PctField id="weight" label="Final exam weight" value={weight} onChange={setWeight} placeholder="30" />
            </div>
            <div className="fgc-btns">
              <button type="button" className="fgc-btn" onClick={() => document.getElementById(ready ? "needed" : "current")?.focus()}>
                <Calculator style={{ width: 15, height: 15 }} />Calculate
              </button>
              <button type="button" className="fgc-btn ghost" onClick={resetAll1}><RotateCcw style={{ width: 14, height: 14 }} />Reset</button>
            </div>

            <div className="fgc-result" aria-live="polite">
              <p className="fgc-result-label">Final exam grade needed</p>
              {ready && v ? (
                <>
                  <div className="fgc-result-row">
                    <span id="needed" tabIndex={-1} className="fgc-big">{req <= 0 ? "0" : fmt(req)}%</span>
                    <span className={`fgc-badge ${v.tone}`}>{v.label}</span>
                  </div>
                  <div className="fgc-scale" aria-hidden="true">
                    <div className="fgc-scale-fill" style={{ width: `${Math.min(Math.max(req, 0), 100)}%`, background: req > 100 ? "#b91c1c" : undefined }} />
                  </div>
                  <div className="fgc-ticks" aria-hidden="true"><span>0%</span><span>20%</span><span>40%</span><span>60%</span><span>80%</span><span>100%</span></div>
                  <p className="fgc-says">
                    {req <= 0
                      ? <>You've already locked in {fmt(g)}%. Even a 0 on the final leaves you at {fmt(projectCourseGrade(c, w, 0))}%.</>
                      : req > 100
                      ? <>Even 100% on the final takes you to {fmt(projectCourseGrade(c, w, 100))}%, short of {fmt(g)}%. Try a lower target, or ask about extra credit.</>
                      : <>Score <strong>{fmt(req)}%</strong> or more on the final ({letterForPercentage(req)} level) to finish the class with {fmt(g)}%.</>}
                  </p>

                  <table className="fgc-mini">
                    <caption className="fgc-note" style={{ captionSide: "top", textAlign: "left", margin: "0 0 4px" }}>
                      Final exam grade needed for each letter grade
                    </caption>
                    <thead><tr><th>Class grade</th><th>Need on final</th></tr></thead>
                    <tbody>
                      {LETTER_CUTOFFS.map(([letter, cut]) => {
                        const r = calculateFinalGrade(c, w, cut).requiredGrade;
                        return (
                          <tr key={letter} className={letterForPercentage(g) === letter ? "here" : ""}>
                            <td>{letter} ({cut}%)</td>
                            <td className={r > 100 ? "muted" : ""}>{r <= 0 ? "Secured" : r > 100 ? `${fmt(r)}% (not possible)` : `${fmt(r)}%`}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  <button type="button" className="fgc-link-btn" onClick={copyLink}>
                    {copied ? <Check style={{ width: 14, height: 14 }} /> : <Link2 style={{ width: 14, height: 14 }} />}
                    {copied ? "Link copied" : "Copy a link to this result"}
                  </button>
                </>
              ) : (
                <p className="fgc-says" style={{ color: "#6b7280" }}>
                  {Number.isFinite(w) && (w <= 0 || w > 100)
                    ? "The final exam weight has to be between 0% and 100%."
                    : "Fill in all three boxes to see the score you need."}
                </p>
              )}
            </div>
          </section>

          {/* ── 2. Several grades ── */}
          <h2 id="several-grades">Final grade calculator with several grades</h2>
          <p>
            Don't know your current grade? List the work that's been graded so far with each weight from your syllabus.
            The calculator averages them for you, then works out what the final needs to be. Leave the final's weight
            empty and it uses whatever share of the course is left.
          </p>
          <section className="fgc-box" aria-label="Final grade with several grades">
            <div className="fgc-rows-head"><span>Assignment / test</span><span>Grade</span><span>Weight</span><span /></div>
            {parts.map((p, i) => (
              <div key={p.id} className="fgc-row">
                <input className="fgc-input text fgc-name" type="text" placeholder={`Assignment ${i + 1}`} value={p.name}
                  onChange={e => updatePart(p.id, { name: e.target.value })} aria-label={`Assignment ${i + 1} name`} />
                <div className="fgc-pct">
                  <input className="fgc-input" type="text" inputMode="decimal" placeholder="Grade" value={p.grade}
                    onChange={e => updatePart(p.id, { grade: e.target.value })} aria-label={`Assignment ${i + 1} grade`} />
                  <span>%</span>
                </div>
                <div className="fgc-pct">
                  <input className="fgc-input" type="text" inputMode="decimal" placeholder="Weight" value={p.weight}
                    onChange={e => updatePart(p.id, { weight: e.target.value })} aria-label={`Assignment ${i + 1} weight`} />
                  <span>%</span>
                </div>
                <button type="button" className="fgc-del" disabled={parts.length === 1} aria-label={`Remove assignment ${i + 1}`}
                  onClick={() => setParts(ps => ps.filter(x => x.id !== p.id))}><X style={{ width: 15, height: 15 }} /></button>
              </div>
            ))}
            <button type="button" className="fgc-add" onClick={() => setParts(ps => [...ps, newPart()])}><Plus style={{ width: 14, height: 14 }} />Add grade</button>

            <div className="fgc-fields two">
              <PctField id="goal2" label="Grade you want" value={goal2} onChange={setGoal2} placeholder="85" />
              <PctField id="weight2" label="Final exam weight" value={weight2} onChange={setWeight2}
                placeholder={!equalWeights && sumWeights > 0 && sumWeights < 100 ? fmt(100 - sumWeights) : "40"} />
            </div>
            <div className="fgc-btns">
              <button type="button" className="fgc-btn ghost" onClick={reset2}><RotateCcw style={{ width: 14, height: 14 }} />Reset</button>
            </div>

            <div className="fgc-result" aria-live="polite">
              <p className="fgc-result-label">Final exam grade needed</p>
              {ready2 && v2 ? (
                <>
                  <div className="fgc-result-row">
                    <span className="fgc-big">{req2 <= 0 ? "0" : fmt(req2)}%</span>
                    <span className={`fgc-badge ${v2.tone}`}>{v2.label}</span>
                  </div>
                  <p className="fgc-says">
                    Your graded work averages <strong>{fmt(avg!.overallGrade)}%</strong>
                    {equalWeights ? " (no weights entered, so each grade counts the same)" : ` across ${fmt(sumWeights)}% of the course`}.
                    {" "}With the final worth {fmt(w2)}%,{" "}
                    {req2 <= 0 ? <>you've already secured {fmt(g2)}%.</>
                      : req2 > 100 ? <>{fmt(g2)}% is out of reach: a perfect final gets you {fmt(projectCourseGrade(avg!.overallGrade, w2, 100))}%.</>
                      : <>you need {fmt(req2)}% on it to finish with {fmt(g2)}%.</>}
                  </p>
                  {weightsOff && (
                    <p className="fgc-note">
                      Heads up: your weights plus the final add up to {fmt(sumWeights + w2)}%, not 100%. The answer treats the
                      graded work as everything other than the final, so check your syllabus if that's not right.
                    </p>
                  )}
                </>
              ) : (
                <p className="fgc-says" style={{ color: "#6b7280" }}>
                  {!avg ? "Enter at least one grade." : "Add the grade you want and the final exam weight."}
                </p>
              )}
            </div>
          </section>

          {/* ── 3. Class grade ── */}
          <h2 id="class-grade">Class grade calculator</h2>
          <p>Already took the final, or want to test a score? Enter it here to see the class grade you'd end up with.</p>
          <section className="fgc-box" aria-label="Class grade calculator">
            <div className="fgc-fields">
              <PctField id="current3" label="Current grade" value={current3} onChange={setCurrent3} placeholder="88" />
              <PctField id="score3" label="Final exam grade" value={score3} onChange={setScore3} placeholder="76" />
              <PctField id="weight3" label="Final exam weight" value={weight3} onChange={setWeight3} placeholder="20" />
            </div>
            <div className="fgc-btns">
              <button type="button" className="fgc-btn ghost" onClick={reset3}><RotateCcw style={{ width: 14, height: 14 }} />Reset</button>
            </div>
            <div className="fgc-result" aria-live="polite">
              <p className="fgc-result-label">Class grade</p>
              {ready3 ? (
                <div className="fgc-result-row">
                  <span className="fgc-big">{fmt(course3)}%</span>
                  <span className="fgc-badge ok">{letterForPercentage(course3)}</span>
                </div>
              ) : (
                <p className="fgc-says" style={{ color: "#6b7280" }}>Fill in all three boxes to see your class grade.</p>
              )}
            </div>
          </section>

          {/* ── Article ── */}
          <h2 id="formula">How to calculate the grade you need on your final</h2>
          <p>
            Your class grade is split into two parts: the final exam, and everything before it. If the final is worth
            <em> w</em>, the work you've already done is worth the rest, <em>1 − w</em>. To end on the grade you want,
            those two parts have to add up to it. Rearrange that and you get the formula this final grade calculator uses:
          </p>
          <div className="fgc-formula">
            F = (G − (1 − w) × C) ÷ w
            <small>F = grade needed on the final · G = class grade you want · C = current grade · w = final exam weight (as a decimal, so 30% = 0.30)</small>
          </div>
          <p>In plain words: take the grade you want, subtract what your current work already earns you, and divide the gap by the weight of the final.</p>

          <h3 id="examples">Example: one current grade</h3>
          <p>
            Maya has an 82% in chemistry going into the final, which is worth 30% of the class. She wants a B+, which her
            school sets at 87%.
          </p>
          <div className="fgc-steps">
            <p>F = (87 − 0.70 × 82) ÷ 0.30</p>
            <p>F = (87 − 57.4) ÷ 0.30</p>
            <p>F = 29.6 ÷ 0.30 = 98.67%</p>
          </div>
          <p>
            Nearly perfect, which is a lot of pressure. If she aims for an 85% instead, she needs (85 − 57.4) ÷ 0.30 = 92%,
            and for an 83% (a B) she needs 85.33%. Moving the target by a few points changes the final score she needs by
            far more, because the final is only 30% of the class. That's worth knowing before you decide how to study.
          </p>

          <h3>Example with several grades</h3>
          <p>Jordan's history class is graded like this, with the final worth the remaining 40%:</p>
          <div className="fgc-table-wrap">
            <table className="fgc-table">
              <thead><tr><th>Graded work</th><th>Grade</th><th>Weight</th></tr></thead>
              <tbody>
                <tr><td>Homework</td><td>92%</td><td>15%</td></tr>
                <tr><td>Quizzes</td><td>78%</td><td>20%</td></tr>
                <tr><td>Midterm</td><td>74%</td><td>25%</td></tr>
                <tr><td>Final exam</td><td>?</td><td>40%</td></tr>
              </tbody>
            </table>
          </div>
          <p>First, find the current grade as a weighted average of the work done so far:</p>
          <div className="fgc-steps">
            <p>C = (92 × 15 + 78 × 20 + 74 × 25) ÷ (15 + 20 + 25)</p>
            <p>C = (1380 + 1560 + 1850) ÷ 60 = 4790 ÷ 60 = 79.83%</p>
          </div>
          <p>Then use that in the final grade formula. Jordan wants to finish with an 80%:</p>
          <div className="fgc-steps">
            <p>F = (80 − 0.60 × 79.83) ÷ 0.40</p>
            <p>F = (80 − 47.9) ÷ 0.40 = 80.25%</p>
          </div>
          <p>
            So Jordan needs about 80% on the final, which is roughly the level they've been working at all term. Pushing for
            an 85% would take 92.75%. The <a href="#several-grades">several-grades calculator</a> above does both steps at once.
          </p>

          <h2 id="class-grade-formula">How to calculate your class grade after the final</h2>
          <p>Going the other way is simpler. Your class grade is the two parts added together, each multiplied by its weight:</p>
          <div className="fgc-formula">
            G = (1 − w) × C + w × F
            <small>G = class grade · C = grade before the final · F = final exam grade · w = final exam weight</small>
          </div>
          <p>
            Say you had an 88% before the final, scored 76% on it, and the final was worth 20%. Your class grade is
            0.80 × 88 + 0.20 × 76 = 70.4 + 15.2 = <strong>85.6%</strong>, a B. A weaker final pulled you down a couple of
            points, but the 80% of the class you'd already earned did most of the work.
          </p>

          <h2 id="letter-grades">Letter grades and percentages</h2>
          <p>
            This is the common US scale the calculator uses for letter grades. Schools vary, so if your syllabus lists
            different cut-offs, trust your syllabus.
          </p>
          <div className="fgc-table-wrap">
            <table className="fgc-table">
              <thead><tr><th>Letter grade</th><th>Percentage</th><th>GPA points</th></tr></thead>
              <tbody>
                {[
                  ["A", "93 – 100%", "4.0"], ["A-", "90 – 92%", "3.7"], ["B+", "87 – 89%", "3.3"], ["B", "83 – 86%", "3.0"],
                  ["B-", "80 – 82%", "2.7"], ["C+", "77 – 79%", "2.3"], ["C", "73 – 76%", "2.0"], ["C-", "70 – 72%", "1.7"],
                  ["D+", "67 – 69%", "1.3"], ["D", "63 – 66%", "1.0"], ["D-", "60 – 62%", "0.7"], ["F", "Below 60%", "0.0"],
                ].map(([l, p, gp]) => <tr key={l}><td>{l}</td><td>{p}</td><td>{gp}</td></tr>)}
              </tbody>
            </table>
          </div>

          <h2 id="tips">Making the most of the number</h2>
          <ul>
            <li><strong>Use the exact weight.</strong> "About a third" and 30% give noticeably different answers. Copy the number from your syllabus.</li>
            <li><strong>Check the whole ladder.</strong> The table under the result shows the score you need for every letter grade, so you can see which targets are realistic.</li>
            <li><strong>Plan, then stop checking.</strong> Once you know you need, say, 84%, put the time into practice problems rather than rerunning the numbers.</li>
            <li><strong>Talk to your teacher early.</strong> If the answer is over 100%, ask about extra credit or retakes before the exam, not after.</li>
          </ul>

          <h2 id="faq">Frequently asked questions</h2>
          <div className="fgc-faq">
            {faqData.map(f => (
              <details key={f.question}>
                <summary>{f.question}</summary>
                <p>{f.answer}</p>
              </details>
            ))}
          </div>
        </main>

        <aside className="fgc-side">
          <div className="fgc-side-box">
            <h2>Grade calculators</h2>
            <ul>
              {ALL_CALCULATORS.map(calc => (
                <li key={calc.href}><Link href={calc.href} className={calc.href === "/" ? "on" : ""}>{calc.label}</Link></li>
              ))}
            </ul>
          </div>
          <div className="fgc-side-box">
            <h2>On this page</h2>
            <ul>
              <li><a href="#calculator">Final exam grade needed</a></li>
              <li><a href="#several-grades">With several grades</a></li>
              <li><a href="#class-grade">Class grade calculator</a></li>
              <li><a href="#formula">Formula</a></li>
              <li><a href="#examples">Worked examples</a></li>
              <li><a href="#letter-grades">Letter grade table</a></li>
              <li><a href="#faq">FAQ</a></li>
            </ul>
          </div>
        </aside>
      </div>

      <Footer />
    </div>
  );
}
