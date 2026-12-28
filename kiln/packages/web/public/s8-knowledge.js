// S8 Knowledge (r56 T038 to T041, T059 to T061; contracts/knowledge.md). It builds elements and sets text: what a page, a person or a model says is never inserted as markup.
// Every change goes to /knowledge/act as a named act. The place in the screen is the part of the address after "#": a page is "#<base>/<page>", everything else begins with "/". What somebody searches or asks for is never in it.
"use strict";
(function () {
  /** Whose page the links in a text are read from: a name means the page beside it first. */
  var from = "factory";
  var kit = window.kilnScreen({ link: function (name, label) { var p = pageOf(name, from); return p ? linkTo(hrefOf(p), label || p.title) : [h("span", { cls: "none" }, label || name), h("span", { cls: "side-note" }, " (no page with this name yet)")]; } });
  var h = kit.h, card = kit.card, button = kit.button, linkTo = kit.linkTo, note = kit.note, pill = kit.pill, field = kit.field, when = kit.when, many = kit.many, inline = kit.inline, say = kit.say, renew = kit.renew, run = kit.run, standing = kit.standing, header = kit.header, sure = kit.sure, kept = kit.kept;
  /** What was asked for a place that was left in the meantime comes to nothing: it would be shown over the next one. */
  function get(path, q) { var mine = visit, here = function (go_on) { return mine === visit ? go_on() : new Promise(function () {}); }; return kit.get(path, q).then(function (r) { return here(function () { return r; }); }, function (e) { return here(function () { throw e; }); }); }
  /** `keep`: the same place once more, because something came of what runs; the focus stays where it was. */
  function place(children, keep) { if (keep) renew(kit.view, children); else kit.place(children); }
  /** r66 (design f7): one writer after another. Who waits longer than two seconds is told for whom. */
  var turnOf = function (t) { return t.who + " writes into this base now."; };
  function act(command, fields) {
    var over = false, t = setTimeout(function () { kit.get("/knowledge/work").then(function (r) { if (!over && r.turns && r.turns.length) say("Your turn comes next. " + turnOf(r.turns[0]) + " Yours follows by itself."); }, function () { /* the answer comes anyway */ }); }, 2300), end = function () { over = true; clearTimeout(t); };
    return kit.post("/knowledge/act", Object.assign({ command: command }, fields || {})).then(function (r) { end(); return r.done; }, function (e) { end(); throw e; });
  }
  function turnCard(turns) { return turns && turns.length ? card("Your turn comes next", turns.map(function (t) { return h("p", {}, turnOf(t) + " What you added follows by itself. You can leave this page."); }), { "data-key": "turn" }) : null; }
  function completedCard() { return (all.completed || []).map(function (c) { return card("The list of pages is complete again", [h("p", {}, many(c.added, "page") + " stood in " + (c.in === "workshop" ? "the workshop’s" : "the factory’s") + " base but not in its list. KILN added " + (c.added === 1 ? "it" : "them") + " " + when(c.at) + ". Two factories had written at the same moment."), c.pages.length ? h("details", { "data-key": "completed:" + c.in + c.at }, h("summary", {}, "Which ones"), h("ul", { cls: "plain-list" }, c.pages.map(function (n) { var p = pageOf(n, c.in); return h("li", {}, p ? linkTo(hrefOf(p), p.title) : n); }))) : null]); }); }

  // ── what is known of the whole ──
  var all = null, leave = null, visit = 0, sought = "", wanted = "";
  var short = function (name) { return name.split("/").at(-1).replace(/\.md$/i, "").toLowerCase(); };
  var pages = function () { return all.kinds.flatMap(function (k) { return k.pages; }); };
  function pageOf(name, scope) { var same = all ? pages().filter(function (p) { return short(p.name) === short(name); }) : []; return same.find(function (p) { return p.scope === scope; }) || same[0]; }
  var hrefOf = function (p) { return p.scope + "/" + p.name.split("/").map(encodeURIComponent).join("/"); };
  var pathOf = function (scope, path) { var name = path.replace(/^pages\//, "").replace(/\.md$/i, ""), p = pages().find(function (x) { return x.scope === scope && x.name === name; }); return p ? linkTo(hrefOf(p), p.title) : h("span", { cls: "path" }, path); };
  var WHOSE = { factory: "This factory", workshop: "The workshop", team: "The team" }, OF = { factory: "this factory", workshop: "the workshop", team: "the team" };
  var KINDS = { feature: "Features", codebase: "Codebase", reference: "Reference", answer: "Answers", learning: "Learnings", other: "Other pages", concept: "Concepts", research: "Research" };
  var FLAG = { restricted: ["neutral", "▣", "Restricted"], drifted: ["wait", "●", "Drifted"], due: ["wait", "◷", "Due for review"], contradicted: ["danger", "✗", "Contradicted"], orphaned: ["neutral", "○", "Orphaned"] };
  var cap = function (s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }, dot = function (s) { return cap(s) + (/[.!?]$/.test(s) ? "" : "."); };
  var person = function (who) { var n = String(who || "").replace(/^human@/, ""); return all && n === all.you ? "you" : n; };
  var kindOfFlag = function (f) { var k = FLAG[f.flag]; return f.state === "unknown" ? ["neutral", "?", k[2] + ": unknown"] : k; };
  function flags(list) { return list.length ? h("ul", { cls: "flags" }, list.map(function (f) { return h("li", {}, pill.apply(null, kindOfFlag(f)), h("small", {}, dot(f.reason))); })) : null; }
  var slug = function (s) { return s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, ""); };
  /** "gemma, which runs on this machine". */
  var runs = function (m) { return [h("strong", {}, m.model), ", which runs " + m.place]; };
  var bases = function () { return all.bases.filter(function (b) { return b.scope !== "team"; }); };

  // ── the frame of every page ──
  var home = function () { return linkTo("/", "Knowledge"); };
  var two = function () { return [linkTo("/write", "Write a page", { cls: "button button--secondary" }), linkTo("/add", "Add knowledge", { cls: "button button--primary" })]; };
  function tabs(here) { var t = function (to, name, n) { return h("li", {}, linkTo(to, name + (n ? " (" + n + ")" : ""), here === to ? { "aria-current": "page" } : {})); }; return h("nav", { "aria-label": "Knowledge" }, h("ul", { cls: "tabs" }, t("/", "Pages"), t("/questions", "Questions"), t("/added", "Added"), t("/upkeep", "Upkeep", (all.findings || 0) + (all.suggested || 0)))); }
  function seek(value) {
    var box = h("input", { type: "text", "aria-label": "Search or ask", placeholder: "Search for words, or ask a question", value: value || "", autocomplete: "off", "data-key": "seek" });
    return h("form", { cls: "seek", role: "search", on: { submit: function (e) { e.preventDefault(); if (box.value.trim()) { sought = box.value; go("/search"); } else box.focus(); } } }, box, h("button", { type: "submit", cls: "button button--secondary" }, "Search"), button("Ask", "secondary", function () { wanted = box.value; go("/questions"); }));
  }
  function go(to) { if (location.hash === "#" + to) show(); else location.hash = to; }
  /** Looks again while something runs, and only while this place is open. */
  function again(run_, ms) { var mine = visit, t = setTimeout(function () { if (mine === visit) run_(); }, ms); leave = function () { clearTimeout(t); }; }

  // ── a text ──
  function text(parts, title, scope, places, read) { from = scope || "factory"; return kit.text(parts, title, places, read); }
  // r67 (d9): the page of a deep research, with what it means for this factory in its place. Neither that part nor the concepts stand in the file.
  var paper = window.kilnResearch(kit);
  function researchPage(p) {
    var at = p.parts.findIndex(function (x) { return x.kind === "heading" && /^(?:Where sources disagree|What was not found|How it was researched)$/.test(x.text); }), read = function (parts, title) { return parts.length ? text(parts, title, p.scope, p.places, paper.line) : null; }, cut = at < 0 ? p.parts.length : at, m = p.meaning, whom = m && /what it means for (.+)$/i.exec(m.title), who_ = whom ? whom[1] : "this factory";
    return h("div", { cls: "paper" }, read(p.parts.slice(0, cut), p.title), m ? h("section", { cls: "for-factory", "aria-label": "What it means for " + who_ }, h("h2", {}, "What it means for " + who_), h("p", { cls: "meta" }, "KILN's conclusions. Only people who work in " + who_ + " see this part. It does not stand in the page of the workshop."), read(m.parts.filter(function (x, n) { return !(n < 2 && (x.kind === "heading" || /^KILN's conclusions from/.test(x.text || ""))); })), h("p", {}, linkTo("factory/" + m.name.split("/").map(encodeURIComponent).join("/"), "Open this part as a page"))) : null, read(p.parts.slice(cut)));
  }

  // ── the pages ──
  function row(p, around) { return h("div", { cls: "page-row" }, linkTo(hrefOf(p), p.title), around, h("p", { cls: "meta" }, WHOSE[p.scope] + " · " + (around ? KINDS[p.kind] : p.labels) + (p.at ? " · changed " + when(p.at) : "")), flags(p.flags)); }
  function who() {
    var k = all.keeper, r = all.reader;
    return card("Who answers", [k.why ? h("p", {}, "No model is set that could answer: " + k.why + ".") : h("p", {}, "Questions are answered by ", runs(k), "."), r.why || k.why || r.model === k.model ? null : h("p", {}, "New documents are read by ", runs(r), "."), (k.where || "local") !== "local" ? h("p", {}, "Restricted pages are never sent.") : null, note("Search uses no model and stays on this machine.")]);
  }
  var chosenBase = "", chosenKind_ = "";
  function seePages(flag) {
    if (all.total === 0) return place([header(["Knowledge"], "Knowledge", "This factory, the workshop and the team"), tabs("/"), h("section", { cls: "card", "aria-label": "Empty" }, h("h2", { cls: "doc-title" }, "Nothing is known yet"), h("p", {}, "Pages come from three places. KILN writes some itself when a gate is decided."), h("div", { cls: "halves" }, h("div", {}, h("p", {}, h("strong", {}, "From a document")), h("p", {}, "Give KILN notes, rules or a runbook. It writes linked pages from them."), linkTo("/add", "Add knowledge", { cls: "button button--primary" })), h("div", {}, h("p", {}, h("strong", {}, "From you")), h("p", {}, "Write down what is in no document. No model is asked."), linkTo("/write", "Write a page", { cls: "button button--secondary" }))))]);
    var list = h("div"), count = h("h2", { cls: "section-label" }), open = {}, look = FLAG[flag] || null;
    var pick = h("select", { cls: "pick", id: "base", on: { change: function () { chosenBase = pick.value; fill(); } } }, h("option", { value: "" }, "all knowledge"), all.bases.map(function (b) { return h("option", { value: b.scope }, b.words + " (" + b.pages + ")"); }));
    pick.value = chosenBase;
    var kindPick = h("select", { cls: "pick", id: "page-kind", on: { change: function () { chosenKind_ = kindPick.value; fill(); } } }, h("option", { value: "" }, "all kinds"), Object.keys(KINDS).filter(function (k) { return all.kinds.some(function (x) { return x.kind === k; }); }).map(function (k) { return h("option", { value: k }, KINDS[k].toLowerCase()); }));
    kindPick.value = chosenKind_; if (kindPick.selectedIndex < 0) kindPick.value = chosenKind_ = "";
    function fill() {
      var n = 0, order = Object.keys(KINDS), kinds = all.kinds.slice().sort(function (a, b) { return order.indexOf(a.kind) - order.indexOf(b.kind); }).map(function (k) { return { kind: k.kind, pages: k.pages.filter(function (p) { return (!pick.value || p.scope === pick.value) && (!look || p.flags.some(function (f) { return f.flag === flag; })); }) }; }).filter(function (k) { return k.pages.length && (!kindPick.value || k.kind === kindPick.value); });
      kinds.forEach(function (k) { n += k.pages.length; });
      count.textContent = many(n, "page") + (look ? ": " + look[2].toLowerCase() : "");
      renew(list, kinds.length ? kinds.map(function (k) { var some = open[k.kind] ? k.pages : k.pages.slice(0, 50); return [h("h3", { cls: "group" }, KINDS[k.kind]), k.kind === "concept" ? note("They are approved and changed on ", h("a", { href: "concepts" }, "their own screen"), ".") : null, some.map(function (p) { return row(p); }), some.length < k.pages.length ? button("Show " + (k.pages.length - some.length) + " more", "quiet", function () { open[k.kind] = true; fill(); }, { "data-key": "more-" + k.kind }) : null]; }) : [h("p", {}, "No page is here.")]);
    }
    fill();
    place([header(look ? [home(), look[2]] : ["Knowledge"], look ? look[2] : "Knowledge", cap(all.bases.map(function (b) { return b.words; }).join(", ").replace(/, ([^,]+)$/, " and $1")), two()), seek(), tabs("/"), h("div", { cls: "wide" },
      h("section", { cls: "card", "aria-label": "Pages" }, h("div", { cls: "row row--between" }, count, h("div", { cls: "row" }, h("label", { for: "page-kind" }, "Show"), kindPick, h("label", { for: "base" }, "From"), pick)), look ? h("p", {}, linkTo("/", "See all pages")) : null, list),
      h("div", { cls: "stack" }, look ? null : completedCard(), all.flags.length ? card("What needs a look", h("ul", { cls: "checks" }, all.flags.map(function (f) { var k = FLAG[f.flag]; return h("li", {}, h("span", { "aria-hidden": "true" }, k[1]), h("span", {}, linkTo("/flagged/" + f.flag, (f.yes ? f.yes + " " + k[2].toLowerCase() : k[2]) + (f.unknown ? (f.yes ? ", " : ": ") + f.unknown + " unknown" : "")))); }))) : null, who(), card("In your editor", h("p", {}, linkTo("/zed/" + (chosenBase || "factory"), "Read these pages in Zed")))))]);
  }
  function seeSearch() {
    if (!sought.trim()) return place([header([home(), "Search"], "Search", "Titles and text of every page. No model is asked."), seek(), tabs("/")]);
    return get("/knowledge/search", { q: sought }).then(function (r) {
      var marked = function (a) { return h("p", {}, a.text.slice(0, a.from), h("mark", {}, a.text.slice(a.from, a.to)), a.text.slice(a.to)); };
      place([header([home(), "Search"], "Results for “" + sought.trim() + "”", null, two()), seek(sought), tabs("/"), r.total === 0
        ? h("section", { cls: "card", "aria-label": "Nothing found" }, h("p", {}, h("strong", {}, "No page has “" + sought.trim() + "”.")), h("p", {}, "Search looks for the words as they are written. You can ", linkTo("/questions", "ask KILN", { on: { click: function () { wanted = sought; } } }), ", or ", linkTo("/add", "add what you know"), "."))
        : card(many(r.total, "page") + " with “" + sought.trim() + "”", [r.hits.map(function (p) { return row(p, p.around.length ? p.around.map(marked) : h("p", {}, "In its title.")); }), r.total > r.hits.length ? note("The first " + r.hits.length + " are shown. More words find fewer pages.") : null])]);
      say(many(r.total, "page") + " found");
    });
  }

  // ── one page ──
  function flagStanding(f) { var k = kindOfFlag(f), look = f.state === "unknown" || f.flag === "restricted" || f.flag === "orphaned" ? "quiet" : f.flag === "contradicted" ? "danger" : ""; return standing(look, k[2] + ".", dot(f.reason)); }
  function seePage(scope, name) {
    return get("/knowledge/page", { in: scope, name: name }).then(function (p) {
      var me = hrefOf(p), l = p.labels || {}, others = p.linkedFrom.filter(function (x) { return !p.related.some(function (r) { return r.to && r.to.scope === x.scope && r.to.name === x.name; }); }), facts = [["From", WHOSE[p.scope]], ["Known as", p.said], p.changed ? ["Changed", when(p.changed.at) + ", by " + person(p.changed.by)] : null, l.checkedAgainst ? ["Checked against", h("span", { cls: "path" }, l.checkedAgainst)] : null, p.sources.length ? ["Sources", p.sources.map(function (s) { return h("div", { cls: "path" }, s); })] : null, p.cites.length ? ["Cites", p.cites.map(function (s) { return h("div", { cls: "path" }, p.places && p.places[s] ? kit.spot(p.places[s]) : s); })] : null, ["File", h("span", { cls: "path" }, p.file)]].filter(Boolean);
      var back = l.maturity === "validated" && p.edit.may ? button("Mark as exploratory again", "quiet", function (e) { run(e.currentTarget, function () { return act("maturity", { in: p.scope, name: p.name, to: "exploratory" }); }, function () { say("The page is exploratory again."); return again_(); }); }) : null;
      var again_ = function () { return refreshed().then(function () { return seePage(scope, name); }); };
      place([header([home(), KINDS[p.kind]], p.title, "Material for people and models. It decides nothing."), seek(), tabs("/"), h("div", { cls: "wide" },
        h("section", { cls: "card doc", "aria-label": "Page" }, p.concept ? h("div", { cls: "standing standing--info" }, h("p", {}, h("strong", {}, "This is a concept."), " It is approved and changed on the Concepts screen."), h("p", {}, h("a", { href: "concepts#/c/" + encodeURIComponent(short(p.name)) }, "Open it there"))) : null,
          p.problem ? h("div", { cls: "standing standing--danger" }, h("p", {}, h("strong", {}, "The properties at the top of this file are broken."), " " + dot(p.problem) + " The text is shown as it is."), h("p", { cls: "path" }, p.path)) : null, p.flags.map(flagStanding), p.kind === "research" ? researchPage(p) : text(p.parts, p.title, p.scope, p.places), relatedPart(p, again_)),
        h("div", { cls: "stack" }, card("About this page", [h("dl", { cls: "facts" }, facts.map(function (f) { return [h("dt", {}, f[0]), h("dd", {}, f[1])]; })), h("p", {}, noteThis("page/" + me, p.title)), p.edit.may ? h("div", { cls: "row" }, linkTo("/edit/" + me, "Edit", { cls: "button button--secondary" }), l.maturity === "validated" ? back : linkTo("/validate/" + me, "Mark as validated", { cls: "button button--quiet" })) : p.concept ? null : note(dot(p.edit.why))]),
          p.concepts && p.concepts.length ? card("Concepts that lead here", [p.concepts.map(function (c) { return h("div", { cls: "page-row" }, h("a", { href: "concepts#/c/" + encodeURIComponent(c.name) }, c.title), h("p", { cls: "meta" }, "Version " + c.version)); }), note("You see this because you work in this factory. It does not stand in the page.")]) : null,
          relatedCards(p, again_),
          p.findings.length ? card("Findings", [p.findings.map(function (f) { return h("div", { cls: "page-row" }, h("p", {}, dot(f.text)), h("p", { cls: "meta" }, f.since ? "Since " + when(f.since) : null), all.bases[0].may ? h("div", { cls: "row" }, settleButton(f.id, again_)) : null); }), note("Settling closes the finding. It does not change the page.")]) : null,
          others.length ? card("Linked from", h("ul", { cls: "checks" }, others.map(function (x) { return h("li", {}, h("span", { "aria-hidden": "true" }, "→"), h("span", {}, linkTo(hrefOf(x), x.title), x.scope !== p.scope ? h("span", { cls: "side-note" }, " " + OF[x.scope]) : null)); }))) : null))]);
    });
  }
  /** r35 T042: a copy of it for one's own notes. */
  var noteThis = function (what, about) { return h("a", { href: "bench#/keep/" + what, "aria-label": "Note this: " + about }, "Note this"); };
  function settleButton(id, then) { return button("Mark as settled", "quiet", function (e) { run(e.currentTarget, function () { return act("settle", { finding: id }); }, function () { say("The finding is settled. The page is as it was."); return then(); }, function (x) { if (x.status !== 409) return false; say(cap(x.message)); then(); return true; }); }, { "data-key": "settle-" + id }); }

  function seeValidate(scope, name) {
    return get("/knowledge/page", { in: scope, name: name }).then(function (p) {
      var ways = [["code", "The code", "A file, as it is at the present commit", "Which file?"], ["measurement", "A measurement", "A run, a query, a number you saw", "What was measured?"], ["source", "A source", "A document or a person who knows", "Which one?"]].filter(function (w) { return w[0] !== "code" || p.head; }), way = ways[0];
      var label = h("span", {}, way[3]), against = h("input", { type: "text", autocomplete: "off" }), wrong = h("div"), me = hrefOf(p), drifted = p.flags.find(function (f) { return f.flag === "drifted"; });
      place([header([home(), linkTo(me, p.title)], "Mark as validated"), h("div", { cls: "wide" }, h("form", { cls: "card", "aria-label": "Checked", on: { submit: function (e) {
        e.preventDefault(); var v = against.value.trim();
        if (!v) { wrong.replaceChildren(h("div", { cls: "standing standing--danger", role: "alert" }, h("p", {}, h("strong", {}, "Say what you checked it against."), " Without it the page stays exploratory."))); against.focus(); return; }
        run(e.submitter, function () { return act("maturity", { in: p.scope, name: p.name, to: "validated", against: way[0] + ":" + v + (way[0] === "code" && !/@[0-9a-f]{7,40}$/.test(v) ? "@" + p.head : "") }); }, function () { say("Marked as validated."); go(me); });
      } } }, h("p", {}, "Somebody who reads “" + p.title + "” will take ", h("em", {}, "validated"), " as: a person has compared it with something real."),
      h("fieldset", { cls: "field" }, h("legend", {}, "What did you check it against?"), ways.map(function (w, n) { return h("label", { cls: "choice" }, h("input", { type: "radio", name: "way", checked: n === 0, on: { change: function () { way = w; label.textContent = w[3]; } } }), w[1], h("span", {}, w[2])); })),
      h("label", { cls: "field" }, label, against), wrong, h("div", { cls: "row" }, h("button", { type: "submit", cls: "button button--primary" }, "Mark as validated"), linkTo(me, "Cancel", { cls: "button button--quiet" }))),
      h("div", { cls: "stack" }, drifted && drifted.state === "yes" ? standing("", "This page has drifted.", "Correct the text first if the code says something else now.") : null, card("Decided", h("p", {}, "A page becomes ", h("em", {}, "decided"), " only through a gate or a recorded decision, never here."))))]);
    });
  }

  // ── questions ──
  var STATE = { answered: "Answered", "not-found": "Not in the knowledge base", unchecked: "Unchecked", stopped: "No answer", cancelled: "Stopped", running: "Being answered", waiting: "Waiting", planned: "Waiting" };
  function seeQuestions() {
    return get("/knowledge/questions").then(function (r) {
      var k = all.keeper, q = h("textarea", { rows: "3", maxlength: "2000", "data-key": "question", value: wanted }), boxes = all.bases.map(function (b) { return h("input", { type: "checkbox", checked: true, value: b.scope }); }), closed = (all.flags.find(function (f) { return f.flag === "restricted"; }) || { yes: 0 }).yes; wanted = "";
      /** Only the list is built again while something is being answered: what is being typed beside it stays. */
      var list = h("div"), open_ = function (qs) { return qs.filter(function (x) { return x.state === "running" || x.state === "waiting" || x.state === "planned"; }).length; }, was = "", ran = 0;
      var show = function (qs) {
        var now = JSON.stringify(qs), n = open_(qs);
        if (now !== was) renew(list, [qs.length ? qs.map(function (x) { return h("div", { cls: "page-row" }, linkTo("/question/" + x.id, x.question.length > 140 ? x.question.slice(0, 140) + "…" : x.question, { "data-key": x.id }), h("p", { cls: "meta" }, x.filed ? ["Filed as ", linkTo(hrefOf({ scope: x.filed.scope, name: x.filed.page }), x.filed.page, { "data-key": "filed-" + x.id })] : STATE[x.state] + " · private")); }) : h("p", {}, "You have asked nothing yet.")]);
        if (n < ran) say("A question has ended."); was = now; ran = n; if (n) again(look, 1500);
      }, look = function () { get("/knowledge/questions").then(function (n) { show(n.questions); }, function () { again(look, 1500); }); };
      place([header([home()], "Ask", null, two()), tabs("/questions"), h("div", { cls: "wide" }, h("form", { cls: "card", "aria-label": "A question", on: { submit: function (e) {
        e.preventDefault(); var where = boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
        if (!q.value.trim()) { say("Say what you want to know."); q.focus(); return; }
        if (!where.length) { say("Choose what KILN may read."); boxes[0].focus(); return; }
        run(e.submitter, function () { return act("ask", { text: q.value, in: where }); }, function (a) { q.value = ""; go("/question/" + a.id); });
      } } }, field("Your question", q), h("fieldset", { cls: "field" }, h("legend", {}, "KILN reads"), all.bases.map(function (b, n) { return h("label", { cls: "tick" }, boxes[n], b.words); })),
      k.why ? standing("danger", "No model is set that could answer.", dot(k.why)) : h("div", { cls: "standing standing--info" }, h("p", {}, h("strong", {}, k.model + " answers, " + k.place + "."), k.where === "local" ? " Nothing leaves this machine." : " Your question and the pages it reads leave this machine." + (closed ? " " + many(closed, "restricted page") + (closed === 1 ? " does" : " do") + " not." : ""))),
      h("div", { cls: "row row--between" }, h("span", { cls: "side-note" }, "Only you see it until you file the answer."), h("button", { type: "submit", cls: "button button--primary", disabled: Boolean(k.why) }, "Ask"))),
      card("Your questions", [list, note("Only you see these. Deleting one removes the question and its answer. A filed page stays.")]))]);
      show(r.questions);
    });
  }
  function seeQuestion(id, keep) {
    return get("/knowledge/question", { id: id }).then(function (v) {
      var live = v.state === "running" || v.state === "waiting" || v.state === "planned", other = function (text_) { return button(text_, "secondary", function () { wanted = v.question; go("/questions"); }); }, remove = function () { return sure("Delete", "Delete it for good", function (b) { run(b, function () { return act("forget", { id: id }); }, function () { say("The question and its answer are deleted."); go("/questions"); }); }); };
      var names = function (list) { return list.map(function (r, n) { var p = pages().find(function (x) { return x.scope === r.scope && x.name === r.page; }); return [n ? (n === list.length - 1 ? " and " : ", ") : null, p ? linkTo(hrefOf(p), p.title) : r.page]; }); };
      var stop = button("Stop", "secondary", function (e) { run(e.currentTarget, function () { return act("stop", { id: id }); }, function () { say("It is stopped. Nothing more is sent."); return seeQuestion(id); }); }, { "data-key": "stop" });
      var gone = { "no such page": "the page does not exist", "not read": "the page was not read" };
      var body = live ? [v.state === "running" ? h("p", {}, h("strong", {}, "KILN is reading and answering.")) : h("p", {}, h("strong", {}, "Waiting."), " " + (v.waitingFor ? dot(v.waitingFor) + " " : "") + "Work on features goes first."), h("div", { cls: "row row--between" }, h("span", { cls: "side-note" }, "You can leave this screen. The answer will be here."), stop)]
        : v.state === "cancelled" ? [h("p", {}, h("strong", {}, "Stopped."), " Nothing more was sent."), h("div", { cls: "row" }, other("Ask again"), remove())]
        : v.state === "stopped" ? [h("p", {}, h("strong", {}, "There is no answer."), " " + dot(v.why || "the model did not finish") + " Your question is kept."), h("div", { cls: "row" }, other("Ask again"), remove())]
        : v.state === "not-found" ? [h("p", { cls: "answer" }, "The knowledge base does not answer this."), v.read.length ? h("p", {}, "KILN read ", names(v.read), ".") : h("p", {}, "No page was found for it."), v.missing ? h("p", {}, "Not found: " + v.missing) : null, h("div", { cls: "row" }, linkTo("/add", "Add what you know", { cls: "button button--secondary" }), other("Ask in other words"), remove())]
        : v.state === "unchecked" ? [v.words ? h("div", { cls: "standing" }, h("p", {}, h("strong", {}, "Unchecked."), " The model’s reply was not in the form KILN can check. These are its words.")) : null, h("p", { cls: "answer" }, v.text || "(it answered nothing)"), v.words ? null : standing("danger", "This rests on nothing in the knowledge base.", "The model named no page that exists and was read. It cannot be filed."), outs(), h("div", { cls: "row" }, other("Ask again"), remove())]
        : [h("p", { cls: "answer" }, v.text), v.cited.map(function (c, n) { return h("div", { cls: "cite" }, h("span", {}, String(n + 1)), h("div", {}, c.exists ? linkTo(hrefOf({ scope: c.scope, name: c.page }), c.title) : c.title + ", which is gone now", h("p", { cls: "side-note" }, WHOSE[c.scope]), flags(c.flags))); }), outs(), v.missing ? h("p", {}, "Not found: " + v.missing) : null, held(),
          h("div", { cls: "row" }, v.filed ? h("p", {}, "Filed as ", linkTo(hrefOf({ scope: v.filed.scope, name: v.filed.page }), v.filed.page), " in the knowledge of " + OF[v.filed.scope] + ".") : linkTo("/question/" + id + "/file", "File this answer", { cls: "button button--primary" }), other("Ask again"), remove()), note("KILN checked that the pages exist and were read. Whether the answer is right is for you to judge.")];
      function outs() { return v.removed.map(function (x) { return h("div", { cls: "cite cite--out" }, h("span", { "aria-hidden": "true" }, "–"), h("div", {}, h("p", {}, h("s", {}, x.name)), h("p", { cls: "side-note" }, "KILN removed this citation: " + gone[x.why] + "."))); }); }
      function held() { return v.heldBack ? h("div", { cls: "standing standing--quiet" }, h("p", {}, many(v.heldBack, "restricted page") + (v.heldBack === 1 ? " was" : " were") + " not sent to " + v.model + ". The answer may be incomplete.")) : null; }
      if (v.state === "not-found" || v.state === "unchecked") body.splice(-1, 0, held());
      var unused = (v.read || []).filter(function (r) { return !(v.cited || []).some(function (c) { return c.scope === r.scope && c.page === r.page; }); });
      if (!(keep && live && document.querySelector("[data-key=stop]"))) place([header([linkTo("/questions", "Questions")], v.question, v.filed ? null : "Only you see this"), tabs("/questions"), h("div", { cls: "wide" }, h("section", { cls: "card", "aria-label": "Answer" }, body), h("div", { cls: "stack" },
        card("How it was made", h("dl", { cls: "facts" }, [["Model", v.model + (v.where === "local" ? ", on this machine" : ", on another machine")], ["May read", v.scopes.map(function (s) { return OF[s]; }).join(", ")], v.read ? ["Read", many(v.read.length, "page")] : null, v.ms ? ["Took", many(Math.max(1, Math.round(v.ms / 1000)), "second")] : null, v.where !== "local" && v.usd ? ["Cost", "$" + (v.usd < 0.001 ? "0.001 or less" : v.usd.toFixed(3))] : null].filter(Boolean).map(function (f) { return [h("dt", {}, f[0]), h("dd", {}, f[1])]; }))),
        unused.length && v.state === "answered" ? card("Read, but not used", h("ul", { cls: "checks" }, unused.map(function (r) { return h("li", {}, h("span", { "aria-hidden": "true" }, "·"), h("span", {}, names([r]))); }))) : null))], keep);
      if (live) { shownState = v.state; again(function () { get("/knowledge/question", { id: id }).then(function (n) { if (n.state !== shownState && !/running|waiting|planned/.test(n.state)) { say("The answer is here."); seeQuestion(id); } else if (n.state !== shownState) seeQuestion(id, false); else seeQuestion(id, true); }, function () { again(show, 5000); }); }, 1200); }
    });
  }
  var shownState = "";
  /** Where a page goes: the factory's or the workshop's knowledge, as far as this person may write there. */
  function where(legend, change) {
    var first = bases().find(function (b) { return b.may; }), at = first ? first.scope : null;
    return { get: function () { return at; }, set: function (s) { at = s; }, none: !first, el: h("fieldset", { cls: "field" }, h("legend", {}, legend), bases().map(function (b) { return h("label", { cls: "choice" + (b.may ? "" : " choice--off") }, h("input", { type: "radio", name: "base", value: b.scope, checked: b.scope === at, disabled: !b.may, on: { change: function () { at = b.scope; if (change) change(); } } }), b.scope === "factory" ? "This factory" : "The workshop", b.may ? b.scope === "workshop" ? h("span", {}, "Every factory of the workshop can read it.") : null : h("span", {}, dot(b.why))); })) };
  }
  function seeFile(id) {
    return get("/knowledge/question", { id: id }).then(function (v) {
      if (v.state !== "answered" || v.filed) return seeQuestion(id);
      var name = h("input", { type: "text", value: slug(v.question), autocomplete: "off", on: { change: function () { look(); } } }), base = where("Keep it in", function () { look(); }), out = h("div"), wrong = h("div"), seen = null, turn = 0;
      var trouble = function (e) { wrong.replaceChildren(h("div", { cls: "standing standing--danger", role: "alert" }, h("p", {}, h("strong", {}, dot(e.message)), " Nothing was written."))); };
      /** The page as it would be, for the name and the place that are there now. */
      function look() {
        var mine = ++turn, n = name.value.trim(), at = base.get();
        if (!at) { out.replaceChildren(h("p", {}, "You may write in none of the knowledge bases here.")); return Promise.resolve(null); }
        return act("draft", { id: id, in: at, name: n }).then(function (d) { if (mine !== turn) return null; wrong.replaceChildren(); seen = { name: n, in: at, digest: d.digest }; out.replaceChildren(text(d.parts, null, at), h("dl", { cls: "facts" }, h("dt", {}, "Written by"), h("dd", {}, v.model), h("dt", {}, "Filed by"), h("dd", {}, "you"), h("dt", {}, "Standing"), h("dd", {}, "Exploratory")), d.restricted ? standing("quiet", "Restricted.", "A page that was read for the answer is, so this one stays on this machine too.") : ""); return d; }, function (e) { if (mine === turn) { seen = null; trouble(e); } return null; });
      }
      function file(b) {
        var was = seen, n = name.value.trim(), at = base.get();
        if (!was || was.name !== n || was.in !== at) { run(b, look, function (d) { if (d && was && d.digest === was.digest) return write(b); if (d) say("This is the page as it would be. Press File to write it."); }); return; }
        write(b);
      }
      function write(b) { return run(b, function () { return act("file", { id: id, in: seen.in, name: seen.name, digest: seen.digest }); }, function (r) { say("Filed. Everybody can read it now."); return refreshed().then(function () { go(hrefOf({ scope: r.in, name: r.name })); }); }, function (e) { trouble(e); if (e.status === 409) look(); return true; }); }
      place([header([linkTo("/questions", "Questions"), linkTo("/question/" + id, v.question.length > 60 ? v.question.slice(0, 60) + "…" : v.question)], "File this answer"), h("div", { cls: "wide" }, card("The page as it will be", out), h("form", { cls: "card", "aria-label": "Where", on: { submit: function (e) { e.preventDefault(); file(e.submitter); } } }, field("Name", name, "Others find it by this name and by its words."), base.el, wrong, h("div", { cls: "row" }, h("button", { type: "submit", cls: "button button--primary", disabled: base.none }, "File"), linkTo("/question/" + id, "Back", { cls: "button button--quiet" }))))]);
      return look();
    });
  }

  // ── adding a document ──
  var MOST = 1024 * 1024, sizeOf = function (s) { return new Blob([s]).size; };
  function seeAdd(o) {
    o = o || {}; var KEY = "add", had = o.text !== undefined ? o : kept.read(KEY) || {}, r = all.reader;
    var area = h("textarea", { cls: "long", rows: "10", value: had.text || "", readonly: Boolean(o.item), "data-key": "text" }), name = h("input", { type: "text", value: had.name || "", autocomplete: "off" }), focus = h("input", { type: "text", value: had.focus || "", autocomplete: "off" }), closed = h("input", { type: "checkbox", checked: Boolean(had.restricted) }), base = where("Who is it for?"), wrong = h("div"), pick = h("input", { type: "file", accept: ".md,.markdown,.txt,text/plain,text/markdown", on: { change: function () { if (pick.files[0]) take(pick.files[0]); pick.value = ""; } } });
    var keep = function () { if (!o.item) kept.write(KEY, area.value || name.value ? { text: area.value.length < 2e6 ? area.value : "", name: name.value, focus: focus.value, restricted: closed.checked } : null); };
    var tell = function (look, title, more, actions) { wrong.replaceChildren(h("div", { cls: "standing" + (look ? " standing--" + look : ""), role: "alert" }, h("p", {}, h("strong", {}, title)), more ? h("p", {}, more) : null), actions ? h("div", { cls: "row" }, actions) : ""); wrong.scrollIntoView({ block: "nearest" }); };
    function take(f) {
      if (f.size > MOST) return tell("", f.name + " is " + (f.size / MOST).toFixed(1) + " MB.", "The limit is 1 MB. Pages come out better from a description than from a dump.");
      return f.arrayBuffer().then(function (b) {
        var t; try { t = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch (e) { t = null; }
        if (t === null || t.indexOf("\u0000") >= 0 || /^%PDF-/.test(t)) return tell("", "KILN cannot read " + f.name + ".", "Markdown and plain text work. Copy the text out and paste it.");
        area.value = t; if (!name.value.trim()) name.value = slug(f.name.replace(/\.[^.]+$/, "")); wrong.replaceChildren(); keep(); say(f.name + " is in the text field."); area.focus();
      });
    }
    var what = function () { var a = { in: base.get(), name: name.value.trim() }; if (o.item) a.item = o.item; else { a.text = area.value; if (focus.value.trim()) a.focus = focus.value.trim(); } if (closed.checked) a.restricted = true; return a; };
    var ask = function (more) { var a = Object.assign(what(), more || {}); return o.item ? act("from-feed", a) : act("ingest", a); };
    var started = function (w) { if (!o.item) kept.write(KEY, null); say("It is being read. You can leave this screen."); go("/added"); };
    var asPage = function (e) { run(e.currentTarget, function () { var a = what(); return act("keep", { in: a.in, name: a.name, text: area.value, restricted: true }); }, function (s) { if (!o.item) kept.write(KEY, null); say("Kept as a page, word for word."); return refreshed().then(function () { go(hrefOf({ scope: base.get(), name: s.name })); }); }, refused); };
    function refused(e) {
      if (e.status === 422) tell("danger", "Line " + e.body.line + " looks like a password or a key. Nothing was stored or sent.", "Take it out and add the text again. If it was a real one, change it where it is used.");
      else tell("danger", dot(e.message));
      return true;
    }
    function send(b) {
      if (!area.value.trim()) { say("There is no text yet."); area.focus(); return; }
      if (!name.value.trim()) { var line = /^#\s+(.+)$/m.exec(area.value); name.value = slug(line ? line[1] : area.value.trim().split("\n")[0].slice(0, 60)); if (!name.value) { say("Give it a name."); name.focus(); return; } }
      if (sizeOf(area.value) > MOST) { tell("", "The text is larger than 1 MB.", "Add it in parts."); return; }
      run(b, ask, function (d) {
        var p = d.plan;
        if (p.stays) return tell("quiet", "KILN will not send this.", "It is marked restricted, and " + p.model + " runs " + p.place + ". You can keep the text as a page, word for word. No model reads it.", [button("Keep it as a page", "primary", asPage)]);
        if (p.model !== r.model || p.place !== r.place) { r = p; return tell("", "The model is another one now.", p.model + " reads it, " + p.place + ".", [button("Add", "primary", function (e) { run(e.currentTarget, function () { return ask({ confirmed: p.digest }); }, started, refused); })]); }
        return ask({ confirmed: p.digest }).then(started);
      }, refused);
    }
    place([header(o.item ? [h("a", { href: "/feed" }, "Feed")] : [home()], o.item ? "Send this note to the knowledge base?" : "Add knowledge"), h("form", { cls: "wide", on: { submit: function (e) { e.preventDefault(); send(e.submitter); }, input: keep, change: keep, dragover: function (e) { if (!o.item) e.preventDefault(); }, drop: function (e) { if (o.item) return; var f = e.dataTransfer && e.dataTransfer.files[0]; if (f) { e.preventDefault(); take(f); } } } },
      h("section", { cls: "card", "aria-label": "Document" }, field(o.item ? "The whole note goes, not a summary" : "What do you want KILN to know?", area, o.item ? null : "Paste text, or choose a Markdown or text file of up to 1 MB. You can also drop it here."), o.item ? null : field("Choose a file", pick), h("div", { cls: "halves" }, field("Name", name, "Letters, digits and hyphens."), o.item ? null : field("What matters most? (optional)", focus)), base.el, h("label", { cls: "choice" }, closed, "Restricted", h("span", {}, "Contracts, customers, security. It stays on this machine and is never sent to a model elsewhere."))),
      h("div", { cls: "stack" }, card("What happens", [h("ol", { cls: "steps" }, [["Your text is kept unchanged, as the source."], [r.why ? "A model reads it with the pages it touches, and writes or updates pages." : r.model + " reads it with the pages it touches, and writes or updates pages."], ["You see every page it changed, and can take it all back."]].map(function (s, n) { return h("li", {}, h("span", { "aria-hidden": "true" }, String(n + 1)), h("span", {}, s)); })), r.why ? standing("danger", "No model is set that could read it.", dot(r.why)) : r.where === "local" ? standing("info", "The text stays on this machine.", r.model + " runs here.") : standing("info", "The text goes to " + r.model + ", " + r.place + "."), wrong, h("div", { cls: "row" }, h("button", { type: "submit", cls: "button button--primary", disabled: base.none || Boolean(r.why) }, o.item ? "Send" : "Add"), o.item ? h("a", { cls: "button button--quiet", href: "/feed" }, "Cancel") : linkTo("/", "Cancel", { cls: "button button--quiet" }))]),
        o.item ? null : card("Know exactly what the page should say?", [h("p", {}, "Then write it yourself. No model is asked."), linkTo("/write", "Write a page", { cls: "button button--secondary" })])))]);
  }
  function seeFeed(item) { var b = bases().find(function (x) { return x.may; }); if (!b) return place([header([h("a", { href: "/feed" }, "Feed")], "You may not add knowledge here", dot(bases()[0].why))]); return act("from-feed", { item: item, in: b.scope }).then(function (d) { seeAdd({ item: item, text: d.text, name: d.plan.name }); }); }

  // ── what was added ──
  var WORK = { running: ["info", "●", "Working"], waiting: ["neutral", "◷", "Waiting"], done: ["ok", "✓", "Done"], failed: ["danger", "✗", "Failed"] };
  function workCard(w) {
    var id = encodeURIComponent(w.id), own = w.pages.filter(function (p) { return p.indexOf("pages/") === 0; }), rest = w.pages.length - own.length, mine = all.bases.find(function (b) { return b.scope === w.scope; }) || {};
    var retry = button("Try again", "secondary", function (e) { run(e.currentTarget, function () { return get("/knowledge/document", { id: w.id }).then(function (d) { var a = { in: d.scope, name: d.name, text: d.text }; return act("ingest", a).then(function (r) { if (r.plan.stays) { var x = new Error("it is restricted, and " + r.plan.model + " runs " + r.plan.place); x.status = 409; throw x; } return act("ingest", Object.assign(a, { confirmed: r.plan.digest })); }); }); }, function () { say("It is being read again."); return seeAdded(); }); });
    return h("section", { cls: "card", "aria-label": w.name }, h("div", { cls: "row row--between" }, h("h2", { cls: "doc-title" }, w.name), pill.apply(null, w.reverted ? ["neutral", "↶", "Taken back"] : WORK[w.state])),
      note((w.what === "learning" ? "Proposed by " : "Added by ") + person(w.by) + ", " + when(w.at) + " · for " + OF[w.scope] + (w.model ? " · read by " + w.model : "") + (w.related && w.related.model ? " · linked by " + w.related.model : "") + (w.usd ? " · " + usd(w.usd) : "")),
      w.state === "running" ? h("p", {}, "It is being read with the pages it touches. You can leave this screen.") : w.state === "waiting" ? h("p", {}, "Work on features goes first. You can leave this screen.") : w.state === "failed" ? [h("p", {}, h("strong", {}, dot(w.reason || "it did not finish")), w.what === "ingest" ? " Your text is kept." : ""), w.what === "ingest" && mine.may ? h("div", { cls: "row" }, retry, linkTo("/write/from/" + id, "Write a page from it", { cls: "button button--quiet" })) : null]
      : [w.reverted ? h("p", {}, "Its pages are as they were before.") : own.map(function (p) { return h("div", { cls: "page-row" }, pathOf(w.scope, p)); }), rest && !w.reverted ? note("KILN also brought its " + (rest === 1 ? "index" : "index and log") + " up to date.") : null, own.length === 0 && !w.reverted && w.what === "ingest" ? h("p", {}, "It wrote no page.") : null, belongs(w, function () { return refreshed().then(function () { return seeAdded.one ? seeOne(seeAdded.one) : seeAdded(); }); }), w.what === "ingest" && mine.may && !w.reverted ? h("div", { cls: "row" }, linkTo("/added/source/" + id, "See your source", { cls: "button button--secondary" }), linkTo("/added/back/" + id, "Take it back", { cls: "button button--quiet" })) : null]);
  }
  function seeAdded(keep) {
    return get("/knowledge/work").then(function (r) {
      var list = r.work.filter(function (w) { return w.what !== "lint"; }), works = function (w) { return w.state === "running" || w.state === "waiting" || Boolean(w.related && w.related.state === "looking"); }, live = list.some(works), now = JSON.stringify([list, r.turns]), first = list.slice(0, 8), rest = list.slice(8);
      if (!keep || now !== seeAdded.was) {
        seeAdded.one = null;
        if (keep) { var ended = list.find(function (w) { return (w.state === "done" || w.state === "failed") && seeAdded.live.indexOf(w.id) >= 0; }); if (ended) say(ended.name + (ended.state === "done" ? " is done." : " failed.")); }
        var fill = function () { return h("div", { cls: "stack" }, live ? turnCard(r.turns) : null, decided ? h("section", { cls: "card", "aria-label": "Just decided" }, decidedNote(function () { return refreshed().then(function () { return seeAdded(); }); })) : null, first.length ? first.map(workCard) : h("section", { cls: "card", "aria-label": "Nothing yet" }, h("p", {}, "Nothing was added yet. A document that you add is here, with the pages that KILN made from it."))); };
        (keep && !live ? refreshed() : Promise.resolve()).then(function () { place([header([home()], "Added", null, two()), tabs("/added"), rest.length ? h("div", { cls: "wide" }, fill(), card("Earlier", rest.map(function (w) { return h("div", { cls: "page-row" }, linkTo("/added/one/" + encodeURIComponent(w.id), w.name), h("p", { cls: "meta" }, person(w.by) + " · " + when(w.at) + " · " + (w.reverted ? "taken back" + (w.related && w.related.count ? ", with its " + many(w.related.count, "link") : "") : w.state === "failed" ? "failed" : many(w.pages.length, "page") + (w.related && w.related.count ? ", " + w.related.count + " related" : "")))); }))) : fill()], keep); });
      }
      seeAdded.was = now; seeAdded.live = list.filter(works).map(function (w) { return w.id; });
      // what belongs with a new page is looked for right after it was written
      if (live || (!keep && list.some(function (w) { return w.what === "ingest" && w.state === "done" && !w.related && Date.now() - w.at < 600000; }))) seeAdded.more = 8; if (live || seeAdded.more-- > 0) again(function () { seeAdded(true); }, 1500);
    });
  }
  seeAdded.live = []; seeAdded.more = 0;
  function seeOne(id) { return get("/knowledge/work").then(function (r) { seeAdded.one = id; var w = r.work.find(function (x) { return x.id === id; }); if (!w) return place([header([linkTo("/added", "Added")], "It is not there")]); place([header([linkTo("/added", "Added")], w.name), decided ? decidedNote(function () { return refreshed().then(function () { return seeOne(id); }); }) : null, workCard(w)]); }); }
  function seeSource(id) { return get("/knowledge/document", { id: id }).then(function (d) { place([header([linkTo("/added", "Added")], d.name, "Your text as you gave it, for the knowledge of " + OF[d.scope] + ". It is never changed."), h("section", { cls: "card", "aria-label": "Source" }, h("pre", { cls: "pre", tabindex: "0" }, d.text))]); }); }
  function seeBack(id) {
    var top = function (name) { return header([linkTo("/added", "Added")], "Take back " + name + "?"); }, name = id.replace(/^[a-z]+:/, ""), scope = id.split(":")[0], SAYS = { goes: "Goes away. It came with this document.", changes: "Changes back to what it was.", returns: "Is there again." };
    var cannot = function (e) { place([top(name), h("section", { cls: "card", "aria-label": "Not possible" }, h("div", { cls: "standing standing--danger", role: "alert" }, h("p", {}, h("strong", {}, "It cannot be taken back."), " " + dot(e.message) + " Nothing was changed.")), e.body && e.body.conflicts ? h("p", {}, "Correct the pages instead: ", e.body.conflicts.map(function (p, n) { return [n ? ", " : null, pathOf(scope, p)]; }), ".") : null, h("p", {}, linkTo("/added", "Back")))]); return true; };
    return get("/knowledge/revert", { id: id }).then(function (r) {
      var list = r.changes.filter(function (c) { return !/^(index|log)\.md$/.test(c.path); });
      place([top(name), h("section", { cls: "card", "aria-label": "What changes" }, h("p", {}, "These pages go back to what they were before."), h("div", { cls: "scroll" }, h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Page"), h("th", { scope: "col" }, "What happens"))), h("tbody", {}, list.map(function (c) { return h("tr", {}, h("td", {}, /^raw\//.test(c.path) ? "Your source" : pathOf(scope, c.path)), h("td", {}, /^raw\//.test(c.path) ? "Goes away too. The history keeps it." : SAYS[c.what])); })))), h("div", { cls: "row row--gap" }, button("Take it back", "danger", function (e) { run(e.currentTarget, function () { return act("revert", { id: id, digest: r.digest }); }, function () { say("Taken back. The pages are as they were."); go("/added"); }, cannot); }), linkTo("/added", "Keep it", { cls: "button button--quiet" })))]);
    }, function (e) { if (e.status === 409) return cannot(e); throw e; });
  }

  // ── writing ──
  function editor(o) {
    var area = h("textarea", { cls: "md", rows: "16", value: o.text, spellcheck: "true", "data-key": "md" }), reads = h("div"), wrong = h("div"), t = 0, turn = 0;
    var draw = function () { var mine = ++turn; act("preview", { text: o.whole() || " " }).then(function (d) { if (mine === turn && reads.isConnected) reads.replaceChildren(d.parts.length ? text(d.parts, null, o.scope()) : h("p", { cls: "side-note" }, "Nothing yet.")); }, function () { /* it is only how it reads */ }); };
    area.addEventListener("input", function () { o.keep(); clearTimeout(t); t = setTimeout(draw, 400); });
    area.addEventListener("keydown", function (e) { if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); o.save(); } });
    return { area: area, reads: reads, wrong: wrong, draw: draw, tell: function (e) { wrong.replaceChildren(h("div", { cls: "standing standing--danger", role: "alert" }, h("p", {}, h("strong", {}, e.status === 422 ? "Line " + e.body.line + " looks like a password or a key. Nothing was saved." : dot(e.message))))); wrong.scrollIntoView({ block: "nearest" }); return true; } };
  }
  var LINKS = "Link to another page with [[its name]].";
  function seeEdit(scope, name) {
    return Promise.all([get("/knowledge/source", { in: scope, name: name }), get("/knowledge/page", { in: scope, name: name })]).then(function (r) {
      var src = r[0], p = r[1], me = hrefOf(p), KEY = "edit:" + me, had = kept.read(KEY), base = had ? had.digest : src.digest, beside = h("div"), send = h("button", { type: "submit", cls: "button button--primary" }, "Save");
      var ed = editor({ text: had ? had.text : src.text, whole: function () { return ed.area.value; }, scope: function () { return scope; }, keep: function () { kept.write(KEY, ed.area.value === src.text ? null : { text: ed.area.value, digest: base }); }, save: function () { save(send); } });
      function save(b) { run(b, function () { return act("save", { in: scope, name: p.name, text: ed.area.value, digest: base }); }, function () { kept.write(KEY, null); say("Saved under your name."); return refreshed().then(function () { go(me); }); }, function (e) { if (e.status === 409 && e.body.now) { conflict(e.body.now); return true; } return ed.tell(e); }); }
      function conflict(now) {
        var mine = ed.area.value, box = h("textarea", { cls: "md", readonly: true, rows: "12", value: mine, "aria-label": "Your text" });
        ed.wrong.replaceChildren();
        beside.replaceChildren(h("section", { cls: "card", "aria-label": "Changed meanwhile" }, h("div", { cls: "standing standing--danger", role: "alert" }, h("p", {}, h("strong", {}, "Somebody changed this page while you were writing. Nothing was overwritten."))), h("div", { cls: "halves" }, h("div", {}, h("h2", { cls: "section-label" }, "The page now"), h("pre", { cls: "pre", tabindex: "0" }, now.text)), h("div", { cls: "field" }, h("h2", { cls: "section-label" }, "Yours"), box)), h("div", { cls: "row" }, button("Start from the page now, with your text beside it", "primary", function (e) { ed.area.value = now.text; base = now.digest; src = now; kept.write(KEY, { text: now.text, digest: base }); ed.draw(); e.currentTarget.remove(); say("The page as it is now is in the text field. Yours is below."); ed.area.focus(); }), button("Copy your text", "quiet", function () { box.select(); (navigator.clipboard ? navigator.clipboard.writeText(mine) : Promise.reject()).then(function () { say("Your text is copied."); }, function () { say("Your text is selected: copy it with the keyboard."); }); }))));
        beside.scrollIntoView({ block: "nearest" }); say("Somebody changed this page while you were writing. Nothing was overwritten.");
      }
      place([header([home(), linkTo(me, p.title), "Edit"], p.title, [WHOSE[scope] + " · ", h("span", { cls: "path" }, src.path)]), had ? standing("quiet", "This is what you had not saved.", "It was kept in this tab.") : null, h("div", { cls: "halves" }, h("form", { cls: "card", "aria-label": "Text", on: { submit: function (e) { e.preventDefault(); save(send); } } }, field("Text, as Markdown", ed.area, LINKS), ed.wrong, h("div", { cls: "row" }, send, button("Discard changes", "quiet", function () { kept.write(KEY, null); go(me); })), note("Saved under your name. What you have not saved stays in this tab.")),
        card("How it reads", [ed.reads, p.labels && p.labels.maturity === "validated" ? h("div", { cls: "standing standing--quiet" }, h("p", {}, "This page was validated. After you change it, it is exploratory again until somebody checks it.")) : null])), h("div", { cls: "row--gap" }, beside)]);
      ed.draw();
    });
  }
  function seeWrite(given) {
    var KEY = "write", had = given || kept.read(KEY) || {}, title = h("input", { type: "text", value: had.title || "", autocomplete: "off" }), file = h("span", { cls: "path" }), closed = h("input", { type: "checkbox", checked: Boolean(had.restricted) }), base = where("Who is it for?"), send = h("button", { type: "submit", cls: "button button--primary", disabled: base.none }, "Save");
    var whole = function () { var t = title.value.trim(); return (t && !/^# /m.test(ed.area.value) ? "# " + t + "\n\n" : "") + ed.area.value; }, ed = editor({ text: had.text || "", whole: whole, scope: function () { return base.get() || "factory"; }, keep: function () { keep(); }, save: function () { save(send); } });
    var keep = function () { file.textContent = "pages/" + (slug(title.value) || "…") + ".md"; kept.write(KEY, title.value || ed.area.value ? { title: title.value, text: ed.area.value, restricted: closed.checked } : null); };
    title.addEventListener("input", keep); closed.addEventListener("change", keep);
    ed.area.placeholder = "What should somebody know who has never done this?";
    function save(b) {
      var name = slug(title.value); if (!name) { say("Give it a title."); title.focus(); return; } if (!ed.area.value.trim()) { say("There is no text yet."); ed.area.focus(); return; }
      var a = { in: base.get(), name: name, text: whole() }; if (closed.checked) a.restricted = true;
      run(b, function () { return act("save", a); }, function (s) { kept.write(KEY, null); say("Saved under your name."); return refreshed().then(function () { go(hrefOf({ scope: a.in, name: s.name })); }); }, ed.tell);
    }
    place([header([home()], "Write a page"), h("form", { cls: "wide", on: { submit: function (e) { e.preventDefault(); save(send); } } }, h("div", { cls: "stack" }, h("section", { cls: "card", "aria-label": "New page" }, field("Title", title, ["Its file will be ", file]), field("Text, as Markdown", ed.area, LINKS), ed.wrong, h("div", { cls: "row" }, send, button("Cancel", "quiet", function () { kept.write(KEY, null); go("/"); })), note("What you have not saved stays in this tab.")), card("How it reads", ed.reads)),
      h("div", { cls: "stack" }, h("section", { cls: "card", "aria-label": "Where" }, base.el, h("label", { cls: "choice" }, closed, "Restricted", h("span", {}, "Never sent to a model elsewhere."))), card("No model is asked", h("p", {}, "The page says that you wrote it. KILN’s next check looks at its links and at what other pages say."))))]);
    keep(); ed.draw();
  }

  // ── links between pages (design g13) ──
  /** What was done last, with the way back. It stays until the next change or another place. */
  var linked = null;
  var LINK = { add: ["neutral", "↔", "Not linked"], update: ["wait", "!", "Leads nowhere"], index: ["wait", "!", "Not in the index"] };
  var closed = function (p) { return p.flags.some(function (f) { return f.flag === "restricted" && f.state === "yes"; }); };
  function linkParts(x, refresh) {
    var l = x.link, who = x.page ? x.page.title : x.gone || "the index", may = (all.bases.find(function (b) { return b.scope === x.scope; }) || {}).may, key = "link-" + x.id, verb = l.what === "add" ? "Add the link" : l.what === "index" ? "Add it to the index" : "Update the link";
    var line = function (word, inner) { return h("p", {}, h("span", { cls: "link-side" }, word), " ", inline(l.before || ""), inner, inline(l.after || "")); };
    var change = l.before === undefined || l.what === "index" ? null : h("div", { cls: "link-change" }, line("Now", h("mark", {}, l.words)), l.can === "ready" ? line("Then", linkTo(hrefOf({ scope: x.scope, name: l.to.name }), l.shown)) : null);
    var set = function (more, said) { return function (e) { run(e.currentTarget, function () { return act("link", Object.assign({ finding: x.id, digest: l.digest }, more)); }, function (d) { linked = d.commit ? { finding: x.id, said: said } : null; say(said); return refresh(); }, function (er) { if (er.status !== 409) return false; say(cap(er.message)); linked = { said: dot(cap(er.message)) }; refresh(); return true; }); }; };
    /** An open page is not led to a restricted one, so none is offered. */
    var acts = [], choose = null, own = !x.page || pages().some(function (p) { return p.scope === x.scope && p.name === x.page.name && closed(p); });
    if (may && l.can === "ready") acts.push(button(verb, "secondary", set({}, l.what === "index" ? "The index names “" + who + "” now." : "“" + who + "” now leads to “" + l.to.title + "”."), { "data-key": key, "aria-label": verb + ": " + who }));
    if (may && l.can === "choose") {
      var go = button(verb, "secondary", function (e) { set({ to: pick.value }, "“" + who + "” now leads to “" + pick.options[pick.selectedIndex].text + "”.")(e); }, { disabled: true, "data-key": key, "aria-label": verb + ": " + who });
      var pick = h("select", { "data-key": key + "-to", id: key + "-to" }, h("option", { value: "" }, "Choose a page"), pages().filter(function (p) { return p.scope === x.scope && !(x.page && p.name === x.page.name) && (own || !closed(p)); }).map(function (p) { return h("option", { value: p.name }, p.title); }));
      pick.addEventListener("change", function () { go.disabled = !pick.value; }); choose = h("div", { cls: "field" }, h("label", { "for": key + "-to" }, "Lead it to"), pick); acts.push(go);
    }
    if (may && l.remove) acts.push(button(x.page ? "Remove the link, keep the words" : "Take the line out of the index", "secondary", set({ remove: true }, "The link is gone."), { "data-key": key + "-remove" }));
    if (l.concept) acts.push(h("a", { cls: "button button--secondary", href: "concepts#/c/" + encodeURIComponent(short(x.page ? x.page.name : x.gone || "")) }, "Change the concept"));
    return { change: change, choose: choose, acts: acts, why: l.can === "no" ? h("p", { cls: "meta" }, dot(cap(l.why || ""))) : null };
  }
  function linkedNote(refresh) { if (!linked) return null; var was = linked; return h("div", { cls: "standing" + (was.finding ? " standing--info" : "") }, h("p", {}, h("strong", {}, was.said), was.finding ? " The finding is settled." : null), was.finding ? h("div", { cls: "row" }, button("Undo", "secondary", function (e) { run(e.currentTarget, function () { return act("unlink", { finding: was.finding }); }, function () { linked = null; say("The page is as it was. The finding is open again."); return refresh(); }); }, { "data-key": "undo-link" })) : null); }
  function linksCard(list, one, refresh) {
    var ready = list.filter(function (x) { return x.link.can === "ready" && (all.bases.find(function (b) { return b.scope === x.scope; }) || {}).may; });
    return h("section", { cls: "card", "aria-label": "Links" }, h("h2", { cls: "section-label" }, many(list.length, "link") + " to look at"), linkedNote(refresh), list.length ? h("p", {}, "KILN changes only what you see here, and only when you press the button. Only links change. No sentence is rewritten.") : h("p", {}, "No link is missing or broken, as far as the last check saw."),
      ready.length > 1 ? h("div", { cls: "row" }, button("Update the " + ready.length + " that are ready", "primary", function (e) { run(e.currentTarget, function () { return act("links", { findings: ready.map(function (x) { return x.id + " " + x.link.digest; }) }); }, function (d) { var left = d.left.map(function (x) { return (x.page ? "“" + x.page + "”: " : "") + x.why; }); linked = { said: d.done.length + " done" + (left.length ? ", " + left.length + " left. " + left.map(cap).map(dot).join(" ") : ".") }; say(linked.said); return refresh(); }); }, { "data-key": "all-links" })) : null, list.map(one));
  }

  // ── related pages (r64, designs l1 to l5) ──
  var HOW = { "part of": "is part of", "example of": "is an example of" }, MANY = { "has the part": "has the parts", "has the example": "has the examples" };
  var how = function (p) { return HOW[p] || p; }, howOver = function (p, n) { return cap(n > 1 && MANY[p] || how(p)); }, quoted = function (t) { return "“" + t + "”"; };
  var usd = function (n) { return !n ? "$0" : n < 0.01 ? "less than $0.01" : "$" + n.toFixed(2); }, baseOf = function (s) { return all.bases.find(function (b) { return b.scope === s; }) || {}; };
  var sentence = function (x) { return quoted(x.a.title) + " " + how(x.how) + " " + quoted(x.b.title) + "."; };
  /** The rows of a section, those of one kind under one word. `more`: what stands after a row. */
  function relatedList(rows, more) {
    var groups = []; rows.forEach(function (r) { var g = groups.find(function (x) { return x.phrase === r.phrase; }); if (!g) groups.push(g = { phrase: r.phrase, rows: [] }); g.rows.push(r); });
    return h("dl", {}, groups.map(function (g) { return [h("dt", {}, howOver(g.phrase, g.rows.length)), h("dd", {}, g.rows.map(function (r) { return h("div", {}, r.to ? linkTo(hrefOf(r.to), r.to.title) : [h("span", { cls: "none" }, r.link), h("span", { cls: "side-note" }, " (no page with this name yet)")], r.to && r.to.scope !== from ? h("span", { cls: "side-note" }, " " + OF[r.to.scope]) : null, r.reason ? h("p", {}, r.reason) : null, more ? more(r) : null); }))]; }));
  }
  /** What was decided last, with the way back. It stays until the next decision or another place. */
  var decided = null;
  function decidedNote(refresh) {
    if (!decided) return null; var was = decided;
    return h("div", { cls: "standing" + (was.decision ? " standing--info" : "") }, h("p", {}, h("strong", {}, was.said), was.more ? " " + was.more : null), was.decision ? h("div", { cls: "row" }, button(was.back, "secondary", function (e) { run(e.currentTarget, function () { return act("undo-links", { in: was.scope, decision: was.decision }); }, function (d) { decided = d.left.length ? { said: "Not all of it could be undone.", more: d.left.map(function (l) { return dot(cap(l.why)); }).join(" ") } : null; say("It is as it was before."); return refresh(); }, refusedLinks(refresh)); }, { "data-key": "undo-links" })) : null);
  }
  var refusedLinks = function (refresh) { return function (e) { if (e.status !== 409) return false; decided = { said: dot(cap(e.message)) }; say(decided.said); refresh(); return true; }; };
  var named_ = function (list) { return list.map(function (x) { return x.key + " " + x.digest; }); };
  /** `said(n)`: what is true now, when n were done. */
  function decide(b, list, ask, refresh, said, back, more) {
    run(b, ask, function (d) {
      var left = d.left.map(function (l) { var x = list.find(function (k) { return k.key === l.relation; }); return (list.length > 1 && x ? quoted(x.a.title) + " and " + quoted(x.b.title) + ": " : "") + l.why; }).map(cap).map(dot).join(" "), n = d.done.length;
      decided = { scope: list[0].scope, said: n === 0 ? "Nothing was changed." : list.length === 1 ? said : n + " done" + (d.left.length ? ", " + d.left.length + " left." : "."), more: n && list.length === 1 ? more : left, decision: n ? d.decision : null, back: list.length > 1 ? "Undo the " + n : back };
      say(decided.said + (decided.more ? " " + decided.more : "")); return refresh();
    }, refusedLinks(refresh));
  }
  var accept = function (b, list, scope, refresh) { list = list.map(function (x) { return Object.assign({ scope: scope }, x); }); var x = list[0], on = x.on.concat(x.wants); decide(b, list, function () { return act("accept-links", { in: scope, relations: named_(list) }); }, refresh, on.length > 1 ? "Both pages show it now." : quoted(on[0].title) + " shows it now.", "Undo", sentence(x)); };
  var turnDown = function (b, x, scope, refresh) { decide(b, [Object.assign({ scope: scope }, x)], function () { return act("turn-down-links", { in: scope, relations: named_([x]) }); }, refresh, "KILN does not suggest it again.", "Bring it back", sentence(x)); };
  var pairRow = function (x, scope, refresh, props) { return baseOf(scope).may ? h("div", { cls: "row" }, button("Accept", "secondary", function (e) { accept(e.currentTarget, [x], scope, refresh); }, { "data-key": "accept-" + x.key, "aria-label": "Accept: " + sentence(x) }), button("Turn down", "quiet", function (e) { turnDown(e.currentTarget, x, scope, refresh); }, { "data-key": "down-" + x.key, "aria-label": "Turn down: " + sentence(x) })) : null; };
  /** A page's own relation as a sentence between two pages. */
  var asPair = function (p, x) { return Object.assign({}, x, { a: { title: p.title }, b: x.to, how: x.phrase }); };
  var changing = false;
  function relatedPart(p, refresh) {
    if (!p.related.length && !p.relatedElse.length) return null;
    var asks = function (r) {
      if (!changing || !r.key) return null; var box = h("div");
      var ask = button("Remove", "quiet", function () { box.replaceChildren(h("div", { cls: "standing", role: "group", "aria-label": "Remove a related page" }, h("p", {}, h("strong", {}, quoted(r.to.title) + " goes from “Related”" + (r.to.scope === p.scope ? ", on both pages." : "."))), h("p", {}, "KILN does not suggest it again."), h("div", { cls: "row" }, sure_, button("Cancel", "quiet", function () { box.replaceChildren(ask); ask.focus(); })))); sure_.focus(); }, { "aria-label": "Remove: " + r.to.title, "data-key": "remove-" + r.key });
      var sure_ = button("Remove it", "secondary", function (e) { var x = asPair(p, Object.assign({ scope: p.scope, on: [], wants: [] }, r)); decide(e.currentTarget, [x], function () { return act("remove-links", { in: p.scope, relations: [r.key + (r.digest ? " " + r.digest : "")] }); }, refresh, quoted(r.to.title) + " is not related any more.", "Undo", null); });
      box.append(ask); return box;
    };
    return h("div", { cls: "related" }, h("h2", {}, "Related"), p.related.length ? relatedList(p.related, asks) : null, p.relatedElse.map(function (t) { return h("p", {}, inline(t.replace(/^\s*[-*]\s+/, ""))); }));
  }
  function relatedCards(p, refresh) {
    var may = baseOf(p.scope).may, first = p.suggested.slice(0, 3);
    return [decided ? h("section", { cls: "card", "aria-label": "Just decided" }, decidedNote(refresh)) : null,
      first.length ? card("Suggested for this page", [first.map(function (x) { return h("div", { cls: "pair" }, h("p", { cls: "pair__how" }, howOver(x.phrase, 1) + " ", h("strong", {}, linkTo(hrefOf(x.to), x.to.title))), h("p", {}, x.reason), h("p", { cls: "meta" }, x.from === "look" ? (x.at ? "From the look of " + when(x.at) : "From a look") : "From an addition" + (x.at ? ", " + when(x.at) : "")), pairRow(asPair(p, x), p.scope, refresh)); }), may ? null : note(dot(baseOf(p.scope).why)), p.suggested.length > first.length ? h("p", {}, linkTo("/links/" + p.scope, "See all suggestions")) : null]) : null,
      p.related.length && may ? card("Related pages", [h("p", {}, "A line under “Related” is an ordinary link in the file. Whoever may change this page can remove one."), h("div", { cls: "row" }, button(changing ? "Done" : "Change the related pages", "secondary", function () { changing = !changing; refresh(); }, { "data-key": "change-related", "aria-pressed": String(changing) }))]) : null];
  }
  /** What belongs with an addition (design l2). */
  function belongs(w, refresh) {
    var r = w.related; if (!r || w.reverted) return null; from = w.scope;
    if (r.state === "looking") return h("div", { cls: "related" }, h("h2", {}, "Where it belongs"), h("p", {}, "KILN looks for the pages that belong with it. You can leave this screen."));
    var both = r.wants.length === 2 ? "Accept both" : "Accept all " + r.wants.length;
    return [r.state === "failed" ? h("div", { cls: "related" }, h("p", {}, h("strong", {}, "Where it belongs is not known yet."), " " + (r.model || "The model") + " did not answer. The page is complete without it."), baseOf(w.scope).may ? h("div", { cls: "row" }, button("Look again", "secondary", function (e) { run(e.currentTarget, function () { return act("look-again", { id: w.id }); }, function () { say("KILN looks again."); return refresh(); }); }, { "data-key": "look-" + w.id, "aria-label": "Look again: " + w.name })) : null) : null,
      r.set.length ? h("div", { cls: "related" }, h("h2", {}, "Where it belongs"), r.set.map(function (s) { return [r.set.length > 1 ? h("h3", { cls: "group" }, s.page.title) : null, relatedList(s.lines)]; })) : r.state === "done" && r.count === 0 && !r.wants.length ? h("p", {}, "Nothing here belongs with it, so it has no related pages.") : null,
      r.wants.length ? h("div", { cls: "related" }, h("h2", {}, r.wants.length === 1 ? "1 older page could say so too" : r.wants.length + " older pages could say so too"), h("p", {}, "KILN has not touched " + (r.wants.length === 1 ? "it" : "them") + ". It adds one line under “Related”, and changes no sentence."),
        r.wants.map(function (x) { return h("div", { cls: "page-row" }, linkTo(hrefOf(x.page), x.page.title), h("p", {}, h("ins", {}, howOver(x.phrase, 1) + " ", linkTo(hrefOf(x.to), x.to.title), ": " + x.reason)), pairRow(x, w.scope, refresh)); }),
        r.wants.length > 1 && r.wants.length <= 50 && baseOf(w.scope).may ? h("div", { cls: "row" }, button(both, "secondary", function (e) { accept(e.currentTarget, r.wants, w.scope, refresh); }, { "data-key": "all-" + w.id, "aria-label": both + ": " + w.name })) : null) : null];
  }

  // ── a look through a whole base (designs l3 and l5) ──
  var pagesOf = function (n, s) { return many(n, "page") + " of " + OF[s]; };
  function lookActs(r, refresh) {
    var l = r.look, change = function (b, name, ask, said) { return run(b, ask, function () { say(said); return refresh(); }, refusedLinks(refresh)); };
    return {
      stop: function (e) { change(e.currentTarget, "stop", function () { return act("stop-look", { in: r.in, look: l.id }); }, "It is stopped. What was found stays."); },
      leave: function (e) { change(e.currentTarget, "leave", function () { return act("leave-look", { in: r.in, look: l.id }); }, "KILN leaves it at that."); },
      on: function (e) { var m = r.full.model; change(e.currentTarget, "on", function () { return act("go-on-look", Object.assign({ in: r.in, look: l.id }, m && m !== l.model ? { model: m } : {}, l.state === "limit" && r.rest ? { most: String(r.rest.mostUsd) } : {})); }, "KILN goes on."); },
      start: function (o, every) { return function (e) { change(e.currentTarget, "start", function () { return act("look-for-links", Object.assign({ in: r.in, model: o.model, most: String(o.mostUsd) }, every ? { all: true } : {})); }, "KILN looks for new links. You can leave this screen."); }; }
    };
  }
  var seeThem = function (r, text_) { return linkTo("/links/" + r.in, text_, { cls: "button button--secondary", "data-key": "see-" + r.in }); };
  /** While it runs, and after it stopped. */
  function lookNow(r, refresh) {
    var l = r.look; if (!l || l.state === "done") return null; var a = lookActs(r, refresh), n = r.waiting.length, of = l.read + " of " + many(l.pages, "page"), paid = l.where === "remote", stay = l.found ? (l.found === 1 ? "The suggestion stays." : "The " + l.found + " suggestions stay.") : "Nothing was found so far.";
    var changed = r.full.model && r.full.model !== l.model;
    if (l.state === "running") return h("section", { cls: "card", "aria-label": "New links" }, h("div", { cls: "row row--between" }, h("h2", { cls: "doc-title" }, "KILN looks for new links"), pill("info", "●", "Working")), h("progress", { max: String(Math.max(1, l.pages)), value: l.read, "aria-label": "Pages read", "data-key": "look-progress" }),
      h("p", {}, h("strong", {}, of + " read."), " " + many(l.found, "suggestion") + " so far." + (paid ? " " + cap(usd(l.spentUsd)) + " of at most " + usd(l.mostUsd) + "." : "")), note("Started by " + person(l.by) + ", " + when(l.at) + ", in the knowledge of " + OF[r.in] + ". You can leave this screen, and decide on what is there already."), h("div", { cls: "row" }, n ? seeThem(r, "See the " + n + " so far") : null, r.may ? button("Stop", "quiet", a.stop, { "data-key": "stop-look" }) : null));
    var title = l.state === "limit" ? "Stopped at " + usd(l.mostUsd) + ", after " + of + "." : l.state === "failed" ? (/egress\.blocked/.test(l.why || "") ? "The rules of this factory do not let these pages go to " + l.model + "." : l.model + " could not be reached.") : "Stopped after " + of + ".";
    var more = l.state === "limit" && r.rest ? stay + " The last " + many(r.rest.pages, "page") + " would cost about " + usd(r.rest.likelyUsd) + ", and the whole look never more than " + usd(r.rest.mostUsd) + "." : l.state === "failed" ? many(l.read, "page") + (l.read === 1 ? " is read and stays so. " : " are read and stay so. ") + dot(cap(l.why || "")) : stay + (l.why && !/^stopped by/.test(l.why) ? " " + dot(cap(l.why)) : "");
    return h("section", { cls: "card", "aria-label": "Stopped" }, h("p", {}, h("strong", {}, title)), h("p", {}, more), changed ? h("p", {}, "It goes on with " + r.full.model + ", " + r.full.place + ".") : null, r.full.why ? standing("danger", dot(cap(r.full.why))) : null,
      h("div", { cls: "row" }, r.may && !r.full.why ? button(l.state === "limit" ? "Read them too" : "Go on", "secondary", a.on, { "data-key": "go-on" }) : null, r.may ? button("Leave it at that", "quiet", a.leave, { "data-key": "leave-look" }) : null, n ? linkTo("/links/" + r.in, "See the " + n) : null));
  }
  /** What a look would read and cost, and how the last one ended. */
  function lookOffer(r, refresh) {
    var o = r.offer, full = r.full, l = r.look, a = lookActs(r, refresh), done = l && l.state === "done" ? l : null, words = [];
    if (l && l.state !== "done") return h("p", {}, l.state === "running" ? "A look runs now." : "A look has stopped. Go on with it, or leave it at that.");
    if (o.why) return [standing("danger", "No model is set that could look for links.", /page-linker/.test(o.why) ? "The role “page-linker” needs one." : dot(cap(o.why))), h("div", { cls: "row" }, h("a", { cls: "button button--secondary", href: "/policy" }, "Open Models & policy"))];
    if (done) words.push(h("p", {}, h("strong", {}, done.found ? many(done.found, "new link") + " found." : "No page is missing a link, as far as this look saw."), " " + many(done.read, "page") + " read, " + (done.where === "remote" ? usd(done.spentUsd) : "at no cost") + ", " + when(done.endedAt || done.at) + "."));
    if (full.pages === 0) return [words, h("p", {}, "There is no page to read yet.")];
    var costs = function (x) { return x.where !== "remote" ? "nothing" : "about " + usd(x.likelyUsd) + ", and never more than " + usd(x.mostUsd); }, takes = function (x) { return x.minutes ? "about " + (x.minutes < 90 ? many(x.minutes, "minute") : Math.round(x.minutes / 60) + " hours") : null; };
    if (o.pages === 0) return [words, h("p", {}, h("strong", {}, "No page is new or changed since" + (o.last ? " the look of " + when(o.last.at) : " it was read") + ".")), h("p", {}, "There is nothing to read. A full look costs " + costs(full) + "."), r.may ? h("div", { cls: "row" }, button("Read all " + full.pages + " again", "quiet", a.start(full, true), { "data-key": "all-again-" + r.in })) : null];
    var part = o.pages < full.pages;
    return [words, part ? h("p", {}, h("strong", {}, many(o.pages, "page") + (o.pages === 1 ? " is" : " are") + " new or changed."), " KILN reads " + (o.pages === 1 ? "it" : "these") + " against all " + full.pages + ".") : null,
      h("dl", { cls: "facts" }, h("dt", {}, "Reads"), h("dd", {}, pagesOf(o.pages, r.in)), o.leftOut.restricted ? [h("dt", {}, "Leaves out"), h("dd", {}, many(o.leftOut.restricted, "restricted page") + ", because the model runs elsewhere")] : null, h("dt", {}, "With"), h("dd", {}, o.model + ", " + o.place), h("dt", {}, "Costs"), h("dd", {}, costs(o)), takes(o) ? [h("dt", {}, "Takes"), h("dd", {}, takes(o))] : null), note("It changes no page. You decide on what it finds."),
      r.may ? h("div", { cls: "row" }, button("Look for new links", "secondary", a.start(o), { "data-key": "look-" + r.in, "aria-label": "Look for new links: " + OF[r.in] })) : note(dot(r.why))];
  }
  function lookCard(list, refresh) { return card("Look for new links", [h("p", {}, "KILN reads the whole knowledge base, and looks for pages that belong together and do not say so yet."), list.map(function (r) { return h("div", { cls: "page-row" }, h("strong", {}, WHOSE[r.in]), lookOffer(r, refresh)); })]); }
  var relatedNow = function () { return Promise.all(bases().map(function (b) { return get("/knowledge/related", { in: b.scope }); })); };

  // ── the suggestions of a base (design l4) ──
  var chosenKind = "", shownPairs = 10, KINDS_R = ["contradicts", "replaces", "rests on", "part of", "example of", "see also"];
  var DROPPED = { quote: "quoted words that do not stand there", related: "named pairs that are linked already", "turned-down": "named pairs that were turned down", page: "named a page that was not shown", kind: "used a kind that KILN does not know", reason: "gave no reason that could be used", restricted: "would have told of a restricted page", "too-many": "were more than a page may get", unreadable: "could not be read", form: "were not complete" };
  function pairOf(x, scope, refresh, acts) {
    var place_ = function (e, q) { return q ? h("p", {}, h("span", { cls: "from" }, e.title), quoted(q)) : null; };
    return h("div", { cls: "pair" }, h("p", { cls: "pair__how" }, h("strong", {}, linkTo(hrefOf(x.a), x.a.title)), " ", h("span", { cls: "kind" }, how(x.how)), " ", h("strong", {}, linkTo(hrefOf(x.b), x.b.title))), h("p", {}, x.reason), x.quotes.a || x.quotes.b ? h("div", { cls: "places" }, place_(x.a, x.quotes.a), place_(x.b, x.quotes.b)) : null, x.kind === "contradicts" && !acts ? h("p", { cls: "meta" }, "If you accept it, it is also a finding under Upkeep, because one of the two is wrong.") : null, acts || pairRow(x, scope, refresh));
  }
  function seeLinks(scope, keep) {
    return get("/knowledge/related", { in: scope }).then(function (r) {
      var l = r.look, busy = l && l.state === "running", now = JSON.stringify([r.waiting, r.down, l]), refresh = function () { return refreshed().then(function () { return seeLinks(scope); }); };
      if (keep && now === seeLinks.was) { again(function () { seeLinks(scope, true); }, 1500); return; } seeLinks.was = now;
      var kinds = KINDS_R.filter(function (k) { return r.waiting.some(function (x) { return x.kind === k; }); }); if (kinds.indexOf(chosenKind) < 0) chosenKind = "";
      var pick = h("select", { cls: "pick", id: "kind", "data-key": "kind", on: { change: function () { chosenKind = pick.value; shownPairs = 10; seeLinks(scope); } } }, h("option", { value: "" }, "all kinds"), kinds.map(function (k) { return h("option", { value: k }, k + " (" + r.waiting.filter(function (x) { return x.kind === k; }).length + ")"); })); pick.value = chosenKind;
      var list = r.waiting.filter(function (x) { return !chosenKind || x.kind === chosenKind; }), seen = list.slice(0, Math.min(shownPairs, 50)), dropped = l ? Object.keys(l.dropped).filter(function (k) { return l.dropped[k]; }) : [], sum = dropped.reduce(function (n, k) { return n + l.dropped[k]; }, 0);
      place([header([home(), linkTo("/upkeep", "Upkeep")], r.waiting.length ? many(r.waiting.length, "new link") : "No link waits for you", l ? "From the look of " + when(l.at) + ": " + (busy ? l.read + " of " + l.pages : many(l.read, "page").replace(/ pages?$/, "")) + " pages read" + (l.where === "remote" ? ", " + usd(l.spentUsd) : "") + ". No page has been changed." : "They came from additions. No older page has been changed.", two()), tabs("/upkeep"), h("div", { cls: "wide" },
        h("section", { cls: "card", "aria-label": "Suggestions" }, decidedNote(refresh), h("div", { cls: "row row--between" }, h("h2", { cls: "section-label" }, list.length + " to decide"), kinds.length > 1 ? h("div", { cls: "row" }, h("label", { "for": "kind" }, "Show"), pick) : null), seen.length ? seen.map(function (x) { return pairOf(x, scope, refresh); }) : h("p", {}, busy ? "Nothing was found so far." : "Every suggestion is decided."),
          seen.length < list.length ? [note(seen.length + " of " + list.length + " are shown."), seen.length < 50 ? h("div", { cls: "row" }, button("Show " + Math.min(10, list.length - seen.length) + " more", "secondary", function () { shownPairs += 10; seeLinks(scope); }, { "data-key": "more-links" })) : note("Decide on these first.")] : null),
        h("div", { cls: "stack" }, r.may ? card("What accepting does", [h("p", {}, "Each of the two pages gets one line under “Related”: how they belong together, a link, and the reason. No sentence is rewritten."), seen.length > 1 ? h("div", { cls: "row" }, button("Accept the " + seen.length + " you see", "primary", function (e) { accept(e.currentTarget, seen, scope, refresh); }, { "data-key": "accept-seen" })) : null]) : card("Who decides", h("p", {}, "You can read the suggestions. " + dot(cap(r.why)))),
          r.down.length ? card("What was turned down", [h("p", {}, many(r.down.length, "link") + ". KILN does not suggest " + (r.down.length === 1 ? "it" : "them") + " again."), h("div", { cls: "row" }, linkTo("/links/" + scope + "/down", "See " + (r.down.length === 1 ? "it" : "them"), { cls: "button button--secondary" }))]) : null,
          sum ? card("What KILN dropped", h("p", {}, many(sum, "answer") + " of the model: " + dropped.map(function (k) { return l.dropped[k] + " " + (DROPPED[k] || k); }).join(", ") + ".")) : null))], keep);
      if (busy) again(function () { seeLinks(scope, true); }, 1500);
    });
  }
  function seeDown(scope) {
    return get("/knowledge/related", { in: scope }).then(function (r) {
      var refresh = function () { return refreshed().then(function () { return seeDown(scope); }); };
      place([header([home(), linkTo("/upkeep", "Upkeep"), linkTo("/links/" + scope, "New links")], "What was turned down", "KILN does not suggest these again."), tabs("/upkeep"), h("section", { cls: "card", "aria-label": "Turned down" }, decidedNote(refresh), r.down.length ? r.down.slice(0, 100).map(function (x) { return pairOf(x, scope, refresh, h("div", { cls: "row" }, r.may ? button("Bring it back", "secondary", function (e) { decide(e.currentTarget, [Object.assign({ scope: scope }, x)], function () { return act("bring-back-links", { in: scope, relations: named_([x]) }); }, refresh, "It waits among the suggestions again.", "Undo", sentence(x)); }, { "data-key": "back-" + x.key, "aria-label": "Bring it back: " + sentence(x) }) : null)); }) : h("p", {}, "Nothing is turned down."))]);
    });
  }

  // ── upkeep ──
  function seeUpkeep(keep) {
    return Promise.all([get("/knowledge/findings"), get("/knowledge/work"), get("/knowledge/learnings"), relatedNow()]).then(function (r) {
      var f = r[0], checks = r[1].work.filter(function (w) { return w.what === "lint"; }), learn = r[2].learnings, rel = r[3], c = all.checker, busy = rel.some(function (x) { return x.look && x.look.state === "running"; }) || checks.concat(r[1].work.filter(function (w) { return w.what === "learning"; })).some(function (w) { return w.state === "running" || w.state === "waiting"; });
      var LOOK = { contradiction: FLAG.contradicted, drift: FLAG.drifted, due: FLAG.due, claim: ["wait", "!", "Says too much"], form: ["wait", "!", "Form"], link: ["wait", "!", "Link"], outdated: ["wait", "◷", "Out of date"], unsourced: ["wait", "!", "No source"], duplicate: ["neutral", "=", "Twice the same"], unlinked: ["neutral", "↔", "Not linked"], other: ["neutral", "·", "Seen by the model"] }, refresh = function () { return refreshed().then(function () { return seeUpkeep(); }); };
      var one = function (x) { var k = x.link ? LINK[x.link.what] : LOOK[x.kind] || LOOK.other, l = x.link ? linkParts(x, refresh) : null; return h("div", { cls: "page-row" }, x.page ? linkTo(hrefOf({ scope: x.scope, name: x.page.name }), x.page.title) : h("strong", {}, x.gone === "index.md" ? "The index" : x.gone ? x.gone + ", which is gone" : "The knowledge base"), " ", pill(k[0], k[1], k[2]), h("p", {}, dot(l && x.link.says || x.text)), l && [l.change, l.choose, l.why], h("p", { cls: "meta" }, (x.since ? "Since " + when(x.since) + " · " : "") + OF[x.scope]), h("div", { cls: "row" }, l ? l.acts : null, !l && x.page && (all.bases.find(function (b) { return b.scope === x.scope; }) || {}).may ? linkTo("/edit/" + hrefOf({ scope: x.scope, name: x.page.name }), "Correct the page", { cls: "button button--secondary" }) : null, f.settle.may ? settleButton(x.id, refresh) : null, noteThis("finding/" + encodeURIComponent(x.id), x.text))); };
      var last = function (b) { var w = checks.find(function (k) { return k.scope === b.scope; }); if (!w) return h("p", { cls: "meta" }, "Never checked."); if (w.state === "running" || w.state === "waiting") return h("p", {}, pill("info", "●", "Checking"), " You can leave this screen."); if (w.state === "failed") return h("p", {}, h("strong", {}, "The last check did not finish."), " " + dot(w.reason || "the model did not answer")); return h("p", { cls: "meta" }, "Last run " + when(w.at) + ": " + (w.found ? many(w.found, "finding") : "it found nothing") + "."); };
      var now = JSON.stringify([f, checks, learn, rel]); if (keep && now === seeUpkeep.was) { if (busy) again(function () { seeUpkeep(true); }, 1500); return; }
      var links = (f.findings || []).filter(function (x) { return x.link; }), others = (f.findings || []).filter(function (x) { return !x.link; });
      var draw = function () { place([header([home()], "Upkeep", null, two()), tabs("/upkeep"), h("div", { cls: "wide" },
        h("div", { cls: "stack" }, decided && !decided.decision ? h("section", { cls: "card", "aria-label": "Just decided" }, decidedNote(refresh)) : null, rel.map(function (x) { return lookNow(x, refresh); }), rel.filter(function (x) { return x.waiting.length && !(x.look && x.look.state !== "done"); }).map(function (x) { return card("New links", [h("p", {}, h("strong", {}, many(x.waiting.length, "new link") + (x.waiting.length === 1 ? " waits" : " wait") + " for you."), " Pages of " + OF[x.in] + " that belong together and do not say so yet."), h("div", { cls: "row" }, seeThem(x, x.waiting.length === 1 ? "See it" : "See the " + x.waiting.length))]); }), links.length || linked ? linksCard(links, one, refresh) : null, h("section", { cls: "card", "aria-label": "Open findings" }, h("h2", { cls: "section-label" }, f.findings === null ? "Findings" : (links.length ? many(others.length, "other open finding") : many(others.length, "open finding"))), f.findings === null ? h("p", {}, "The findings cannot be read now.") : others.length ? others.map(one) : h("p", {}, "No finding is open. That says what the last check saw, and no more."), f.settle.may || !f.findings || !f.findings.length ? null : note(dot(f.settle.why)))),
        h("div", { cls: "stack" }, lookCard(rel, refresh), card("Check the knowledge base", [h("p", {}, "Looks for missing and broken links, contradictions, what is out of date, and pages due for review."), c.why ? standing("danger", "No model is set that could check.", dot(c.why)) : note(c.model + " reads the pages, " + c.place + "." + (c.where === "local" ? "" : " Restricted ones are not sent.")), bases().map(function (b) { var live = checks.some(function (w) { return w.scope === b.scope && (w.state === "running" || w.state === "waiting"); }); return h("div", { cls: "page-row" }, h("strong", {}, WHOSE[b.scope]), last(b), b.may ? h("div", { cls: "row" }, button("Check now", "secondary", function (e) { run(e.currentTarget, function () { return act("lint", { in: b.scope }); }, function () { say("The check runs. You can leave this screen."); return seeUpkeep(); }); }, { disabled: Boolean(c.why) || live, "aria-label": "Check now: " + b.words, "data-key": "check-" + b.scope })) : note(dot(b.why))); })]),
          card("Learnings for the workshop", learn.length ? [note(all.reader.why ? "No model is set that could take one in: " + dot(all.reader.why) : all.reader.model + " reads a learning that you propose, " + all.reader.place + ".")].concat(learn.map(function (l) { var p = pages().find(function (x) { return x.scope === "factory" && l.page === "pages/" + x.name + ".md"; }), t = l.title || l.page, w = r[1].work.find(function (x) { return x.id === "learning:" + l.id; }), live = w && (w.state === "running" || w.state === "waiting"); return h("div", { cls: "page-row" }, p ? linkTo(hrefOf(p), t) : h("strong", {}, t), h("p", { cls: "meta" }, l.status === "accepted" ? "In the workshop’s knowledge" : l.stays ? "Stays here: it rests on a restricted page" : live ? "The workshop’s knowledge takes it in now" : w && w.state === "failed" ? "Not taken in: " + dot(w.reason || "the model did not finish") : "From this factory, " + when(l.at)), l.status === "accepted" || l.stays || live || !(all.bases.find(function (b) { return b.scope === "workshop"; }) || {}).may ? null : h("div", { cls: "row" }, button("Propose to the workshop", "secondary", function (e) { run(e.currentTarget, function () { return act("propose", { learning: l.id }); }, function () { say("It is on its way to the workshop’s knowledge."); return seeUpkeep(); }); }, { "aria-label": "Propose to the workshop: " + t }))); })) : h("p", {}, "KILN has recorded none yet. They come from what happened while features were built."))))], keep); };
      var had = seeUpkeep.busy && !busy, ran = rel.some(function (x) { return x.look && x.look.state === "running"; }); seeUpkeep.looked = seeUpkeep.looks && !ran; seeUpkeep.looks = ran; seeUpkeep.was = now; seeUpkeep.busy = busy;
      if (keep && had) refreshed().then(function () { draw(); say((seeUpkeep.looked ? "The look has ended. " : "The check is done: " + many((f.findings || []).length, "open finding") + ".")); }); else draw();
      if (busy) again(function () { seeUpkeep(true); }, 1500);
    });
  }

  // ── r44 T034 (design 6): a knowledge base in Zed ──
  function seeZed(scope) {
    return get("/knowledge/for-zed", { in: scope }).then(function (z) {
      var name = z.scope === "factory" ? z.factory : cap(z.words), code = function () { return h("pre", { cls: "command", tabindex: "0", "aria-label": "The settings" }, z.text.trim()); }, stands = function (look, title, more) { return h("div", { cls: "standing" + (look ? " standing--" + look : "") }, h("p", {}, h("strong", {}, title)), h("p", {}, more)); }, path = function (t) { return h("span", { cls: "path" }, t); };
      var add = function (e) { run(e.currentTarget, function () { return act("for-zed", { in: z.scope, digest: z.digest }); }, function () { say("The file is there. No page was changed."); return seeZed(scope); }, function (x) { if (x.status !== 409) return false; say(cap(x.message)); seeZed(scope); return true; }); };
      var what = z.state === "new" ? card("What KILN adds", [stands("", "One new file. No page is changed.", [path(z.file), " in ", path(z.folder)]), code(), z.may ? h("div", { cls: "row" }, button("Add it", "primary", add), linkTo("/", "Leave it", { cls: "button button--secondary" })) : note(dot(z.why || "You may not change this knowledge base"))])
        : z.state === "there" ? card("What KILN adds", stands("ok", "The file is there.", [path(z.file), " in ", path(z.folder), " names " + z.extension.name + ". KILN has nothing to add."]))
        : z.state === "without it" ? card("What is missing", [stands("quiet", "The file is there already. KILN leaves it as it is.", ["Add this to ", path(z.file), " in ", path(z.folder), " yourself:"]), code()])
        : z.state === "shared" ? card("What KILN adds", [stands("quiet", "Nothing. Your team shares this folder.", "A file of your own would keep KILN from taking and giving changes there. For your own settings of Zed, if you like:"), code()])
        : card("What KILN adds", stands("quiet", "Nothing. Something else is there already.", ["KILN leaves ", path(".zed"), " in ", path(z.folder), " as it is."]));
      var place_ = window.kilnPlace(kit), open = z.place ? place_(Object.assign({}, z.place, { words: "Open in Zed" })) : null, spec = z.spec && z.spec.place ? place_(Object.assign({}, z.spec.place)) : null, hidden = h("p", { hidden: true, cls: "side-note" }, "KILN finds no Zed on this machine."); get("/place/editor").then(function (r) { hidden.hidden = r.zed === true; }, function () {});
      place([header([home(), name], "Read " + (z.scope === "factory" ? name + "’s knowledge" : "the knowledge of " + z.words) + " in Zed", "The pages can be read there already. This makes their links lead somewhere."), all.bases.length > 1 ? h("nav", { "aria-label": "Which knowledge base" }, h("ul", { cls: "tabs" }, all.bases.map(function (b) { return h("li", {}, linkTo("/zed/" + b.scope, cap(b.words), b.scope === z.scope ? { "aria-current": "page" } : {})); }))) : null, h("div", { cls: "wide" }, h("div", { cls: "stack" }, what,
        card("What you install in Zed", [h("p", {}, "An extension that understands links such as ", path("[[Retries]]"), ". KILN does not install it."), h("dl", { cls: "facts" }, h("dt", {}, "Its name"), h("dd", {}, z.extension.name), h("dt", {}, "Made by"), h("dd", {}, z.extension.by), h("dt", {}, "Where"), h("dd", {}, "in Zed: ", h("strong", {}, z.extension.where))), note(z.extension.known)])),
        h("div", { cls: "stack" }, card("Then", [open, hidden, note("Whoever may edit this knowledge base can correct pages there. KILN takes the change when it looks next.")]), spec ? card("The newest specification", [spec, note("It opens in your copy of the repository. KILN adds nothing there.")]) : null, z.state === "new" ? card("If the file is there already", stands("quiet", "KILN leaves it as it is.", "It shows what is missing, and you add it.")) : null, card("Without Zed", h("p", {}, "The pages stay plain Markdown, for Obsidian and any editor."))))]);
    });
  }

  // ── which of them ──
  function show() {
    if (leave) { leave(); leave = null; }
    kit.quiet(); decided = null; changing = false; shownPairs = 10; seeAdded.more = 0;
    var mine = ++visit, at = (location.hash.slice(1) || "/").split("/").map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } }), rest = function (n) { return at.slice(n).join("/"); };
    refreshed().then(function () {
      if (mine !== visit) return null;
      if (at[0] !== "") return seePage(at[0], rest(1));
      if (!at[1]) return seePages();
      if (at[1] === "flagged") return seePages(at[2]);
      if (at[1] === "search") return seeSearch();
      // r44 T030: a question about a place, opened from an editor. The address is made plain at once, so that what is typed then is not written over
      if (at[1] === "questions" && at[2] === "about") { wanted = window.kilnAbout(rest(3)); history.replaceState(null, "", "#/questions"); return seeQuestions().then(window.kilnTypeOn); }
      if (at[1] === "questions") return seeQuestions();
      if (at[1] === "question" && at[2]) return at[3] === "file" ? seeFile(at[2]) : seeQuestion(at[2]);
      if (at[1] === "add") return seeAdd();
      if (at[1] === "feed" && at[2]) return seeFeed(at[2]);
      if (at[1] === "added") return at[2] === "back" ? seeBack(rest(3)) : at[2] === "source" ? seeSource(rest(3)) : at[2] === "one" ? seeOne(rest(3)) : seeAdded();
      if (at[1] === "write") return at[2] === "from" ? get("/knowledge/document", { id: rest(3) }).then(function (d) { seeWrite({ title: cap(d.name.replace(/-/g, " ")), text: d.text }); }) : seeWrite();
      if (at[1] === "edit" && at[3]) return seeEdit(at[2], rest(3));
      if (at[1] === "validate" && at[3]) return seeValidate(at[2], rest(3));
      if (at[1] === "upkeep") return seeUpkeep();
      if (at[1] === "links") { var s_ = at[2] || "factory"; return at[3] === "down" ? seeDown(s_) : seeLinks(s_); }
      if (at[1] === "zed") return seeZed(at[2] || "factory");
      return place([header([home()], "There is no such page here"), h("p", {}, linkTo("/", "See the pages"))]);
    }).catch(function (e) {
      if (mine !== visit) return;
      if (e.status === 404 && all) { var gone = at[0] !== ""; place([header([home()], gone ? "This page is gone" : "It is not there", gone ? "It was deleted or renamed since this link was made." : dot(e.message)), h("p", {}, gone ? button("Search for its name", "secondary", function () { sought = short(rest(1)).replace(/-/g, " "); go("/search"); }) : linkTo("/", "See the pages"))]); return; }
      if (e.status === 403 && all) { place([header([home()], "Not from here", dot(e.message)), h("p", {}, linkTo("/", "See the pages"))]); return; }
      place([header(["Knowledge"], "The knowledge base could not be read", "Nothing was changed."), kit.notice("danger", dot(e.message), [h("p", {}, "The pages are files. They are where they were."), h("div", { cls: "row" }, button("Try again", "secondary", show))])]);
    });
  }
  function refreshed() { return get("/knowledge").then(function (a) { all = a; }); }
  window.addEventListener("hashchange", show);
  window.kiln.again(show); show();
  if (!kit.secret) say("You can read here. To change something, open KILN from the address that it printed in the terminal.");
})();
