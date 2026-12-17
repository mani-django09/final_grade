import { Link } from "wouter";
import CalcPage from "@/components/CalcPage";
import { ALL_CALCULATORS } from "@/components/CalculatorLinks";
import { useSeo } from "@/hooks/useSeo";

const LAST_UPDATED = "December 17, 2026";
const EMAIL = "contact@finalgradecalculators.us";

export default function Terms() {
  useSeo({
    title: "Terms of Service – FinalGradeCalculators.us",
    description: "Terms of service for the free grade, GPA and test score calculators on FinalGradeCalculators.us, including acceptable use, accuracy and liability.",
    path: "/terms",
  });

  return (
    <CalcPage
      path="/terms"
      title="Terms of service"
      lead={<>Last updated {LAST_UPDATED}. These terms cover your use of FinalGradeCalculators.us and its calculators.</>}
      related={[]}
      toc={[
        { id: "summary", label: "The short version" },
        { id: "agreement", label: "Agreement to these terms" },
        { id: "service", label: "The service" },
        { id: "use", label: "Acceptable use" },
        { id: "accuracy", label: "Accuracy" },
        { id: "warranties", label: "No warranties" },
        { id: "liability", label: "Limitation of liability" },
        { id: "data", label: "Your inputs" },
        { id: "third-party", label: "Ads and other sites" },
        { id: "changes", label: "Changes and governing law" },
        { id: "contact", label: "Contact" },
      ]}
      schema={[{
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: "Terms of service",
        url: "https://finalgradecalculators.us/terms",
        dateModified: "2026-12-17",
      }]}
    >
      <h2 id="summary" style={{ marginTop: 8 }}>The short version</h2>
      <ul>
        <li>The calculators are free tools to help you plan. Use them as much as you like.</li>
        <li>They're provided as they are, and a result is not an official grade.</li>
        <li>Check anything important against your syllabus or with your teacher.</li>
        <li>Use the site reasonably and don't try to break it.</li>
      </ul>

      <h2 id="agreement">Agreement to these terms</h2>
      <p>
        By using FinalGradeCalculators.us you agree to these terms. If you don't agree with any part of them, please don't
        use the site.
      </p>

      <h2 id="service">The service</h2>
      <p>The site offers free calculators, each answering one grade or score question:</p>
      <ul>
        {ALL_CALCULATORS.map(c => <li key={c.href}><Link href={c.href}>{c.label}</Link></li>)}
      </ul>
      <p>We may add, change or remove calculators and features at any time.</p>

      <h2 id="use">Acceptable use</h2>
      <p>When using the site, you agree to:</p>
      <ul>
        <li>use the calculators for personal, educational or teaching purposes;</li>
        <li>not use bots, scrapers or other automated systems to access the site in bulk;</li>
        <li>not try to interfere with, overload or disrupt the site or its servers;</li>
        <li>not present the site's results as official grades or records.</li>
      </ul>

      <h2 id="accuracy">Accuracy and verification</h2>
      <p>
        The calculators use standard formulas, explained on each page, but they are <strong>educational tools, not
        official records</strong>. They can't know your course's curve, extra credit, dropped assignments, rounding rule or
        your school's own letter-grade and GPA scale unless you enter them. The AP and SAT score calculators give estimates,
        because the official scoring tables are not fully published.
      </p>
      <p>
        Always confirm a result with your syllabus, your teacher or your school before making a decision based on it.
      </p>

      <h2 id="warranties">No warranties</h2>
      <p>
        The site is provided "as is" and "as available", without warranties of any kind. We don't guarantee that it will
        be uninterrupted or error-free, or that every result will be accurate for your situation.
      </p>

      <h2 id="liability">Limitation of liability</h2>
      <p>
        To the extent permitted by law, we're not liable for any damages arising from your use of the site, including any
        consequences of relying on a calculator's result without checking it independently.
      </p>

      <h2 id="data">Your inputs stay yours</h2>
      <p>
        Anything you type into a calculator, such as grades, weights or course names, is processed in your browser and is
        not sent to or stored on our servers. The <Link href="/privacy">privacy policy</Link> explains what usage
        information is collected and how.
      </p>

      <h2 id="third-party">Ads and other sites</h2>
      <p>
        The site shows ads served by Google AdSense and links to other websites. We don't control the content of ads or
        third-party sites and aren't responsible for them. Your use of those sites is covered by their own terms.
      </p>

      <h2 id="changes">Changes and governing law</h2>
      <p>
        We may update these terms over time and will change the date at the top when we do. Continuing to use the site after
        a change means you accept the updated terms. These terms are governed by the laws of the United States, without
        regard to conflict-of-law provisions.
      </p>

      <h2 id="contact">Contact</h2>
      <p>
        Questions about these terms are welcome at <a href={`mailto:${EMAIL}`}>{EMAIL}</a>, or through the{" "}
        <Link href="/contact">contact page</Link>.
      </p>
    </CalcPage>
  );
}
