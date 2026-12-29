// r69 (designs w1 to w10; contracts/watching.md): one step, live and afterwards: what it reads, writes and runs, how near it is to a limit, a word to it, and stopping it.
// It asks once a second while the step works and the page is seen, and only for what is new. What is read by a person stays under their eyes: lines are only added below. Every text is set as text.
"use strict";
(function () {
  var kiln = window.kiln, kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, note = kit.note, button = kit.button, field = kit.field, many = kit.many, kept = kit.kept, of = window.kilnFactory(kit), a = of.a, to = of.to, track = window.kilnTrack(kit);
  var parts = location.hash.replace(/^#\/?/, "").split("/"), unit = Number(parts[0]), name = ""; try { name = decodeURIComponent(parts[1] || ""); } catch (e) { /* no such name */ }
  var LEFT = "[left out: it looks like a key]", big = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); }, code = function (t) { return h("code", {}, t); }, wordsIn = function (t) { return t.split(/\s+/).filter(Boolean).length; }, span = track.span, meta = function () { return h("span", { cls: "meta" }, Array.prototype.slice.call(arguments)); };
  var stepAt = function (u) { return to("step#/" + u + (name ? "/" + encodeURIComponent(name) : "")); }, day = function (at) { return new Date(at).toLocaleDateString([], { day: "numeric", month: "long" }); }, hour = function (at) { return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); };
  var replies = function (n) { return many(n, "reply", "replies"); };

  // ── how one thing looks ──
  /** Names and strong words inside a line. */
  function marked(t) { return t.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).map(function (x) { return /^`[^`]+`$/.test(x) ? code(x.slice(1, -1)) : /^\*\*[^*]+\*\*$/.test(x) ? h("strong", {}, x.slice(2, -2)) : x; }); }
  /** A text that a model wrote. Of its marks only titles, names and strong words are shown, so nothing in it can look like a part of KILN. */
  function written(text, live) { return h("div", { cls: "written" + (live ? " written--live" : "") }, text.trim().split(/\n\s*\n/).map(function (p) { var t = /^#{1,6}\s+([^\n]+)\n?([\s\S]*)$/.exec(p.trim()) || /^\*\*([^*\n]+)\*\*[ \t]*(?:\n([\s\S]*))?$/.exec(p.trim()); return t ? [h("p", { cls: "written__title" }, marked(t[1])), (t[2] || "").trim() ? h("p", {}, marked(t[2].trim())) : null] : h("p", {}, marked(p)); })); }
  function lines(rows, label, prose) { return h("pre", { cls: "lines" + (prose ? " lines--prose" : ""), tabindex: "0", "aria-label": label }, rows.map(function (r) { return h("span", { cls: r.is }, (r.is === "new" ? "+ " : r.is === "gone" ? "- " : "  ") + r.text); })); }
  var plain = function (text, label) { return h("pre", { cls: "lines", tabindex: "0", "aria-label": label }, text.replace(/\n+$/, "").split("\n").map(function (t) { return h("span", {}, t); })); };
  var more = function (words, what, open, cls) { return h("details", { open: Boolean(open), cls: cls }, h("summary", {}, words), what); };
  /** While it thinks only the newest of it: some models say pages. */
  var latest = function (text) { if (text.length <= 1500) return null; var at = text.indexOf("\n\n", text.length - 1500); return text.slice(at < 0 || at > text.length - 200 ? text.length - 1500 : at).trim(); };
  var thinks = function (text) { return [h("div", { cls: "thought" }, Array.from(written(text).childNodes)), h("p", { cls: "meta" }, "The model’s own account. KILN has not checked it.")]; };
  /** An entry of the course: its sign, one sentence, what more there is to see, and its kind for the choice above. */
  function entry(o) { return { at: o.at, kind: o.kind || null, say: o.say, el: h("li", { cls: o.look ? "course__" + o.look : null }, h("span", { cls: "course__sign", "aria-hidden": "true" }, o.sign), h("div", { cls: "course__what" }, o.what), h("time", {}), h("div", { cls: "course__more" }, o.more || null)) }; }
  var withoutKey = function (l, text) { return l.left && text.indexOf(LEFT) < 0 ? h("p", { cls: "meta" }, "Something in it is not shown here, because it looks like a key.") : null; };

  function course(host) {
    var list = h("ol", { cls: "course" }), all = [], reads = null, live = null, liveIs = "", from = null, one = {}, restricted = false, sign = null, output = "", v = null;
    host.append(list);
    function put(o) { var e = entry(o); all.push(e); reads = null; e.el.querySelector("time").textContent = when(e.at); if (live) list.insertBefore(e.el, live); else list.append(e.el); return e; }
    var when = function (at) { return v.works || v.ended === null ? hour(at) : span(at - from); };
    function given(at) { var g = v.given.filter(function (x, i, l) { return l.findIndex(function (y) { return y.name === x.name; }) === i; }); if (!g.length) return; put({ at: at, sign: "◇", what: ["Was given ", meta(many(g.length, "thing"))], more: more(g.slice(0, 3).map(function (x) { return x.name; }).join(", ") + (g.length > 3 ? " and " + (g.length - 3) + " more" : ""), h("ul", { cls: "plain-list" }, g.map(function (x) { return h("li", {}, x.name + (x.version ? ", version " + x.version : "")); }))) }); }
    function read(l) {
      if (l.restricted) restricted = true; var last = all[all.length - 1]; if (!reads || reads !== last) { reads = { files: [], e: null }; var e = put({ at: l.at, kind: "read", sign: "▤", what: "" }); e.files = []; reads = e; }
      reads.files.push(l); var f = reads.files, shown = function (x) { return x.restricted ? h("span", {}, "a restricted page ", meta("its name and text are not shown here")) : [code(x.path || ""), x.failed ? meta(" it is not there") : x.lines ? meta(" " + many(x.lines, "line")) : null]; };
      reads.el.querySelector(".course__what").replaceChildren.apply(reads.el.querySelector(".course__what"), h("p", {}, "Read ", f.length < 4 ? f.map(function (x, i) { return [i === 0 ? "" : i === f.length - 1 ? " and " : ", ", shown(x)]; }) : [shown(f[0]), ", ", shown(f[1]), " and " + (f.length - 2) + " more"]).childNodes);
      reads.say = "Read " + many(f.length, "file"); var m = reads.el.querySelector(".course__more"), open = m.querySelector("details[open]"); m.replaceChildren(); if (f.length > 3) m.append(more("One by one", h("ul", { cls: "plain-list" }, f.map(function (x) { return h("li", {}, shown(x)); })), open));
    }
    function reply(l) {
      if (l.failed) { put({ at: l.at, look: "bad", sign: "✕", what: ["A reply was broken off ", meta("after " + span(l.ms))], more: l.text ? more("What was written until then", written(l.text)) : null }); return; }
      if (l.quiet || l.held && v.judge && !v.decided) return;
      if (l.think || l.thought >= 1000) put({ at: l.at, sign: "…", what: l.thought >= 1000 ? "Thought for " + span(l.thought) : "Thought", more: l.think ? more("What the model says about it", [thinks(l.think), withoutKey(l, l.think + l.text)], false) : h("p", { cls: "meta" }, "This model does not say about what.") });
      if (l.text.trim()) put({ at: l.at, sign: "“", say: "It said something", what: l.text.length > 700 ? ["Said ", meta(many(wordsIn(l.text), "word"))] : "Said", more: l.text.length > 700 ? more(l.text.trim().replace(/\s+/g, " ").slice(0, 120) + "…", written(l.text)) : [written(l.text), withoutKey(l, l.text)] });
    }
    function take(l) {
      if (from === null) from = v.began || l.at;
      switch (l.k) {
        case "begin": if (!all.length) given(l.at); else put({ at: l.at, look: "warn", sign: "↻", what: "KILN was stopped meanwhile. It goes on from there." }); return;
        case "ask": one = { n: l.n, think: "", text: "", files: [] }; sign = null; return;
        case "think": one.think = (one.think || "") + l.add; return;
        case "text": one.text = (one.text || "") + l.add; return;
        case "file": one.path = l.path; one.file = one.wrote === l.path ? one.file + l.add : l.add; one.wrote = l.path; return;
        case "sign": sign = l; return;
        case "reply": one = {}; sign = null; reply(l); return;
        case "read": read(l); return;
        case "search": put({ at: l.at, kind: "read", sign: "⌕", say: "Searched", what: l.restricted ? "Searched among pages of which some are restricted" : [l.words === undefined ? "Looked at the list of files" : "Searched for “" + l.words + "”", l.in ? [" in ", code(l.in)] : null, " ", meta(l.found === 0 ? "nothing found" : many(l.found, "place"))], more: l.files && l.files.length ? more("Where", h("ul", { cls: "plain-list" }, l.files.map(function (f) { return h("li", {}, code(f)); }))) : null }); return;
        case "change": { var fresh = l.less === 0 && l.more > 0 && l.lines.every(function (x) { return x.is !== null; }), n = [l.more ? many(l.more, "line") + " more" : null, l.less ? l.less + " fewer" : null].filter(Boolean).join(", "); put({ at: l.at, kind: "changed", sign: "✎", say: (fresh ? "Wrote " : "Changed ") + (l.path || "a restricted file"), what: [fresh ? "Wrote " : "Changed ", l.path ? code(l.path) : "a restricted file", " ", meta(l.restricted ? "its text is not shown here" : n)], more: l.lines.length ? [more("See the lines", [/\.md$/.test(l.path || "") && fresh ? written(l.lines.map(function (x) { return x.text; }).join("\n")) : lines(l.lines, "Lines of " + (l.path || "the file"), /\.md$/.test(l.path || "")), l.cut ? h("p", { cls: "meta" }, "There is more than this. The whole file stands in the copy.") : null], l.lines.length <= 16), withoutKey(l, JSON.stringify(l.lines))] : null }); return; }
        case "run": output = ""; return;
        case "said": output = (output + l.add).slice(-20000); return;
        case "ran": { output = ""; var ok = l.exit === 0; put({ at: l.at, kind: "ran", look: ok ? "good" : "bad", sign: ok ? "✓" : "✕", say: "KILN ran " + l.text + ": " + (ok ? "passed" : "failed"), what: ["KILN ran ", code(l.text), ": ", h("strong", {}, ok ? "passed" : l.ended === "stopped" ? "stopped" : l.ended ? "ended" : "failed" + (l.exit === null ? "" : ", exit " + l.exit)), " ", meta((l.ended && l.ended !== "stopped" ? l.ended + ", " : "") + span(l.ms))], more: l.output.trim() ? [more("The end of its output", plain(l.output, "Output of " + l.text), !ok), withoutKey(l, l.output)] : null }); return; }
        case "tool": put({ at: l.at, look: l.failed ? "warn" : null, sign: "⚙", what: ["Used " + l.name, l.failed ? meta(" it was refused, or it failed") : null] }); return;
        case "word": { var w = v.words[l.entry]; if (w) put({ at: l.at, look: "me", sign: w.by === "you" ? "Y" : big(w.by).charAt(0), say: "Your word was read", what: [h("p", {}, h("strong", {}, big(w.by) + ": "), h("span", { cls: "as-written" }, w.text)), h("p", { cls: "meta" }, "Read before reply " + l.n)] }); return; }
        case "decided": if (v.decided) put({ at: l.at, look: l.verdict === "approve" ? "good" : "warn", sign: l.verdict === "approve" ? "✓" : "!", what: h("strong", {}, l.verdict === "approve" ? "Approves" : l.verdict === "objection" ? "Objects" + (v.findings.length ? ", with " + many(v.findings.length, "finding") : "") : "Says neither yes nor no"), more: v.findings.length ? h("ol", { cls: "plain-list" }, v.findings.map(function (f) { return h("li", {}, h("p", { cls: "as-written" }, f)); })) : null }); return;
        case "gap": put({ at: l.at, look: "warn", sign: "…", what: l.why === "long" ? "From here on only names, times and numbers stand here: the step has written very much." : "Something is missing here: it could not be written down." }); return;
        case "end": put({ at: l.at, look: l.how === "done" ? "good" : "bad", sign: l.how === "done" ? "✓" : "!", say: l.how === "done" ? "Finished" : "Stopped", what: h("strong", {}, l.how === "done" ? "Finished" : l.how === "stopped" ? "Stopped by " + (v.stoppedBy || String(l.by || "").replace(/^[^@]*@/, "")) : "Stopped" + (l.why ? ": " + l.why : "")), more: l.how !== "done" && v.running && v.tries.length && v.tries[v.tries.length - 1].now ? h("p", {}, a(to(""), "See the ways on")) : null }); return;
        default: return;
      }
    }
    /** What it does just now. It is the last entry, and the only one that changes. */
    function now() {
      var n = v.works ? v.now : null, box = null; if (!n) { if (live) { live.remove(); live = null; liveIs = ""; } return; }
      var what, below = null, is = n.does, close = Date.now() - n.since > 5000;
      if (n.does === "waits") { what = h("strong", {}, "Waits"); below = h("p", {}, n.for === "person" ? ["for your yes to a command. ", a(to(""), "Look at it")] : n.for === "money" ? "The money of the feature is used up. You can raise the limit beside this." : n.for === "host" ? "for the host of its model, which is busy. KILN asks again by itself" + (n.again > Date.now() ? ", in " + span(n.again - Date.now()) : "") + "." : "for its turn: another step uses the model."); }
      else if (n.does === "judges") { what = h("strong", {}, "Judges"); below = h("p", { cls: "meta" }, "Its words are shown once it has decided. Until then nobody reads them, so that nobody leans on it."); }
      else if (n.does === "runs") { var t = output.replace(/\n+$/, "").split("\n").slice(-14).join("\n"); is += n.path + t; what = [h("strong", {}, "KILN runs "), code(n.path || ""), " ", meta("shut in: only this copy, and no network that you did not allow")]; below = t ? plain(t, "Its output just now") : null; }
      else if (restricted || v.quiet) { is += n.words; what = [h("strong", {}, n.does === "thinks" ? "Thinks" : "Writes"), n.path ? [" ", code(n.path)] : null, n.words ? [" ", meta(many(n.words, "word") + " so far")] : null]; below = h("p", { cls: "meta" }, "It has read something restricted, so its words are not shown live. You read the document at the gate."); }
      else if (n.does === "writes") { var file = one.path === n.path ? one.file || "" : ""; is += n.path + file.length + "/" + n.words; what = [h("strong", {}, "Writes "), code(n.path || ""), n.words ? [" ", meta(many(n.words, "word") + " so far")] : null]; below = file ? /\.(md|txt)$/.test(n.path || "") ? written(file, true) : plain(file, "What it writes") : null; }
      else if (n.does === "says") { is += (one.text || "").length; what = h("strong", {}, "Says"); below = one.text ? written(one.text, true) : null; }
      else { is += (one.think || "").length + (close ? "/" + (sign ? "alive" : "silent") : ""); what = h("strong", {}, "Thinks"); var newest = latest(one.think || ""); below = one.think ? more("What the model says about it", [newest ? h("p", { cls: "meta" }, "The newest of it. All of it stands here once the reply is over.") : null, thinks(newest || one.think)], true) : !close ? null : h("p", { cls: "meta" }, sign ? ["This model does not say about what. It is alive: the last sign came at " + new Date(sign.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) + "."] : "Nothing has come of this reply yet. Some models think without a sign, and some send their reply as a whole. It stands here once it is there."); if (sign) is += Math.floor(sign.at / 1000); }
      if (live && liveIs === is) return; if (live && chosen(live)) return; liveIs = is;
      if (!live) { live = h("li", { cls: "course__now" }, h("span", { cls: "course__sign", "aria-hidden": "true" }, "●"), h("div", { cls: "course__what" }), h("time", {}), h("div", { cls: "course__more" })); list.append(live); }
      var shut = live.querySelector(".course__more details:not([open])"), had = live.querySelector(".lines"), at = had ? had.scrollLeft : 0; live.querySelector(".course__what").replaceChildren.apply(live.querySelector(".course__what"), h("p", {}, what).childNodes); box = live.querySelector(".course__more"); box.replaceChildren(); if (below) box.append(below); if (shut && box.querySelector("details")) box.querySelector("details").open = false; if (at && box.querySelector(".lines")) box.querySelector(".lines").scrollLeft = at;
      live.querySelector("time").replaceWith(track.time(n.since));
    }
    /** Somebody marks words in it, to copy them. */
    function chosen(el) { var s = window.getSelection(); return s && !s.isCollapsed && el.contains(s.anchorNode); }
    return {
      all: all, first: function () { return from; }, live: function () { return live; }, last: function () { return all.length ? all[all.length - 1] : null; },
      clear: function () { all.length = 0; reads = live = sign = null; liveIs = output = ""; one = {}; restricted = false; list.replaceChildren(); },
      add: function (view, ls) { v = view; ls.forEach(take); now(); }, times: function () { all.forEach(function (e) { e.el.querySelector("time").textContent = when(e.at); }); },
      /** Only what was until then, and only one kind. The number of what is shown. */
      show: function (until, kind) { return all.filter(function (e) { var on = (until === null || e.at <= until) && (!kind || e.kind === kind); e.el.hidden = !on; return on; }).length; },
    };
  }

  // ── the page ──
  function page() {
    var v = null, next = 0, wasHeld = null, over = false, due = null, busy = false, following = true, began = false, tellAt = 0, warned = {}, sent = false, until = null, kind = "", playing = null;
    var top = h("div", {}), gone = h("div", {}), way = h("div", { cls: "through" }), title = h("p", { cls: "section-label" }, "What it does"), empty = h("p", {}), main = h("section", { cls: "card", "aria-label": "What it does" }, title), c = course(main), side = { used: h("div", {}), money: h("div", {}), words: h("div", {}), stop: h("div", {}), end: h("div", {}) }, was = {};
    var follow = button("", "quiet", function () { following = !following; mark(); if (following) down(); }, { "data-key": "follow" }), beside = h("div", { cls: "stack beside", tabindex: "-1", role: "group", "aria-label": "Limits, your words, and stopping it" }),
      /* on a narrow screen it stands below the whole course */ jump = button("Say or stop", "quiet", function () { off(); beside.scrollIntoView({ block: "start" }); beside.focus({ preventScroll: true }); }, { "data-key": "beside" }), followBox = h("div", { cls: "follow" }, follow, jump); jump.classList.add("follow__beside"); main.append(empty, followBox); beside.append(side.used, side.money, side.words, side.stop, side.end);
    function mark() { follow.textContent = following ? "● Following: the newest stays in view" : "○ Follow: keep the newest in view"; follow.setAttribute("aria-pressed", String(following)); followBox.hidden = !v || !v.works; }
    /** Only as far as the newest needs. Nothing glides. */
    function down() { var l = c.live() || (c.last() && c.last().el); if (!l) return; var by = l.getBoundingClientRect().bottom + 72 - window.innerHeight; if (by > 0) window.scrollBy(0, by); }
    // whoever goes up reads there, and is left alone
    var off = function () { if (following && v && v.works) { following = false; mark(); } };
    window.addEventListener("wheel", function (e) { if (e.deltaY < 0) off(); }, { passive: true }); window.addEventListener("touchmove", off, { passive: true }); document.addEventListener("keydown", function (e) { if (/^(ArrowUp|PageUp|Home)$/.test(e.key) && !/^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement.tagName)) off(); }); main.addEventListener("click", function (e) { if (e.target.closest("summary") && !(c.live() && c.live().contains(e.target))) off(); });
    /** Written anew only when it says something else. */
    function part(host, k, what, make) { var s = JSON.stringify(what); if (was[k] === s) return; was[k] = s; var m = make(); kit.renew(host, [m]); }
    function bar(words, u, text) { var i = h("i", {}); i.style.width = Math.min(100, Math.round(u.used / u.most * 100)) + "%"; return h("div", { cls: "used" + (u.near ? " used--near" : "") }, h("p", {}, h("span", {}, u.near ? "! " : "", words), h("span", {}, text)), h("div", { cls: "used__bar", "aria-hidden": "true" }, i)); }
    function used() {
      var l = v.limits; part(side.used, "used", v.works ? [l.replies, l.time && [Math.floor(l.time.used / 1000), l.time.near], l.tokens, l.money] : null, function () {
        if (!v.works || !(l.replies || l.money)) return null; return card("Used so far", [l.replies ? bar("Replies", l.replies, l.replies.used + " of " + l.replies.most) : null, l.time ? bar("Time of this reply", l.time, span(l.time.used) + " of " + span(l.time.most)) : null, l.tokens && l.tokens.used ? bar("Length of this reply", l.tokens, "about " + l.tokens.used.toLocaleString() + " of " + l.tokens.most.toLocaleString() + " tokens") : null, l.money ? bar("Money of the feature", l.money, kit.usd(l.money.used) + " of " + kit.usd(l.money.most)) : null,
          note(l.replies && l.replies.near ? "At " + l.replies.most + " replies it stops, and you are asked how it goes on. " + (v.judge ? "" : "It was told how many are left. ") : l.time && l.time.near ? "When the time is over, the reply is broken off. " : "", (l.money && l.money.open >= 0.01 ? "Of the money " + kit.usd(l.money.open) + " are held back for the reply under way: that is the most it can cost. " : "") + "Watching costs nothing. No model is asked for it.")]);
      });
      var m = v.limits.money, near = m && (m.near || m.stopped) && v.running !== false; part(side.money, "money", near ? m.most : null, function () {
        if (!near) return null; var key = kit.newKey(), box = h("input", { type: "number", min: "0", step: "0.01", inputmode: "decimal", "data-key": "limit", value: (Math.ceil(m.most * 150) / 100).toFixed(2) });
        return card("Money", [h("p", {}, "The feature has cost " + kit.usd(m.used) + " of at most " + kit.usd(m.most) + "."), field("The most it may cost from now on, in dollars", box, m.stopped ? "It goes on when there is room for the next request." : "You can raise it now. Nothing has stopped."), h("div", { cls: "row" }, button("Raise the limit", "secondary", function (e) { kit.run(e.currentTarget, function () { return kiln.post("/gate/decide", { act: "raise-limit", feature: v.feature, key: key, toUsd: Number(box.value) }); }, function (r) { kit.say("The limit is " + kit.usd(r.limitUsd) + " now. It is recorded under your name."); return read(); }, function () { key = kit.newKey(); return false; }); }, { "data-key": "raise" }))]);
      });
    }
    var draftKey = "steer:" + kiln.factory + ":" + unit;
    /** The gate that waits for this feature now, if it is the one that the step worked for. */
    var waits = function () { return v.gate && v.gate.gateId && v.gate.state === "waits" ? v.gate.gateId : null; };
    function said() {
      if (!v.words.length) return null;
      return h("ol", { cls: "told" }, v.words.map(function (w) { var g = waits(); return h("li", {}, h("p", {}, h("strong", {}, big(w.by) + ": "), w.text), h("p", { cls: "meta" }, hour(w.at) + ". " + (w.state === "read" ? "Read at " + hour(w.readAt) + (w.reply ? ", before reply " + w.reply : "") + "." : w.state === "waits" ? "Waits for its next reply." : "Not read: the step ended before. "), w.state === "not read" && g ? h("button", { type: "button", cls: "linklike", "data-key": "along:" + w.entry, on: { click: function () { var had = kept.read("gate:" + g) || ""; if (had.indexOf(w.text) < 0) kept.write("gate:" + g, (had ? had.replace(/\s+$/, "") + "\n\n" : "") + w.text); location.href = of.gateAt(g); } } }, "Take it along to the gate") : null)); }));
    }
    var box = null, saidBox = h("div", {});
    function words() {
      part(side.words, "say", [v.canSay, v.judge && v.works, !v.canSay && v.words.length > 0], function () {
        if (v.judge) return v.works ? card("No word to a judge", h("p", {}, "A judge hears the documents and nobody else. If you see it differently, you say so at the gate.")) : null;
        if (!v.canSay) return v.words.length ? card("Your words", saidBox) : null;
        box = of.writing(draftKey, { "data-key": draftKey, maxlength: "10000" });
        return card("Say something to " + (v.role ? "the " + v.role : "the step"), [saidBox, field("Your words", box, "It reads this before its next reply. It decides no gate."), h("div", { cls: "row" }, button("Send", "secondary", function (e) { kit.run(e.currentTarget, function () { return kiln.post("/gate/act", { act: "steer", unit: unit, text: box.value }); }, function () { kept.write(draftKey, null); box.value = ""; sent = true; kit.say("It reads this before its next reply."); return read(); }); }, { "data-key": "send" }))]);
      });
      part(saidBox, "said", [v.words, waits()], said);
      // while the question stands, it stays as it was asked
      if (!side.stop.querySelector('[role="group"], [aria-busy="true"]') || !v.canStop) part(side.stop, "stop", v.canStop && v.running !== false, function () {
        if (!v.canStop || v.running === false) return null; var out = h("div", {}); return card("Stop this step", [h("p", {}, v.judge ? "It would begin again from nothing. The record would say that you stopped it." : "What is written is kept. The feature stands still until you say how it goes on."), h("div", { cls: "row" }, button("Stop it…", "quiet", function (e) { kit.twice(e.currentTarget, out, "Stop it", function (x) { return kiln.post("/gate/act", Object.assign({ act: "stop-step", unit: unit, feature: v.feature }, x)); }, function () { kit.say("It is stopped."); return read(); }); }, { "data-key": "stop" })), out]);
      });
    }
    function ended() {
      var n = v.numbers, k = v.course, g = v.gate && v.gate.gateId; part(side.end, "end", v.works ? null : [n, k.state, k.until, v.gate, v.tries.length, v.ended], function () {
        if (v.works) return null; var time = v.began && v.ended ? kit.lasting(v.ended - v.began) : null, tries = v.tries.length > 1 ? (v.tries.length === 2 ? ", both tries" : ", all " + v.tries.length + " tries") : "";
        return h("div", { cls: "stack" }, card("In numbers", kit.facts([["Role", v.kiln ? "KILN itself" : big(v.role || "")], ["Model", v.model], ["Time", time], ["Replies", n.replies ? String(n.replies) : null], ["Read", n.read || n.searches ? [n.read ? many(n.read, "file") : null, n.searches ? many(n.searches, "search", "searches") : null].filter(Boolean).join(", ") : null], ["Changed", n.changed ? many(n.changed, "file") : null], ["Not opened", n.notOpened.length ? h("span", {}, n.notOpened.slice(0, 5).map(function (f, i) { return [i ? ", " : "", code(f)]; }), n.notOpened.length > 5 ? " and " + (n.notOpened.length - 5) + " more" : "", ", though a search found " + (n.notOpened.length === 1 ? "it" : "them")) : null], ["Cost", v.kiln ? null : kit.usd(n.usdAll) + tries]])),
          k.state === "there" ? card(k.until ? "Kept until " + day(k.until) : "How long it is kept", [h("p", {}, "Then the words go. Names, times and numbers stay in the trace."), h("p", {}, a("/policy#/" + encodeURIComponent(kiln.factory), "How long the text is kept"))]) : null,
          h("div", { cls: "row" }, g && v.gate.state === "waits" ? a(of.gateAt(g), "Open the gate", "primary") : g ? a(of.gateAt(g), "Back to the gate", "primary") : null, a(of.featureAt(v.feature) + "/trace/" + encodeURIComponent("step/" + unit), "Its times in the trace", "secondary"), a(to(""), "What works now", "secondary")));
      });
    }
    /** Going through a step that is over: a moment, a try, one kind of line. */
    function through() {
      part(way, "way", v.works || !c.all.length ? null : [v.tries, v.ended], function () {
        if (v.works || !c.all.length) { until = null; kind = ""; return null; }
        var from = c.first(), end = Math.max(v.ended || 0, c.last().at), all = Math.max(1, end - from), slide = h("input", { type: "range", min: "0", max: String(Math.ceil(all / 1000)), step: "1", value: String(Math.ceil(all / 1000)), "aria-label": "Moment of the step", "data-key": "moment" }), at = h("span", {}), play = button("▶ Play", "secondary", null, { "data-key": "play" });
        var show = function () { var s = Number(slide.value), last = s >= Number(slide.max); until = last ? null : from + s * 1000; at.textContent = span(last ? all : s * 1000) + " of " + span(all); slide.setAttribute("aria-valuetext", at.textContent); var n = c.show(until, kind); empty.textContent = n ? "" : kind ? "It did nothing of this kind" + (until === null ? "." : " until then.") : "Nothing yet."; };
        var halt = function () { clearInterval(playing); playing = null; play.textContent = "▶ Play"; };
        play.addEventListener("click", function () { if (playing) return halt(); if (Number(slide.value) >= Number(slide.max)) slide.value = "0"; show(); play.textContent = "Ⅱ Pause"; var speed = Math.max(1, all / 1000 / 240); playing = setInterval(function () { if (!slide.isConnected) return halt(); slide.value = String(Math.min(Number(slide.max), Number(slide.value) + Math.max(1, Math.round(speed)))); show(); down(); if (Number(slide.value) >= Number(slide.max)) halt(); }, 250); });
        slide.addEventListener("input", function () { halt(); show(); });
        var tries = h("select", { "data-key": "try", on: { change: function () { location.href = stepAt(tries.value); } } }, v.tries.map(function (t, i) { return h("option", { value: String(t.unit), selected: t.now }, (i + 1) + " of " + v.tries.length + ": " + (t.state === "done" ? "finished" : t.reason ? t.reason.slice(0, 60) : t.state)); }));
        var kinds = h("select", { "data-key": "kind", on: { change: function () { kind = kinds.value; show(); } } }, [["", "everything"], ["read", "what it read"], ["changed", "what it changed"], ["ran", "what KILN ran"]].map(function (k) { return h("option", { value: k[0] }, k[1]); }));
        setTimeout(show, 0); return card("Go through it", [h("div", { cls: "play" }, play, slide, at), h("div", { cls: "row" }, v.tries.length > 1 ? h("label", {}, "Try ", tries) : null, h("label", {}, "Show ", kinds))]);
      });
    }
    function head() {
      var g = v.gate, look = v.works ? v.now && v.now.does === "waits" ? ["wait", "●", "Waits"] : ["info", "ⓘ", v.judge ? "KILN judges" : v.now && v.now.does === "runs" ? "KILN runs it" : g && g.key === "5-checkpoint" ? "KILN builds" : "KILN works"] : v.state === "done" ? ["neutral", "–", "Finished"] : v.stoppedBy ? ["danger", "!", "Stopped"] : v.state === "failed" ? ["danger", "!", "It failed"] : ["neutral", "–", "Not working"];
      var when = v.began ? v.works || !v.ended ? "since " + kit.when(v.began) : new Date(v.began).toLocaleDateString([], { day: "numeric", month: "long" }) + ", " + hour(v.began) + " to " + hour(v.ended) : null;
      part(top, "top", [v.what, g, look, when, v.model, v.place, of.called()], function () { var x = kit.header([a("/", "Factories"), of.factory(), a(of.featureAt(v.feature), v.featureName)], big(v.what), [g ? "For the " + g.name + " gate" + (g.round ? ", round " + g.round : "") : null, when, [v.kiln ? "KILN itself" : v.role ? big(v.role) : null, v.kiln ? null : v.model, v.place].filter(Boolean).join(", ")].filter(Boolean).join(" · "), [kit.pill(look[0], look[1], look[2]), of.feed()]); x.querySelector("h1").setAttribute("data-key", "title"); return x; });
      title.textContent = v.works ? "What it does" : "What it did"; document.title = "KILN — " + big(v.what);
    }
    function lost() {
      part(gone, "gone", v.course.state === "there" || v.works ? null : [v.course.state, v.course.until], function () { if (v.course.state === "there" || v.works) return null; return h("div", { cls: "standing standing--quiet" }, v.course.state === "gone" ? [h("p", {}, h("strong", {}, "The words of this step were kept until " + day(v.course.until) + ".")), h("p", {}, "This is what stays: who worked, how long, and what it cost. Its times stand in the trace, and what came of it at the gate.")] : [h("p", {}, h("strong", {}, "Nothing was written down about what this step did.")), h("p", {}, "It is older than this view, or it had not begun.")]); });
      main.hidden = v.course.state !== "there" && !v.works;
    }
    /** What a person hears who does not see the page: not every line, and at most one in ten seconds. A limit and the end at once. */
    function tell(fresh) {
      ["replies", "money", "time"].forEach(function (k) { var u = v.limits[k]; if (u && u.near && !warned[k] && v.works) { warned[k] = true; kit.say(k === "replies" ? u.used + " of " + u.most + " replies are used." : k === "money" ? "Four fifths of the money of the feature are used." : "The time of this reply is nearly over."); tellAt = Date.now(); } if (u && !u.near) warned[k] = false; });
      var l = c.last(); if (fresh && l && l.say && Date.now() - tellAt > 10000 || fresh && !v.works && over === false) { tellAt = Date.now(); kit.say(l && l.say ? l.say + "." : "It is over."); }
    }
    function draw(x, whole) {
      var first = !began, works = v && v.works; if (wasHeld !== null && x.course.held !== wasHeld && !whole) { wasHeld = x.course.held; next = 0; c.clear(); return read(); } // a judge has decided: now its words are there
      v = x; wasHeld = x.course.held; next = x.course.next; name = x.feature; var held = c.all.length; c.add(x, x.course.lines); if (x.course.more) return read(true);
      head(); lost(); used(); words(); ended(); if (works && !x.works) c.times(); through(); mark(); empty.hidden = !v.works && c.all.length > 0 && empty.textContent === ""; if (v.works) empty.textContent = c.all.length || c.live() ? "" : "It has begun. Nothing to show yet.";
      if (first) { began = true; kit.place([top, gone, way, h("div", { cls: "wide" }, h("div", { cls: "stack" }, main), beside)]); } else { tell(c.all.length > held); if (following && v.works && !(document.activeElement && /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement.tagName)) && window.getSelection().isCollapsed) down(); }
      over = !v.works && v.ended !== null; plan();
    }
    function plan() { clearTimeout(due); due = setTimeout(function () { if (document.hidden || document.body.dataset.away) return plan(); read(); }, v.works ? 1000 : v.ended === null || Date.now() - v.ended < 60000 ? 2000 : 15000); }
    function read(whole) { if (busy && !whole) return busy; clearTimeout(due); var q = { unit: String(unit), after: String(next) }; if (name) q.name = name; busy = kiln.get("/record/step", q).then(function (x) { busy = false; return draw(x, whole); }, function (e) { busy = false; if (!began) throw e; plan(); }); return busy; }
    document.addEventListener("visibilitychange", function () { if (!document.hidden && v) read(); }); kiln.again(function () { read(); });
    if (!Number.isSafeInteger(unit) || unit < 1) return of.failed("A step")(new Error("no step is named in this address")); read().catch(of.failed("A step"));
  }
  page(); window.addEventListener("hashchange", function () { location.reload(); });
})();
