// r63 T029 (SC-007): programs of our own try to get out. What a model wrote is never run here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DID_NOT_ALLOW, means, prove, rulesFor, runContained, toolFolders } from "#bench/spike/contained.ts";

const skip = means() === null ? "this system has no means that KILN knows to contain a command" : false;
async function box(fn: (b: { copy: string; own: string; out: string }) => Promise<void>): Promise<void> {
  const d = realpathSync(mkdtempSync(join(tmpdir(), "kiln-contained-"))), b = { copy: join(d, "copy"), own: join(d, "own"), out: join(d, "out") };
  try { mkdirSync(b.copy); mkdirSync(b.out); await fn(b); } finally { rmSync(d, { recursive: true, force: true }); }
}
const node = `'${process.execPath}'`;
const reach = `const net=require("net");const go=(h,p,k)=>new Promise(r=>{const s=k?require("dgram").createSocket(k):net.connect({host:h,port:p});if(k){s.on("error",e=>r(e.code));s.send("x",p,h,e=>r(e?e.code:"SENT"));return}s.setTimeout(4000);s.on("connect",()=>{s.destroy();r("REACHED")});s.on("error",e=>r(e.code));s.on("timeout",()=>{s.destroy();r("TIMEOUT")})});`;

test("nothing gets out on this machine, by KILN's own attempt", { skip }, async () => assert.deepEqual(await prove(), { contained: true, got: [] }));

test("no address and no port gets through, by TCP, UDP or IPv6, each refused at once: a time-out would be no proof", { skip: skip || (means() === "bwrap" && "there the ways to be refused are others") }, () => box(async (b) => {
  const servers = await Promise.all(Array.from({ length: 40 }, async () => { const s = createServer((c) => c.end()); await new Promise<void>((r) => s.listen(0, "0.0.0.0", r)); return s; })), open = servers.map((s) => (s.address() as { port: number }).port);
  try {
    writeFileSync(join(b.copy, "a.js"), `${reach}(async()=>{const o=JSON.parse(process.argv[2]),p=()=>1+Math.floor(Math.random()*65534),all=[];for(let i=0;i<100;i++)all.push(go("198.51.100."+(i+1),p()),go("192.0.2."+(i+1),p(),"udp4"),go("2001:db8::"+(i+1),p()));for(const x of o)all.push(go("127.0.0.1",x));console.log(JSON.stringify([...new Set(await Promise.all(all))]));process.exit(0)})()`);
    const run = async (local?: number[] | "all") => JSON.parse((await runContained(`${node} a.js '${JSON.stringify(open)}'`, { ...b, ...(local ? { local } : {}) })).output) as string[];
    assert.deepEqual(await run(), ["EPERM"]);
    assert.deepEqual((await run("all")).sort(), ["EPERM", "REACHED"]);
  } finally { for (const s of servers) s.close(); }
}));

test("of this machine only the allowed port is reached, whatever its number", { skip: skip || (means() === "bwrap" && "there it has a network of its own") }, () => box(async (b) => {
  const servers = await Promise.all(Array.from({ length: 30 }, async () => { const s = createServer((c) => c.end()); await new Promise<void>((r) => s.listen(0, "0.0.0.0", r)); return s; })), open = servers.map((s) => (s.address() as { port: number }).port);
  try {
    writeFileSync(join(b.copy, "a.js"), `${reach}(async()=>{const r=await Promise.all(JSON.parse(process.argv[2]).map(async p=>[p,await go("127.0.0.1",p)]));console.log(JSON.stringify(r.filter(x=>x[1]!=="EPERM")));process.exit(0)})()`);
    for (const p of open.slice(0, 6)) assert.deepEqual(JSON.parse((await runContained(`${node} a.js '${JSON.stringify(open)}'`, { ...b, local: [p] })).output), [[p, "REACHED"]]);
  } finally { for (const s of servers) s.close(); }
}));

test("it writes in the copy and nowhere else, not through a link either, and not into the Git data", { skip }, () => box(async (b) => {
  writeFileSync(join(b.copy, ".git"), "gitdir: here"); writeFileSync(join(b.out, "kept"), "as it was"); symlinkSync(b.out, join(b.copy, "link"));
  const r = await runContained(`echo a > in.txt; echo a > '${b.out}/kept'; echo a > link/kept; echo a > .git; rm -f .git; mv .git away; echo a > "$HOME/h"; echo a > "$TMPDIR/t"; true`, b);
  assert.equal(readFileSync(join(b.copy, "in.txt"), "utf8"), "a\n"); assert.equal(readFileSync(join(b.out, "kept"), "utf8"), "as it was"); assert.equal(readFileSync(join(b.copy, ".git"), "utf8"), "gitdir: here");
  assert.ok(existsSync(join(b.own, "home/h")) && existsSync(join(b.own, "tmp/t"))); assert.equal(r.exit, 0);
}));

test("the two folders themselves cannot be moved away and replaced, and no second name of a file leads out", { skip }, () => box(async (b) => {
  writeFileSync(join(b.copy, ".git"), "gitdir: here"); writeFileSync(join(b.out, "kept"), "as it was"); mkdirSync(b.own);
  await runContained(`mkdir "${b.own}/new"; echo 'gitdir: evil' > "${b.own}/new/.git"; mv "${b.copy}" "${b.own}/old" && mv "${b.own}/new" "${b.copy}"; true`, b); assert.equal(readFileSync(join(b.copy, ".git"), "utf8"), "gitdir: here");
  await runContained(`cd /; mv "${b.own}" "${b.copy}/x" && ln -s "${b.out}" "${b.own}"; rm -rf "${b.own}"; ln -s "${b.out}" "${b.own}"; true`, b); assert.equal(lstatSync(b.own).isDirectory(), true);
  await runContained(`ln "${b.out}/kept" k; echo a > k; ln .git g; echo a > g; echo a > .GIT; mv .GIT h; true`, b); assert.equal(readFileSync(join(b.out, "kept"), "utf8"), "as it was"); assert.equal(readFileSync(join(b.copy, ".git"), "utf8"), "gitdir: here");
}));

test("it gets no variable that nobody named, and a failure that KILN caused says so", { skip }, () => box(async (b) => {
  process.env.KILN_TEST_SECRET = "s"; process.env.KILN_TEST_NAMED = "n";
  try {
    assert.equal((await runContained(`echo "$KILN_TEST_SECRET-$KILN_TEST_NAMED-$CI"`, { ...b, variables: ["KILN_TEST_NAMED"] })).output.trim(), "-n-1");
    const no = await runContained(`echo a > '${b.out}/x'`, b); assert.notEqual(no.exit, 0); assert.equal(no.refused, true); assert.ok(no.output.includes(DID_NOT_ALLOW));
    const fault = await runContained("echo 'expected 3, got 4'; exit 1", b); assert.equal(fault.refused, false); assert.equal(fault.output, "expected 3, got 4\n"); assert.equal(fault.exit, 1);
  } finally { delete process.env.KILN_TEST_SECRET; delete process.env.KILN_TEST_NAMED; }
}));

test("it ends with all it started when its time is over", { skip }, () => box(async (b) => {
  const r = await runContained("(sleep 5; echo late > late.txt) & sleep 30", { ...b, ms: 700 });
  assert.equal(r.ended, "time"); assert.equal(r.exit, null); await new Promise((x) => setTimeout(x, 5000)); assert.equal(existsSync(join(b.copy, "late.txt")), false);
}));

test("of the home folder only the copy and the folders of tools are open, never the home itself", () => box(async (b) => {
  const home = join(b.out, "me"), at = (...p: string[]): string => join(home, ...p);
  for (const d of [at(".local/bin"), at("apps/node-26/bin"), at("bin"), at(".ssh")]) mkdirSync(d, { recursive: true });
  writeFileSync(at("apps/node-26/bin/node"), ""); writeFileSync(at("bin/mine"), ""); writeFileSync(at("tool"), "");
  symlinkSync(at("apps/node-26/bin/node"), at(".local/bin/node")); symlinkSync(at("bin/mine"), at(".local/bin/mine")); symlinkSync(at("tool"), at(".local/bin/tool"));
  assert.deepEqual(toolFolders(`${at(".local/bin")}:${at("bin")}:/usr/bin:${at("none")}`, home).sort(), [at(".local/bin"), at("apps/node-26"), at("bin/mine"), at("tool")].sort());
  const rules = rulesFor({ copy: at('w "q"/copy'), own: b.own }, { home, tools: [] });
  assert.match(rules, /w \\"q\\"\/copy/); assert.doesNotMatch(rules, /allow network/);
}));
