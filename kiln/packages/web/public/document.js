// r63 T020 (designs g02, g05, g05b, g06): a gate's document in its parts. A person comments on a part, writes their own words, and answers the writer's questions. All of it is kept in KILN half a second after the last key,
// and goes out only with their move. This script shows and collects; which part is which, and what changed, KILN works out.
"use strict";
window.kilnDocument = function (kit, id, o) {
  var kiln = window.kiln, h = kit.h, many = kit.many, button = kit.button, note = kit.note, view = null, on = null, only = null, open = {}, rowsAt = {}, body = h("div", {}, h("p", {}, "Reading the document…")), counts = h("p", {}, "…"), state = h("p", { cls: "meta", role: "status" }), needs = h("ul", { cls: "gd-need" });
  var api = { changed: function () {}, note: null, view: function () { return view; }, sum: h("section", { cls: "card", "aria-label": "Before you decide" }, h("p", { cls: "section-label" }, "Before you decide"), needs), work: h("section", { cls: "card", "aria-label": "3. The work" }, h("p", { cls: "section-label" }, "3. The work"), body) };
  var link = function (text, go, key) { return h("button", { type: "button", cls: "gd-link", "data-key": key, on: { click: go } }, text); }, file = function () { return view.files.find(function (f) { return f.name === on; }); }, called = function (r) { return r.id || r.title || (r.question ? r.question.asks : "this part"); };

  // ── what is written is kept ──
  var line = Promise.resolve(), waiting = new Map(), failed = new Map();
  /** One after the other, so the last text is the one that stays. */
  function send(x) { var k = [x.kind, x.file, x.part].join("|"); state.textContent = "Keeping it…"; var p = line.then(function () { return kiln.post("/gate/draft", { gateId: id, kind: x.kind, file: x.file, part: x.part, text: x.text }); }).then(function (v) { failed.delete(k); kit.kept.write("gd:" + id + k, null); take(v); }, function (e) { failed.set(k, { x: x, e: e }); state.textContent = "Not kept: " + e.message + "."; throw e; }); line = p.catch(function () {}); return p; }
  function later(x) { var k = [x.kind, x.file, x.part].join("|"), had = waiting.get(k); if (had) clearTimeout(had.t); kit.kept.write("gd:" + id + k, x.text); waiting.set(k, { x: x, t: setTimeout(function () { waiting.delete(k); send(x).catch(function () {}); }, 500) }); }
  function now(x) { var k = [x.kind, x.file, x.part].join("|"), had = waiting.get(k); if (had) { clearTimeout(had.t); waiting.delete(k); } return send(x); }
  api.pending = function () { return waiting.size > 0; };
  /** Everything typed is in KILN, or it says what is not. A move is sent only after this. */
  api.flush = function () { var all = Array.from(waiting.values()); waiting.clear(); all.forEach(function (w) { clearTimeout(w.t); }); var again = Array.from(failed.values()); failed.clear(); return Promise.all(again.map(function (f) { return send(f.x); }).concat(all.map(function (w) { return send(w.x); }))).then(function () { return line; }); };
  window.addEventListener("beforeunload", function (e) { if (waiting.size || failed.size) { api.flush().catch(function () {}); e.preventDefault(); } });

  // ── one part ──
  function editor(r, kind, had, done) {
    var k = kind + "|" + on + "|" + r.key, f = on, unsaved = kit.kept.read("gd:" + id + k), t = h("textarea", { rows: kind === "words" ? String(Math.min(14, Math.max(3, had.split("\n").length + 1))) : "3", maxlength: kind === "words" ? "20000" : kind === "answer" ? "1000" : "4000", value: typeof unsaved === "string" ? unsaved : had, "data-key": k });
    var name = kind === "comment" ? "Your comment on " + called(r) : kind === "answer" ? "Your answer" : "Your words for " + called(r), item = function (text) { return { kind: kind, file: f, part: r.key, text: text }; }, close = function () { delete open[k]; again(r.key, k); };
    t.addEventListener("input", function () { later(item(t.value.trim() === "" ? null : t.value)); });
    t.addEventListener("keydown", function (e) { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); keep.click(); } });
    var keep = button("Keep", "secondary", function (e) { kit.run(e.currentTarget, function () { return now(item(t.value.trim() === "" ? null : t.value)); }, close); }), drop = button("Throw away", "quiet", function (e) { kit.run(e.currentTarget, function () { return now(item(null)); }, close); });
    return h("div", { cls: "gd-say" }, h("label", {}, h("span", { cls: "gd-who" }, name), t), h("div", { cls: "row" }, keep, drop), done);
  }
  function edit(r, kind) { var k = kind + "|" + on + "|" + r.key; open[k] = true; again(r.key); var t = body.querySelector("textarea[data-key=\"" + CSS.escape(k) + "\"]"); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
  function marked(list, mine) { return h("p", { cls: "gd-text" }, list.map(function (p) { return p.kind === "same" ? p.text : p.kind === "gone" ? (mine ? null : h("del", {}, p.text)) : h("ins", { cls: mine ? "gd-mine" : null }, p.text); })); }
  function saidBox(s, same) {
    return [h("div", { cls: "gd-say" }, h("p", { cls: "gd-who" }, s.who.charAt(0).toUpperCase() + s.who.slice(1) + ", round " + s.round), h("p", { cls: "as-written" }, s.text)),
      s.reply ? h("div", { cls: "gd-say gd-say--answer" }, h("p", { cls: "gd-who" }, "The writer"), h("p", { cls: "as-written" }, h("strong", {}, s.reply.state === "changed" ? "Changed." : "Not changed."), s.reply.says ? " " + s.reply.says.charAt(0).toUpperCase() + s.reply.says.slice(1) : ""), s.reply.state === "changed" && same ? h("p", { cls: "missing" }, h("span", { "aria-hidden": "true" }, "– "), "This part itself is the same as before.") : null) : h("p", { cls: "missing" }, h("span", { "aria-hidden": "true" }, "– "), "The writer did not answer this.")];
  }
  function ask(r, n) {
    var k = "answer|" + on + "|" + r.key, q = r.question, done = r.answer !== undefined ? r.answer : q.answer, own = r.answer !== undefined && q.options.indexOf(r.answer) < 0;
    return h("div", { cls: "gd-ask" + (done === null ? "" : " gd-ask--done"), role: "group", "aria-label": "Question " + n }, h("p", {}, h("strong", {}, "Question " + n + ". " + q.asks)), q.answer !== null && r.answer === undefined ? h("p", { cls: "as-written" }, "Answered: " + q.answer) : [
      h("div", { cls: "row" }, q.options.map(function (x, i) { return button(x + (i === 0 ? " (suggested)" : ""), "secondary", function (e) { kit.run(e.currentTarget, function () { delete open[k]; return now({ kind: "answer", file: on, part: r.key, text: r.answer === x ? null : x }); }); }, { "aria-pressed": String(r.answer === x), "data-key": k + "|" + i }); }), open[k] ? null : button(own ? "Change your answer…" : "Write an answer…", "quiet", function () { edit(r, "answer"); }, { "data-key": k + "|own" })),
      own && !open[k] ? h("p", { cls: "as-written" }, "Your answer: " + done) : null, open[k] ? editor(r, "answer", own ? r.answer : "") : null]);
  }
  function part(r, n) {
    if (r.kind === "question" && r.change !== "gone") return ask(r, n);
    var c = "comment|" + on + "|" + r.key, w = "words|" + on + "|" + r.key, gone = r.change === "gone", empty = r.kind === "section" && !r.text, title = r.title || (r.kind === "section" ? "" : ""), foot = [];
    if (!gone) {
      if (!open[c]) foot.push(link(r.comment !== undefined ? "Change the comment" : "Comment", function () { edit(r, "comment"); }, c));
      if (!open[w] && !(empty && r.level <= 1)) foot.push(link(r.mine ? "Change them again" : empty ? "Add something" : "Change the words", function () { edit(r, "words"); }, w));
      if (r.kind === "task" && !open[c]) { foot.push(link("Move", function () { ready(r, "Do this task before "); }, "move|" + c)); foot.push(link("Split", function () { ready(r, "Split this task: "); }, "split|" + c)); }
      if (r.mine && !open[w]) foot.unshift(h("span", {}, "You changed these words"), link("Undo", function () { now({ kind: "words", file: on, part: r.key, text: null }).then(function () { again(r.key); }, kit.trouble); }, "undo|" + w));
      if (r.kept) foot.push(h("span", {}, "Your words, kept"));
    }
    var text = r.mine ? marked(r.mine.pieces, true) : r.pieces && only ? marked(r.pieces) : r.kept ? h("div", { cls: "gd-kept" }, kit.text(r.blocks)) : r.text ? kit.text(r.blocks) : null, flag = r.change === "added" ? "Added" : gone ? "Taken out" : r.change === "changed" ? "Changed" : null;
    var head = r.id || title ? h(r.kind === "section" && r.level <= 2 ? "h3" : "h4", { cls: "gd-title" }, flag && view.round > 1 ? h("span", { cls: "gd-flag" }, flag) : null, r.id ? h("span", { cls: "gd-id" }, r.id) : null, title) : null;
    return h("div", { cls: "gd-part" + (gone ? " gd-part--gone" : "") + (r.kind === "section" && r.level <= 2 ? " gd-part--head" : "") }, head, text, (r.said || []).map(function (s) { return [saidBox(s, r.change === "same"), s.reply && s.reply.state === "kept" && !gone ? h("div", { cls: "row" }, h("a", { cls: "button button--secondary", href: o.roadmap }, "Put it on the roadmap"), open[c] ? null : button("I still want it here", "secondary", function () { edit(r, "comment"); }, { "data-key": "still|" + c })) : null]; }),
      open[c] ? editor(r, "comment", r.comment || "") : r.comment !== undefined ? h("div", { cls: "gd-say" }, h("p", { cls: "gd-who" }, "You, not sent yet"), h("p", { cls: "as-written" }, r.comment)) : null, open[w] ? editor(r, "words", r.mine ? r.mine.text : r.text) : null, foot.length ? h("div", { cls: "gd-foot" }, foot) : null);
  }
  /** The plan's writer keeps the numbers and what needs what in order, so a move or a split is said to them. */
  function ready(r, words) { var k = "comment|" + on + "|" + r.key; if (r.comment === undefined && !kit.kept.read("gd:" + id + k)) kit.kept.write("gd:" + id + k, words); edit(r, "comment"); }
  /** One part is built again. An editor that is open elsewhere is not touched. */
  function again(key, focus) { var had = rowsAt[key], r = had && file().rows.find(function (x) { return x.key === key && x.change !== "gone"; }); if (!r) return; var el = part(r, had.n); had.el.replaceWith(el); had.el = el; if (focus) { var f = el.querySelector("[data-key=\"" + CSS.escape(focus) + "\"]") || el.querySelector("button"); if (f) f.focus({ preventScroll: true }); } }

  // ── the whole ──
  var tabName = function (f) { return f.name + (f.counts.open ? " (" + many(f.counts.open, "question") + ")" : ""); };
  function draw() {
    var f = file(), n = 0, asks = [], rest = [], same = 0; rowsAt = {};
    f.rows.forEach(function (r) {
      var q = r.kind === "question" && r.change !== "gone", touched = r.change !== "same" || r.said || r.comment !== undefined || r.mine || r.kept; if (q) n++;
      if (r.change === "gone" && !only) return; if (only && !q && !touched) { if (r.kind !== "section") same++; return; } var el = part(r, n); if (r.change !== "gone") rowsAt[r.key] = { el: el, n: n };
      if (q) asks.push(el); else if (!(r.kind === "section" && /^open questions$/i.test(r.title) && !r.text)) rest.push(el);
    });
    var tab = function (x) { return h("button", { type: "button", cls: "gd-link", "aria-current": x.name === on ? "true" : null, "data-key": "file:" + x.name, on: { click: function () { on = x.name; only = x.since !== null; draw(); } } }, tabName(x)); }, show = function (words, yes) { return h("button", { type: "button", cls: "gd-link", "aria-pressed": String(only === yes), "data-key": "show:" + yes, on: { click: function () { only = yes; draw(); } } }, words); };
    var c = f.counts, what = [c.items ? many(c.items, "point") : null, c.tasks ? many(c.tasks, "task") : null].filter(Boolean).join(", "), at = document.activeElement && body.contains(document.activeElement) ? document.activeElement.getAttribute("data-key") : null;
    body.replaceChildren.apply(body, [view.files.length > 1 ? h("div", { cls: "gd-foot gd-files", role: "group", "aria-label": "The documents of this gate" }, view.files.slice().sort(function (x, y) { return (y.name === view.first) - (x.name === view.first); }).map(tab)) : null,
      h("div", { cls: "row row--between" }, h("h2", { cls: "doc-title" }, f.name + (view.round > 1 ? ", version " + view.round : "")), f.since !== null ? h("div", { cls: "gd-foot", role: "group", "aria-label": "Show" }, h("strong", {}, "Show:"), show("what changed", true), show("everything", false)) : what ? h("span", { cls: "side-note" }, what) : null),
      f.place ? h("p", {}, kit.spot(f.place)) : null, view.besides.length ? h("details", {}, h("summary", {}, many(view.besides.length, "more file") + " that this gate does not show"), h("p", {}, "They lie in the folder of this feature, and approving commits them too."), h("ul", {}, view.besides.map(function (p) { return h("li", { cls: "as-written" }, p); }))) : null].concat(f.loose.length ? [h("h3", { cls: "gd-title" }, "What was said about parts that are no longer here, or about another document"), f.loose.map(function (s) { return [h("p", { cls: "meta" }, s.title), saidBox(s)]; })] : [], asks, rest, only && same ? [note(many(same, "point") + " did not change.")] : [], only && !rest.length && !asks.length ? [h("p", {}, "Nothing in this document changed.")] : []).flat(Infinity).filter(Boolean));
    if (at) { var b = body.querySelector("[data-key=\"" + CSS.escape(at) + "\"]"); if (b) b.focus({ preventScroll: true }); }
  }
  var all = function (n) { return n === 2 ? "Both" : "All " + n; };
  function told() {
    var w = view.written, q = view.questions, r = view.replies, own = view.ownWords, li = function (mark, text) { return h("li", {}, h("span", { "aria-hidden": "true" }, mark), h("span", {}, text)); }, has = [w.comments ? many(w.comments, "comment") : null, w.words ? many(w.words, "changed part") : null, q.all ? (q.all - q.open) + " of " + many(q.all, "question") : null].filter(Boolean);
    counts.replaceChildren(h("strong", {}, has.length ? has.join(" · ") : "Nothing yet")); if (!waiting.size && !failed.size) state.textContent = w.comments + w.words + w.answers ? "Kept here when you close the page. Sent only with your move." : "What you write is kept here when you close the page. It is sent only with your move.";
    needs.replaceChildren.apply(needs, [q.all ? li(q.open ? "?" : "✓", q.open ? many(q.all, "question") + ", " + (q.all - q.open) + " answered" : (q.all === 1 ? "The question is" : all(q.all) + " questions are") + " answered") : li("✓", "No question is open"),
      r ? li(r.silent ? "!" : "✓", (r.silent ? r.silent + " of " + many(r.all, "comment") + " of the last round " + (r.silent === 1 ? "has" : "have") + " no answer" : (r.all === 1 ? "The comment" : all(r.all) + " comments") + " of the last round " + (r.all === 1 ? "has" : "have") + " an answer") + ": " + r.changed + " changed, " + r.kept + " not") : null].concat(own.changed.map(function (c) { return li("!", "The writer changed your own words at " + c.title + " (" + c.file + "). You wrote: “" + c.was + "”"); }), [own.kept ? li("✓", "Your own words from before are unchanged, in " + many(own.kept, "part")) : null, w.comments + w.words ? li("●", "You have " + [w.comments ? many(w.comments, "comment") : null, w.words ? "changed " + many(w.words, "part") : null].filter(Boolean).join(" and ") + ", not sent yet") : null]).filter(Boolean)); view.files.forEach(function (f) { var b = body.querySelector("[data-key=\"" + CSS.escape("file:" + f.name) + "\"]"); if (b) b.textContent = tabName(f); }); api.changed();
  }
  function take(v) { var before = view; view = v; if (!before) { on = v.first; only = file().since !== null; draw(); } else file().rows.forEach(function (r) { var was = before.files.find(function (f) { return f.name === on; }).rows.find(function (x) { return x.key === r.key; }); if (r.change !== "gone" && JSON.stringify(was) !== JSON.stringify(r) && rowsAt[r.key] && !rowsAt[r.key].el.querySelector("textarea")) { var at = document.activeElement, k = rowsAt[r.key].el.contains(at) ? at.getAttribute("data-key") : null; again(r.key, k); } }); told(); }
  api.yours = function (whole) { api.note = whole; return kit.card("Your answers", [counts, state, h("label", { cls: "field" }, h("span", {}, "For the whole document (not needed)"), whole)]); };
  /** Read again from KILN. What is typed at this moment stays. */
  api.load = function () { return kiln.get("/gate/document", { id: id }).then(function (v) { var typed = body.querySelector("textarea"); if (view && !typed) { view = v; if (!v.files.some(function (f) { return f.name === on; })) on = v.first; draw(); told(); } else take(v); }, function (e) { body.replaceChildren(h("p", { cls: "missing" }, "The document cannot be shown: " + e.message + ".")); }); };
  return api;
};
