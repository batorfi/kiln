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
    var f = r.file || on, k = kind + "|" + f + "|" + r.key, unsaved = kit.kept.read("gd:" + id + k), t = h("textarea", { rows: kind === "words" ? String(Math.min(14, Math.max(3, had.split("\n").length + 1))) : "3", maxlength: kind === "words" ? "20000" : kind === "answer" ? "1000" : "4000", value: typeof unsaved === "string" ? unsaved : had, "data-key": k });
    var name = kind === "comment" ? "Your comment on " + called(r) : kind === "answer" ? "Your answer" : "Your words for " + called(r), item = function (text) { return { kind: kind, file: f, part: r.key, text: text }; }, close = function () { delete open[k]; if (r.file) talk(k); else again(r.key, k); };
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
      if (r.mine && !open[w]) foot.unshift(h("span", {}, "You changed these words." + (unread(r) ? " " + judge(true) + " has not seen them." : "")), link("Undo", function () { now({ kind: "words", file: on, part: r.key, text: null }).then(function () { again(r.key); }, kit.trouble); }, "undo|" + w), unread(r) && o.look ? link("Ask " + judge() + " to look again", o.look, "look|" + w) : null);
      if (r.kind === "section" && /^alternatives\b/i.test(r.title) && !open[c]) foot.push(link("I prefer another one", function () { ready(r, "I prefer this alternative: "); }, "prefer|" + c));
      if (r.kept) foot.push(h("span", {}, "Your words, kept"));
    }
    var text = r.mine ? marked(r.mine.pieces, true) : r.pieces && only ? marked(r.pieces) : r.kept ? h("div", { cls: "gd-kept" }, kit.text(r.blocks)) : r.text ? kit.text(r.blocks) : null, flag = r.change === "added" ? "Added" : gone ? "Taken out" : r.change === "changed" ? "Changed" : null;
    var head = r.id || title ? h(r.kind === "section" && r.level <= 2 ? "h3" : "h4", { cls: "gd-title" }, flag && file().since !== null ? h("span", { cls: "gd-flag" }, flag) : null, r.id ? h("span", { cls: "gd-id" }, r.id) : null, title) : null;
    return h("div", { cls: "gd-part" + (gone ? " gd-part--gone" : "") + (r.kind === "section" && r.level <= 2 ? " gd-part--head" : "") }, head, text, (r.said || []).map(function (s) { return [saidBox(s, r.change === "same"), s.reply && s.reply.state === "kept" && !gone ? h("div", { cls: "row" }, h("a", { cls: "button button--secondary", href: o.roadmap }, "Put it on the roadmap"), open[c] ? null : button("I still want it here", "secondary", function () { edit(r, "comment"); }, { "data-key": "still|" + c })) : null]; }),
      open[c] ? editor(r, "comment", r.comment || "") : r.comment !== undefined ? h("div", { cls: "gd-say" }, h("p", { cls: "gd-who" }, "You, not sent yet"), h("p", { cls: "as-written" }, r.comment)) : null, open[w] ? editor(r, "words", r.mine ? r.mine.text : r.text) : null, foot.length ? h("div", { cls: "gd-foot" }, foot) : null);
  }
  /** The plan's writer keeps the numbers and what needs what in order, so a move or a split is said to them. */
  function ready(r, words) { var k = "comment|" + on + "|" + r.key; if (r.comment === undefined && !kit.kept.read("gd:" + id + k)) kit.kept.write("gd:" + id + k, words); edit(r, "comment"); }
  /** One part is built again. An editor that is open elsewhere is not touched. */
  function again(key, focus) { var had = rowsAt[key], r = had && file().rows.find(function (x) { return x.key === key && x.change !== "gone"; }); if (!r) return; var el = part(r, had.n); had.el.replaceWith(el); had.el = el; if (focus) { var f = el.querySelector("[data-key=\"" + CSS.escape(focus) + "\"]") || el.querySelector("button"); if (f) f.focus({ preventScroll: true }); } }

  var judge = function (first) { var n = o.objections ? o.objections.judge : "judge"; return (first ? "The " : "the ") + n; };
  /** What the judge read is not what stands here now. */
  var unread = function (r) { return !!view.unseen && view.unseen.some(function (u) { return u.file === on && u.part === r.key; }); };

  // ── the drawings (design g04). Each one is a page that a model wrote: it stands in a frame that runs no script, loads nothing and cannot reach this page (R19) ──
  var phone = false, marks = {}, said = h("div", {}), SIZE = function () { return phone ? 390 : 1280; };
  function screen(d, n) {
    var W = SIZE(), frame = h("iframe", { cls: "gd-frame", title: "Drawing: " + d.title, tabindex: "-1", referrerpolicy: "no-referrer" }), layer = h("div", { cls: "gd-marks" }), box = h("div", { cls: "gd-screen" + (phone ? " gd-screen--phone" : "") });
    frame.setAttribute("sandbox", ""); frame.src = kiln.api("/gate/drawing") + "?" + new URLSearchParams({ id: id, name: d.name, digest: d.digest }); frame.style.width = W + "px"; frame.style.height = "800px";
    var press = h("button", { type: "button", cls: "gd-press", "aria-label": "Comment on " + d.title + ". With the mouse: on the place that you press", "data-key": "press:" + d.name, on: { click: function (e) { var b = press.getBoundingClientRect(), at = function (x, from, size) { return Math.max(0, Math.min(100, Math.round((x - from) / size * 100))); }; write(d, e.detail === 0 ? "screen" : (phone ? "phone:" : "at:") + at(e.clientX, b.left, b.width) + "," + at(e.clientY, b.top, b.height)); } } });
    box.append(frame, press, layer); marks[d.name] = layer; new ResizeObserver(function () { var s = box.clientWidth / W; if (s > 0) { frame.style.transform = "scale(" + s + ")"; box.style.height = Math.round(800 * s) + "px"; } }).observe(box);
    var flag = d.change === "added" ? "New" : d.change === "changed" ? "Changed" : null;
    return h("figure", { cls: "gd-drawing" }, box, h("figcaption", {}, h("strong", {}, n + ". " + d.title), flag ? [" ", h("span", { cls: "gd-flag" }, flag)] : null, h("span", { cls: "gd-foot" }, link("Comment on the whole screen", function () { write(d, "screen"); }, "whole:" + d.name), h("a", { href: frame.src, target: "_blank", rel: "noreferrer noopener" }, "Open it large"))));
  }
  function write(d, part) { var k = "comment|" + d.name + "|" + part; open[k] = true; talk(); var t = said.querySelector("textarea[data-key=\"" + CSS.escape(k) + "\"]"); if (t) { t.focus(); t.scrollIntoView({ block: "nearest" }); } }
  /** The comments under the drawings, and their numbers on them. The frames stay as they are. */
  function talk(focus) {
    var n = 0, out = []; view.drawings.forEach(function (d) {
      var layer = marks[d.name], list = d.comments.slice(); if (layer) layer.replaceChildren();
      Object.keys(open).forEach(function (k) { var p = k.split("|"); if (p[0] === "comment" && p[1] === d.name && !list.some(function (c) { return c.part === p[2]; })) { var m = /^(at|phone):(\d+),(\d+)$/.exec(p[2]); list.push({ part: p[2], text: "", at: m ? { x: +m[2], y: +m[3], phone: m[1] === "phone" } : null }); } });
      d.said.forEach(function (s) { out.push(h("p", { cls: "meta" }, d.title), saidBox(s, d.change === "same")); });
      list.forEach(function (c) {
        n++; var k = "comment|" + d.name + "|" + c.part, about = n + " · " + d.title + (c.at ? ", at the place with this number" + (c.at.phone ? " on a phone" : phone ? " on a computer" : "") : ""), r = { key: c.part, file: d.name, id: null, title: d.title };
        if (layer && c.at && Boolean(c.at.phone) === phone) { var m = h("span", { cls: "gd-mark", "aria-hidden": "true" }, String(n)); m.style.left = c.at.x + "%"; m.style.top = c.at.y + "%"; layer.append(m); }
        out.push(open[k] ? h("div", {}, h("p", { cls: "meta" }, about), editor(r, "comment", c.text)) : h("div", { cls: "gd-say" }, h("p", { cls: "gd-who" }, about + " · you, not sent yet"), h("p", { cls: "as-written" }, c.text), h("div", { cls: "gd-foot" }, link("Change the comment", function () { write(d, c.part); }, k))));
      });
    });
    said.replaceChildren.apply(said, out); if (focus) { var f = said.querySelector("[data-key=\"" + CSS.escape(focus) + "\"]") || body.querySelector(".gd-press"); if (f) f.focus({ preventScroll: true }); }
  }
  function screens() {
    if (!view.drawings.length) return null; marks = {};
    var how = function (words, yes) { return h("button", { type: "button", cls: "gd-link", "aria-pressed": String(phone === yes), "data-key": "size:" + yes, on: { click: function () { phone = yes; draw(); } } }, words); };
    var all = h("section", { "aria-label": "The drawings" }, h("div", { cls: "row row--between" }, h("p", {}, "Press a place in a screen to comment on it."), h("div", { cls: "gd-foot", role: "group", "aria-label": "Width" }, how("On a computer", false), how("On a phone", true))), h("div", { cls: "gd-screens" }, view.drawings.map(function (d, i) { return screen(d, i + 1); })), said); talk(); return all;
  }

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
      h("div", { cls: "row row--between" }, h("h2", { cls: "doc-title" }, f.name + (view.round > 1 && f.since !== 0 ? ", version " + view.round : "") + (view.drawings.length ? ", and " + many(view.drawings.length, "screen") : "")), f.since !== null ? h("div", { cls: "gd-foot", role: "group", "aria-label": "Show" }, h("strong", {}, "Show:"), show("what changed", true), show("everything", false)) : what ? h("span", { cls: "side-note" }, what) : null),
      f.place ? h("p", {}, kit.spot(f.place)) : null, view.besides.length ? h("details", {}, h("summary", {}, many(view.besides.length, "more file") + " that this gate does not show"), h("p", {}, "They lie in the folder of this feature, and approving commits them too."), h("ul", {}, view.besides.map(function (p) { return h("li", { cls: "as-written" }, p); }))) : null].concat([screens()], f.loose.length ? [h("h3", { cls: "gd-title" }, "What was said about parts that are no longer here, or about another document"), f.loose.map(function (s) { return [h("p", { cls: "meta" }, s.title), saidBox(s)]; })] : [], asks, rest, only && same ? [note(many(same, "point") + " did not change.")] : [], only && !rest.length && !asks.length ? [h("p", {}, "Nothing in this document changed.")] : []).flat(Infinity).filter(Boolean));
    if (at) { var b = body.querySelector("[data-key=\"" + CSS.escape(at) + "\"]"); if (b) b.focus({ preventScroll: true }); }
  }
  var all = function (n) { return n === 2 ? "Both" : "All " + n; };
  function told() {
    var w = view.written, q = view.questions, r = view.replies, own = view.ownWords, li = function (mark, text) { return h("li", {}, h("span", { "aria-hidden": "true" }, mark), h("span", {}, text)); }, has = [w.comments ? many(w.comments, "comment") : null, w.words ? many(w.words, "changed part") : null, q.all ? (q.all - q.open) + " of " + many(q.all, "question") : null].filter(Boolean);
    counts.replaceChildren(h("strong", {}, has.length ? has.join(" · ") : "Nothing yet")); if (!waiting.size && !failed.size) state.textContent = w.comments + w.words + w.answers ? "Kept here when you close the page. Sent only with your move." : "What you write is kept here when you close the page. It is sent only with your move.";
    needs.replaceChildren.apply(needs, (o.objections ? window.kilnObjections.summary(kit, o.objections) : []).concat([q.all ? li(q.open ? "?" : "✓", q.open ? many(q.all, "question") + ", " + (q.all - q.open) + " answered" : (q.all === 1 ? "The question is" : all(q.all) + " questions are") + " answered") : li("✓", "No question is open"),
      r ? li(r.silent ? "!" : "✓", (r.silent ? r.silent + " of " + many(r.all, "comment") + " of the last round " + (r.silent === 1 ? "has" : "have") + " no answer" : (r.all === 1 ? "The comment" : all(r.all) + " comments") + " of the last round " + (r.all === 1 ? "has" : "have") + " an answer") + ": " + r.changed + " changed, " + r.kept + " not") : null].concat(own.changed.map(function (c) { return li("!", "The writer changed your own words at " + c.title + " (" + c.file + "). You wrote: “" + c.was + "”"); }), [view.unseen && view.unseen.length ? li("!", judge(true) + " has not seen " + many(view.unseen.length, "part") + " as it stands now: ".replace("it stands", view.unseen.length === 1 ? "it stands" : "they stand") + view.unseen.slice(0, 5).map(function (u) { return u.title + (view.files.length > 1 || u.file !== view.first ? " (" + u.file + ")" : ""); }).join(", ") + (view.unseen.length > 5 ? " …" : "")) : null, own.kept ? li("✓", "Your own words from before are unchanged, in " + many(own.kept, "part")) : null, w.comments + w.words ? li("●", "You have " + [w.comments ? many(w.comments, "comment") : null, w.words ? "changed " + many(w.words, "part") : null].filter(Boolean).join(" and ") + ", not sent yet") : null])).filter(Boolean)); view.files.forEach(function (f) { var b = body.querySelector("[data-key=\"" + CSS.escape("file:" + f.name) + "\"]"); if (b) b.textContent = tabName(f); }); api.changed();
  }
  function take(v) { var before = view; view = v; if (!before) { on = v.first; only = file().since !== null; draw(); } else file().rows.forEach(function (r) { var was = before.files.find(function (f) { return f.name === on; }).rows.find(function (x) { return x.key === r.key; }); if (r.change !== "gone" && JSON.stringify(was) !== JSON.stringify(r) && rowsAt[r.key] && !rowsAt[r.key].el.querySelector("textarea")) { var at = document.activeElement, k = rowsAt[r.key].el.contains(at) ? at.getAttribute("data-key") : null; again(r.key, k); } }); if (before && JSON.stringify(before.drawings) !== JSON.stringify(v.drawings) && !said.querySelector("textarea")) talk(); told(); }
  api.yours = function () { return kit.card("Your answers", [counts, state]); };
  /** Read again from KILN. What is typed at this moment stays. */
  api.load = function () { return kiln.get("/gate/document", { id: id }).then(function (v) { var typed = body.querySelector("textarea"); if (view && !typed) { view = v; if (!v.files.some(function (f) { return f.name === on; })) on = v.first; draw(); told(); } else take(v); }, function (e) { body.replaceChildren(h("p", { cls: "missing" }, "The document cannot be shown: " + e.message + ".")); }); };
  return api;
};

// r63 T027 (designs g03 and g-moves): what a judge objects to, with both sides, and the reason that an approval over it needs.
window.kilnObjections = {
  summary: function (kit, x) {
    var h = kit.h, n = x.open.length, m = x.done.length, li = function (mark, text) { return h("li", {}, h("span", { "aria-hidden": "true" }, mark), h("span", {}, text)); };
    return [n ? li("!", [n === 1 ? "One objection of the " + x.judge + " is open. " : n + " objections of the " + x.judge + " are open. ", h("button", { type: "button", cls: "gd-link", on: { click: function () { var b = document.getElementById("objections"); if (b) { b.scrollIntoView({ block: "start" }); b.focus({ preventScroll: true }); } } } }, "Read both sides")]) : li("✓", m ? "No objection is open. " + (m === 1 ? "One is" : m + " are") + " settled" : "The " + x.judge + " objects to nothing"), n && m ? li("✓", (m === 1 ? "Another one is" : m + " others are") + " settled") : null, x.looking ? li("●", "The " + x.judge + " reads it again now") : null];
  },
  /** `right(n, who)`: the person says who is right about an open one. */
  box: function (kit, x, o) {
    var h = kit.h, up = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); }, say = function (who, text, answer) { return h("div", { cls: "gd-say" + (answer ? " gd-say--answer" : "") }, h("p", { cls: "gd-who" }, up(who)), h("p", { cls: "as-written" }, text)); };
    var one = function (e, old) {
      var open = e.state === "open" && !old;
      return h("div", { cls: "gd-part" }, h("div", { cls: "row row--between" }, h("h3", { cls: "gd-title" }, h("span", { cls: "gd-id" }, "O" + e.n), e.title), open ? kit.pill("wait", "●", "Open") : e.state === "settled" ? kit.pill("ok", "✓", "Settled") : kit.pill("quiet", "!", "Approved over")), old ? h("p", { cls: "meta" }, "At " + e.gate + ", round " + e.round) : null,
        say(e.by, e.text || e.title + "."), e.answer ? say(e.answer.who, (e.answer.state === "changed" ? "Changed. " : "I keep it. ") + up(e.answer.says || ""), true) : null, e.answer && e.answer.same ? h("p", { cls: "missing" }, h("span", { "aria-hidden": "true" }, "– "), "The document itself did not change.") : null, e.looked && (e.looked.says || e.looked.state === "stays") ? say(e.by + ", after the answer", (e.looked.state === "settled" ? "It is settled. " : "It stays. ") + (e.looked.says || "")) : null, (e.spots || []).map(function (p) { return h("div", {}, p.seal ? kit.spot(p) : h("p", { cls: "meta" }, p.missing)); }), e.reason ? say(e.reason.who + (o.decide ? ", not agreeing with it" : ", who approved it all the same"), e.reason.text, true) : null, open && o.decide ? o.decide(e) : null,
        open && o.right ? [h("div", { cls: "row row--gap" }, x.writer ? kit.button("The " + (e.answer ? e.answer.who : x.writer) + " is right", "secondary", function () { o.right(e, "writer"); }, { "data-key": "right:w" + e.n }) : null, kit.button("The " + e.by + " is right", "secondary", function () { o.right(e, "judge"); }, { "data-key": "right:j" + e.n })), kit.note("If you approve while it is open, your reason goes with it to every later step, and to Code review and Merge.")] : null);
    };
    var none = !x.open.length && !x.done.length && !x.before.length && !x.unseenThen.length; if (none && !x.failed && !x.looking) return null;
    return h("div", { id: "objections", tabindex: "-1", role: "group", "aria-label": "Objections" }, x.looking ? h("p", { role: "status" }, "The " + x.judge + " reads it again now. This page says when that is done.") : null, x.failed ? h("p", { cls: "missing" }, h("span", { "aria-hidden": "true" }, "– "), "The " + x.judge + " could not look again: " + x.failed + ".") : null, x.open.concat(x.done).map(function (e) { return one(e); }), x.before.length ? [h("h3", {}, "Approved over an objection at an earlier gate"), x.before.map(function (e) { return one(e, true); })] : null, x.unseenThen.length ? [h("h3", {}, "Approved without a judge’s reading"), h("ul", {}, x.unseenThen.map(function (u) { return h("li", {}, u.gate + ": " + u.parts.join("; ")); }))] : null);
  },
  /** A field for each open objection. `read` gives what the approval sends, or null when one is empty. */
  reasons: function (kit, id, x) {
    var h = kit.h, all = (x ? x.open : []).map(function (e) { var k = "why:" + id + ":" + e.n, t = h("textarea", { rows: "3", maxlength: "2000", required: true, value: kit.kept.read(k) || "", "data-key": "why:" + e.n }); t.addEventListener("input", function () { kit.kept.write(k, t.value); }); return { e: e, t: t, k: k }; });
    return { any: all.length > 0, el: h("div", {}, all.map(function (a) { return h("div", {}, h("p", { cls: "as-written" }, "“" + a.e.title + "”"), h("label", { cls: "field" }, h("span", {}, "Why do you accept it? (needed)"), a.t)); }), all.length ? kit.note("Shown again at every later gate, also at Merge.") : null), fill: function () { all.forEach(function (a) { var w = kit.kept.read(a.k) || ""; if (a.t.value !== w) a.t.value = w; }); }, full: function () { return all.every(function (a) { return a.t.value.trim() !== ""; }); }, first: function (n) { var a = all.find(function (a) { return n ? a.e.n === n : a.t.value.trim() === ""; }); if (a) { a.t.focus(); a.t.scrollIntoView({ block: "nearest" }); } }, read: function () { return all.map(function (a) { return { n: a.e.n, reason: a.t.value.trim() }; }); }, done: function () { all.forEach(function (a) { kit.kept.write(a.k, null); }); }, fields: all.map(function (a) { return a.t; }) };
  },
};
