// `packages/cli/src/team-space-screen.ts` (r39, US6, T048): against a REAL throwaway team-space repository,
// never mocked — the same `ensureSkeleton`/`withRepo` convention `team/tests/claims.test.ts` already uses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeyPair } from "#team/keys.ts";
import { makeClaim } from "#team/claims.ts";
import { propose, vote } from "#team/quorum.ts";
import { confirmNow } from "../../team/tests/support.ts";
import { ensureSkeleton, writeMember, writeRoadmapHead, writeRulesHead } from "#team/repository.ts";
import { sendRequest } from "#team/requests.ts";
import { teamSpaceScreenData } from "../src/team-space-screen.ts";

function withRepo(run: (repoPath: string, hostDir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "k39-team-space-screen-"));
  try {
    const repoPath = join(dir, "team-space");
    ensureSkeleton(repoPath);
    run(repoPath, join(dir, "host"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a team space with no roadmap items, no rules, no claims, no proposal, no requests shows every region as its own honest absent state", () =>
  withRepo((repoPath, hostDir) => {
    writeMember(repoPath, "zsolt", { publicKeyPem: generateKeyPair().publicKeyPem, joinedAt: new Date().toISOString() });
    writeRoadmapHead(repoPath, { deciders: ["zsolt"], revoked: [], quorum: 1, items: [] });
    writeRulesHead(repoPath, { rules: [] });
    const before = teamSpaceScreenData(repoPath, "zsolt", hostDir) as { headerPills: { word: string }[]; workshops: unknown[] };
    assert.match(before.headerPills[0].word, /Not confirmed/);
    assert.deepEqual(before.workshops, []);
    confirmNow(repoPath);
    const data = teamSpaceScreenData(repoPath, "zsolt", hostDir) as Record<string, unknown>;
    assert.deepEqual(data.teamRoadmap, []);
    assert.equal(data.proposal, null);
    assert.equal(data.requestsNote, null);
    assert.deepEqual(data.claims, []);
    assert.equal(data.teamRulesNote, "no team rules set yet");
    assert.equal((data.workshops as { name: string }[])[0].name, "zsolt");
    assert.equal((data.workshops as { factories: string }[])[0].factories, "none yet");
  }));

test("a real claim, an unclaimed roadmap item, a protected-path rule, a pending proposal, and an unanswered opinion request all surface for real", () =>
  withRepo((repoPath, hostDir) => {
    const alice = generateKeyPair();
    const bob = generateKeyPair();
    writeMember(repoPath, "alice", { publicKeyPem: alice.publicKeyPem, joinedAt: new Date().toISOString() });
    writeMember(repoPath, "bob", { publicKeyPem: bob.publicKeyPem, joinedAt: new Date().toISOString() });
    writeRoadmapHead(repoPath, { deciders: ["alice", "bob"], revoked: [], quorum: 2, items: [{ id: "feat-1", short: "Offline cart", deps: [] }] });
    writeRulesHead(repoPath, { rules: [{ kind: "protected-path", path: "shared/config.ts", owner: "alice" }] });
    confirmNow(repoPath);
    makeClaim(repoPath, "c1", "feat-1", "bob", bob.privateKeyPem);

    const proposed = propose(repoPath, "rules", { rules: [{ kind: "protected-path", path: "shared/config.ts", owner: "alice" }, { kind: "protected-path", path: "db/**", owner: "bob" }] }, "alice");
    assert.ok("proposalId" in proposed);
    vote(repoPath, proposed.proposalId, "alice", alice.privateKeyPem);

    sendRequest(repoPath, { requestId: "r1", kind: "opinion", from: "bob", to: "alice", feature: "feat-1" }, bob.privateKeyPem);

    const data = teamSpaceScreenData(repoPath, "alice", hostDir) as Record<string, unknown>;
    assert.equal((data.teamRoadmap as unknown[]).length, 1);
    assert.equal((data.teamRoadmap as { word: string }[])[0].word, "Unclaimed");
    assert.equal((data.claims as { owner: string }[])[0].owner, "bob · advisory");
    assert.match(data.teamRulesNote as string, /shared\/config\.ts \(owner: alice\)/);
    assert.ok((data.proposal as { note: string }).note.includes("1 of 2 needed"));
    assert.match(data.requestsNote as string, /bob asks your opinion on "feat-1"/);
    const bobWorkshop = (data.workshops as { name: string; factories: string; host: string }[]).find((w) => w.name === "bob")!;
    assert.equal(bobWorkshop.factories, "—", "another workshop's own factories are never fabricated");
    assert.equal(bobWorkshop.host, "—", "another workshop's own host is never fabricated");
  }));
