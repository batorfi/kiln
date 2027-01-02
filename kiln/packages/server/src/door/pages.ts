// r61 T008 (contracts/front-door.md): every address of KILN and the page behind it. The menu shows only pages that are there (FR-004).
export interface PageAt { name: string; /** The file of `packages/web/public`. */ file: string; menu?: boolean }
export const WORKSHOP_PAGES: Record<string, PageAt> = {
  "/": { name: "Factories", file: "factories.html", menu: true },
  "/needs": { name: "Needs you", file: "needs.html", menu: true },
  "/prepared": { name: "Prepared steps", file: "prepared.html" },
  "/coming-back": { name: "Coming back", file: "coming-back.html" },
  "/records": { name: "Records", file: "records.html", menu: true },
  "/insights": { name: "Insights", file: "insights.html", menu: true },
  "/feed": { name: "Feed", file: "s19-feed.html", menu: true },
  "/health": { name: "Health", file: "health.html", menu: true },
  "/version": { name: "Version", file: "version.html" },
  "/policy": { name: "Models & policy", file: "policy.html", menu: true },
  "/policy/roles": { name: "Agents", file: "roles.html" },
  "/policy/agents": { name: "Other agents", file: "agents.html" },
  "/policy/zed": { name: "Zed", file: "editor.html" },
  "/team": { name: "Team space", file: "team.html", menu: true },
  "/people": { name: "People", file: "people.html" },
  "/explore": { name: "Explore", file: "explore.html", menu: true },
  "/setup": { name: "Setup", file: "setup.html" },
};
export const FACTORY_PAGES: Record<string, PageAt> = {
  "": { name: "Now", file: "now.html" },
  roadmap: { name: "Roadmap", file: "roadmap.html" },
  record: { name: "Record", file: "record.html" },
  code: { name: "Code", file: "code.html" },
  foundations: { name: "Foundations", file: "foundations.html" },
  gate: { name: "Gate brief", file: "gate.html" },
  step: { name: "A step", file: "step.html" },
  feature: { name: "Feature record", file: "feature.html" },
  knowledge: { name: "Knowledge", file: "s8-knowledge.html", menu: true },
  bench: { name: "Bench", file: "s17-bench.html", menu: true },
  concepts: { name: "Concepts", file: "s21-concepts.html", menu: true },
};
/** r32 (design p3): the first page of the demo, and which of the others it shows: those that read a record. */
export const DEMO_PAGE: PageAt = { name: "Demo", file: "demo.html" };
export const DEMO_PAGES: ReadonlySet<string> = new Set(["/records", "feature", "step", "record"]);
export const DEMO_MENU: MenuEntry[] = [{ name: "The demo", to: "/", ofFactory: false }, { name: "Records", to: "/records", ofFactory: false }];
/** The order of the approved design (decision 1). */
const MENU = ["/needs", "/feed", "/", "concepts", "knowledge", "bench", "/records", "/insights", "/explore", "/team", "/policy", "/health"];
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
export const CONTENT_POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
/** For a page that a model drew: it stands in a frame, runs nothing and loads nothing. */
export const DRAWING_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox";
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
