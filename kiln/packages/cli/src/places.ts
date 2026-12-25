// r61 T014 (FR-070, FR-071, contracts/places.md): every command, and where the same is done in the browser. A test holds this list to the commands and the pages that exist. Only starting KILN, commands for scripts and repair of the record may have no place.
export type Place =
  /** `at`: the page. `asks`: the path it uses, and `act`: the act there, where it has one. */
  | { at: string; asks: string; act?: string }
  /** Not yet: it comes with this part of r61. */
  | { part: 2 | 3 | 4 | 5 | 6 }
  | { none: "starts KILN" | "for scripts" | "repairs the record" };

const bench = (act: string): Place => ({ at: "/f/x/bench", asks: "/bench/act", act }), shownAtBench = (asks: string): Place => ({ at: "/f/x/bench", asks });
const feed = (act: string): Place => ({ at: "/feed", asks: "/feed/act", act }), concept = (act: string): Place => ({ at: "/f/x/concepts", asks: "/concepts/act", act }), seenInConcepts = (asks: string): Place => ({ at: "/f/x/concepts", asks });
const wiki = (act: string): Place => ({ at: "/f/x/knowledge", asks: "/knowledge/act", act }), each = (place: Place, ...names: string[]): Record<string, Place> => Object.fromEntries(names.map((n) => [n, place]));

export const PLACES: Record<string, Place> = {
  ...each({ none: "starts KILN" }, "owner", "workshop start"), ...each({ none: "for scripts" }, "gate open", "feature admit", "feature next", "check"), ...each({ none: "repairs the record" }, "record rebuild-log", "record archive-show"),
  status: { at: "/", asks: "/frame" },
  needs: { at: "/needs", asks: "/needs" }, "gate brief": { at: "/f/x/gate", asks: "/gate/read" }, "gate state": { at: "/f/x/gate", asks: "/gate/read" }, "gate move": { at: "/f/x/gate", asks: "/gate/decide", act: "move" }, "gate evidence": { at: "/f/x/gate", asks: "/gate/act", act: "more-evidence" }, "gate opinion": { at: "/f/x/gate", asks: "/gate/act", act: "opinion" }, "gate delegate": { at: "/f/x/", asks: "/gate/act", act: "hand-over" },
  "unit steer": { at: "/f/x/", asks: "/gate/act", act: "steer" }, "unit decide-risky": { at: "/f/x/", asks: "/gate/decide", act: "command" }, "feature state": { at: "/f/x/", asks: "/now" }, "feature move": { at: "/f/x/", asks: "/gate/decide", act: "send-back" },
  "record show": { at: "/f/x/feature", asks: "/record/feature" }, "record status": { at: "/f/x/record", asks: "/record/entries" }, "record verify": { at: "/f/x/record", asks: "/record/whole" }, "notify set": { at: "/f/x/", asks: "/notify/set-prefs" },
  ...each({ part: 3 }, "roadmap brief", "roadmap rows", "roadmap row", "roadmap shape", "roadmap version", "roadmap ask", "roadmap alternative", "roadmap proposals", "roadmap proposal", "roadmap evidence", "roadmap correction", "director ask", "director ask-draft", "director accept", "director reject"),
  ...each({ part: 4 }, "workshop register", "workshop retire", "workshop list", "health", "health ack", "health snooze", "health bundle", "factory set-profile", "check config", "check model", "concept setup"),
  ...each({ part: 5 }, "team init", "team join", "team trust", "team subscribe", "team publish", "team members", "team rules", "team roadmap", "team adopt", "team claim", "team request", "team knowledge", "team hand-over", "roster show", "roster grant", "roster revoke"),
  ...each({ part: 6 }, "init", "doctor", "brief draft", "brief show", "brief approve", "constitution draft", "constitution approve", "charter draft", "charter approve", "design-system draft", "design-system approve", "decision propose", "decision list", "decision show", "decision decide", "decision approve-list", "skeleton init", "skeleton verify",
    "scan start", "scan status", "scan report", "scan profile", "scan correct", "explore open", "explore list", "explore status", "explore remove", "explore scan", "explore map", "explore ask", "explore trace", "explore entries", "explore hotspots", "explore tests", "explore questions", "explore correct", "explore keep", "explore forget", "explore model"),

  "team share": bench("team share"), "team shared": shownAtBench("/bench/shared"), "team research": bench("team tell"),
  "note": bench("note add"), "note add": bench("note add"), "note list": shownAtBench("/bench"), "note show": shownAtBench("/bench/note"), "note clear": bench("note clear"), "note promote": bench("note promote"), "note suggestions": bench("note suggestions --accept"), "note ask": bench("note ask"), "note link": bench("note link"), "note settings": bench("note settings"),
  "research": bench("research"), "research plan": bench("research plan"), "research confirm": bench("research confirm"), "research cancel": bench("research cancel"), "research status": shownAtBench("/bench"), "research show": shownAtBench("/bench/research"), "research follow-up": bench("research follow-up"),
  "candidate list": shownAtBench("/bench"), "candidate show": shownAtBench("/bench/candidate"), ...Object.fromEntries(["propose", "evidence", "edit", "merge", "close", "reopen", "to-roadmap", "to-team"].map((a) => [`candidate ${a}`, bench(`candidate ${a}`)])),
  "spike list": shownAtBench("/bench"), "spike show": shownAtBench("/bench/spike"), "spike commands": shownAtBench("/bench/spike"), "spike report": shownAtBench("/bench/spike"), "spike branches": shownAtBench("/bench"),
  ...Object.fromEntries(["start", "ask", "steer", "run", "allow", "refuse", "measure", "clear", "extend", "pause", "resume", "stop", "conclude", "abandon", "hand-on", "take", "forget"].map((a) => [`spike ${a}`, bench(`spike ${a}`)])),
  "feed capture": { at: "/feed", asks: "/feed/capture" }, "feed list": { at: "/feed", asks: "/feed" }, "feed item": { at: "/feed", asks: "/feed/item" }, ...Object.fromEntries(["sort", "route", "unroute", "share", "clear", "settings"].map((a) => [`feed ${a}`, feed(a)])),
  "concept list": seenInConcepts("/concepts"), "concept map": seenInConcepts("/concepts"), "concept show": seenInConcepts("/concepts/page"), "concept edit": concept("text"), "concept talk": concept("say"), "concept check": seenInConcepts("/concepts/check"), "concept diff": seenInConcepts("/concepts/versions"), "concept coverage": seenInConcepts("/concepts/prd"), "concept pinned": seenInConcepts("/concepts/trace"), "concept differences": seenInConcepts("/concepts/differences"),
  ...Object.fromEntries(["as-is", "correct", "start", "say", "accept", "drop", "write-up", "research", "take", "opinion", "share", "approve", "owner", "import", "defer", "adopt", "resolve", "compare", "team", "decline", "forget"].map((a) => [`concept ${a}`, concept(a)])),
  "wiki search": { at: "/f/x/knowledge", asks: "/knowledge/search" }, "wiki ingest": wiki("ingest"), "wiki query": wiki("ask"), "wiki questions": { at: "/f/x/knowledge", asks: "/knowledge/questions" }, "wiki file": wiki("file"), "wiki stop": wiki("stop"), "wiki forget": wiki("forget"), "wiki lint": wiki("lint"), "wiki findings": wiki("settle"), "wiki revert": wiki("revert"), "wiki propose": wiki("propose"), "wiki maturity": wiki("maturity"),
};
