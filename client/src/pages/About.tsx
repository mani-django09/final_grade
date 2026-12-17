import { Link } from "wouter";
import CalcPage from "@/components/CalcPage";
import { useSeo } from "@/hooks/useSeo";

const SITE = "https://finalgradecalculators.us";

const TOOLS: { href: string; name: string; question: string }[] = [
  { href: "/", name: "Final Grade Calculator", question: "What score do I need on my final exam to finish with the grade I want?" },
  { href: "/grade-calculator", name: "Grade Calculator", question: "What's my grade in this class right now, given my assignments and their weights?" },
  { href: "/test-grade-calculator", name: "Test Grade Calculator", question: "What percentage and letter grade is this test, and what's the chart for the whole class set?" },
  { href: "/gpa-calculator", name: "GPA Calculator", question: "What's my GPA for this term, weighted or unweighted?" },
  { href: "/high-school-gpa-calculator", name: "High School GPA Calculator", question: "What's my GPA across 9th to 12th grade?" },
  { href: "/weighted-gpa-calculator", name: "Weighted GPA Calculator", question: "How much do my Honors and AP classes add to my GPA?" },
  { href: "/cumulative-gpa-calculator", name: "Cumulative GPA Calculator", question: "What's my overall GPA, and what do I need next term to reach a target?" },
  { href: "/ap-score-calculator", name: "AP Score Calculator", question: "What 1–5 score is my AP practice exam likely to get?" },
  { href: "/sat-score-calculator", name: "SAT Score Calculator", question: "What would my digital SAT practice test score be?" },
];

export default function AboutUs() {
  useSeo({
    title: "About FinalGradeCalculators.us – Free Grade and GPA Calculators",
    description: "Who FinalGradeCalculators.us is for, the calculators it offers, how the formulas are checked and how the site stays free. No account, and your grades never leave your browser.",
    path: "/about",
  });

  return (
    <CalcPage
      path="/about"
      title="About FinalGradeCalculators.us"
      lead={<>Free calculators for the grade questions that come up every term: what you need on a final, where you
        stand in a class, and what your GPA really is. No account, and the numbers you type never leave your browser.</>}
      related={[]}
      toc={[
        { id: "why", label: "Why this site exists" },
        { id: "tools", label: "The calculators" },
        { id: "accuracy", label: "How the math is checked" },
        { id: "privacy", label: "Your data" },
        { id: "free", label: "How it stays free" },
        { id: "feedback", label: "Feedback and corrections" },
      ]}
      schema={[{
        "@context": "https://schema.org",
        "@type": "AboutPage",
        name: "About FinalGradeCalculators.us",
        url: `${SITE}/about`,
        about: { "@type": "Organization", name: "FinalGradeCalculators.us", url: SITE, email: "contact@finalgradecalculators.us" },
      }]}
    >
      <h2 id="why">Why this site exists</h2>
      <p>
        Most grade questions come down to a weighted average, and a weighted average is easy to get wrong at midnight
        before an exam. Did you divide by the right total? Does the 5% homework category matter? Is that 92 an A or an A-
        at your school? FinalGradeCalculators.us does that arithmetic for you and shows the formula behind every answer,
        so you can check it, learn it, and trust it.
      </p>
      <p>
        The site is built for high school and college students first, and it's just as useful for parents checking a
        report card and teachers marking a stack of tests.
      </p>

      <h2 id="tools">The calculators</h2>
      <p>Each tool answers one question. Pick the one that matches what you're asking:</p>
      <div className="fgc-table-wrap">
        <table className="fgc-table">
          <thead><tr><th>Calculator</th><th>The question it answers</th></tr></thead>
          <tbody>
            {TOOLS.map(t => (
              <tr key={t.href}><td><Link href={t.href}>{t.name}</Link></td><td>{t.question}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 id="accuracy">How the math is checked</h2>
      <p>
        Every calculator uses the standard formula for its job, and each page writes that formula out with worked
        examples you can follow by hand. Most of them come back to the same weighted average:
      </p>
      <div className="fgc-formula">
        Grade = (g₁ × w₁ + g₂ × w₂ + … + gₙ × wₙ) ÷ (w₁ + w₂ + … + wₙ)
        <small>g = each grade · w = its weight (or credit hours, for GPA)</small>
      </div>
      <ul>
        <li><strong>Shared code:</strong> the grade, GPA and test-score math lives in one place, so every page that uses a formula gets the same answer.</li>
        <li><strong>Automated tests:</strong> the formulas are covered by automated tests with known answers, so a change that breaks the math gets caught.</li>
        <li><strong>Worked examples:</strong> the numbers in each article are checked against the calculator itself, so the page and the tool always agree.</li>
        <li><strong>Stated assumptions:</strong> where schools differ, such as letter-grade cut-offs or Honors bonuses, the page says which scale it uses and lets you change it where it can.</li>
      </ul>
      <p>
        Two calculators are estimates by nature. The AP and SAT score calculators rely on scoring tables that College
        Board doesn't fully publish, and their pages say so next to the result.
      </p>

      <h2 id="privacy">Your data</h2>
      <p>
        Every calculation runs in your browser. The grades, weights and course names you type are not sent to our server
        or saved anywhere, so refreshing the page clears them. The site doesn't ask for an account, a name or an email
        address. We do measure how the site is used, through Google Analytics and our own privacy-friendly page
        statistics, and ads are served by Google AdSense. The <Link href="/privacy">privacy policy</Link> explains
        exactly what that involves and how to opt out.
      </p>

      <h2 id="free">How it stays free</h2>
      <p>
        The calculators are free to use, with no sign-up, no paywalled features and no limit on how often you use them.
        Ads shown by Google AdSense cover the cost of running the site. Ads never change a result, and advertisers never
        see the numbers you type.
      </p>

      <h2 id="feedback">Feedback and corrections</h2>
      <p>
        If a result looks wrong, a page is unclear, or there's a calculator you wish existed, we want to hear about it. A
        wrong number is treated as the most urgent kind of bug. Write to us through the <Link href="/contact">contact
        page</Link> and include the numbers you entered, so we can reproduce it.
      </p>
    </CalcPage>
  );
}
