// Grammar of an event's identifying fields and the keys an event may never carry (FR-004, FR-006; data-model §1). Pure.
// A person is `<token>@<token>` (`human@batorfi`, `person@example`): r13 accepted any non-blank decider, and identity (who a token is) is a later row's. The log validator's own `^human@` stays the test of a HUMAN.
export const ACTOR_PATTERN = /^([A-Za-z0-9._-]+@[A-Za-z0-9._-]+|director|system|factory|task:[0-9]+|role:[a-z-]+@\S+|delegation:\S+|script:[A-Za-z0-9._-]+)$/;
export const isActor = (s: unknown): s is string => typeof s === "string" && ACTOR_PATTERN.test(s);
/** r34: a person's name as an actor. A bare name ("zsolt", "Ünal B.") is no actor, and an event with one is refused; letters lose their accents, anything else becomes "-". */
export function actorFor(name: string): string {
  if (isActor(name)) return name;
  const token = name.replace(/^human@/, "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return `human@${token || "owner"}`;
}

export const CAUSATION_PATTERN = /^(cmd:.+|evt:[1-9][0-9]*)$/;
export const isCausation = (s: unknown): s is string => typeof s === "string" && CAUSATION_PATTERN.test(s);

/** Content: what the record never holds (R4). Remote: the first program's forbidden endpoint keys (R5). */
export const CONTENT_KEYS: readonly string[] = ["prompt", "answer", "transcript", "note", "text", "content", "body", "code"];
export const REMOTE_KEYS: readonly string[] = ["url", "http", "https", "cloud", "remote", "endpoint", "apiBase", "baseUrl", "externalUrl"];
export const FORBIDDEN_KEYS: readonly string[] = [...CONTENT_KEYS, ...REMOTE_KEYS];

/** The first forbidden key anywhere in a JSON value (depth-first, keys in insertion order), with its path — or null. Matching is by exact, case-sensitive key. */
export function findForbiddenKey(value: unknown, path = "data"): { key: string; path: string } | null {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findForbiddenKey(value[i], `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.includes(k)) return { key: k, path: `${path}.${k}` };
    const hit = findForbiddenKey(v, `${path}.${k}`);
    if (hit) return hit;
  }
  return null;
}

// ── references to text kept elsewhere in the store ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type RefLocator =
  | { kind: "move"; gateId: string }
  | { kind: "feature-move"; feature: string; key: string }
  | { kind: "triage"; feature: string }
  // r21 (HITL-1, data-model.md §3): a steering message, keyed by the unit's own id and its stable, append-only
  // index in `kiln.steer`'s `entries` array — never removed, so a resolved ref stays resolvable forever.
  | { kind: "steer"; unit: number; index: number }
  // r22 (data-model.md §6, contracts/shaping-session.md): a shaping session's own turn text (a planner's
  // question, a synthesis answer, an alternative's request) — found during implementation: the contract's
  // first draft inlined this text directly on the event, which `CONTENT_KEYS`/FR-006 already forbid; fixed by
  // keeping the turn's own text in `kiln.roadmap-session`'s append-only `turns` array, the SAME discipline
  // `kiln.steer`'s `entries` already follows, and naming it here instead.
  | { kind: "roadmap-session"; sessionId: string; index: number }
  // r23 (data-model.md §4, contracts/query.md/lint-and-curator.md): a query's own answer text, and a lint
  // finding's own text — each kept in its own document (`kiln.wiki-query`, `kiln.wiki-finding`) and named here
  // instead of inlined on `wiki.query-answered`/`wiki.lint-finding`, the SAME CONTENT_KEYS/FR-006 discipline
  // `kiln.roadmap-session` already follows for a planner's own turn text.
  | { kind: "wiki-query"; unit: string }
  | { kind: "wiki-finding"; id: string };

/** `move:<gateId>#note` · `walk:<feature>/moves/<key>#note` · `row:<feature>#triage.reasoning` · `unit:<id>/steer#<index>` · `roadmap-session:<id>#<index>` · `wiki-query:<unit>#answer` · `wiki-finding:<id>#text` */
export function refString(r: RefLocator): string {
  if (r.kind === "move") return `move:${r.gateId}#note`;
  if (r.kind === "feature-move") return `walk:${r.feature}/moves/${r.key}#note`;
  if (r.kind === "steer") return `unit:${r.unit}/steer#${r.index}`;
  if (r.kind === "roadmap-session") return `roadmap-session:${r.sessionId}#${r.index}`;
  if (r.kind === "wiki-query") return `wiki-query:${r.unit}#answer`;
  if (r.kind === "wiki-finding") return `wiki-finding:${r.id}#text`;
  return `row:${r.feature}#triage.reasoning`;
}
export function parseRef(s: string): RefLocator | null {
  let m = /^move:(.+)#note$/.exec(s);
  if (m) return { kind: "move", gateId: m[1] };
  m = /^walk:([^/]+)\/moves\/(.+)#note$/.exec(s);
  if (m) return { kind: "feature-move", feature: m[1], key: m[2] };
  m = /^unit:(\d+)\/steer#(\d+)$/.exec(s);
  if (m) return { kind: "steer", unit: Number(m[1]), index: Number(m[2]) };
  m = /^roadmap-session:(.+)#(\d+)$/.exec(s);
  if (m) return { kind: "roadmap-session", sessionId: m[1], index: Number(m[2]) };
  m = /^wiki-query:(.+)#answer$/.exec(s);
  if (m) return { kind: "wiki-query", unit: m[1] };
  m = /^wiki-finding:(.+)#text$/.exec(s);
  if (m) return { kind: "wiki-finding", id: m[1] };
  m = /^row:(.+)#triage\.reasoning$/.exec(s);
  if (m) return { kind: "triage", feature: m[1] };
  return null;
}

/** "run:<feature>" from a subject: a gate id `gate:<feature>:…` yields its feature; `lane`/`factory` yield null; any other non-empty subject is taken as a feature name. */
export function correlationOf(subject: string): string | null {
  if (subject === "lane" || subject === "factory" || subject === "") return null;
  const m = /^gate:([^:]+):/.exec(subject);
  return `run:${m ? m[1] : subject}`;
}
