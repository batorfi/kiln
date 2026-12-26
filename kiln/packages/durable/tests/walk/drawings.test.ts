// r63 T027 (FR-010, R19): the drawings of the Experience gate. What the designer may write beside its document is looked at without a model, and kept as it was.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { FeatureCopy } from "#durable/types.ts";
import { LARGEST_DRAWING, lookAt, MOST_DRAWINGS } from "#durable/walk/document-check.ts";

const copy: FeatureCopy = { place: "/nowhere", branch: "x", base: "c0ffee", baseName: "main", documents: "specs/001-x" }, step = { documents: ["experience.md"], drawings: "mockups" }, TEXT = "# Experience\n\n## Screens\n\nTwo.\n\n## States\n\nAll.\n";
const at = (files: Record<string, string>) => lookAt({ read: async (_c, paths) => paths.flatMap((path) => { const text = path.endsWith("experience.md") ? TEXT : files[path.split("/").at(-1)!]; return text === undefined ? [] : [{ path, digest: `d${text.length}`, text }]; }), list: async (_c, folder) => { assert.equal(folder, "specs/001-x/mockups"); return Object.keys(files); } }, copy, step, "author:2a-experience:1");
test("each drawing is kept beside the document", async () => { const r = await at({ "pay-error.html": "<p>No</p>" }); assert.deepEqual(r.faults, []); assert.deepEqual(r.files.map((f) => f.name), ["experience.md"]); assert.deepEqual(r.drawings!.map((d) => [d.name, d.path, d.text]), [["mockups/pay-error.html", "specs/001-x/mockups/pay-error.html", "<p>No</p>"]]); });
test("a script, an address elsewhere, another kind of file, too large and too many are faults that name the file", async () => {
  for (const x of ["<script>1</script>", "<LINK rel=stylesheet href=/a.css>", "<iframe></iframe>", "<img src='https://a.example/x.png'>", "<img src=//a.example/x>", "<style>a { background: url(http://a.example/x) }</style>", "<meta http-equiv=refresh content=1>"]) { const r = await at({ "a.html": x }); assert.deepEqual(r.faults.map((f) => [f.kind, f.file]), [["drawing", "mockups/a.html"]], x); assert.match(r.faults[0]!.says, /script, or loads/); }
  for (const x of ["<img src='data:image/png;base64,AA'>", "<a href='https://a.example'>Help</a>", "<p>a script</p>"]) assert.deepEqual((await at({ "a.html": x })).faults, [], x);
  assert.match((await at({ "run.js": "1" })).faults[0]!.says, /is no drawing/); assert.match((await at({ "a.html": "x".repeat(LARGEST_DRAWING + 1) })).faults[0]!.says, /larger/);
  const heavy = await at(Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`s${i}.html`, "x".repeat(LARGEST_DRAWING)]))); assert.equal(heavy.drawings!.length, 10); assert.match(heavy.faults[0]!.says, /3 MB/);
  const many = await at(Object.fromEntries(Array.from({ length: MOST_DRAWINGS + 1 }, (_, i) => [`s${i}.html`, "x"]))); assert.equal(many.drawings!.length, MOST_DRAWINGS); assert.match(many.faults[0]!.says, /41 drawings/);
});
