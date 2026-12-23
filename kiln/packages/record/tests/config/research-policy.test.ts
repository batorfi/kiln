// r34 T006 (data-model.md §6, FR-034): the web policy, its workshop floor, and policies/research.yaml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readConfig } from "#record/config/read.ts";
import { hostAllowed, researchPolicy, webPolicyFor } from "#record/config/research-policy.ts";
import { validateShape } from "#record/config/schema.ts";

function tree(files: { factory?: string; egress?: string; research?: string }) {
  const dir = mkdtempSync(join(tmpdir(), "k34pol-"));
  try {
    cpSync(fileURLToPath(new URL("../../../../fixtures/kiln.config-valid", import.meta.url)), dir, { recursive: true });
    mkdirSync(join(dir, "factories"), { recursive: true });
    mkdirSync(join(dir, "policies"), { recursive: true });
    if (files.factory) writeFileSync(join(dir, "factories", "a.yaml"), files.factory);
    if (files.egress) writeFileSync(join(dir, "policies", "egress.yaml"), files.egress);
    if (files.research) writeFileSync(join(dir, "policies", "research.yaml"), files.research);
    const parsed = readConfig(dir);
    return { faults: validateShape(parsed).map((f) => `${f.code}: ${f.detail}`), web: webPolicyFor(parsed, "a"), research: researchPolicy(parsed) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const factory = (web: string, profile = "hybrid") => `profile: ${profile}\negress:\n  rules: []\n  web: ${web}\n`;

test("web reading is off until the factory's own file turns it on, and always off for local-only", () => {
  assert.equal(tree({}).web.allow, false);
  assert.equal(tree({ egress: "web: { allow: true }\n" }).web.allow, false, "the floor permits; it does not turn anything on");
  assert.equal(tree({ factory: "profile: hybrid\n" }).web.allow, false);
  const local = tree({ factory: factory("{ allow: true }", "local-only") });
  assert.equal(local.web.allow, false);
  assert.match(local.faults.join(), /factory-egress-under-local-only/);
  const on = tree({ factory: factory("{ allow: true }") });
  assert.deepEqual([on.faults, on.web.allow, on.web.hosts], [[], true, ["*"]]);
});

test("a factory cannot be looser than the workshop floor — in the check, and in what is applied", () => {
  const off = tree({ factory: factory("{ allow: true }"), egress: "web: { allow: false }\n" });
  assert.match(off.faults.join(), /factory-looser-than-workshop-floor/);
  assert.equal(off.web.allow, false);
  const hosts = tree({ factory: factory('{ allow: true, hosts: ["docs.example.com", "other.org"] }'), egress: 'web: { allow: true, hosts: ["*.example.com"] }\n' });
  assert.equal(hosts.faults.length, 1);
  assert.match(hosts.faults[0], /other\.org/);
  assert.deepEqual(hosts.web.hosts, ["docs.example.com"]);
  assert.equal(tree({ factory: factory("{ allow: true }"), egress: 'web: { allow: true, hosts: ["*.example.com"] }\n' }).faults.length, 1, "no host list means every host");
});

test("host patterns match whole labels only", () => {
  assert.ok(hostAllowed(["*.example.com"], "Docs.example.com."));
  for (const h of ["example.com", "badexample.com", "example.com.evil.org"]) assert.equal(hostAllowed(["*.example.com"], h), false, h);
  assert.equal(hostAllowed([], "example.com"), false);
});

test("malformed web settings are refused by name and read as off or as no host", () => {
  for (const web of ["yes", "{ allow: 'yes' }", '{ allow: true, hosts: ["https://example.com"] }', "{ allow: true, hosts: [] }"]) {
    const r = tree({ factory: factory(web) });
    assert.match(r.faults.join(), /egress-web-invalid/, web);
    assert.ok(!r.web.allow || r.web.hosts.length === 0, web);
  }
});

test("research.yaml: every key is optional, and what is set is read", () => {
  assert.deepEqual(tree({}).research, { caps: {}, limits: { maxPages: 10, linkDepth: 1 }, reviewAfterDays: { exploratory: 30, validated: 180 } });
  const r = tree({ research: 'caps: { minutes_per_person_per_day: 120, usd_per_person_per_day: 0.5 }\nlimits: { max_pages: 3, link_depth: 0 }\nsearch: { endpoint: "https://s.example/find", query_param: q, results: items, url_field: url, credentials: "env:SEARCH_KEY" }\nreview_after_days: { exploratory: 7 }\n' });
  assert.deepEqual(r.faults, []);
  assert.deepEqual(r.research, { caps: { minutesPerPersonPerDay: 120, usdPerPersonPerDay: 0.5 }, limits: { maxPages: 3, linkDepth: 0 }, search: { endpoint: "https://s.example/find", queryParam: "q", results: "items", urlField: "url", credentialEnv: "SEARCH_KEY" }, reviewAfterDays: { exploratory: 7, validated: 180 } });
});

test("research.yaml: non-positive limits, unknown keys and a search key written in the file are refused, and the key is not repeated", () => {
  for (const bad of ["caps: { minutes_per_person_per_day: 0 }", "caps: { usd_per_person_per_day: -1 }", "limits: { max_pages: 0 }", "limits: { link_depth: -1 }", "limits: { max_pages: 1.5 }", "caps: { minutes: 5 }", "cap: {}", "review_after_days: { validated: 0 }", 'search: { endpoint: "http://s.example", query_param: q, results: r, url_field: u }']) {
    assert.match(tree({ research: `${bad}\n` }).faults.join(), /research-policy-invalid/, bad);
  }
  const r = tree({ research: 'search: { endpoint: "https://s.example", query_param: q, results: r, url_field: u, credentials: "abc123-the-key" }\n' });
  assert.match(r.faults.join(), /search\.credentials/);
  assert.doesNotMatch(r.faults.join(), /abc123/);
  assert.equal(r.research.search, undefined, "an unusable credential means no search, not an unauthenticated one");
});
