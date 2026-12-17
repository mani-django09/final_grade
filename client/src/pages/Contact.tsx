import { Link } from "wouter";
import CalcPage from "@/components/CalcPage";
import { useSeo } from "@/hooks/useSeo";

const EMAIL = "contact@finalgradecalculators.us";

export default function Contact() {
  useSeo({
    title: "Contact Us – FinalGradeCalculators.us",
    description: "Found a result that looks wrong, have an idea for a calculator, or a question about how something works? Email the FinalGradeCalculators.us team. Every message is read.",
    path: "/contact",
  });

  return (
    <CalcPage
      path="/contact"
      title="Contact us"
      lead={<>Questions, corrections and ideas all go to one inbox, and a real person reads every message.</>}
      related={[]}
      toc={[
        { id: "email", label: "Email us" },
        { id: "what", label: "What to write about" },
        { id: "bug", label: "Reporting a wrong result" },
        { id: "first", label: "Before you write" },
      ]}
      schema={[{
        "@context": "https://schema.org",
        "@type": "ContactPage",
        name: "Contact FinalGradeCalculators.us",
        url: "https://finalgradecalculators.us/contact",
        mainEntity: { "@type": "Organization", name: "FinalGradeCalculators.us", email: EMAIL, url: "https://finalgradecalculators.us" },
      }]}
    >
      <style>{`
        .ct-email { margin: 8px 0 10px; padding: 20px; border-radius: 12px; background: #f6f4ee; border: 1px solid #e7e2d6; }
        .ct-email small { display: block; font-size: 0.85rem; color: #6b7280; margin-bottom: 6px; }
        .ct-email a { font-size: 1.2rem; font-weight: 700; color: #111; overflow-wrap: anywhere; text-decoration: underline; text-underline-offset: 3px; }
        .ct-email p { margin: 10px 0 0 !important; font-size: 0.9rem !important; color: #4b5563 !important; }
      `}</style>

      <h2 id="email" style={{ marginTop: 8 }}>Email us</h2>
      <div className="ct-email">
        <small>Email</small>
        <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
        <p>We read every message and reply as soon as we can. There's no form to fill in and no account needed.</p>
      </div>

      <h2 id="what">What to write about</h2>
      <ul>
        <li><strong>A result that looks wrong.</strong> This is the most useful message you can send. See below for what to include.</li>
        <li><strong>Something that doesn't make sense.</strong> A field, a result or a term on a page that isn't clear.</li>
        <li><strong>A page that won't work</strong> on your phone, tablet or browser.</li>
        <li><strong>A calculator you wish existed,</strong> or an option your school's grading needs, like a different letter scale.</li>
        <li><strong>Anything about privacy or ads,</strong> covered in more detail in the <Link href="/privacy">privacy policy</Link>.</li>
      </ul>

      <h2 id="bug">Reporting a wrong result</h2>
      <p>To check a calculation quickly, we need to be able to repeat it. Please include:</p>
      <ol>
        <li>The calculator's page, for example the <Link href="/grade-calculator">Grade Calculator</Link>.</li>
        <li>Every number you entered and any options you picked, such as Points mode or the A–F scale.</li>
        <li>The result you got, and the result you expected.</li>
        <li>Where the expected number comes from, if you have it, such as your syllabus or your school's online gradebook.</li>
      </ol>
      <p>
        A short example helps a lot: "Final Grade Calculator: current 82, want 87, final worth 30%. It says 98.67%, my
        teacher says 98%." Often the difference turns out to be a rounding or scale rule we can explain or add an option for.
      </p>

      <h2 id="first">Before you write</h2>
      <p>
        Many questions are already answered on the calculator pages themselves. Each one has the formula, worked examples
        and a FAQ covering things like weights that don't add up to 100%, curves, dropped grades and Honors or AP bonuses.
        The <Link href="/">Final Grade Calculator</Link> and <Link href="/gpa-calculator">GPA Calculator</Link> pages are good
        places to start.
      </p>
      <p>
        Please don't email grades or personal details you wouldn't want stored in an inbox. We never need your name, school
        or student ID to answer a question.
      </p>
    </CalcPage>
  );
}
