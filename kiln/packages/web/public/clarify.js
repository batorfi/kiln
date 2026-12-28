// r65 T018, T020 (designs c1 to c4, c6): at the Specification gate a person lets KILN look for what is unclear, and answers one question at a time. It is an offer: nothing here waits for them, and a decision ends it.
// The text of a question comes from a model, and is set as text. What stands in the document is KILN's; this script shows it and sends what the person chose.
"use strict";
window.kilnClarify = function (kit, id, o) {
  var h = kit.h, many = kit.many, button = kit.button, c = null, last = "", el = h("div", {}), keys = {}, follow = false, stays = {}, timer = null, before = null, busy = false, api = { el: el };
  var link = function (text, go, key) { return h("button", { type: "button", cls: "gd-link", "data-key": key, on: { click: go } }, text); }, box = function (label, asks, children) { return h("section", { cls: "clarify" + (asks ? " clarify--asks" : ""), "aria-label": label }, children); };
  /** Where the focus goes when the state changes under it. */
  var head = function (cls, text) { return h("p", { cls: cls, tabindex: "-1", "data-head": "" }, text); }, strong = function (text) { return head(null, h("strong", {}, text)); }, up = function (s) { return s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? "" : "."); };
  var words = function (list) { return list.map(function (p) { return p.kind === "same" ? p.text : h(p.kind === "gone" ? "del" : "ins", {}, p.text); }); }, inIt = function () { return !!c && c.now !== null && ["looking", "asking", "writing", "failed"].indexOf(c.now.state) >= 0; };

  /** One key for one intention, so that pressing again after a lost answer does nothing twice. */
  function send(b, what, failed) {
    var sign = JSON.stringify(what) + (c.now ? c.now.change + c.now.state : ""), key = keys[sign] = keys[sign] || kit.newKey(); busy = true; follow = true;
    return kit.run(b, function () { return window.kiln.post("/gate/act", Object.assign({ act: "clarify", gateId: id, key: key }, what)); }, function (r) { busy = false; if (what.do === "answer") kit.kept.write(own(what.n), null); stays = {}; o.take(r.view); }, function (e) { busy = false; if (e.body && e.body.stale) { kit.trouble(e); o.load(); return true; } return failed ? failed(e) : false; });
  }
  var own = function (n) { return "cl:" + id + ":" + n; }, asksWho = function (model, same) { return "Asks: " + model + (c.place && model === c.model ? ", " + c.place : "") + ". " + (same ? "It also wrote this document, so it may miss the same things again." : "The writer was another model."); }, money = function () { return c.left === null ? null : kit.usd(c.left) + (c.limit === null ? " are" : " of " + kit.usd(c.limit) + " are") + " left for this feature."; };
  var start = function (words_) { return h("div", { cls: "row" }, button(words_, "secondary", function (e) { send(e.currentTarget, { do: "start", model: c.model }); }, { "data-key": "cl:start" })); }, stop = function (words_) { return button(words_, "quiet", function (e) { send(e.currentTarget, { do: "stop" }); }, { "data-key": "cl:stop" }); };

  function offer() {
    if (c.why !== null) return box("Look for what is unclear", false, [strong("KILN cannot look for what is unclear here."), h("p", { cls: "as-written" }, up(c.why)), h("p", {}, "Everything else at this gate works without it.")]);
    return box("Look for what is unclear", false, [strong("Is something unclear or missing?"), h("p", {}, "KILN can look through this specification and ask you at most " + many(c.most, "question") + ", one at a time. Each answer goes into the document at once."), start("Look for what is unclear"), h("p", { cls: "clarify__foot" }, h("span", {}, [asksWho(c.model, c.same), money()].filter(Boolean).join(" ")))]);
  }
  function question(n) {
    var q = n.question, had = kit.kept.read(own(q.n)), t = h("textarea", { rows: "2", maxlength: "1000", "data-key": "cl:own", value: typeof had === "string" ? had : "" }), go = button("Answer with my words", "secondary", function (e) { send(e.currentTarget, { do: "answer", n: q.n, text: t.value.trim() }); }, { "data-key": "cl:words", disabled: t.value.trim() === "" });
    t.addEventListener("input", function () { go.disabled = t.value.trim() === ""; kit.kept.write(own(q.n), t.value); }); t.addEventListener("keydown", function (e) { if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !go.disabled) { e.preventDefault(); go.click(); } });
    var order = [q.suggested].concat(q.options.map(function (_, i) { return i; }).filter(function (i) { return i !== q.suggested; }));
    return box("Question " + n.nth + " of at most " + c.most, true, [h("p", { cls: "side-note" }, "Question " + n.nth + " of at most " + c.most), head("clarify__q", q.asks), h("p", {}, q.why),
      h("div", { cls: "row" }, order.map(function (i) { return button(q.options[i] + (i === q.suggested ? " (suggested)" : ""), "secondary", function (e) { send(e.currentTarget, i === q.suggested ? { do: "answer", n: q.n, suggested: true } : { do: "answer", n: q.n, text: q.options[i] }); }, { "data-key": "cl:o" + i }); })),
      h("p", { cls: "side-note" }, "Suggested because: " + q.because), h("label", { cls: "field" }, h("span", {}, "Or in your own words"), t), h("div", { cls: "row" }, go), h("div", { cls: "clarify__foot" }, h("span", {}, "Asks: " + n.model + (c.left === null ? "" : " · " + money())), stop("Stop here"))]);
  }
  function now() {
    var n = c.now; if (!n) return offer(); var stand = n.answers.filter(function (a) { return a.state !== "taken-back"; }), these = stand.length ? (stand.length === 1 ? "Your answer is" : "Your " + stand.length + " answers are") + " in the document. " : "";
    if (n.state === "asking" && n.question) return question(n);
    if (n.state === "looking") return box("KILN reads the specification", false, [strong("KILN reads the specification."), h("p", {}, "You can go on reading and commenting."), h("div", { cls: "row" }, stop("Stop"))]);
    if (n.state === "writing") { var a = n.answers.find(function (x) { return x.state === "writing"; }); return box("KILN writes into the document", false, [strong(n.back ? "KILN takes your answer out of the document." : "KILN writes your answer into the document."), h("p", { cls: "as-written" }, (a ? "“" + a.text + "” " : "") + "A decision has to wait for this."), n.back ? null : h("div", { cls: "row" }, stop("Stop here"))]); }
    if (n.state === "failed") {
      var f = n.failed, limit = f.reason === "limit";
      return box("The clarification stands still", true, [strong(limit ? "The next question could go over " + (c.limit === null ? "what this feature may spend" : kit.usd(c.limit)) + "." : f.reason === "model" ? n.model + " did not answer." : "KILN could not go on."), h("p", { cls: "as-written" }, these + (limit ? "You can raise the limit on the page of this feature, or decide without the rest." : "You can decide without the rest.")), limit ? null : h("p", { cls: "side-note as-written" }, up(f.says)),
        h("div", { cls: "row" }, limit ? h("a", { cls: "button button--secondary", href: o.feature }, "Raise the limit…") : null, button("Try again", "secondary", function (e) { send(e.currentTarget, { do: "again" }); }, { "data-key": "cl:again" }), stop("Stop here"))]);
    }
    var li = function (mark, text) { return h("li", {}, h("span", { "aria-hidden": "true" }, mark), h("span", {}, text)); }, again = c.why === null && c.runsLeft > 0;
    if (n.how === "nothing" && !stand.length) return box("Clarified", false, [strong("Nothing important is unclear."), h("p", {}, "Looked at: what it does and does not do, who uses it, failures, limits and times, data, words, and how it is measured. The document is unchanged."), again ? start("Look again") : null]);
    return box("Clarified", false, [strong((stand.length ? many(stand.length, "answer") + (stand.length === 1 ? " is" : " are") + " in the document. " : "No answer is in the document. ") + (n.how === "stopped" ? "You stopped it." : n.how === "nothing" || n.how === "all" ? "Nothing else that is important is unclear." : "")), n.clear.length || n.open.length ? h("ul", { cls: "gd-need" }, n.clear.length ? li("✓", "Clear now: " + n.clear.join(", ")) : null, n.open.length ? li("?", "Not asked any more: " + n.open.join(", ")) : null) : null, again ? start("Look again") : null,
      h("p", { cls: "clarify__foot" }, h("span", {}, c.runsLeft > 0 ? (again ? "You can do this " + (c.runsLeft === 1 ? "once more" : c.runsLeft + " more times") + " in this round. Your answers are not asked again. " + asksWho(c.model, c.same) + (money() ? " " + money() : "") : up(c.why)) : "You can start it again in the next round of this gate."))]);
  }
  /** What a person said, and what it changed. The last ones stand nearest to the next question. */
  function answered(a) {
    if (a.state === "taken-back") return h("li", {}, h("p", { cls: "side-note as-written" }, a.n + ". " + a.asks + " You took your answer back."));
    var works = c.now.state === "looking" || c.now.state === "writing", noted = a.parts.filter(function (p) { return o.commented(p.key); }).map(function (p) { return p.title; }), blocked = stays[a.n];
    return h("li", {}, h("p", { cls: "as-written" }, h("strong", {}, a.n + ". " + a.asks)), h("p", { cls: "as-written" }, (a.suggested ? "Suggested, and taken: " : up(a.who).slice(0, -1) + ": ") + a.text), a.parts.map(function (p) { return h("p", { cls: "clarify__diff gd-text" }, h("span", { cls: "gd-id" }, p.title), words(p.pieces)); }),
      a.state === "entry-only" ? h("p", { cls: "missing" }, h("span", { "aria-hidden": "true" }, "– "), "It stands under Clarifications only: " + up(a.why || "no other part was changed") + " Change the words yourself, or write a comment.") : a.state === "written" && !a.parts.length && !a.proposals.length ? h("p", { cls: "side-note" }, "It stands under Clarifications. No other part had to change.") : null,
      a.proposals.map(function (p, i) {
        if (p.state !== "open") return h("p", { cls: "side-note" }, p.title + " is in your words. " + (p.state === "taken" ? "You took the proposal, and it is in your words now." : "You kept yours."));
        var act = function (words_, take) { return button(words_, "secondary", function (e) { send(e.currentTarget, { do: "proposal", n: a.n, part: p.part, take: take }); }, { disabled: c.now.state === "writing", "data-key": "cl:p" + a.n + ":" + i + take, "aria-label": words_ + ", for " + p.title }); };
        return h("div", { cls: "clarify clarify--asks", role: "group", "aria-label": "A proposal for " + p.title }, h("p", {}, h("strong", {}, p.title + " is in your words, so KILN left it alone.")), h("p", { cls: "gd-text" }, "Proposed: ", words(p.pieces)), h("div", { cls: "row" }, act("Take it", true), act("Keep mine", false)));
      }),
      blocked ? h("div", { cls: "missing", role: "status", tabindex: "-1", "data-stays": String(a.n) }, h("p", {}, h("strong", {}, "Answer " + a.n + " stays."), " " + up(blocked))) : null,
      h("p", { cls: "gd-foot" }, noted.length ? h("span", {}, "Your comment on " + noted.join(", ") + " is still there.") : null, a.parts.length ? link("Go to " + a.parts[0].title, function () { o.go(a.parts[0].key); }, "cl:go" + a.n) : null, a.state === "writing" || works ? null : link("Take it back", function (e) { send(e.currentTarget, { do: "take-back", n: a.n }, function (x) { if (x.status !== 422) return false; stays = {}; stays[a.n] = x.message; draw(true); var s = el.querySelector("[data-stays]"); if (s) s.focus(); return true; }); }, "cl:back" + a.n)));
  }
  function draw(anyway) {
    var sign = JSON.stringify([c, c && c.now ? c.now.answers.map(function (a) { return a.parts.map(function (p) { return o.commented(p.key); }); }) : 0]); if (!anyway && sign === last) return; last = sign;
    var at = document.activeElement, was = el.contains(at), key = was ? at.getAttribute("data-key") : null, from = was && at.tagName === "TEXTAREA" ? [at.selectionStart, at.selectionEnd] : null, state = c.now ? c.now.state + ":" + c.now.nth : "none", moved = before !== null && before !== state, list = c.now ? c.now.answers : [];
    el.replaceChildren.apply(el, c.now && c.now.state !== "ended" ? [list.length ? h("ol", { cls: "clarify__done", "aria-label": "Your answers" }, list.map(answered)) : null, now()].filter(Boolean) : [now(), list.length ? h("ol", { cls: "clarify__done", "aria-label": "Your answers" }, list.map(answered)) : null].filter(Boolean));
    var again = key && el.querySelector("[data-key=\"" + CSS.escape(key) + "\"]"), first = el.querySelector("[data-head]"), free = document.activeElement === document.body || document.activeElement === kit.view;
    if (moved && first && (was || (follow && free))) { first.focus({ preventScroll: true }); first.scrollIntoView({ block: "nearest" }); } else if (again && !again.disabled) { again.focus({ preventScroll: true }); if (from) again.setSelectionRange(from[0], from[1]); } else if (was && first) first.focus({ preventScroll: true });
    if (moved && !el.contains(document.activeElement)) kit.say(c.now.state === "asking" ? "KILN asks you question " + c.now.nth + " of at most " + c.most + "." : first ? first.textContent : ""); else if (moved) kit.say(""); if (c.now && !inIt()) follow = false; before = state;
  }
  function next() { clearTimeout(timer); if (c && c.now && (c.now.state === "looking" || c.now.state === "writing")) timer = setTimeout(function () { if (!el.isConnected) return; if (document.hidden || busy) return next(); o.load().then(next, next); }, 1000); }
  /** What KILN says now. */
  api.take = function (x) { c = x || null; el.hidden = c === null; if (c) draw(); next(); };
  api.number = function () { return c && c.now ? c.now.change : null; }; api.used = function () { return !!(c && c.now); }; api.writes = function () { return !!(c && c.now && c.now.state === "writing"); }; api.runs = inIt;
  /** For what stands above the document, before a person decides. */
  api.lines = function (li) {
    if (!c || !c.now) return []; var n = c.now, there = n.answers.filter(function (a) { return a.state !== "taken-back"; }), open = n.answers.reduce(function (k, a) { return k + a.proposals.filter(function (p) { return p.state === "open"; }).length; }, 0);
    return [n.state === "asking" ? li("?", ["KILN asks you: question " + n.nth + " of at most " + c.most + ". ", link("Read it", function () { o.show(); var q = el.querySelector("[data-head]"); if (q) { q.focus({ preventScroll: true }); q.scrollIntoView({ block: "center" }); } })]) : null, there.length ? li("✓", many(there.length, "question") + " clarified") : null, open ? li("!", many(open, "proposal") + " for your own words " + (open === 1 ? "waits" : "wait") + " for your yes or no") : null];
  };
  return api;
};
