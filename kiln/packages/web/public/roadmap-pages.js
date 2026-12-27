// r61 T033 to T035 (designs 3 and 3b): the roadmap of a factory: what waits for a decision, what is planned, what the planner was given and asks, the director, and two versions side by side. A page points at a feature, a proposal or a version. It asks for no id, no model and no folder.
"use strict";
(function () {
  var kiln = window.kiln, kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, pill = kit.pill, note = kit.note, button = kit.button, header = kit.header, many = kit.many, field = kit.field, kept = kit.kept, of = window.kilnFactory(kit), a = of.a, to = of.to, writing = of.writing;
  var at = function (p) { return to("roadmap#/" + p); }, home = function () { return a(to("roadmap"), "Roadmap"); }, enc = encodeURIComponent, act = function (what, more) { return kiln.post("/roadmap/act", Object.assign({}, what, more)); }, key = function (k) { return k + ":" + kiln.factory; };
  var READY = { ready: ["ok", "✓", "Well founded"], thin: ["wait", "◷", "Thin"], unknown: ["neutral", "–", "Not known yet"] }, em = function (t) { return h("em", { cls: "as-written" }, t); }, cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
  var pageAt = function (ref, title) { return a((ref.indexOf("shared/") === 0 ? to("bench#/" + ref.split("/").map(enc).join("/")) : to("knowledge#/page/" + ref.split("/").map(enc).join("/"))), title); };
  var problems = function (r, well) { kit.say(r.problems && r.problems.length ? "It is done, and the check found a problem: " + r.problems[0] : well); };
  /** What an act answered is said, and the page is read again. */
  var again = function () {}, soon = function () {}, showing = 0;
  function press(b, what, then) { return kit.run(b, what, then, function (e) { if (e.body && e.body.stale) { kit.say("Not done: " + e.message); kit.trouble(e); anew(); return true; } return false; }); }

  // ── a proposal ──
  /** Where a new feature would stand, in a sentence. */
  function place(p) {
    var s = p.stands; if (!s) return null; var needs = s.needs.map(function (n) { return "“" + n + "”"; }).join(" and ");
    return h("p", { cls: "as-written" }, "It would be ", h("strong", {}, s.last ? "the last one" : "number " + s.n), s.last || !s.after ? "" : ", after “" + s.after + "”", ".", s.behind && s.behind !== p.waits ? " It should stand behind “" + s.behind + "”, which is only proposed." : "", needs ? " It needs " + needs + (p.waits && s.needs.length === 1 ? ", which is only proposed." : s.needs.length === 1 && s.needs[0] === s.after ? " first, so it cannot begin before that." : ".") : "");
  }
  function order(p) {
    var s = p.stands, now = function (r) { return h("li", { cls: "as-written" }, r.name + " ", r.now === undefined ? null : h("span", { cls: "meta" }, "(" + r.now + " now" + (r.pinned ? ", pinned" : "") + ")")); };
    return [h("p", {}, "The order would be:"), h("ol", { start: String(s.from) }, s.before.map(function (r) { return h("li", { cls: "as-written" }, r.name); }), h("li", {}, h("ins", { cls: "as-written" }, p.name)), s.then.map(now)), s.more ? note("And " + s.more + " more after these.") : null, s.whyHere ? h("p", { cls: "as-written" }, "Why here: " + s.whyHere) : null];
  }
  function proposal(p, bare) {
    var title = p.op === "add" ? ["Add ", em(p.name)] : p.was && p.was !== p.name ? ["Reword ", em(p.was)] : ["Change ", em(p.name)], serves = p.serves.map(function (s) { return s.id; }).join(", ");
    return h("div", { cls: "item" }, h("div", {}, h("p", {}, h("strong", {}, title)), h("p", { cls: "meta as-written" }, p.from + (p.reason ? ": " + p.reason : "")), place(p)),
      h("div", { cls: "row" }, p.past ? null : button("Accept", "secondary", function (e) { press(e.currentTarget, function () { return act({ act: "accept" }, { id: p.id }); }, function (r) { problems(r, "The plan is changed. Nothing begins by that."); return again(true); }); }, { "data-key": "yes:" + p.id, "aria-label": "Accept: " + p.name, disabled: !!p.waits }), button("Decline", "secondary", function (e) { press(e.currentTarget, function () { return act({ act: "decline" }, { id: p.id }); }, function () { kit.say("It is declined."); return again(true); }); }, { "data-key": "no:" + p.id, "aria-label": "Decline: " + p.name })),
      p.past ? h("p", { cls: "wide-part as-written" }, pill("wait", "●", "Out of date"), " " + p.past) : p.waits ? h("p", { cls: "wide-part as-written" }, pill("wait", "●", "Waits"), " Accept “" + p.waits + "” first.") : null,
      bare ? null : h("details", { "data-key": "read:" + p.id }, h("summary", {}, "Read"), h("div", { cls: "changed" }, p.op === "add" ? order(p) : h("p", {}, p.was !== p.name ? [h("del", { cls: "as-written" }, p.was || ""), " ", h("ins", { cls: "as-written" }, p.name)] : "Its words stay."),
        h("p", {}, p.serves.length ? "It serves " + serves + "." : "It serves no requirement.", p.op === "edit" && p.servesWas.join(", ") !== serves ? " Before: " + (p.servesWas.join(", ") || "none") + "." : ""), p.serves.map(function (s) { return s.text ? note(s.id + ": " + s.text) : null; }), p.reason ? h("p", { cls: "as-written" }, "Why: " + p.reason) : null, note("Proposed " + kit.clock(p.at) + "."))));
  }
  function draft(d) {
    return card("A draft of the planner", [h("p", {}, "For " + d.kind + ". " + cap(d.check) + "."), d.why.map(function (w) { return h("p", { cls: "as-written" }, w); }), d.faults.map(function (f) { return h("p", { cls: "missing as-written" }, f); }),
      d.proposals.map(function (p) {
        var id = kit.newKey(), send = function (decision) { return function (e) { press(e.currentTarget, function () { return act({ act: "draft" }, { draftId: d.draftId, proposalId: p.proposalId, decision: decision, key: id, seen: p.seen }); }, function () { kit.say(decision === "accept" ? "It is accepted and noted in the record." : "It is declined."); return again(true); }); }; };
        return h("div", { cls: "item changed" }, h("div", {}, h("p", {}, h("strong", {}, "For ", em(p.about))), h("p", {}, p.was ? [h("del", { cls: "as-written" }, p.was), " "] : null, h("ins", { cls: "as-written" }, p.now)), h("p", { cls: "meta as-written" }, p.reason)), h("div", { cls: "row" }, p.past ? null : button("Accept", "secondary", send("accept"), { "aria-label": "Accept the draft for " + p.about }), button("Decline", "secondary", send("decline"), { "aria-label": "Decline the draft for " + p.about })), p.past ? h("p", { cls: "wide-part" }, pill("wait", "●", "Out of date"), " " + p.past) : null);
      }), d.proposals.length ? note("Accepting is written into the record. The words of a planned feature change when you change them below.") : null]);
  }
  function alternative(x, v, here) {
    return card("Alternative " + x.letter + ", not in force", [h("p", { cls: "as-written" }, "You asked: " + x.asked), h("p", {}, x.proposals.map(function (p) { return p.name; }).join(" · ")),
      h("div", { cls: "row" }, here ? null : a(at("beside/" + x.unit), "Compare" + (v ? " with version " + v.n : ""), "secondary"), button("Accept all " + x.proposals.length, "secondary", function (e) { press(e.currentTarget, function () { return act({ act: "accept-all" }, { unit: x.unit }); }, function (r) { problems(r, r.left.length ? r.count + " accepted. Not taken: " + r.left.join("; ") : "The plan is changed. Nothing begins by that."); return here ? leave() : again(true); }); }, { "data-key": "all:" + x.unit }), kit.sure("Drop", "Drop it", function (b) { press(b, function () { return act({ act: "decline-all" }, { unit: x.unit }); }, function () { kit.say("It is dropped."); return here ? leave() : again(true); }); })),
      h("details", { cls: "more", "data-key": "each:" + x.unit }, h("summary", {}, "Decide one by one"), h("div", {}, x.proposals.map(function (p) { return proposal(p); })))]);
  }
  var leave = function () { location.hash = "#/"; };

  // ── the planner ──
  /** Asks a model after saying which one, where and at what price. The answer comes to the page by itself. */
  function asks(words, sure, what, box, k, id) {
    var out = h("div", {}); id = id || kit.newKey(); // a second press after a lost answer is the same wish
    return [h("div", { cls: "row" }, button(words, "secondary", function (e) { kit.twice(e.currentTarget, out, sure, function (c) { return act(what, Object.assign({ key: id }, box ? { text: box.value } : {}, c)); }, function () { id = kit.newKey(); if (box) { kept.write(k, null); box.value = ""; } kit.say("The planner is asked. Its answer comes to this page."); return again(true); }); }, { "data-key": "ask:" + words })), out];
  }
  function working(d) {
    var w = d.work; if (!w) return null; var what = w.what === "changes" ? "changes to the roadmap" : w.what === "alternative" ? "an alternative" : "an answer to your question";
    return w.state === "working" ? h("div", { cls: "standing standing--info", role: "status" }, h("p", {}, h("strong", {}, "The planner works on " + what + "."), " Since " + kit.clock(w.since) + ". It can take some minutes, and you can leave this page.")) : h("div", { cls: "standing" + (w.state === "failed" ? " standing--danger" : " standing--quiet"), role: "status" }, h("p", { cls: "as-written" }, h("strong", {}, w.state === "failed" ? "It came to nothing. " : ""), w.say));
  }

  // ── the director ──
  function told(r) {
    return h("div", { cls: "answer", role: "status" }, r.says.map(function (s) { return h("p", { cls: "as-written" }, s); }), r.sources.length ? h("ul", { cls: "links" }, r.sources.map(function (s) { return h("li", {}, a(to("record#/entry/" + s.seq), "Entry " + s.seq.toLocaleString()), ": " + s.what + ", " + kit.clock(s.at)); })) : null, r.more ? note("And " + r.more + " more, in the record.") : null, note("Answered from the record, without a model."));
  }
  var answered = null; // it stays when the page reads itself again
  function director(d) {
    var out = h("div", {}, answered ? told(answered) : null), all = d.planned.concat(d.begun), pick = h("select", { "data-key": "director" }, h("option", { value: "" }, "Choose a question"), all.length ? h("optgroup", { label: "Why does it wait?" }, all.map(function (f) { return h("option", { value: "feature:" + f.id }, "Why does " + f.name + " wait?"); })) : null,
      h("optgroup", { label: "Since when" }, [["today", "What happened today?"], ["yesterday", "What happened since yesterday?"], ["week", "What happened in the last seven days?"], d.version ? ["version", "What happened since version " + d.version.n + "?"] : null].filter(Boolean).map(function (o) { return h("option", { value: "since:" + o[0] }, o[1]); })), h("option", { value: "now:" }, "What is under way?")), box = writing(key("director"), { "data-key": "director-words", maxlength: "2000" });
    return card("Ask the director", [field("Why, and since when", pick), h("div", { cls: "row" }, button("Ask", "secondary", function (e) { var m = /^(\w+):([\s\S]*)$/.exec(pick.value); if (!m) { kit.say("Choose a question first."); pick.focus(); return; } var q = {}; if (m[1] !== "now") q[m[1]] = m[2]; kit.run(e.currentTarget, function () { return kiln.get("/roadmap/why", q); }, function (r) { answered = r; out.replaceChildren(told(r)); }); }, { "data-key": "ask-director" })), out,
      h("details", { cls: "more", "data-key": "what-if" }, h("summary", {}, "What if, or something else"), h("div", {}, d.planner.can ? [field("In your words", box, "A model answers. KILN says first which one, where it runs and what it costs."), asks("Ask a model…", "Ask it", { act: "ask" }, box, key("director"))] : h("p", {}, cap(d.planner.why) + "."))),
      d.answers.length ? h("details", { cls: "more", "data-key": "answers" }, h("summary", {}, many(d.answers.length, "answer") + " of a model"), h("div", {}, d.answers.map(function (x) { return h("div", { cls: "part" }, h("p", { cls: "as-written" }, h("strong", {}, x.question)), h("p", { cls: "as-written" }, x.answer)); }), note("A model wrote these. They decide nothing."))) : null]);
  }

  // ── the page ──
  var needsOf = function (f) { return f.needs.length ? "needs " + f.needs.map(function (n) { return (n.n ? n.n + ", " : "") + n.name + (n.merged ? " (merged)" : ""); }).join("; ") : null; };
  /** Reads the page again, also while the question about dropping is open: that one is made anew, with the reason that was typed. */
  function anew() { document.querySelectorAll("[data-dropping]").forEach(function (x) { x.remove(); }); return again(true); }
  /** After a move the same button keeps the focus, or the other one when it cannot go further. */
  function step(f, way) {
    var g = f[way]; return button(way === "up" ? "↑" : "↓", "secondary", function (e) {
      press(e.currentTarget, function () { return act({ act: "move" }, { id: f.id, way: way, over: g.over }); }, function () { return anew().then(function () { var other = way === "up" ? "down" : "up", pick = function (w) { return document.querySelector("[data-key=\"" + CSS.escape(w + ":" + f.id) + "\"]:not(:disabled)"); }, b = pick(way) || pick(other); if (b) b.focus(); kit.say(f.name + " is number " + (f.n + (way === "up" ? -1 : 1)) + " now."); }); });
    }, { "aria-label": "Move " + way + ": " + f.name, "data-key": way + ":" + f.id, disabled: !g.can });
  }
  /** Asked once more, with what needs it. Null: nobody is asked. */
  var dropping = null;
  function drop(f) {
    var why = writing(key("drop:" + f.id), { maxlength: "500", rows: "2", "data-key": "drop-why:" + f.id }), names = f.neededBy.map(function (x) { return "“" + x.name + "”"; }), many_ = names.length > 1, said = names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
    var close = function () { dropping = null; anew().then(function () { var b = document.querySelector("[data-key=\"" + CSS.escape("drop:" + f.id) + "\"]"); if (b) b.focus(); }); };
    return h("div", { cls: "wide-part standing", role: "group", "data-dropping": f.id, "aria-label": "Drop " + f.name + "?" }, h("p", { cls: "as-written" }, h("strong", {}, "Drop “" + f.name + "”?")), names.length ? h("p", { cls: "as-written" }, said + (many_ ? " need it. If you drop it, those features no longer need it, and they could begin without it." : " needs it. If you drop it, that feature no longer needs it, and it could begin without it.")) : null, field("Why (not needed)", why),
      h("div", { cls: "row" }, button("Drop it", "danger", function (e) { press(e.currentTarget, function () { return act({ act: "drop" }, Object.assign({ id: f.id, seen: f.seen, neededBy: f.neededBy.map(function (x) { return x.id; }) }, why.value.trim() ? { why: why.value } : {})); }, function (r) { dropping = null; kept.write(key("drop:" + f.id), null); return anew().then(function () { sayDone(r, f.name + " is dropped. You can put it back."); var b = document.querySelector("[data-key=dropped] summary"); if (b) b.focus(); }); }); }, { "data-key": "drop-it:" + f.id }), button("Keep it", "secondary", close, { "data-key": "keep:" + f.id })), h("p", { cls: "meta" }, "You can put it back later. The record keeps both."));
  }
  function sayDone(r, words) { kit.say(words + (r.problems && r.problems.length ? " The check found a problem: " + r.problems.join(" ") : "")); }
  function planned(f, d) {
    var against = d.corrections.filter(function (c) { return c.rowId === f.id; }), r = READY[f.readiness ? f.readiness.word : "unknown"] || READY.unknown, ready = f.needs.every(function (n) { return n.merged; }), say = [needsOf(f) || "needs nothing before it", f.serves.length ? "serves " + f.serves.map(function (s) { return s.id; }).join(", ") : null, f.pinned && against.length ? "pinned" : null, ready ? "ready" : null].filter(Boolean).join(" · "), not = [f.up.not, f.down.not].filter(Boolean).join(" ");
    return h("div", { cls: "item" }, h("div", {}, h("p", { cls: "as-written" }, h("strong", {}, f.n + ". " + f.name)), h("p", { cls: "meta as-written" }, say)), h("div", { cls: "row" }, against.length ? pill("wait", "●", "A finding speaks against it") : f.pinned ? pill("info", "ⓘ", "Pinned") : pill(r[0], r[1], r[2]), step(f, "up"), step(f, "down"), h("a", { href: at("why/" + enc(f.id)), "aria-label": "See why: " + f.name }, "See why"), h("a", { href: at("change/" + enc(f.id)), "aria-label": "Change " + f.name }, "Change"),
      button("Drop…", "quiet", function () { dropping = f.id; anew().then(function () { var b = document.querySelector("[data-key=\"" + CSS.escape("drop-why:" + f.id) + "\"]"); if (b) b.focus(); }); }, { "aria-label": "Drop: " + f.name, "data-key": "drop:" + f.id })), not ? h("p", { cls: "wide-part meta as-written" }, not) : null, dropping === f.id ? drop(f) : null);
  }
  function gone(d) {
    return d.dropped.length ? h("details", { cls: "more", "data-key": "dropped" }, h("summary", {}, "Dropped (" + d.dropped.length + ")"), d.dropped.map(function (f) { return h("div", { cls: "item" }, h("div", {}, h("p", { cls: "as-written" }, h("strong", {}, f.name)), h("p", { cls: "meta as-written" }, "dropped by " + f.by + ", " + kit.clock(f.at) + (f.why ? ": “" + f.why + "”" : ""))), h("div", { cls: "row" }, button("Put back", "secondary", function (e) { press(e.currentTarget, function () { return act({ act: "put-back" }, { id: f.id }); }, function (r) { return anew().then(function () { sayDone(r, f.name + " is on the roadmap again." + (r.needed.length ? " Needed again by: " + r.needed.join(", ") + "." : "")); var b = document.querySelector("[data-key=\"" + CSS.escape("drop:" + f.id) + "\"]"); if (b) b.focus(); }); }); }, { "aria-label": "Put back: " + f.name, "data-key": "put-back:" + f.id }))); })) : null;
  }
  var GAVE = [["goals", "Goal"], ["mustHaves", "Must have"], ["mustNots", "Must not"], ["constraints", "Limit"], ["orderPreferences", "First"], ["pointers", "Look at"]];
  function main(d) {
    var v = d.version, box = d.question ? writing(key("answer"), { "data-key": "answer", maxlength: "2000" }) : null, b = d.brief, gave = GAVE.flatMap(function (g) { return b[g[0]].map(function (t) { return g[1] + ": " + t; }); }).concat(b.appetite ? ["At once: " + b.appetite] : [], b.ownRows.map(function (r) { return "You want: " + r.short; }));
    var left = [working(d), v && v.faults.length ? h("div", { cls: "standing standing--danger", role: "status" }, h("p", {}, h("strong", {}, "The check found a problem.")), v.faults.map(function (f) { return h("p", { cls: "as-written" }, f); })) : null,
      d.proposals.length ? card("Changes that wait for you", [d.proposals.map(function (p) { return proposal(p); }), note("Accepting changes the plan. Nothing begins by that.")]) : null, d.drafts.map(draft), d.alternatives.map(function (x) { return alternative(x, v); }),
      card("Planned features", [d.planned.length ? note("KILN offers the first one that is ready. Ready means: everything it needs is merged.") : null, d.planned.length ? d.planned.map(function (f) { return planned(f, d); }) : h("p", {}, d.begun.length ? "Everything that was planned has begun." : "Nothing is planned yet. Add a feature, or ask the planner for changes."), gone(d), d.planned.length || d.dropped.length ? note("Moving and dropping change the plan at once, as a new version. Nothing begins by that.") : null]),
      h("div", { cls: "row" }, a(at("add"), "Add a feature", "secondary"), v && v.n > 1 ? a(at("compare"), "Compare versions", "secondary") : null), d.planner.can ? h("div", {}, asks("Ask the planner for changes…", "Ask the planner", { act: "plan" })) : note("The planner cannot be asked: " + d.planner.why + "."),
      d.begun.length ? card("Begun before", h("ul", { cls: "plain-list" }, d.begun.map(function (f) { return h("li", {}, a(of.featureAt(f.id), f.name), h("p", { cls: "meta" }, f.now)); }))) : null,
      d.learned && d.learned.pages.length ? card(d.learned.since === null ? "Learned so far" : "Learned since your last approval", [h("ul", { cls: "links" }, d.learned.pages.map(function (p) { return h("li", {}, pageAt(p.ref, p.title), h("small", {}, p.labels + ", " + kit.clock(p.at))); })), d.learned.more ? note("And " + d.learned.more + " more.") : null]) : null, d.evidenceMissing ? note("What speaks for the features could not be read now. This stops no decision.") : null];
    var right = [card("What you gave the planner", [b.trouble ? h("p", { cls: "as-written" }, b.trouble) : gave.length ? h("ul", {}, gave.slice(0, 8).map(function (t) { return h("li", { cls: "as-written" }, t); })) : h("p", {}, "Nothing yet. It plans better when it knows what you want and what must not happen."), gave.length > 8 ? note("And " + (gave.length - 8) + " more.") : null, b.trouble ? null : h("p", {}, a(at("inputs"), "Change what you gave the planner"))]),
      d.question ? card("The planner asks", [h("p", { cls: "as-written" }, d.question.text), field("In my words", box, "It is added to what you gave the planner. It reads it when you ask it again."), h("div", { cls: "row" }, button("Answer", "secondary", function (e) { press(e.currentTarget, function () { return act({ act: "answer" }, { seen: d.question.seen, text: box.value }); }, function () { kept.write(key("answer"), null); kit.say("Your answer is kept. Ask the planner again when you want."); return again(true); }); }, { "data-key": "answer-it" }))]) : null, director(d)];
    return [h("div", { cls: "wide" }, h("div", { cls: "stack" }, left), h("div", { cls: "stack" }, right))];
  }
  function top(d) { var v = d.version, g = d.gates; return [header([of.factory(), "Roadmap"], "The roadmap of " + (of.called() || "this factory"), (v ? "Version " + v.n + " · " + (v.ok ? "checked, no problem found" : "the check found a problem") : "There is no version yet") + (g.length ? " · " + (g.length === 1 ? "the Roadmap gate waits" : g.length + " Roadmap gates wait") : ""), [g.length ? a(of.gateAt(g[0].gateId), "Open the gate", "secondary") : null, of.feed()]), of.tabs("roadmap")]; }
  /** A view that reads itself again. `draw` gives what stands above and what stands below. */
  function lively(read, draw, what) {
    var n = ++showing, up = h("div", {}), host = h("div", {}), begun = false, timer = null;
    function put(d) {
      if (n !== showing) return; var x = draw(d); clearTimeout(timer); if (d.work && d.work.state === "working") timer = setTimeout(go, 4000);
      if (!begun) { begun = true; up.append.apply(up, x[0].flat(Infinity).filter(Boolean)); host.append.apply(host, x[1].flat(Infinity).filter(Boolean)); kit.place([up, host]); } else { kit.refresh(up, x[0]); kit.refresh(host, x[1]); }
    }
    var get = function () { return read().then(put); }, live = kit.live(get), go = function () { if (n === showing) live(); };
    soon = go; again = function (now) { return now ? read().then(function (d) { if (n === showing) { put(d); } }) : get(); }; get().catch(function (e) { if (n === showing) of.failed(what)(e); });
  }

  // ── adding and changing ──
  /** A refusal stands at the field that it is about. */
  function refusing(form) {
    return function (e) {
      form.querySelectorAll(".wrong").forEach(function (x) { x.remove(); }); form.querySelectorAll("[aria-invalid]").forEach(function (x) { x.removeAttribute("aria-invalid"); x.removeAttribute("aria-describedby"); });
      var where = e.body && e.body.field && form.querySelector('[data-field="' + e.body.field + '"]'); if (!where) return false;
      where.closest("details") && (where.closest("details").open = true); var id = "wrong-" + e.body.field, c = where.querySelector("input, textarea, select"); where.append(h("p", { cls: "wrong", id: id, role: "alert" }, cap(e.message) + ".")); if (c) { c.setAttribute("aria-invalid", "true"); c.setAttribute("aria-describedby", id); c.focus(); } kit.say("Not done: " + e.message); return true;
    };
  }
  var part = function (name, label, control, more) { return h("label", { cls: "part field", "data-field": name }, h("span", {}, label), control, more ? h("small", {}, more) : null); };
  function picks(name, label, options, chosen, more, none) {
    return h("fieldset", { cls: "part", "data-field": name }, h("legend", {}, label), more ? h("small", {}, more) : null, options.length ? h("div", { cls: options.length > 6 ? "pick" : null }, options.map(function (o) { return h("label", { cls: "check as-written" }, h("input", { type: "checkbox", value: o.id, checked: chosen.indexOf(o.id) >= 0 }), o.name); })) : h("p", { cls: "meta" }, none));
  }
  var ticked = function (form, name) { return Array.from(form.querySelectorAll('[data-field="' + name + '"] input:checked'), function (i) { return i.value; }); }, lines = function (t) { return t.value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean); };
  function edit(id) {
    var n = ++showing; kiln.get("/roadmap").then(function (d) {
      if (n !== showing) return; // another page of the roadmap is open by now
      var f = id === null ? null : d.planned.find(function (x) { return x.id === id; }); if (id !== null && !f) throw new Error("this feature is not planned any more. It may have begun");
      var name = h("input", { type: "text", maxlength: "300", value: f ? f.name : kept.read(key("add")) || "", on: { input: function () { if (!f) kept.write(key("add"), name.value); } } }), pin = h("input", { type: "checkbox", checked: f && f.pinned }), files = h("textarea", { rows: "3", value: f && f.territory ? f.territory.join("\n") : "" }), press_ = kit.newKey();
      var others = d.planned.filter(function (x) { return x.id !== id; }).map(function (x) { return { id: x.id, name: x.n + ". " + x.name }; }).concat(d.begun.map(function (x) { return { id: x.id, name: x.name + " (" + x.now + ")" }; })), lost = f ? f.needs.filter(function (n) { return !others.some(function (o) { return o.id === n.id; }); }).map(function (n) { return { id: n.id, name: n.name }; }) : [], had = f ? f.serves.filter(function (s) { return !d.requirements.some(function (r) { return r.id === s.id; }); }).map(function (s) { return { id: s.id, name: s.id + " (not in the PRD any more)" }; }) : [];
      var go = button(f ? "Save" : "Add it", "primary", null, { type: "submit" }), form = h("form", { cls: "card", novalidate: true, "aria-label": f ? "Change a feature" : "Add a feature", on: { submit: function (e) {
        e.preventDefault(); var limit = lines(files), body = { name: name.value, needs: ticked(form, "needs"), serves: ticked(form, "serves"), pinned: pin.checked }; if (limit.length || (f && f.territory)) body.territory = limit;
        kit.run(go, function () { return f ? act({ act: "change" }, Object.assign({ id: f.id, seen: f.seen }, body)) : act({ act: "add" }, Object.assign({ key: press_ }, body)); }, function (r) { kept.write(key("add"), null); after(r, f ? r.nothing ? "Nothing was different." : "It is saved." : "It is added as the last one."); }, refusing(form));
      } } }, part("name", "What it is", name, "One line, as a person would say it."), picks("needs", "What it needs first", others.concat(lost), f ? f.needs.map(function (n) { return n.id; }) : [], "It is built after these.", "There is no other feature."),
        picks("serves", "Which requirements it serves", d.requirements.map(function (r) { return { id: r.id, name: r.id + (r.text ? ": " + r.text : "") }; }).concat(had), f ? f.serves.map(function (s) { return s.id; }) : [], null, "There is no approved PRD with requirements yet."),
        h("div", { cls: "part", "data-field": "pinned" }, h("label", { cls: "check" }, pin, "Pin it"), h("small", {}, "The planner then leaves it as it is.")), h("details", { cls: "more part" }, h("summary", {}, "Which files it may change"), h("div", {}, part("territory", "Files", files, "One pattern on each line, for example src/mail/**. Without any, nothing is limited."))), h("div", { cls: "row" }, go, a(to("roadmap"), "Do not change anything")));
      kit.place([header([of.factory(), home(), f ? "Change" : "Add"], f ? f.name : "Add a feature", f ? f.from || null : "It is planned, and nothing begins by that."), form]); if (!f) name.focus({ preventScroll: true });
    }).catch(function (e) { if (n === showing) of.failed("Change a feature")(e); });
  }
  var told_ = null, after = function (r, well) { told_ = r.problems && r.problems.length ? "It is done, and the check found a problem: " + r.problems[0] : well; leave(); };

  // ── why a feature stands as it does ──
  function why(id) {
    var n = ++showing; Promise.all([kiln.get("/roadmap"), kiln.get("/roadmap/why", { feature: id })]).then(function (x) {
      if (n !== showing) return;
      var d = x[0], f = d.planned.find(function (y) { return y.id === id; }); if (!f) { location.replace(of.featureAt(id)); return; } var r = READY[f.readiness ? f.readiness.word : "unknown"] || READY.unknown, against = d.corrections.filter(function (c) { return c.rowId === id; }), open = f.assumptions.filter(function (y) { return !y.proven; });
      kit.place([header([of.factory(), home(), "Why"], f.name, "Number " + f.n + (needsOf(f) ? " · " + needsOf(f) : ""), [a(at("change/" + enc(id)), "Change", "secondary")]),
        h("div", { cls: "halves" }, h("div", { cls: "stack" }, against.map(function (c) {
          var because = h("input", { type: "text", maxlength: "500" }), form = h("form", { cls: "card", novalidate: true, "aria-label": "A finding speaks against it", on: { submit: function (e) { e.preventDefault(); kit.run(e.submitter, function () { return act({ act: "settle" }, { id: c.id, because: because.value }); }, function () { kit.say("It is settled."); why(id); }, refusing(form)); } } }, h("p", { cls: "section-label" }, "A finding speaks against it"), h("p", { cls: "as-written" }, c.why), h("p", {}, pageAt(c.ref, c.title), ". Marked by " + c.by + ", " + kit.clock(c.at) + ". The roadmap has not changed by it."), part("because", "Why it does not hold any more", because), h("div", { cls: "row" }, button("It does not hold any more", "secondary", null, { type: "submit" }))); return form;
        }), card("How well it is founded", [h("p", {}, pill(r[0], r[1], r[2]), " " + (f.readiness ? f.readiness.because : "What speaks for it could not be read now.")), f.from ? h("p", { cls: "as-written" }, f.from) : null, f.why ? h("p", { cls: "as-written" }, "Why the planner proposed it: " + f.why) : null, f.note ? h("p", { cls: "as-written" }, f.note) : null, f.candidate ? h("p", {}, a(to("bench#/candidate/" + enc(f.candidate.id)), "Its candidate"), ": ", h("span", { cls: "as-written" }, f.candidate.sentence)) : null,
          f.evidence.length ? h("ul", { cls: "plain-list" }, f.evidence.map(function (e) { return h("li", {}, pageAt(e.ref, e.title), h("p", { cls: "as-written" }, e.says), h("p", { cls: "meta" }, e.labels || "the page is gone"), e.why ? h("p", {}, "It does not count now: " + e.why + ".") : null, e.spike ? note("The code of the spike is not taken over.") : null); })) : null,
          open.length ? [h("p", { cls: "label" }, h("strong", {}, "Assumed, not proven")), h("ul", {}, open.map(function (y) { return h("li", { cls: "as-written" }, y.text); }))] : null,
          f.offers ? [h("p", {}, f.offers.say + " Nothing starts by itself."), h("div", { cls: "row" }, carry(at_bench("ask"), "Research this", f.offers.ask), carry(at_bench("start" + (f.offers.candidate ? "/candidate/" + enc(f.offers.candidate) : "")), "Try it in a spike", f.offers.ask))] : null, d.note ? note(d.note) : null])),
        h("div", { cls: "stack" }, card("Why it waits", told(x[1])), f.serves.length ? card("What it serves", h("ul", { cls: "links" }, f.serves.map(function (s) { return h("li", {}, h("strong", {}, s.id), " " + (s.text || ""), h("small", {}, a(to("concepts#/prd"), "in the PRD"))); }))) : null, flag(id)))]);
    }).catch(function (e) { if (n === showing) of.failed("Why it waits")(e); });
  }
  var at_bench = function (p) { return to("bench#/" + p); };
  /** The question goes along in this tab, never in the address. */
  function carry(href, text, ask) { return h("a", { href: href, cls: "button button--secondary", on: { click: function () { kept.write("bench-ask", ask); } } }, text); }
  function flag(id) {
    var host = h("div", {}), out = h("details", { cls: "card" }, h("summary", {}, "A finding speaks against it…"), host), got = false;
    out.addEventListener("toggle", function () { if (!out.open || got) return; got = true; kiln.get("/roadmap/pages").then(function (d) {
      var page = h("select", {}, h("option", { value: "" }, "Choose a page"), d.pages.map(function (p) { return h("option", { value: p.ref }, p.title); })), because = h("input", { type: "text", maxlength: "500" }), form = h("form", { novalidate: true, on: { submit: function (e) { e.preventDefault(); kit.run(e.submitter, function () { return act({ act: "flag" }, { id: id, page: page.value, because: because.value }); }, function () { kit.say("It is marked. The roadmap has not changed."); why(id); }, refusing(form)); } } }, part("page", "The page with the finding", page, "From the knowledge of this factory and the workshop."), part("because", "What it speaks against", because), h("div", { cls: "row" }, button("Mark it", "secondary", null, { type: "submit" })));
      host.replaceChildren(d.pages.length ? form : h("p", {}, "There is no page of knowledge yet. A note of your own becomes one at ", a(to("bench"), "Your bench"), "."));
    }).catch(function (e) { got = false; kit.trouble(e); }); }); return out;
  }

  // ── what the planner was given ──
  function inputs() {
    var n = ++showing; kiln.get("/roadmap").then(function (d) {
      if (n !== showing) return; // another page of the roadmap is open by now
      var b = d.brief; if (b.trouble) throw new Error(b.trouble.replace(/^W/, "w")); var one = function (list) { return list.map(function (t) { return t.replace(/\s+/g, " "); }).join("\n"); };
      var FORM = [["goals", "Goals", "What should be true afterwards."], ["mustHaves", "Must have", ""], ["mustNots", "Must not", "What may not happen on the way."], ["constraints", "Limits", "Also your answers to the planner stand here."], ["orderPreferences", "What should come first", ""], ["ownRows", "Features you want", ""], ["pointers", "Where to look", "Also what you gave to the roadmap from your Feed."]], box = {}; FORM.forEach(function (f) { box[f[0]] = h("textarea", { rows: "3", value: one(f[0] === "ownRows" ? b.ownRows.map(function (r) { return r.short; }) : b[f[0]]) }); }); var much = h("input", { type: "text", value: b.appetite, maxlength: "2000" }), go = button("Save", "primary", null, { type: "submit" });
      var form = h("form", { cls: "card", novalidate: true, "aria-label": "What you gave the planner", on: { submit: function (e) { e.preventDefault(); var body = { seen: b.seen, appetite: much.value }; FORM.forEach(function (f) { body[f[0]] = lines(box[f[0]]); }); kit.run(go, function () { return act({ act: "inputs" }, body); }, function (r) { after(r, "It is saved. The planner reads it when you ask it."); }, refusing(form)); } } }, note("One on each line."), FORM.map(function (f) { return part(f[0], f[1], box[f[0]], f[2]); }), part("appetite", "How much at once", much), h("div", { cls: "row" }, go, a(to("roadmap"), "Do not change anything")));
      kit.place([header([of.factory(), home(), "Your inputs"], "What you gave the planner", "It reads this each time you ask it. When it runs elsewhere, this leaves the machine with it."), form]);
    }).catch(function (e) { if (n === showing) of.failed("What you gave the planner")(e); });
  }

  // ── two versions ──
  function changes(c) {
    if (!c) return h("p", {}, "There is nothing to compare yet."); var item = function (title, more) { return h("div", { cls: "item changed" }, h("div", {}, h("p", { cls: "as-written" }, h("strong", {}, title)), more)); }, meta = function (t) { return t ? h("p", { cls: "meta as-written" }, t) : null; };
    var out = c.added.map(function (x) { return item(h("ins", {}, "Added: " + x.name), meta(x.needs.length ? "needs " + x.needs.join(", ") : "")); }).concat(c.removed.map(function (x) { return item(h("del", {}, "Removed: " + x.name)); }), c.moved.map(function (x) { return item("Moved: " + x.name + ", from " + x.from + " to " + x.to); }), c.reworded.map(function (x) { return item("Reworded", h("p", { cls: "as-written" }, h("del", {}, x.was), " ", h("ins", {}, x.name))); }), c.other.map(function (x) { return item("Changed: " + x.name, x.what.map(meta)); }));
    return [out.length ? out : h("p", {}, "Nothing is different."), note(c.same ? many(c.same, "feature") + (c.same === 1 ? " is" : " are") + " the same in both." : "No feature is the same in both.")];
  }
  function compare(from, till, other) {
    var ask = writing(key("alternative"), { "data-key": "alternative", maxlength: "2000" }), wish = kit.newKey();
    lively(function () { return Promise.all([kiln.get("/roadmap/compare", other ? { other: other } : Object.assign({}, from ? { from: from } : {}, till ? { to: till } : {})), kiln.get("/roadmap")]).then(function (x) { return { c: x[0], d: x[1], work: x[1].work }; }); }, function (x) {
      var c = x.c, d = x.d, v = function (n) { return c.versions[n - 1]; }, day = function (n) { return kit.when(v(n).at); }, alt = other ? d.alternatives.find(function (y) { return String(y.unit) === other; }) : null, pick = function (label, on, go) { return field(label, h("select", { on: { change: function (e) { go(e.currentTarget.value); } } }, c.versions.slice().reverse().map(function (y) { return h("option", { value: String(y.n), selected: y.n === on }, "Version " + y.n + ", " + kit.clock(y.at)); }))); };
      var title = !c.changes ? "There is no version yet" : other ? "Alternative " + (alt ? alt.letter : "") + " beside version " + c.from : "Version " + c.to + " beside version " + c.from, sub = !c.changes ? null : other ? "What would be different if you accepted all of it." : "Version " + c.to + ": " + day(c.to) + ", " + v(c.to).by + ". Version " + c.from + ": " + day(c.from) + ", " + v(c.from).by + ".";
      return [[header([of.factory(), home(), "Compare"], title, sub, [of.feed()])], [c.changes && !other ? h("div", { cls: "seek seek--even" }, pick("Before", c.from, function (n) { location.hash = "#/compare/" + n + "/" + c.to; }), pick("After", c.to, function (n) { location.hash = "#/compare/" + c.from + "/" + n; })) : null,
        h("div", { cls: "halves" }, h("div", { cls: "stack" }, card("What changed", changes(c.changes)), !other && c.changes ? [c.from, c.to].filter(function (n, i, l) { return l.indexOf(n) === i && v(n).faults.length; }).map(function (n) { return card("The check of version " + n, v(n).faults.map(function (f) { return h("p", { cls: "as-written" }, f); })); }) : null),
          h("div", { cls: "stack" }, working(d), card("Another way, on request", d.planner.can ? [field("What if…", ask), asks("Ask for an alternative…", "Ask for it", { act: "alternative" }, ask, key("alternative"), wish), note("It stands beside the roadmap. It replaces nothing.")] : h("p", {}, "The planner cannot be asked: " + d.planner.why + ".")), d.alternatives.map(function (y) { return alternative(y, d.version, String(y.unit) === other); })))]];
    }, "Compare versions");
  }

  function begin() {
    var p = location.hash.replace(/^#\/?/, "").split("/").map(function (x) { try { return decodeURIComponent(x); } catch (e) { return ""; } }), num = function (x) { return /^\d{1,9}$/.test(x || "") ? x : null; };
    if (p[0] === "add") return edit(null); if (p[0] === "change" && p[1]) return edit(p[1]); if (p[0] === "why" && p[1]) return why(p[1]); if (p[0] === "inputs") return inputs(); if (p[0] === "compare") return compare(num(p[1]), num(p[2])); if (p[0] === "beside" && num(p[1])) return compare(null, null, p[1]);
    lively(function () { return kiln.get("/roadmap"); }, function (d) { return [top(d), main(d)]; }, "Roadmap"); if (told_) { kit.say(told_); told_ = null; }
  }
  begin(); window.addEventListener("hashchange", begin); kiln.again(function () { again(); }); kiln.follow("/events", { snapshot: function () { soon(); }, message: function () { soon(); } });
})();
