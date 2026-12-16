// Turns raw request context (referrer, landing URL, user agent, timezone)
// into the dimensions the dashboard groups by. No external lookups: nothing
// about a visitor leaves this server.
import type { SourceKind } from "@shared/analytics";

const SITE_HOSTS = ["finalgradecalculators.us", "localhost", "127.0.0.1"];

type Rule = [RegExp, SourceKind, string];

// Order matters: AI assistants on google.com / bing.com must win over search.
const HOST_RULES: Rule[] = [
  [/(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$|(^|\.)openai\.com$/, "AI Assistant", "ChatGPT"],
  [/(^|\.)perplexity\.ai$/, "AI Assistant", "Perplexity"],
  [/(^|\.)claude\.ai$/, "AI Assistant", "Claude"],
  [/(^|\.)gemini\.google\.com$|(^|\.)bard\.google\.com$/, "AI Assistant", "Gemini"],
  [/(^|\.)copilot\.microsoft\.com$|(^|\.)copilot\.cloud\.microsoft$/, "AI Assistant", "Copilot"],
  [/(^|\.)deepseek\.com$/, "AI Assistant", "DeepSeek"],
  [/(^|\.)grok\.com$|(^|\.)x\.ai$/, "AI Assistant", "Grok"],
  [/(^|\.)meta\.ai$/, "AI Assistant", "Meta AI"],
  [/(^|\.)you\.com$|(^|\.)phind\.com$|(^|\.)poe\.com$/, "AI Assistant", "Other AI"],

  [/(^|\.)mail\.google\.com$|(^|\.)outlook\.(live|office|office365)\.com$|(^|\.)mail\.yahoo\.com$|(^|\.)mail\.proton\.me$/, "Email", "Webmail"],

  [/(^|\.)google\.[a-z.]+$|googlequicksearchbox/, "Organic Search", "Google"],
  [/(^|\.)bing\.com$/, "Organic Search", "Bing"],
  [/(^|\.)duckduckgo\.com$/, "Organic Search", "DuckDuckGo"],
  [/(^|\.)yahoo\.[a-z.]+$/, "Organic Search", "Yahoo"],
  [/(^|\.)yandex\.[a-z.]+$|(^|\.)ya\.ru$/, "Organic Search", "Yandex"],
  [/(^|\.)baidu\.com$/, "Organic Search", "Baidu"],
  [/(^|\.)ecosia\.org$/, "Organic Search", "Ecosia"],
  [/(^|\.)search\.brave\.com$/, "Organic Search", "Brave"],
  [/(^|\.)naver\.com$/, "Organic Search", "Naver"],
  [/(^|\.)(startpage\.com|qwant\.com|aol\.com|seznam\.cz|sogou\.com|search\.app)$/, "Organic Search", "Other search"],

  [/(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)fb\.me$/, "Social", "Facebook"],
  [/(^|\.)instagram\.com$/, "Social", "Instagram"],
  [/(^|\.)t\.co$|(^|\.)twitter\.com$|(^|\.)x\.com$/, "Social", "X / Twitter"],
  [/(^|\.)reddit\.com$|(^|\.)redd\.it$/, "Social", "Reddit"],
  [/(^|\.)linkedin\.com$|(^|\.)lnkd\.in$/, "Social", "LinkedIn"],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, "Social", "YouTube"],
  [/(^|\.)pinterest\.[a-z.]+$|(^|\.)pin\.it$/, "Social", "Pinterest"],
  [/(^|\.)tiktok\.com$/, "Social", "TikTok"],
  [/(^|\.)quora\.com$/, "Social", "Quora"],
  [/(^|\.)discord(app)?\.com$/, "Social", "Discord"],
  [/(^|\.)threads\.net$/, "Social", "Threads"],
  [/(^|\.)snapchat\.com$/, "Social", "Snapchat"],
  [/(^|\.)whatsapp\.com$|(^|\.)wa\.me$/, "Social", "WhatsApp"],
  [/(^|\.)t\.me$|(^|\.)telegram\.org$/, "Social", "Telegram"],
  [/(^|\.)tumblr\.com$|(^|\.)medium\.com$/, "Social", "Blogs"],
];

// utm_source values are free text ("chatgpt.com", "fb", "newsletter"...).
const UTM_SOURCE_RULES: Rule[] = [
  [/chatgpt|openai/, "AI Assistant", "ChatGPT"],
  [/perplexity/, "AI Assistant", "Perplexity"],
  [/claude/, "AI Assistant", "Claude"],
  [/gemini|bard/, "AI Assistant", "Gemini"],
  [/copilot/, "AI Assistant", "Copilot"],
  [/google/, "Organic Search", "Google"],
  [/bing/, "Organic Search", "Bing"],
  [/duckduckgo|ddg/, "Organic Search", "DuckDuckGo"],
  [/^(fb|facebook)/, "Social", "Facebook"],
  [/^(ig|instagram)/, "Social", "Instagram"],
  [/twitter|^x$|^t\.co$/, "Social", "X / Twitter"],
  [/reddit/, "Social", "Reddit"],
  [/linkedin/, "Social", "LinkedIn"],
  [/youtube|^yt$/, "Social", "YouTube"],
  [/pinterest/, "Social", "Pinterest"],
  [/tiktok/, "Social", "TikTok"],
  [/whatsapp/, "Social", "WhatsApp"],
  [/newsletter|mail/, "Email", "Email"],
];

function hostOf(url: string | undefined): string {
  if (!url) return "";
  if (url.startsWith("android-app://")) return url.slice(14).split("/")[0];
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

export interface SourceInfo {
  source: SourceKind;
  sourceName: string;
  refHost?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
}

const clip = (s: string | null, n = 120) => (s ? s.slice(0, n) : undefined);

export function classifySource(referrer: string | undefined, landing: string | undefined): SourceInfo {
  let params = new URLSearchParams();
  try {
    if (landing) params = new URL(landing, "https://x.invalid").searchParams;
  } catch {
    /* keep empty */
  }
  const utmSource = clip(params.get("utm_source"));
  const utmMedium = clip(params.get("utm_medium"))?.toLowerCase();
  const info: SourceInfo = {
    source: "Direct",
    sourceName: "Direct",
    utmSource,
    utmMedium,
    utmCampaign: clip(params.get("utm_campaign")),
    utmTerm: clip(params.get("utm_term")),
    utmContent: clip(params.get("utm_content")),
  };

  let refHost = hostOf(referrer);
  if (SITE_HOSTS.some(h => refHost === h || refHost.endsWith("." + h))) refHost = "";
  if (refHost) info.refHost = refHost;

  // Paid click ids and paid mediums beat everything else.
  if (params.has("gclid") || params.has("gbraid") || params.has("wbraid") || params.has("msclkid")) {
    return { ...info, source: "Paid", sourceName: params.has("msclkid") ? "Microsoft Ads" : "Google Ads" };
  }
  if (utmMedium && /^(cpc|ppc|paid|paidsearch|paid_search|paid-social|paidsocial|display|cpm|banner|ads?)$/.test(utmMedium)) {
    return { ...info, source: "Paid", sourceName: utmSource || "Paid campaign" };
  }
  if (utmMedium && /e-?mail|newsletter/.test(utmMedium)) {
    return { ...info, source: "Email", sourceName: utmSource || "Email" };
  }

  if (refHost) {
    const hit = HOST_RULES.find(([re]) => re.test(refHost));
    if (hit) return { ...info, source: hit[1], sourceName: hit[2] };
  }

  // No (useful) referrer: fall back to utm_source / click ids.
  if (utmSource) {
    const s = utmSource.toLowerCase();
    const hit = UTM_SOURCE_RULES.find(([re]) => re.test(s));
    if (hit) return { ...info, source: hit[1], sourceName: hit[2] };
    if (utmMedium && /social/.test(utmMedium)) return { ...info, source: "Social", sourceName: utmSource };
    return { ...info, source: "Referral", sourceName: utmSource };
  }
  if (params.has("fbclid")) return { ...info, source: "Social", sourceName: "Facebook" };
  if (params.has("ttclid")) return { ...info, source: "Social", sourceName: "TikTok" };

  if (refHost) return { ...info, source: "Referral", sourceName: refHost };
  return info;
}

const BOT_RE =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|quora link|whatsapp|telegram|discord|vkshare|w3c_validator|curl|wget|python|axios|node-fetch|go-http|java\/|phantom|puppeteer|playwright|selenium|chrome-lighthouse|gtmetrix|pingdom|uptime/i;

export function isBot(ua: string | undefined): boolean {
  return !ua || ua.length < 20 || BOT_RE.test(ua);
}

export function parseUserAgent(ua: string) {
  let browser = "Other";
  if (/FBAN|FBAV/.test(ua)) browser = "Facebook app";
  else if (/Instagram/.test(ua)) browser = "Instagram app";
  else if (/Snapchat/.test(ua)) browser = "Snapchat app";
  else if (/BytedanceWebview|musical_ly|TikTok/i.test(ua)) browser = "TikTok app";
  else if (/Edg(e|A|iOS)?\//.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/.test(ua)) browser = "Opera";
  else if (/SamsungBrowser/.test(ua)) browser = "Samsung Internet";
  else if (/YaBrowser/.test(ua)) browser = "Yandex";
  else if (/Firefox|FxiOS/.test(ua)) browser = "Firefox";
  else if (/CriOS|Chrome\//.test(ua)) browser = "Chrome";
  else if (/Safari\//.test(ua) && /Version\//.test(ua)) browser = "Safari";
  else if (/GSA\//.test(ua)) browser = "Google app";

  let os = "Other";
  if (/iPhone|iPad|iPod/.test(ua)) os = "iOS";
  else if (/Android/.test(ua)) os = "Android";
  else if (/Windows/.test(ua)) os = "Windows";
  else if (/CrOS/.test(ua)) os = "ChromeOS";
  else if (/Mac OS X|Macintosh/.test(ua)) os = "macOS";
  else if (/Linux/.test(ua)) os = "Linux";

  let device: "Desktop" | "Mobile" | "Tablet" = "Desktop";
  if (/iPad|Tablet|PlayBook|Silk/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) device = "Tablet";
  else if (/Mobi|iPhone|iPod|Android/.test(ua)) device = "Mobile";

  return { browser, os, device };
}

// Rough country from the browser's IANA time zone, used when no edge/CDN
// country header is present. Good at country level for most of the world.
const TZ_COUNTRY: Record<string, string> = {
  "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Los_Angeles": "US",
  "America/Phoenix": "US", "America/Anchorage": "US", "Pacific/Honolulu": "US", "America/Detroit": "US",
  "America/Indiana/Indianapolis": "US", "America/Kentucky/Louisville": "US", "America/Boise": "US",
  "America/Puerto_Rico": "PR",
  "America/Toronto": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA", "America/Winnipeg": "CA",
  "America/Halifax": "CA", "America/St_Johns": "CA", "America/Regina": "CA",
  "America/Mexico_City": "MX", "America/Monterrey": "MX", "America/Tijuana": "MX", "America/Cancun": "MX",
  "America/Sao_Paulo": "BR", "America/Bogota": "CO", "America/Lima": "PE", "America/Santiago": "CL",
  "America/Argentina/Buenos_Aires": "AR", "America/Caracas": "VE", "America/Guayaquil": "EC",
  "America/Jamaica": "JM", "America/Panama": "PA", "America/Costa_Rica": "CR", "America/Guatemala": "GT",
  "America/El_Salvador": "SV", "America/Tegucigalpa": "HN", "America/Santo_Domingo": "DO",
  "America/Port_of_Spain": "TT",
  "Europe/London": "GB", "Europe/Dublin": "IE", "Europe/Paris": "FR", "Europe/Berlin": "DE", "Europe/Madrid": "ES",
  "Europe/Rome": "IT", "Europe/Amsterdam": "NL", "Europe/Brussels": "BE", "Europe/Zurich": "CH",
  "Europe/Vienna": "AT", "Europe/Stockholm": "SE", "Europe/Oslo": "NO", "Europe/Copenhagen": "DK",
  "Europe/Helsinki": "FI", "Europe/Warsaw": "PL", "Europe/Prague": "CZ", "Europe/Budapest": "HU",
  "Europe/Bucharest": "RO", "Europe/Athens": "GR", "Europe/Lisbon": "PT", "Europe/Istanbul": "TR",
  "Europe/Kiev": "UA", "Europe/Kyiv": "UA", "Europe/Moscow": "RU", "Europe/Belgrade": "RS", "Europe/Sofia": "BG",
  "Europe/Zagreb": "HR", "Europe/Vilnius": "LT", "Europe/Riga": "LV", "Europe/Tallinn": "EE",
  "Asia/Kolkata": "IN", "Asia/Calcutta": "IN", "Asia/Karachi": "PK", "Asia/Dhaka": "BD", "Asia/Kathmandu": "NP",
  "Asia/Colombo": "LK", "Asia/Dubai": "AE", "Asia/Riyadh": "SA", "Asia/Qatar": "QA", "Asia/Kuwait": "KW",
  "Asia/Bahrain": "BH", "Asia/Muscat": "OM", "Asia/Tehran": "IR", "Asia/Baghdad": "IQ", "Asia/Jerusalem": "IL",
  "Asia/Amman": "JO", "Asia/Beirut": "LB", "Asia/Shanghai": "CN", "Asia/Hong_Kong": "HK", "Asia/Taipei": "TW",
  "Asia/Tokyo": "JP", "Asia/Seoul": "KR", "Asia/Singapore": "SG", "Asia/Kuala_Lumpur": "MY",
  "Asia/Jakarta": "ID", "Asia/Manila": "PH", "Asia/Bangkok": "TH", "Asia/Ho_Chi_Minh": "VN",
  "Asia/Saigon": "VN", "Asia/Yangon": "MM", "Asia/Almaty": "KZ", "Asia/Tashkent": "UZ",
  "Australia/Sydney": "AU", "Australia/Melbourne": "AU", "Australia/Brisbane": "AU", "Australia/Perth": "AU",
  "Australia/Adelaide": "AU", "Australia/Hobart": "AU", "Australia/Darwin": "AU", "Pacific/Auckland": "NZ",
  "Africa/Lagos": "NG", "Africa/Nairobi": "KE", "Africa/Johannesburg": "ZA", "Africa/Cairo": "EG",
  "Africa/Accra": "GH", "Africa/Casablanca": "MA", "Africa/Algiers": "DZ", "Africa/Addis_Ababa": "ET",
  "Africa/Kampala": "UG", "Africa/Dar_es_Salaam": "TZ", "Africa/Tunis": "TN", "Africa/Harare": "ZW",
  "Africa/Lusaka": "ZM", "Africa/Kigali": "RW", "Africa/Douala": "CM", "Africa/Abidjan": "CI",
};

export function countryFrom(headers: Record<string, string | string[] | undefined>, tz?: string) {
  for (const h of ["cf-ipcountry", "x-vercel-ip-country", "x-country-code", "cloudfront-viewer-country"]) {
    const v = headers[h];
    const code = (Array.isArray(v) ? v[0] : v)?.toUpperCase();
    if (code && /^[A-Z]{2}$/.test(code) && code !== "XX" && code !== "T1") {
      return { country: code, countrySource: "edge" as const };
    }
  }
  if (tz && TZ_COUNTRY[tz]) return { country: TZ_COUNTRY[tz], countrySource: "timezone" as const };
  return { country: undefined, countrySource: undefined };
}
