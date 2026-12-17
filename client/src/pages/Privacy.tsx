import { Link } from "wouter";
import CalcPage from "@/components/CalcPage";
import { useSeo } from "@/hooks/useSeo";

const LAST_UPDATED = "December 17, 2026";
const EMAIL = "contact@finalgradecalculators.us";

const ext = (href: string, text: string) => <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>;

export default function Privacy() {
  useSeo({
    title: "Privacy Policy – FinalGradeCalculators.us",
    description: "How FinalGradeCalculators.us handles data: calculations run in your browser and your inputs are never saved. We measure visits with Google Analytics and our own page statistics, and show ads through Google AdSense.",
    path: "/privacy",
  });

  return (
    <CalcPage
      path="/privacy"
      title="Privacy policy"
      lead={<>Last updated {LAST_UPDATED}. This page explains what happens to your information when you use
        FinalGradeCalculators.us, in plain language.</>}
      related={[]}
      toc={[
        { id: "summary", label: "The short version" },
        { id: "calculators", label: "Your calculator inputs" },
        { id: "statistics", label: "Our page statistics" },
        { id: "analytics", label: "Google Analytics" },
        { id: "ads", label: "Advertising" },
        { id: "choices", label: "Your choices" },
        { id: "logs", label: "Server logs" },
        { id: "children", label: "Children" },
        { id: "changes", label: "Changes and contact" },
      ]}
      schema={[{
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: "Privacy policy",
        url: "https://finalgradecalculators.us/privacy",
        dateModified: "2026-12-17",
      }]}
    >
      <h2 id="summary" style={{ marginTop: 8 }}>The short version</h2>
      <div className="fgc-table-wrap">
        <table className="fgc-table">
          <thead><tr><th>What</th><th>What happens to it</th></tr></thead>
          <tbody>
            <tr><td>Grades, weights and course names you type</td><td>Stay in your browser. Never sent to our server or saved.</td></tr>
            <tr><td>Name, email, account</td><td>Never asked for. The site has no sign-up.</td></tr>
            <tr><td>Which pages you visit and how you use them</td><td>Measured by Google Analytics and by our own page statistics.</td></tr>
            <tr><td>Ads</td><td>Served by Google AdSense, which uses cookies. You can turn off personalized ads.</td></tr>
          </tbody>
        </table>
      </div>

      <h2 id="calculators">Your calculator inputs</h2>
      <p>
        Every calculation on this site, from final grades to GPA and test scores, runs in your browser using JavaScript.
        The numbers and names you type are not sent to our server, are not stored in your browser's storage, and are not
        shared with analytics or advertising providers. Refresh or close the page and they're gone.
      </p>
      <p>
        One exception you control: the Final Grade Calculator can copy a share link. That link contains the three numbers
        in its address so whoever opens it sees the same result. Nothing is sent anywhere unless you share the link yourself.
      </p>

      <h2 id="statistics">Our own page statistics</h2>
      <p>
        To understand which calculators people use and where they get stuck, the site records basic usage statistics on
        our own server. This uses no cookies. Instead, your browser keeps a random visitor ID in local storage and a
        session ID that lasts for the visit. With those IDs we record:
      </p>
      <ul>
        <li>the pages you view, how long you spend on them and how far you scroll;</li>
        <li>how you arrived, such as a search engine, another website or a campaign link;</li>
        <li>clicks on links and buttons, and <strong>which</strong> calculator fields you used, but never what you typed in them;</li>
        <li>your browser, operating system, device type, screen size, language and approximate country (worked out from your time zone or our network provider, not from GPS);</li>
        <li>errors that stop a page from working.</li>
      </ul>
      <p>
        Your IP address is used briefly to block abuse and is not saved with these statistics. The data stays on our
        server, is seen only by the site's operators, and is never sold or shared. Clearing your browser's site data
        removes the visitor ID.
      </p>

      <h2 id="analytics">Google Analytics</h2>
      <p>
        We also use Google Analytics, loaded through Google Tag Manager, to measure traffic. Google Analytics sets cookies
        and collects information such as the pages you view, your browser and device, and your approximate location. Your
        calculator inputs are not sent to it. You can block these cookies in your browser or install the{" "}
        {ext("https://tools.google.com/dlpage/gaoptout", "Google Analytics opt-out add-on")}. Read{" "}
        {ext("https://policies.google.com/technologies/partner-sites", "how Google uses information from sites that use its services")}.
      </p>

      <h2 id="ads">Advertising</h2>
      <p>
        Ads on this site are served by Google AdSense and pay for running it. Third-party vendors, including Google, use
        cookies to serve ads based on your previous visits to this site and other websites. Google's use of advertising
        cookies lets it and its partners show you ads based on those visits.
      </p>
      <p>
        You can opt out of personalized advertising in {ext("https://adssettings.google.com", "Google Ads Settings")}, and
        out of some other vendors' use of cookies for personalized ads at {ext("https://www.aboutads.info/choices/", "www.aboutads.info")}.
        Learn more about {ext("https://policies.google.com/technologies/ads", "how Google uses cookies in advertising")}.
        Advertisers never receive the numbers you type into the calculators.
      </p>

      <h2 id="choices">Your choices</h2>
      <ul>
        <li><strong>Block or delete cookies</strong> in your browser settings. The calculators keep working without them.</li>
        <li><strong>Clear site data</strong> for finalgradecalculators.us to remove our visitor ID from local storage.</li>
        <li><strong>Turn off personalized ads</strong> through Google Ads Settings or aboutads.info, linked above.</li>
        <li><strong>Use a content blocker or private window</strong> if you prefer not to be measured at all.</li>
      </ul>

      <h2 id="logs">Server logs</h2>
      <p>
        Like any website, our hosting server receives basic connection details with each request, such as your IP address,
        browser type and the page requested. These logs are used to keep the site running and secure, and are not used for
        advertising.
      </p>

      <h2 id="children">Children</h2>
      <p>
        The calculators are made for students of all ages and never ask anyone for personal information. The only data
        collected is the usage statistics, analytics and advertising data described above.
      </p>

      <h2 id="changes">Changes to this policy and contact</h2>
      <p>
        If the way this site handles data changes, we'll update this page and the date at the top. Questions about privacy
        are welcome at <a href={`mailto:${EMAIL}`}>{EMAIL}</a>, or see the <Link href="/contact">contact page</Link>.
      </p>
    </CalcPage>
  );
}
