// r70 T003, T005 (FR-010, FR-026, FR-027, SC-006): the pages of the documentation. What they name exists, their links lead somewhere, their sources are named, and they hold nothing private. Six prepared mistakes show that each check finds what it is for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { parse } from "yaml";
import { DRAWINGS, draw } from "../../../release/draw.ts";
import { BOOK } from "../../../release/story/booking.ts";
import { MESSAGE, REPLY } from "../../../release/story/concepts.ts";
import { CHARTER, CONSTITUTION } from "../../../release/story/rules.ts";
import { COMMANDS } from "../src/command-list.ts";
import { notKnown } from "../src/help.ts";
import { usageOf } from "../src/usage-lines.ts";

const REPO = join(import.meta.dirname, "../../../.."), SITE = join(REPO, "docs/site"), TYPES = ["Explanation", "Guide", "Tutorial", "Story", "Reference"];
/** Parts that are agreed in the outline and not written yet. A link to them is allowed until their part is there. The list only gets shorter, and is empty when r70 ends. */
const TO_COME = ["look-it-up/"];
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (/^_|^assets$/.test(e.name) ? [] : files(join(dir, e.name))) : e.name.endsWith(".md") && !e.name.startsWith("_") ? [join(dir, e.name)] : []));
const words = (line: string): string[] => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]!);
/** The name that the website gives a heading. */
const nameOf = (h: string): string => h.toLowerCase().replace(/[^\w\- ]/g, "").trim().replaceAll(" ", "-");
interface Page { at: string; text: string }

/** Everything that is wrong with one page, in words. `titles`: the titles of all pages. */
function wrong({ at, text }: Page, titles: string[]): string[] {
  const out: string[] = [], m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text); if (!m) return ["it has no fields at its head"];
  const f = parse(m[1]!) as Record<string, unknown>, body = m[2]!, plain = body.replace(/```[\s\S]*?```/g, ""), first = at === "index.md";
  for (const k of ["type", "title", "description", "nav_order", "tags"]) if (f[k] === undefined) out.push(`it has no ${k}`); if (!TYPES.includes(String(f.type))) out.push(`there is no type ${String(f.type)}`); if (String(f.description).length > 180) out.push("its description is too long");
  if (at.includes("/")) { if (!titles.includes(String(f.parent))) out.push(`there is no part ${String(f.parent)}`); if (!Number.isInteger(f.minutes)) out.push("it does not say how long it takes"); if (!["draft", "stable"].includes(String(f.status))) out.push("it does not say whether it is settled"); } if (f.before !== undefined && !titles.includes(String(f.before))) out.push(`there is no page ${String(f.before)} to read before`);
  if (!first) { if (/\{\{|\{%/.test(body)) out.push("the website would take a part of it for its own"); if (!body.includes(`\n# ${String(f.title)}\n`)) out.push("its heading is not its title"); }
  for (const [, picture, to] of plain.matchAll(/(!?)\[(?:[^\]]*)\]\(([^)\s]+)\)/g)) { if (/^https:/.test(to!)) continue; if (/^http:/.test(to!)) { out.push(`${to} is not protected`); continue; } const [file, part] = to!.split("#"), there = file ? join(SITE, dirname(at), file) : join(SITE, at), rel = relative(SITE, there); if (!picture && TO_COME.some((t) => rel.startsWith(t))) continue;
    if (!existsSync(there)) out.push(`${to} leads nowhere`); else if (part && ![...readFileSync(there, "utf8").matchAll(/^#+ (.+)$/gm)].some((h) => nameOf(h[1]!) === part)) out.push(`${to}: the page has no such part`); }
  for (const [, alt] of plain.matchAll(/!\[([^\]]*)\]/g)) if (alt!.length < 40) out.push("a picture is not told in words");
  if (/^\*\*(Careful|Invented|What this shows)/m.test(body)) out.push("a callout is no quotation, so it has no colour");
  const lines = [...[...body.matchAll(/```sh\n([\s\S]*?)```/g)].flatMap((x) => x[1]!.trim().split("\n")), ...[...plain.matchAll(/`(kiln [^`\n]+)`/g)].map((x) => x[1]!)].filter((l) => l.startsWith("kiln "));
  for (const l of lines) { const [, ...a] = words(l); if (l === "kiln --version") continue; const usage = notKnown(a) === null ? usageOf(a.filter((x) => !x.startsWith("-"))) : null; if (!usage) { out.push(`there is no "${l}"`); continue; } for (const o of a.filter((x) => x.startsWith("--"))) if (!usage.includes(o)) out.push(`"${l}": there is no ${o}`); }
  const used = new Set([...plain.replace(/^\[\^[^\]]+\]:.*$/gm, "").matchAll(/\[\^([\w-]+)\]/g)].map((x) => x[1]!)), told = new Set([...body.matchAll(/^\[\^([\w-]+)\]:/gm)].map((x) => x[1]!)), named = new Map(((f.sources ?? []) as { id: string; resource: string }[]).map((s) => [s.id, s.resource]));
  for (const id of new Set([...used, ...told, ...named.keys()])) if (!used.has(id) || !told.has(id) || !named.has(id)) out.push(`the source ${id} is not at all three places: in the text, below it, and at its head`); else if (!body.split("\n").some((l) => l.startsWith(`[^${id}]:`) && l.includes(named.get(id)!))) out.push(`the source ${id} has another address below the text`);
  if (/\/Users\/|\bsk-[a-z]+-|[\w.]+@[\w-]+\.(?:com|org|net)/.test(text)) out.push("it holds something private"); return out;
}
const pages = files(SITE).map((p) => ({ at: relative(SITE, p), text: readFileSync(p, "utf8") })), titles = pages.map((p) => String((parse(/^---\n([\s\S]*?)\n---/.exec(p.text)![1]!) as { title: string }).title));

test("nothing is wrong with any page", () => { assert.ok(pages.length >= 102); assert.deepEqual(pages.flatMap((p) => wrong(p, titles).map((w) => `${p.at}: ${w}`)), []); assert.equal(new Set(titles).size, titles.length, "no two pages have one title"); });
test("each part has a first page beside its folder, and its pages stand in an order without a gap", () => {
  for (const d of readdirSync(SITE, { withFileTypes: true }).filter((e) => e.isDirectory() && !/^_|^assets$|^pictures$/.test(e.name))) { const at = join(SITE, d.name); assert.ok(existsSync(`${at}.md`), d.name); const order = readdirSync(at).filter((f) => f.endsWith(".md")).map((f) => (parse(/^---\n([\s\S]*?)\n---/.exec(readFileSync(join(at, f), "utf8"))![1]!) as { nav_order: number }).nav_order).sort((a, b) => a - b); assert.deepEqual(order, order.map((_, i) => i + 1), d.name); }
});
test("six mistakes are found: a link, a command, an option, a source, a picture without words, something private", () => {
  const good = pages.find((p) => p.at === "understand/why-spec-driven-development-is-a-foundation.md")!, add = (s: string): string[] => wrong({ at: good.at, text: `${good.text}\n${s}\n` }, titles); assert.deepEqual(add("Nothing wrong."), []);
  for (const [bad, says] of [["[x](./nowhere.md)", /leads nowhere/], ["`kiln gate aprove`", /there is no "kiln gate aprove"/], ["`kiln update --tomorrow`", /there is no --tomorrow/], ["A claim.[^nobody-2026]", /nobody-2026/], ["![short](../pictures/the-twelve-gates.svg)", /not told in words/], [`It is in ${"/Use" + "rs/anna/shop"}.`, /private/]] as const) { const found = add(bad); assert.equal(found.length, 1, `${bad}: ${found.join(", ")}`); assert.match(found[0]!, says); }
});
test("the diagrams in the folder are those that the script draws, each is used, and each has its own colours for the dark", () => {
  const dir = mkdtempSync(join(tmpdir(), "k70-")); try { draw(dir); for (const n of Object.keys(DRAWINGS)) { const made = readFileSync(join(dir, `${n}.svg`), "utf8"); assert.equal(readFileSync(join(SITE, "pictures", `${n}.svg`), "utf8"), made, `${n}: node release/draw.ts draws it anew`); assert.match(made, /prefers-color-scheme:dark/); assert.ok(pages.some((p) => p.text.includes(`pictures/${n}.svg`)), `${n} is on no page`); } assert.deepEqual(readdirSync(join(SITE, "pictures")).filter((f) => f.endsWith(".svg")).sort(), Object.keys(DRAWINGS).map((n) => `${n}.svg`).sort()); } finally { rmSync(dir, { recursive: true }); }
});
test("each photo of KILN is on a page, and each picture that a page names in HTML is there and told in words", () => {
  const all = pages.map((p) => p.text).join("\n"); for (const f of readdirSync(join(SITE, "pictures")).filter((n) => n.endsWith(".png"))) assert.ok(all.includes(`pictures/${f}`), `${f} is on no page`);
  for (const [, at] of all.matchAll(/(?:src|srcset)="(pictures\/[^"]+)"/g)) assert.ok(existsSync(join(SITE, at!)), at); for (const [img] of all.matchAll(/<img [^>]+>/g)) assert.ok((/alt="([^"]*)"/.exec(img)?.[1] ?? "").length >= 40, img);
});
test("the story quotes what its screens show: the same words of a requirement, before and after the comment, and the same four features", () => {
  const at = (n: string): string => pages.find((p) => p.at === `the-example/${n}.md`)!.text, heard = (role: string, round: number): string => JSON.stringify(BOOK.script({ role, before: 0, tools: [], brief: `it is the gate Specification, round ${round}. The documents of the feature are in specs/001-book-a-table. ` }));
  const book = at("book-a-table"), said = (r: number, id: string): string => new RegExp(`\\*\\*${id}\\*\\*: ([^\\\\]+)`).exec(heard("spec-writer", r))![1]!; assert.ok(book.includes(`**FR-003** ${said(1, "FR-003")}`)); assert.ok(book.includes(`**FR-004** ${said(2, "FR-004")}`)); assert.ok(pages.find((p) => p.at === "the-key-concepts/the-documents-of-a-feature.md")!.text.includes(`**FR-003** ${said(2, "FR-003")}`));
  for (const [part, text] of BOOK.decisions.flatMap((d) => d.comments ?? [])) assert.ok(book.includes(`kiln gate comment ${part} "${text}"`)); const planned = (JSON.parse((BOOK.script({ role: "planner", before: 0, tools: [], brief: "" })[0] as { say: string }).say) as { features: { title: string }[] }).features.map((f) => f.title); let last = -1; for (const t of planned) { const i = at("the-roadmap").indexOf(`| ${t} |`); assert.ok(i > last, t); last = i; }
  for (const p of pages.filter((x) => x.at.startsWith("the-example"))) assert.match(p.text, /\*\*Invented\.\*\*/, p.at);
});
test("the parts on concepts and on experience quote what their screens show: Mara's message, what is suggested, and the lines of the charter", () => {
  const at = (n: string): string => pages.find((p) => p.at === `${n}.md`)!.text, talk = at("concept-engineering/a-talk-with-the-concept-maker"); assert.ok(talk.includes(`kiln concept say booking "${MESSAGE}"`)); assert.equal(REPLY.proposals.length, 3); assert.match(talk, /accept booking 1 2\nkiln concept drop booking 3/);
  const quoted = [...at("experience-design/write-the-experience-charter").matchAll(/^> ((?:U|X|- J)\d.*)$/gm)].map((m) => m[1]!.replace(/^- /, "")); assert.equal(quoted.length, 3); for (const q of quoted) assert.ok(CHARTER.includes(`- ${q}`), q);
  const law = at("build-a-product/write-the-constitution"), rule = /```markdown\n([\s\S]+?)```/.exec(law)![1]!; assert.ok(CONSTITUTION.includes(rule.trim()), "the rule on the page about the constitution is not the one of the screen"); for (const q of [...at("the-example/the-brief-the-rules-and-the-technology").matchAll(/^\d\. (.+)$/gm)].slice(0, 5)) assert.ok(CONSTITUTION.replace(", and nothing else.", ", and nothing else.").includes(q[1]!.replace(/\.$/, "")), q[1]);
});
test("the played shop refuses KILN from its source folder, which would use the settings of this repository", async () => {
  const { room } = await import("../../../release/walk.ts"); await assert.rejects(room("/nowhere", [process.execPath, join(REPO, "kiln/packages/cli/src/main.ts")], "/nowhere"), /uses the settings of this repository/);
});
test("the website is built by steps that are named by their exact version, only with a release or by hand, and loads nothing from elsewhere", () => {
  const flow = readFileSync(join(REPO, ".github/workflows/website.yml"), "utf8"), on = (parse(flow) as { on: Record<string, unknown> }).on; assert.deepEqual(Object.keys(on).sort(), ["release", "workflow_dispatch"]); const uses = [...flow.matchAll(/uses: (.+)/g)].map((m) => m[1]!); assert.equal(uses.length, 5); for (const u of uses) assert.match(u, /^actions\/[\w-]+@[0-9a-f]{40} # v\d/);
  const settings = parse(readFileSync(join(SITE, "_config.yml"), "utf8")) as Record<string, unknown>; assert.match(String(settings.remote_theme), /@v\d+\.\d+\.\d+$/); for (const k of ["mermaid", "ga_tracking", "google_analytics"]) assert.equal(settings[k], undefined, k);
});
