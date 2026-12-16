// Saves a rendered HTML snapshot of every known route into dist/public, so
// crawlers that don't run JS still get real page content (see serveStatic in
// server/_core/vite.ts). Run after `vite build`.
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, "dist", "public");

const CHROME_PATHS = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];

const TYPES = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
};

function knownRoutes() {
  const source = fs.readFileSync(path.join(root, "server/_core/vite.ts"), "utf-8");
  const block = source.match(/KNOWN_ROUTES\s*=\s*new Set\(\[([\s\S]*?)\]\)/)?.[1];
  if (!block) throw new Error("KNOWN_ROUTES not found in server/_core/vite.ts");
  return [...block.matchAll(/"(\/[^"]*)"/g)].map(match => match[1]);
}

// The admin dashboard gets the bare app shell: no tag manager, ads or
// structured data, and kept out of search results.
function adminShell(html) {
  return html
    .replace(/<!-- Google Tag Manager -->[\s\S]*?<\/script>\s*<script[^>]*googletagmanager[^>]*><\/script>/, "")
    .replace(/<!-- Google AdSense -->[\s\S]*?<\/script>/, "")
    .replace(/<noscript><iframe[^>]*googletagmanager[\s\S]*?<\/noscript>/, "")
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
    .replace(/<meta name="(description|keywords)"[^>]*>/g, "")
    .replace(/<link rel="canonical"[^>]*>/, "")
    .replace(/<meta (property|name)="(og|twitter):[^>]*>/g, "")
    .replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex, nofollow" />')
    .replace(/<title>[\s\S]*?<\/title>/, "<title>Admin · Final Grade Calculators</title>");
}

export async function prerender() {
  const chrome = CHROME_PATHS.find(p => p && fs.existsSync(p));
  if (!chrome) throw new Error("Chrome not found. Set CHROME_PATH.");

  // Read once, before any snapshot overwrites index.html.
  const shell = fs.readFileSync(path.join(dist, "index.html"));
  fs.writeFileSync(path.join(dist, "admin.html"), adminShell(shell.toString("utf-8")));
  const server = http.createServer((req, res) => {
    const file = path.join(dist, req.url.split("?")[0]);
    const type = TYPES[path.extname(file)];
    if (file.startsWith(dist) && type && fs.existsSync(file)) {
      res.writeHead(200, { "Content-Type": type });
      res.end(fs.readFileSync(file));
    } else {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(shell);
    }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "prerender-"));

  try {
    const pages = [];
    for (const route of knownRoutes()) {
      const { stdout: html } = await promisify(execFile)(
        chrome,
        [
          "--headless=new",
          "--disable-gpu",
          "--no-first-run",
          `--user-data-dir=${profile}`,
          "--window-size=1280,900",
          "--virtual-time-budget=10000",
          // Keeps the build out of Analytics and AdSense, and keeps scripts and
          // ad markup those tags inject out of the saved HTML.
          "--host-resolver-rules=MAP *.googletagmanager.com 127.0.0.1:9, MAP *.google-analytics.com 127.0.0.1:9, MAP *.googlesyndication.com 127.0.0.1:9, MAP *.doubleclick.net 127.0.0.1:9, MAP *.adtrafficquality.google 127.0.0.1:9",
          "--dump-dom",
          base + route,
        ],
        { encoding: "utf-8", maxBuffer: 20 * 1024 * 1024, timeout: 90_000 }
      );
      if (!html.includes('<div id="root">') || html.includes('<div id="root"></div>')) {
        throw new Error(`Prerender of ${route} came out empty`);
      }
      pages.push([route, html]);
      console.log(`prerendered ${route}`);
    }
    for (const [route, html] of pages) {
      const dir = path.join(dist, route);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "index.html"), html);
    }
  } finally {
    server.close();
    // Chrome can hold the profile for a moment after exiting; a leftover temp
    // folder is not worth failing the build over.
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {}
  }
}
