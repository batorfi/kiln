// r61 T062 (design 6c): what KILN knows of the code of a factory: a scan is estimated, started, followed and stopped, what KILN takes the repository for is corrected, and what only a person knows is answered.
"use strict";
(function () {
  var kiln = window.kiln, kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, note = kit.note, button = kit.button, many = kit.many, field = kit.field, kept = kit.kept, of = window.kilnFactory(kit), a = of.a, to = of.to, again = function () {}, begun = false, timer = null;
  var send = function (body) { return function (yes) { return kiln.post("/scan/act", Object.assign({}, body, yes)); }; }, cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); }, count = function (n, one) { return n.toLocaleString() + " " + one + (n === 1 ? "" : "s"); }, page = function (ref, name, more) { return h("a", Object.assign({ href: to("knowledge#/page/" + ref.split("/").map(encodeURIComponent).join("/")) }, more), name); };
  function press(b, what, words) { return kit.run(b, what, function () { kit.say(words); return again(true); }, function (e) { if (e.body && e.body.stale) { again(true).then(function () { kit.trouble(e); kit.say("Not done: " + e.message); }); return true; } return false; }); }
  var short = function (ms) { return ms < 90000 ? many(Math.max(1, Math.round(ms / 1000)), "second") : kit.long(ms); };

  var spot = function (s) { return h("li", {}, s.at ? kit.spot(s.at) : h("code", {}, s.text)); };

  // ── the scan ──
  function start(d) {
    var out = h("div", {}), models = d.models.length > 1 ? h("select", { "data-key": "model" }, d.models.map(function (m) { return h("option", { value: m.model, selected: d.model && m.model === d.model.model }, m.model + ", " + m.place); })) : null, m = d.model, left = d.left && d.left.changed + d.left.untracked;
    var ask = function (without) { return function (e) { kit.twice(e.currentTarget, out, "Start it", send(without ? { act: "start", without: true } : Object.assign({ act: "start" }, models ? { model: models.value } : {})), function () { kit.say("The scan runs."); return again(true); }); }; };
    return card(d.last ? "Scan again" : "Scan the code", [d.ended ? h("p", { cls: "as-written" }, d.ended) : null, kit.facts([["Reads", count(d.files, "file") + (left ? ". " + count(left, "file") + (left === 1 ? " is" : " are") + " not committed, and not read" : "")], ["Takes", "about " + short(d.takesMs) + (m ? ", and what the model needs" : "")], ["Model", m ? m.model + ", " + m.place : null], ["Costs", m ? m.price : null]]),
      d.why ? h("p", {}, "No model can describe the modules: " + d.why + ". ", a("/policy", "Models & policy")) : null,
      h("div", { cls: "row row--gap" }, d.why ? null : button("Start the scan", d.last ? "secondary" : "primary", ask(false), { "data-key": "start" }), button("Without a model", d.why ? "primary" : "quiet", ask(true), { "data-key": "without" })), out,
      models && !d.why ? h("details", { "data-key": "other" }, h("summary", {}, "Another model"), field("Which model describes the modules", models)) : null, note("You can leave the page. A scan that is interrupted goes on.")]);
  }
  function runs(d) {
    var r = d.running, share = r.n && r.of ? Math.round((r.n - 1) / r.of * 100) : 0;
    return card("While it runs", [h("p", { role: "status" }, h("strong", { cls: "as-written" }, r.module ? "Module " + r.n + " of " + r.of + ": " + r.module : r.says)), r.n && r.of ? h("progress", { max: "100", value: String(share), "aria-label": "Modules described" }) : null, h("p", {}, count(r.written, "module") + " described, " + many(r.questions, "question") + " found." + (r.waits ? " It waits for the model, or for its turn at it." : "")), r.model ? h("p", { cls: "meta" }, r.model + " describes them.") : null,
      r.stopping ? h("p", {}, "It stops after this module.") : h("div", { cls: "row" }, button(r.n ? "Stop after this module" : "Stop", "secondary", function (e) { press(e.currentTarget, send({ act: "stop" }), "It stops after this module. What was written stays."); }, { "data-key": "stop" }))]);
  }
  function report(d) {
    var r = d.last; if (!r) return card("The last report", [h("p", {}, d.ended ? "No scan was finished yet." : "The code was not scanned yet. KILN works without it, and knows less of the code when it plans.")]); var old = r.pages.filter(function (p) { return p.old; }), skipped = r.skipped.reduce(function (n, s) { return n + s.count; }, 0);
    return card("The last report", [r.fromSpace ? h("p", {}, "It was read in the explore space ", h("strong", {}, r.fromSpace), ", before this was a factory.") : null, kit.facts([["Read", r.read === null ? null : count(r.read, "file")], ["Not read", skipped ? h("details", { "data-key": "skipped" }, h("summary", {}, skipped + ": " + r.skipped.map(function (s) { return s.reason; }).join(", ")), r.skipped.map(function (s) { return [h("p", { cls: "part-title" }, cap(s.reason)), h("ul", { cls: "plain-list" }, s.files.map(function (f) { return h("li", {}, h("code", {}, f)); }), s.count > s.files.length ? h("li", {}, "and " + (s.count - s.files.length) + " more") : null)]; })) : "nothing"],
      ["Described", r.described + " of " + many(r.modules, "module")], ["Not described", r.not.length ? h("details", { "data-key": "not" }, h("summary", {}, many(r.not.length, "module")), h("ul", { cls: "plain-list" }, r.not.map(function (n) { return h("li", { cls: "as-written" }, h("strong", {}, n.module), h("p", { cls: "meta" }, n.why)); }))) : null]]),
      h("details", { "data-key": "pages" }, h("summary", {}, many(r.pages.length, "page") + " in the knowledge base" + (old.length ? ", " + old.length + " of them may be out of date" : "")), h("ul", { cls: "links" }, r.pages.map(function (p) { return h("li", {}, page(p.ref, p.name), p.old ? h("span", { cls: "meta" }, " · the code has changed since") : null); })))]);
  }

  // ── what KILN takes it for ──
  function profile(d) {
    return card("What KILN takes this repository for", [h("div", {}, d.profile.map(function (f) {
      var k = "code:" + f.field + ":" + kiln.factory, says = f.says.length ? f.says.map(function (s) { return h("p", {}, f.code ? h("code", {}, s) : h("span", { cls: "as-written" }, s)); }) : h("p", { cls: "meta" }, "nothing found"), box = h("input", { type: "text", maxlength: "1000", autocomplete: "off", "data-key": "text:" + f.field, value: kept.read(k) || "", on: { input: function () { kept.write(k, box.value); } } });
      return h("div", { cls: "item" }, h("div", { cls: "named" }, h("p", { cls: "meta" }, f.name), f.corrected ? [h("p", { cls: "as-written" }, h("strong", {}, f.corrected.text)), h("p", { cls: "meta" }, "Corrected by " + f.corrected.by + ", " + kit.clock(f.corrected.at) + ". KILN read:")] : null, says),
        h("details", { cls: "wide-part", "data-key": "fix:" + f.field }, h("summary", { "aria-label": "Correct: " + f.name }, "Correct"), h("form", { "aria-label": "Correct: " + f.name, on: { submit: function (e) { e.preventDefault(); press(e.submitter, function () { return send({ act: "correct", field: f.field, text: box.value })().then(function (r) { kept.write(k, null); box.value = ""; box.closest("details").open = false; return r; }); }, "It is corrected."); } } }, field("What is right", box), h("div", { cls: "row" }, button("Save", "secondary", null, { type: "submit", "aria-label": "Save: " + f.name })))));
    })), note("Your correction wins over every later scan."), d.risks.secrets.length ? h("details", { "data-key": "secrets" }, h("summary", {}, many(d.risks.secrets.length, "file") + " with something that looks like a secret"), h("ul", { cls: "plain-list" }, d.risks.secrets.map(spot))) : null,
      d.risks.fixed.length ? h("details", { "data-key": "fixed" }, h("summary", {}, many(d.risks.fixed.length, "file") + " that had to be put right often"), h("ul", { cls: "plain-list" }, d.risks.fixed.map(spot))) : null]);
  }
  function questions(d) {
    var r = d.last; if (!r) return null; var open = r.questions.filter(function (q) { return !q.answer; }), done = r.questions.filter(function (q) { return q.answer; });
    return [card("Questions only a person can answer", [open.length ? null : h("p", {}, r.questions.length ? "All of them are answered." : "The scan left no question open."), open.map(function (q) {
      var k = "answer:" + q.id + ":" + kiln.factory, box = of.writing(k, { maxlength: "1000", rows: "2", "data-key": "answer:" + q.id });
      return h("div", { cls: "item" }, h("div", {}, h("p", { cls: "as-written" }, h("strong", {}, kit.inline(q.text))), h("p", { cls: "meta" }, "about ", page(q.ref, q.about))), h("details", { cls: "wide-part", "data-key": "say:" + q.id }, h("summary", { "aria-label": "Answer: " + q.text }, "Answer"), field("What you know", box, "It stands on the page of the module, with your name."), h("div", { cls: "row" }, button("Save the answer", "secondary", function (e) { press(e.currentTarget, function () { return send({ act: "answer", question: q.id, text: box.value })().then(function (x) { kept.write(k, null); return x; }); }, "Your answer stands on the page."); }))));
    }), done.length ? h("details", { "data-key": "answered" }, h("summary", {}, many(done.length, "answer")), done.map(function (q) { return h("div", { cls: "part" }, h("p", { cls: "as-written" }, h("strong", {}, kit.inline(q.text))), h("p", { cls: "as-written" }, q.answer.text), h("p", { cls: "meta" }, q.answer.by + ", " + kit.clock(q.answer.at) + " · ", page(q.ref, q.about))); })) : null]),
      r.disagree.length ? card("Where a document and the code disagree", [r.disagree.map(function (x) { return h("div", { cls: "part" }, h("p", { cls: "as-written" }, x.at ? kit.spot(x.at) : h("strong", {}, x.source + (x.line ? ", line " + x.line : ""))), kit.facts([["It says", h("span", { cls: "as-written" }, x.says)], ["Found", h("span", { cls: "as-written" }, x.found)]])); })]) : null];
  }

  function show(d) {
    var r = d.last, sub = r ? "Scanned at commit " + r.commit + (r.behind ? ", " + many(r.behind, "commit") + " behind." : r.behind === 0 ? ", the newest one." : ".") : "Not scanned yet. The newest commit is " + d.commit + ".";
    return [kit.header([of.factory(), "Code"], "What KILN knows of the code", sub, [of.feed()]), of.tabs("code"), h("div", { cls: "halves" }, h("div", { cls: "stack" }, d.running ? runs(d) : start(d), report(d)), h("div", { cls: "stack" }, profile(d), questions(d)))];
  }
  function put(d) { clearTimeout(timer); if (d.running) timer = setTimeout(function () { soon(); }, 3000); if (begun) kit.refresh(kit.view, show(d)); else { begun = true; kit.place(show(d)); } }
  var read = function () { return kiln.get("/scan").then(put); }, soon = kit.live(read); again = function (now) { if (now) return read(); soon(); return Promise.resolve(); };
  read().catch(of.failed("Code")); kiln.again(function () { soon(); }); kiln.follow("/events", { snapshot: function () { soon(); }, message: function () { soon(); } });
})();
