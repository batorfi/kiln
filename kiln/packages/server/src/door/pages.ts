// r61 T008 (contracts/front-door.md): every address of KILN, the page behind it, and which part of r61 builds the ones that are missing. The menu shows only what is built (FR-004).
export interface PageAt { name: string; /** The file of `packages/web/public`. Without one, the page is not built. */ file?: string; part?: number; /** Where the same can be done until then. */ until?: string; menu?: boolean }
export const WORKSHOP_PAGES: Record<string, PageAt> = {
  "/": { name: "Factories", file: "factories.html", menu: true },
  "/needs": { name: "Needs you", part: 2, until: "What waits is on the page of each factory. In the terminal: kiln needs" },
  "/coming-back": { name: "Coming back", part: 2, until: "In the terminal: kiln status" },
  "/records": { name: "Records", part: 2, until: "One feature can be looked up on the page of its factory. In the terminal: kiln record show" },
  "/feed": { name: "Feed", file: "s19-feed.html", menu: true },
  "/health": { name: "Health", part: 4, until: "In the terminal: kiln health" },
  "/policy": { name: "Models & policy", file: "policy.html", menu: true },
  "/policy/roles": { name: "Agents", part: 4, until: "The roles and their models are on Models & policy" },
  "/team": { name: "Team space", file: "team.html", menu: true },
  "/people": { name: "People", file: "people.html" },
  "/explore": { name: "Explore", part: 6, until: "In the terminal: kiln explore" },
  "/setup": { name: "Setup", part: 6, until: "In the terminal: kiln init" },
};
export const FACTORY_PAGES: Record<string, PageAt> = {
  "": { name: "Now", file: "index.html" },
  roadmap: { name: "Roadmap", part: 3, until: "The roadmap is on the page of the factory. In the terminal: kiln roadmap" },
  record: { name: "Record", part: 2, until: "One feature can be looked up on the page of the factory. In the terminal: kiln record show" },
  code: { name: "Code", part: 6, until: "In the terminal: kiln scan" },
  foundations: { name: "Foundations", part: 6, until: "In the terminal: kiln charter, kiln design-system, kiln decision" },
  gate: { name: "Gate brief", part: 2, until: "The brief is on the page of the factory. In the terminal: kiln gate brief" },
  feature: { name: "Feature record", part: 2, until: "A feature can be looked up on the page of the factory. In the terminal: kiln feature state" },
  knowledge: { name: "Knowledge", file: "s8-knowledge.html", menu: true },
  bench: { name: "Bench", file: "s17-bench.html", menu: true },
  concepts: { name: "Concepts", file: "s21-concepts.html", menu: true },
};
/** The order of the approved design (decision 1). */
const MENU = ["/needs", "/feed", "/", "concepts", "knowledge", "bench", "/records", "/explore", "/team", "/policy", "/health"];
export interface MenuEntry { name: string; to: string; ofFactory: boolean }
export const menu = (): MenuEntry[] => MENU.flatMap((at) => { const p = WORKSHOP_PAGES[at] ?? FACTORY_PAGES[at]!; return p.file && p.menu ? [{ name: p.name, to: at, ofFactory: !at.startsWith("/") }] : []; });

/** The addresses of before r61. Kept links go on to work. */
export const OLD: Record<string, { page: string; ofFactory: boolean }> = {
  "/index.html": { page: "", ofFactory: true }, "/s1-workshop-overview.html": { page: "/", ofFactory: false }, "/s2-needs-you.html": { page: "/needs", ofFactory: false }, "/s3-coming-back.html": { page: "/coming-back", ofFactory: false },
  "/s4-factory-live.html": { page: "", ofFactory: true }, "/s5-feature-record.html": { page: "feature", ofFactory: true }, "/s6-gate-brief.html": { page: "gate", ofFactory: true }, "/s7-roadmap.html": { page: "roadmap", ofFactory: true },
  "/s8-knowledge.html": { page: "knowledge", ofFactory: true }, "/s9-models-and-policy.html": { page: "/policy", ofFactory: false }, "/s10-team-space.html": { page: "/team", ofFactory: false }, "/s11-first-run.html": { page: "/setup", ofFactory: false },
  "/s12-agents.html": { page: "/policy/roles", ofFactory: false }, "/s15-health.html": { page: "/health", ofFactory: false }, "/s17-bench.html": { page: "bench", ofFactory: true }, "/s18-people.html": { page: "/people", ofFactory: false },
  "/s19-feed.html": { page: "/feed", ofFactory: false }, "/s20-records.html": { page: "/records", ofFactory: false }, "/s21-concepts.html": { page: "concepts", ofFactory: true },
  "/now": { page: "", ofFactory: true },
  "/knowledge": { page: "knowledge", ofFactory: true }, "/bench": { page: "bench", ofFactory: true }, "/concepts": { page: "concepts", ofFactory: true },
};

/** Files of this server only, and no script or style inside a page: what a person, a model or a repository wrote cannot run (FR-011). */
export const CONTENT_POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
export const PAGE_HEADERS = { "content-type": "text/html; charset=utf-8", "content-security-policy": CONTENT_POLICY, "referrer-policy": "no-referrer", "x-content-type-options": "nosniff", "cache-control": "no-store" };
const escape = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A page that only says something. */
export const saying = (title: string, sentences: string[]): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>KILN — ${escape(title)}</title>
<link rel="stylesheet" href="/shared.css">
<link rel="stylesheet" href="/screen-kit.css">
</head>
<body>
<div class="app">
<nav class="nav-rail" aria-label="KILN">
  <div>
    <div class="nav-rail__brand">
      <span class="nav-rail__mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 20V11a8 8 0 0 1 16 0v9" stroke="#2DD4BF"/><path d="M8 20v-7a4 4 0 0 1 8 0v7" stroke="#2DD4BF"/></svg>
      </span>
      <span class="nav-rail__wordmark">KILN</span>
    </div>
    <p class="nav-rail__context">Workshop · this machine</p>
  </div>
</nav>
<main class="content">
  <div class="page-header"><h1>${escape(title)}</h1></div>
  <section class="card">${sentences.map((s) => `<p>${escape(s)}</p>`).join("")}<p><a href="/">See your factories</a></p></section>
</main>
</div>
<script src="/frame.js"></script>
</body>
</html>
`;
