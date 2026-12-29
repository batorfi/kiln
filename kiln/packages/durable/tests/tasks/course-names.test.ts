// r69 T034 (FR-019, SC-005): a key in the name of a file, a folder or a tool, or in what a fault says, is not written down.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { CourseLine } from "#contracts/course.ts";
import type { Services } from "#durable/services.ts";
import { courseFor } from "#durable/tasks/course.ts";

const KEY = ["sk", "or", "v1", "0123456789abcdef0123456789abcdef"].join("-"); // made up
test("a name that holds a key is left out, and the names beside it stay", () => {
  const lines: CourseLine[] = [], note = courseFor({ factoryId: "shop", courses: { note: (_: unknown, l: CourseLine) => { lines.push(l); } } } as unknown as Services, { feature: "retry", unit: 7 as never, label: "workers:6-review:T001", role: "worker" })!;
  note({ k: "read", path: `src/${KEY}.ts`, lines: 1 }); note({ k: "search", words: "x", in: KEY, found: 2, files: ["src/a.ts", `src/${KEY}`] }); note({ k: "tool", name: `do-${KEY}`, failed: true }); note({ k: "file", n: 1, path: KEY, add: "x" }); note({ k: "end", how: "failed", why: `401 for ${KEY}` }); note({ k: "read", path: "src/a.ts", lines: 1 });
  assert.ok(!JSON.stringify(lines).includes("0123456789")); assert.deepEqual(lines[2], { k: "search", words: "x", in: "[left out: it looks like a key]", found: 2, files: ["src/a.ts", "[left out: it looks like a key]"], left: true }); assert.deepEqual(lines.at(-1), { k: "read", path: "src/a.ts", lines: 1 }); assert.equal(lines[0]!.k, "begin");
});
