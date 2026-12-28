// r67 T013: what a source is, and how KILN knows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { academicHost, describe, figures, passages } from "#bench/deep/sources.ts";

test("academic by who publishes it, or by the marks of the page; everything else is industrial", () => {
  for (const [url, yes] of [["https://arxiv.org/abs/1", true], ["https://dl.acm.org/x", true], ["https://www.cs.example.edu/p", true], ["https://x.ox.ac.uk/", true], ["https://notarxiv.org/", false], ["https://arxiv.org.evil.example/", false], ["note:n-1", false]] as const) assert.equal(academicHost(url) !== null, yes, url);
  const paper = describe({ address: "https://j.example/1", title: "x", text: "t", html: `<meta content='Merging &amp; more' name="citation_title"><meta name="citation_author" content="B. Olsen"><meta name="citation_author" content="I. Varga"><meta name="citation_conference_title" content="Shared Data"><meta name="citation_publication_date" content="2024/05/01">` });
  assert.deepEqual([paper.kind, paper.title, paper.by, paper.date, paper.why], ["academic", "Merging & more", "B. Olsen, I. Varga, Shared Data", "2024/05/01", "the page carries the marks of a scientific article"]);
});
test("what the model read about a source counts only where the page has it", () => {
  const p = { address: "https://maker.example/a", title: "", text: "Four years of syncing. By Field Notes, March 2025." };
  assert.deepEqual([describe(p, { title: "Four years of syncing", by: "field notes", date: "March 2025" })].map((m) => [m.title, m.by, m.date]), [["Four years of syncing", "field notes", "March 2025"]]);
  assert.deepEqual([describe(p, { title: "A lie", by: "Nobody", date: "1999" })].map((m) => [m.title, m.by, m.date]), [["https://maker.example/a", "maker.example", ""]]);
  assert.equal(describe({ address: "https://maker.example/c", title: "t", text: "t", html: `<meta name="author" content="PowerSync"><meta property="og:site_name" content="PowerSync">` }).by, "PowerSync", "named once");
  const left = { address: "https://maker.example/b", title: "template-left-over", text: "Making retries safe\nA retry is sent again." };
  assert.equal(describe(left, { title: "Making retries safe" }).title, "Making retries safe", "a title that the page's text has"); assert.equal(describe(left, { title: "A lie" }).title, "template-left-over"); assert.equal(describe({ ...left, title: "Making retries safe" }, { title: "A retry is sent again." }).title, "Making retries safe");
});
test("only an abstract: a short academic page that has one, and no list of what it cites", () => {
  const at = "https://arxiv.org/abs/1";
  assert.equal(describe({ address: at, title: "", text: "Abstract\nWe measured it." }).abstractOnly, true);
  assert.equal(describe({ address: at, title: "", text: "Abstract\nWe measured it.\nReferences\n[1] x" }).abstractOnly, false);
  assert.equal(describe({ address: "https://maker.example/", title: "", text: "Abstract" }).abstractOnly, false);
});
test("of a long text the beginning and the passages that speak of the section, in their order", () => {
  const part = (w: string): string => `${`${w} `.repeat(200)}\n`, text = [part("start"), part("noise"), part("merging"), part("noise"), part("merging")].join("");
  const got = passages(text, "Merging by field", 3_600, 1_200);
  assert.match(got, /^start[\s\S]*left out[\s\S]*merging/); assert.doesNotMatch(got, /noise noise/);
  assert.equal(passages("short", "x"), "short");
});
test("figures are compared as numbers", () => { assert.deepEqual(figures("1,200 of 3.5 and 1.200, v2.10.1"), ["1200", "3.5", "2.10.1"]); });
