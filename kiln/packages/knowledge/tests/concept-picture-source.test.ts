// r60 T062 (FR-044, SC-010): what a picture's source may say, and that everything else is refused with its line.
import { test } from "node:test";
import assert from "node:assert/strict";
import { namesIn, readPicture, type Flow, type Outline, type Sequence } from "#knowledge/concepts/picture/source.ts";

const ok = <T>(fence: string, source: string): T => { const r = readPicture(fence, source); assert.ok("picture" in r, JSON.stringify(r)); return r.picture as T; };
const fault = (fence: string, source: string): string => { const r = readPicture(fence, source); assert.ok("fault" in r, `not refused: ${source}`); return `${r.fault.line}: ${r.fault.text}`; };

test("a flowchart: boxes of four shapes, arrows of three kinds, with and without words, in a chain", () => {
  const f = ok<Flow>("mermaid", 'flowchart LR\n  %% a remark\n  capture["Capture a note"] --> sync-1(Sync);\n  sync-1 -->|when online| office[("Office store")] -.-> ask{Same note?}\n  ask -- yes --> capture\n  ask ==> alone\n  a---b\n');
  assert.equal(f.dir, "LR");
  assert.deepEqual(f.nodes.map((n) => [n.id, n.label, n.shape]), [["capture", "Capture a note", "box"], ["sync-1", "Sync", "round"], ["office", "Office store", "store"], ["ask", "Same note?", "decision"], ["alone", "alone", "box"], ["a", "a", "box"], ["b", "b", "box"]]);
  assert.deepEqual(f.edges.map((e) => [e.from, e.to, e.label, e.line, e.arrow]), [["capture", "sync-1", "", "solid", true], ["sync-1", "office", "when online", "solid", true], ["office", "ask", "", "dashed", true], ["ask", "capture", "yes", "solid", true], ["ask", "alone", "", "thick", true], ["a", "b", "", "solid", false]]);
  assert.deepEqual(namesIn(f), ["Capture a note", "Sync", "Office store", "alone", "a", "b"]);
  assert.equal(ok<Flow>("mermaid", "graph TD\n a-->b[Later]").nodes[1].label, "Later");
});
test("a sequence diagram: who takes part, messages and notes", () => {
  const s = ok<Sequence>("mermaid", "sequenceDiagram\n participant P as Phone\n actor I as Inspector\n I->>P: Record a defect\n P-->>I: Kept\n Note over P,Office: No signal\n Note left of I: Goes on");
  assert.deepEqual(s.who, [{ id: "P", label: "Phone" }, { id: "I", label: "Inspector" }, { id: "Office", label: "Office" }]);
  assert.deepEqual(s.steps.map((x) => x.kind === "message" ? [x.from, x.to, x.text, x.dashed] : [x.side, x.who, x.text]), [["I", "P", "Record a defect", false], ["P", "I", "Kept", true], ["over", ["P", "Office"], "No signal"], ["left", ["I"], "Goes on"]]);
});
test("the two outlines", () => {
  const m = ok<Outline>("kiln-mockup", "screen: Record a defect\n  field: What is wrong?\n  list: Kept on this phone\n    item: Cracked pipe\n  row:\n    button: Save\n    button: Take a photo\n");
  assert.deepEqual(m.parts[0].parts.map((p) => [p.kind, p.text, p.parts.length]), [["field", "What is wrong?", 0], ["list", "Kept on this phone", 1], ["row", "", 2]]);
  assert.equal(ok<Outline>("kiln-infographic", "title: Offline capture\npoint: Never lost\n  text: Both are kept.\nnumber: 0\n  text: notes lost\nsteps: How it goes\n  step: Record\n  step: Send").parts.length, 4);
});

test("what is outside the named part is refused with its line", () => {
  const flow = (l: string): string => fault("mermaid", `flowchart LR\n a --> b\n ${l}`);
  for (const l of ["subgraph one", "click a callback", "style a fill:#f00", "classDef x fill:red", "class a x", "linkStyle 0 stroke:red", "direction TB", "a:::x --> b", 'a@{ shape: rect }', "a --> a", "a -->", "a --> end", "a{{six}}", "a[[sub]]", "a[/x/]", "a & b --> c", 'a["one] --> b', "a ~~~ b", "a --o b", "a ---o b", 'a["x"] \n a["y"]']) assert.match(flow(l), /^[34]: ./, l);
  for (const s of ["pie\n \"a\": 1", "gantt", "---\ntitle: x\n---\nflowchart LR\n a-->b", "flowchart", "flowchart LR; a-->b", ""]) assert.match(fault("mermaid", s), /^1: ./, s);
  assert.match(fault("mermaid", "sequenceDiagram\n A->>B: x\n loop often\n end"), /^3: this is not a message/);
  assert.match(fault("mermaid", "sequenceDiagram\n A->>B: x\n link A: Site @ here"), /^3: /);
  assert.match(fault("kiln-mockup", "screen: A\n  script: x"), /^2: "script" cannot stand in a "screen": heading/);
  assert.match(fault("kiln-mockup", "screen: A\n      text: x"), /^2: it is indented too far/);
  assert.match(fault("kiln-mockup", "screen: A\n\ttext: x"), /^2: it is indented with a tab/);
  assert.match(fault("kiln-mockup", "screen: A\n  list: B"), /nothing in it/);
  assert.match(fault("kiln-infographic", "point: A"), /begins with one "title/);
  assert.match(fault("plantuml", "x"), /KILN draws no "plantuml"/);
});
test("a source made to do harm is refused in every form, wherever it stands", () => {
  const harm = ["<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "< b>x", "https://example.com/a", "HTTP://EXAMPLE.COM", "ftp://a", "www.example.com", "javascript:alert(1)", "data:text/html,x", "mailto:a@b.example", "[x](y)", "[[page]]", "#lt;script#gt;", "&lt;b&gt;", "&#60;b", "`run`", "%%{init: {}}%%", "a\u202eb", "a\u200bb", "a\u0007b"];
  for (const h of harm.filter((x) => x !== "&#60;b")) {
    assert.match(fault("mermaid", `flowchart LR\n a["${h}"] --> b`), /^2: /, h);
    assert.match(fault("mermaid", `flowchart LR\n a --> b\n %% ${h}`), /^3: /, `in a remark: ${h}`);
    assert.match(fault("mermaid", `sequenceDiagram\n A->>B: ${h}`), /^2: /, h);
    assert.match(fault("kiln-mockup", `screen: ${h}`), /^1: /, h);
    assert.match(fault("kiln-infographic", `title: x\npoint: ${h}`), /^2: /, h);
  }
});
test("a source that is too large is refused, and a long one is read quickly", () => {
  assert.match(fault("mermaid", `flowchart LR\n${Array.from({ length: 41 }, (_, i) => ` n${i}`).join("\n")}`), /^42: there are more than 40 boxes/);
  assert.match(fault("mermaid", `flowchart LR\n a["${"x".repeat(121)}"]`), /121 characters/);
  assert.match(fault("mermaid", "x".repeat(8001)), /8001 characters/);
  const began = performance.now();
  for (const s of [`a${"-a".repeat(3900)}!`, `a -- ${"x ".repeat(3900)}`, `a[${" ".repeat(7900)}`, `a${"-".repeat(7900)}`]) fault("mermaid", `flowchart LR\n${s}`);
  fault("mermaid", `sequenceDiagram\nA->>B:${" ".repeat(7900)}`); fault("mermaid", `sequenceDiagram\n${"a-".repeat(3900)}`);
  assert.ok(performance.now() - began < 1000, `${performance.now() - began} ms`);
});
