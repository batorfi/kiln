// r61 T048 to T054 (FR-011, FR-040 to FR-043, SC-004): Team space and People at the real front door, with two workshops and a real git repository between them. One person uses the browser and the other the terminal, both ways round.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { contentDigest, readProposal } from "#team/repository.ts";
import { both, does, page, refused, sure, teamRoom, type Side } from "./support/team-room.ts";

const types = (s: Side, of: RegExp): string[] => s.log().map((e) => e.type).filter((t) => of.test(t)), id = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir) : []), proposal = async (s: Side, title: RegExp): Promise<any> => { const p = await page(s), all = [...p.waits.proposals, ...p.signed], one = all.find((x: any) => title.test(x.title)); assert.ok(one, JSON.stringify(all)); return (await s.web.get(`/team/proposal?id=${one.id}`)).body; };

test("a team is founded and joined in the browser, and nothing of it counts before a person said so", () => teamRoom(async (t) => {
  const { ann, ben } = t; assert.deepEqual(await page(ann), { state: "none", name: "anna", folder: `${ann.repo}.git`, left: false });
  for (const [name, words] of [["anna b", /no spaces/], ["", /give the name/], ["../x", /letters/]] as const) await refused(ann, { act: "found", name }, 400, words);
  await refused(ann, { act: "found", name: "anna", folder: "somewhere" }, 400, /whole path/); await refused(ann, { act: "found", name: "anna", by: "human@ben" }, 400, /knows who you are/);
  const made = await sure(ann, { act: "found", name: "anna", folder: t.remote }); assert.match(made.said.says.join(" "), /only one who decides/); await refused(ann, { act: "found", name: "anna2" }, 409, /in a team already/);
  const a = await page(ann); assert.deepEqual([a.state, a.member, a.decides, a.needs, a.people.map((x: any) => x.name), a.unsent, a.other], ["in use", "anna", true, 1, ["anna"], [], null]);

  for (const [address, words] of [["", /name the address/], ["--upload-pack=touch x", /no address/], ["ext::sh -c id", /no address/], ["https://ben:pw@example.test/x.git", /password/], ["shared.git", /whole address/]] as const) await refused(ben, { act: "join", name: "ben", address }, 400, words);
  await refused(ben, { act: "join", name: "ben", address: join(t.dir, "nowhere") }, 422, /Git says/); assert.deepEqual([existsSync(ben.repo), id(ben.hostDir).filter((f) => f.startsWith("team"))], [false, []], "nothing half done stays"); await refused(ben, { act: "join", name: "Anna", address: t.remote }, 400, /already/);
  const look = await ben.web.post("/team/act", { act: "join", name: "ben", address: t.remote }); assert.match(look.body.seen.says.join(" "), /one member: anna \(decides\).*What leaves now: your name.*grants you nothing/); assert.equal((await page(ben)).state, "none", "looking joins nothing"); assert.deepEqual(types(ben, /./), []);
  await sure(ben, { act: "join", name: "ben", address: t.remote }); const b = await page(ben); assert.equal(b.state, "not trusted"); assert.deepEqual([b.says.people.map((x: any) => [x.name, x.decides]), b.says.needs, b.says.features], [[["anna", true], ["ben", false]], 1, 0]); assert.equal(b.roadmap, undefined, "nothing of the team counts here yet"); await page(ben); assert.equal((await page(ben)).state, "not trusted", "opening the page trusts nothing");
  for (const x of [{ act: "claim", item: "x" }, { act: "publish" }, { act: "propose", what: "signatures", number: 1 }]) await refused(ben, x, 409, /whether you trust/); await refused(ben, { act: "trust", code: "0000" }, 422, /not its code|something else/);
  assert.ok((await ben.team("trust")).includes(b.says.code), "the terminal shows the same code"); await does(ben, { act: "trust", code: b.says.code }); assert.deepEqual([(await page(ben)).state, (await page(ben)).decides], ["in use", false]);
  assert.deepEqual(types(ann, /^team\./).sort(), ["team.member-joined", "team.trust-confirmed"]); assert.deepEqual(types(ben, /^team\./).sort(), ["team.member-joined", "team.trust-confirmed"]); assert.deepEqual(new Set(ben.log().map((e) => e.actor)), new Set(["human@ben"]));
}));

test("two sign, one in the browser and one in the terminal: the signature is for exactly the text that was shown", () => teamRoom(async (t) => {
  const { ann, ben } = t; await both(t); assert.deepEqual([(await page(ben)).decides, (await page(ben)).needs], [true, 2]);
  await refused(ann, { act: "propose", what: "item", name: "" }, 400, /name/); await refused(ann, { act: "propose", what: "item", name: "Refunds", needs: ["nothing"] }, 400, /choose features/); assert.deepEqual(await does(ann, { act: "propose", what: "signatures", number: 2 }), { done: "propose", nothing: true }); await refused(ann, { act: "propose", what: "signatures", number: 1 }, 400, /it is 2 signatures/);
  const p = await sure(ann, { act: "propose", what: "item", name: "Refunds", owner: "ben" }); assert.equal(p.inForce, false); assert.match(p.said.says.join(" "), /New: Refunds. ben looks after it.*2 of 2 have signed/); assert.ok(p.said.lines.some((l: any) => l.cls === "new" && /"short": "Refunds"/.test(l.text)));
  const out = await sure(ann, { act: "publish" }); assert.ok(out.count >= 2); assert.match(out.said.files.map((f: any) => f.what).join("; "), /the proposal: “Refunds” on the team roadmap.*your signature for “Refunds”/); assert.match(out.said.files.map((f: any) => f.text).join(), /"short":\s*"Refunds"/); assert.deepEqual(await does(ann, { act: "publish" }), { done: "publish", count: 0 });

  await ben.team("subscribe"); const n = await page(ben); assert.deepEqual(n.waits.proposals.map((x: any) => [x.title, x.by, x.signed, x.needed]), [["“Refunds” on the team roadmap", "anna", 1, 2]]); const one = await proposal(ben, /Refunds/); assert.deepEqual([one.can, one.completes, one.signatures.map((x: any) => x.name), one.missing], [true, true, ["anna"], ["ben"]]);
  await refused(ben, { act: "sign", proposal: one.id }, 400, /read the whole/); await refused(ben, { act: "sign", proposal: one.id, digest: contentDigest({}) }, 409, /Nothing was signed/);
  // the text is another one by the time he presses the button
  const file = join(ben.repo, "proposals", `${one.id}.json`), at = existsSync(file) ? file : join(ben.repo, "proposals", one.id, "proposal.json"), had = readFileSync(at, "utf8"); writeFileSync(at, had.replace(/Refunds/, "Refunds for all")); await refused(ben, { act: "sign", proposal: one.id, digest: one.digest }, 409, /changed since you read it/); writeFileSync(at, had); assert.equal(types(ben, /voted|signed|vote/).length, 0);
  const s = await does(ben, { act: "sign", proposal: one.id, digest: one.digest }); assert.equal(s.inForce, true); assert.deepEqual((await page(ben)).roadmap.map((i: any) => [i.name, i.owner]), [["Refunds", "ben"]]); await refused(ben, { act: "sign", proposal: one.id, digest: one.digest }, 409, /does not wait|already/); await sure(ben, { act: "publish" });
  await ann.team("subscribe"); assert.equal((await page(ann)).roadmap[0].name, "Refunds"); const done = await proposal(ann, /./).catch(() => null); assert.equal(done, null, "nothing waits");

  // the other way round: proposed in the browser, signed in the terminal
  await sure(ben, { act: "propose", what: "rule", kind: "protected-path", paths: "src/pay/**", who: "anna" }); await ben.team("publish"); await does(ann, { act: "fetch" }); const rule = await proposal(ann, /new rule/); assert.match(rule.says[0], /src\/pay\/\*\* is protected/); await ann.team("rules", "vote", rule.id); await ann.team("publish"); assert.equal((await does(ben, { act: "fetch" })).news.includes("the rules changed"), true); assert.equal((await page(ben)).rules.length, 1);
}));

test("claims, requests and what is unsent are the same in the browser and in the terminal", () => teamRoom(async (t) => {
  const { ann, ben } = t; await both(t); for (const name of ["Refunds", "Invoices"]) await sure(ann, { act: "propose", what: "item", name }); await sure(ann, { act: "publish" }); await does(ben, { act: "fetch" });
  for (const p of (await page(ben)).waits.proposals.slice(0, 1)) await does(ben, { act: "sign", proposal: p.id, digest: (await ben.web.get(`/team/proposal?id=${p.id}`)).body.digest }); const item = (await page(ben)).roadmap[0].id;
  await ben.team("publish"); await does(ann, { act: "fetch" }); const c = await does(ann, { act: "claim", item }); await does(ann, { act: "narrow", claim: c.id, paths: "src/pay/**, src/bank/**" }); await refused(ann, { act: "narrow", claim: c.id, paths: "../x" }, 400, /inside the repository/); assert.deepEqual((await page(ann)).unsent, [`your claim on ${item}`]); await ann.team("publish"); await does(ben, { act: "fetch" });
  const seen = (await page(ben)).claims; assert.deepEqual(seen.map((x: any) => [x.by, x.you, x.paths]), [["anna", false, ["src/pay/**", "src/bank/**"]]]); await refused(ben, { act: "give-up", claim: c.id }, 403, /somebody else/); assert.match(await ben.team("claim", "list"), /src\/pay/); await does(ann, { act: "give-up", claim: c.id });
  // Ben asks, Anna answers
  await refused(ben, { act: "ask", kind: "opinion", to: "ben", feature: "refunds" }, 400, /somebody else/); const q = await does(ben, { act: "ask", kind: "required-review", to: "anna", feature: "refunds" }); await sure(ben, { act: "publish" }); await ann.team("subscribe"); const w = (await page(ann)).waits.requests; assert.deepEqual(w.map((r: any) => [r.id, r.from, r.asks]), [[q.id, "ben", "asks for your review of"]]);
  await refused(ann, { act: "answer", request: q.id, digest: w[0].digest }, 400, /yes or no/); await refused(ann, { act: "answer", request: q.id, digest: "x", yes: true }, 409, /changed/); await does(ann, { act: "answer", request: q.id, digest: w[0].digest, yes: true }); await sure(ann, { act: "publish" }); await does(ben, { act: "fetch" }); assert.equal((await page(ben)).asked[0].answer.yes, true); await refused(ben, { act: "take-back", request: q.id }, 422, /answered already|./);
  // Anna gives Ben the right to decide: that is said twice, and the page says so afterwards
  await refused(ann, { act: "ask", kind: "delegated-decider", to: "ben", feature: "refunds" }, 400, /which day/); await refused(ann, { act: "ask", kind: "delegated-decider", to: "ben", feature: "refunds", until: "2020-01-01" }, 400, /from today/); const g = await sure(ann, { act: "ask", kind: "delegated-decider", to: "ben", feature: "refunds", until: "2099-01-01" }); assert.match(g.said.says.join(" "), /counts in your workshop as yours does/);
  assert.deepEqual((await page(ann)).grants, []); await ann.team("publish"); await ben.team("subscribe"); await ben.team("request", "respond", g.id, "--decision", "approve"); await ben.team("publish"); await does(ann, { act: "fetch" }); assert.deepEqual((await page(ann)).grants.map((x: any) => [x.name, x.feature]), [["ben", "refunds"]]);
  for (const s of [ann, ben]) for (const e of s.log()) assert.equal(e.actor, `human@${s.name}`);
  // the last who can decide together stay as many as they were; a member goes only with both signatures
  const out = await sure(ann, { act: "propose", what: "revoke", member: "ben" }); assert.equal(out.inForce, false); assert.match(out.said.says.join(" "), /Nothing that ben signs/);
}));

test("both changed the same page: both sides are shown, and nothing goes on before a person chose", () => teamRoom(async (t) => {
  const { ann, ben } = t; await both(t); const write = (s: Side, text: string): void => { mkdirSync(join(s.repo, "knowledge"), { recursive: true }); writeFileSync(join(s.repo, "knowledge", "money.md"), text); };
  write(ann, "# Money\n\nPaid after thirty days.\n"); await sure(ann, { act: "publish" }); write(ben, "# Money\n\nPaid after sixty days.\n");
  const no = await refused(ben, { act: "fetch" }, 409, /Nothing was touched/), f = no.conflict.files[0]; assert.equal(f.what, "the page money.md"); assert.deepEqual(f.lines.filter((l: any) => l.cls).map((l: any) => [l.cls, l.text]), [["gone", "Paid after sixty days."], ["new", "Paid after thirty days."]]); assert.match(readFileSync(join(ben.repo, "knowledge", "money.md"), "utf8"), /sixty/);
  await refused(ben, { act: "fetch", keep: "theirs" }, 400, /both sides/); await refused(ben, { act: "fetch", keep: "theirs", seen: "x" }, 409, /same thing/); const r = await does(ben, { act: "fetch", keep: "theirs", seen: no.conflict.digest }); assert.match(readFileSync(join(ben.repo, "knowledge", "money.md"), "utf8"), /thirty/); assert.match(readFileSync(join(r.saved, "knowledge", "money.md"), "utf8"), /sixty/, "what was his is kept");
  write(ben, "# Money\n\nAt once.\n"); await ben.team("publish"); write(ann, "# Money\n\nNever.\n"); const at = await refused(ann, { act: "fetch" }, 409, /same thing/); await does(ann, { act: "publish", keep: "mine", seen: at.conflict.digest }); await ben.team("subscribe"); assert.match(readFileSync(join(ben.repo, "knowledge", "money.md"), "utf8"), /Never/);
}));

test("the team space says something that nobody signed: it is not used, and a person puts it back or accepts it", () => teamRoom(async (t) => {
  const { ann, ben } = t; await both(t); const file = join(ann.repo, "roadmap.md"), text = readFileSync(file, "utf8"); writeFileSync(file, text.replace(/"items":\s*\[\]/, '"items": [{"id":"evil","short":"Give it all away","deps":[]}]')); assert.notEqual(readFileSync(file, "utf8"), text); await ann.team("publish"); await does(ben, { act: "fetch" });
  const his = await page(ben); assert.deepEqual([his.roadmap, his.other !== null], [[], true]); const p = await page(ann); assert.deepEqual(p.roadmap, []); assert.ok(p.other, "the page says that it differs"); assert.ok(p.other.lines.roadmap.some((l: any) => /Give it all away/.test(l.text))); await does(ann, { act: "restore" }); assert.equal((await page(ann)).other, null);
}));

test("what a colleague wrote is text: no markup, no command, no address and no hidden sign", () => teamRoom(async (t) => {
  const { ann, ben } = t; await both(t); const evil = "Pay</script><img src=x onerror=alert(1)> `rm -rf /` [here](javascript:alert(1)) \u202Eevil\u200B";
  await refused(ann, { act: "propose", what: "item", name: evil }, 400, /cannot be seen/); const { proposeHead } = await import("../src/team-acts.ts"), { readTrust } = await import("#team/trust.ts"), trust = readTrust(ann.repo)!, here = { hostDir: ann.hostDir, configDir: ann.configDir, repoPath: ann.repo, by: "human@anna", member: "anna", remote: t.remote, tell: () => {} };
  const pid = proposeHead(here, "roadmap", { ...trust.roadmap, items: [{ id: "pay", short: evil, deps: [] }] }); await ann.team("publish"); await does(ben, { act: "fetch" });
  const r = (await ben.web.get(`/team/proposal?id=${pid}`)).body, all = JSON.stringify([r, await page(ben)]); assert.doesNotMatch(all, /[\u202E\u200B]/); assert.match(all, /Pay<\/script>/, "it is shown as it is, and the page sets it as text"); assert.ok(r.says.join().length < 400); assert.equal(contentDigest(readProposal(ben.repo, pid)!.content), contentDigest(readProposal(ann.repo, pid)!.content));
  for (const bad of ["..", "../../x", "%2e%2e", "nothing"]) assert.equal((await ben.web.get(`/team/proposal?id=${bad}`)).status, 404); assert.equal((await ben.web.get("/team/check")).status, 200);
  for (const x of [{ act: "nothing" }, { act: "claim", item: "x", force: true }, { act: "ask", kind: "constructor", to: "ann", feature: "x" }, { act: "propose", what: "admit", member: "__proto__" }]) assert.equal((await ben.web.post("/team/act", x)).status, 400, JSON.stringify(x));
}));

test("People: a role is given and taken back as the terminal does it, and the last Decider stays", () => teamRoom(async (t) => {
  const { ann } = t, get = async (): Promise<any> => (await ann.web.get("/people")).body, act = (b: object) => ann.web.post("/people/act", b); const p = await get(); assert.deepEqual([p.can, p.inTeam, p.people.map((x: any) => [x.name, x.you, x.roles])], [true, false, [["anna", true, ["Decider"]]]]); assert.equal(p.roles.length, 5);
  const last = await act({ act: "take", who: p.people[0].id, role: "Decider" }); assert.equal(last.status, 422); assert.match(last.body.error, /only Decider/); assert.deepEqual(types(ann, /roster/), ["roster.action-refused"]);
  const g = await ann.web.sure("/people/act", { act: "give", who: "Mara", role: "Operator" }); assert.match(g.said.title, /Mara becomes Operator/); assert.deepEqual((await get()).people.map((x: any) => [x.name, x.roles]), [["anna", ["Decider"]], ["Mara", ["Operator"]]]); assert.match((await ann.roster("show")).stdout, /human@Mara/); assert.equal((await act({ act: "give", who: "Mara", role: "Operator" })).body.nothing, true);
  for (const [b, status] of [[{ act: "give", who: "a b", role: "Operator" }, 400], [{ act: "give", who: "Mara", role: "King" }, 400], [{ act: "give", person: "Mara", role: "Operator" }, 400], [{ act: "x" }, 400]] as const) assert.equal((await act(b)).status, status, JSON.stringify(b));
  assert.equal((await ann.roster("grant", "human@Mara", "--role", "Decider")).code, 0); const mine = await ann.web.sure("/people/act", { act: "take", who: "human@anna", role: "Decider" }); assert.match(mine.said.says.join(" "), /cannot give it back/); assert.equal((await get()).can, false); assert.equal((await act({ act: "give", who: "Ben", role: "Observer" })).status, 403); assert.deepEqual(ann.log().map((e) => e.actor), Array(ann.log().length).fill("human@anna"));
}));
