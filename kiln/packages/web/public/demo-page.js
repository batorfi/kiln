// r32 T025 (FR-016, FR-018, design p3): the demo: twelve gates of one finished feature, what stood at each, what was said and what was decided. It only reads. Every text is set as text.
"use strict";
(function () {
  var kiln = window.kiln, kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, button = kit.button, many = kit.many, view = document.getElementById("view"), d = null, whole = false;
  var time = function (at) { return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }, dot = function (s) { return /[.!?”]$/.test(s) ? s : s + "."; }, list = function (all) { return h("ul", { cls: "plain" }, all.map(function (x) { return h("li", {}, x); })); };
  var long = function (ms) { var m = Math.round(ms / 60000), n = Math.floor(m / 60); return n === 0 ? many(m, "minute") : many(n, "hour") + (m % 60 ? " and " + many(m % 60, "minute") : ""); };
  function at() { var key = decodeURIComponent(location.hash.slice(1)), i = d.gates.findIndex(function (g) { return g.key === key; }); return i < 0 ? 0 : i; }
  var head = function (r) { return r.id || r.title ? h("p", {}, h("strong", {}, [r.id, r.title].filter(Boolean).join(" "))) : null; }, part = function (r) { return h("div", {}, head(r), kit.text(r.blocks)); };
  /** What of the document is shown at first: the parts that were spoken of, or how it begins. */
  function excerpt(r) {
    var rows = r.files.flatMap(function (f) { return f.rows; }), said = r.comments.map(function (c) { return rows.find(function (x) { return x.id === c.on; }); }).filter(Boolean); if (said.length) return said;
    var short = rows.find(function (x) { return /^in short$/i.test(x.title); }); if (short) return [short]; var ids = rows.filter(function (x) { return x.id; }).slice(0, 2); return ids.length ? ids : rows.filter(function (x) { return x.blocks.length; }).slice(0, 1);
  }
  function screen(x) {
    var frame = h("iframe", { cls: "gd-frame", title: "Drawing: " + x.title, tabindex: "-1", referrerpolicy: "no-referrer" }), box = h("div", { cls: "gd-screen" }); frame.setAttribute("sandbox", ""); frame.src = "/api/demo/drawing?" + new URLSearchParams({ name: x.name }); frame.style.width = "1280px"; frame.style.height = "800px"; box.append(frame);
    new ResizeObserver(function () { var s = box.clientWidth / 1280; if (s > 0) { frame.style.transform = "scale(" + s + ")"; box.style.height = Math.round(800 * s) + "px"; } }).observe(box); return h("figure", { cls: "gd-drawing" }, box, h("figcaption", { cls: "meta" }, x.title));
  }
  function round(g, r, n) {
    var paper = excerpt(r), last = n === g.rounds.length - 1;
    return h("div", { cls: "demo-round" }, g.rounds.length > 1 ? h("h2", {}, "Round " + (n + 1)) : null,
      paper.length && (last || r.comments.length) ? h("div", { cls: "demo-paper" }, paper.map(part)) : null,
      r.judge ? h("p", {}, h("strong", {}, "The " + r.judge.who + ": "), r.judge.says) : null,
      r.objections.map(function (o) { return h("div", {}, h("p", {}, h("strong", {}, "Objection: "), dot(o.title), o.text ? " " + o.text : ""), o.answer ? h("p", { cls: "meta" }, "Repaired: " + dot(o.answer)) : null); }),
      r.answers.map(function (a) { return h("p", {}, a.asks + " ", h("strong", {}, d.person + ": "), dot(a.answer)); }),
      r.comments.map(function (c) { return h("p", {}, h("strong", {}, d.person + ", on " + c.on + ": "), "“" + c.text + "”"); }),
      r.note ? h("p", {}, h("strong", {}, d.person + ": "), "“" + r.note + "”") : null,
      h("p", { cls: "meta" }, r.move === "approved" ? "Approved by " + d.person + " at " + time(r.at) + "." : d.person + " sent it back at " + time(r.at) + ". It was changed after this."));
  }
  function gate(g, i) {
    var last = g.rounds.at(-1), next = d.gates[i + 1], files = last.files;
    return card(g.name, [h("p", { id: "asked", tabindex: "-1" }, h("strong", {}, last.question)), g.rounds.map(function (r, n) { return round(g, r, n); }),
      last.drawings.length ? [h("p", { cls: "section-label" }, "The screens"), h("div", { cls: "gd-screens" }, last.drawings.map(screen))] : null,
      last.facts.length ? [h("p", { cls: "section-label" }, "What there is to know"), list(last.facts)] : null,
      whole ? files.map(function (f) { return [h("p", { cls: "section-label" }, f.name), h("div", { cls: "demo-paper" }, f.rows.map(part))]; }) : null,
      h("div", { cls: "row" }, files.length ? button(whole ? "Show less" : "Read the whole document", "secondary", function () { whole = !whole; show(false); document.getElementById("whole").focus(); }, { id: "whole", "aria-expanded": String(whole) }) : null, next ? h("a", { cls: "button button--quiet", href: "#" + next.key }, "Next gate") : null)]);
  }
  function numbers() {
    var n = d.numbers, usd = kit.usd(n.usd);
    return card("In numbers", [kit.facts([["From start to merge", long(n.to - n.from)], ["A person was needed", "for " + long(n.person)], ["Models", (n.usd > 0 ? usd : "On this machine, so " + usd) + ", limit " + kit.usd(n.limit)], ["Read and written by them", kit.count ? kit.count(n.tokens, "token") : n.tokens.toLocaleString("en") + " tokens"], ["Changed", many(n.files, "file") + ", " + many(n.tests, "test")]]),
      h("div", { cls: "row" }, h("a", { cls: "button button--quiet", href: "/f/" + encodeURIComponent(d.factory) + "/feature#/" + encodeURIComponent(d.feature) + "/steps" }, "See each step in its record"))]);
  }
  function enough() {
    var how = h("p", { role: "status" }), own = d.leave ? h("a", { cls: "button button--primary", href: d.leave }, "Set up my own") : button("Set up my own", "primary", function () { how.replaceChildren("End the demo in its terminal with Ctrl+C, then type ", h("code", {}, "kiln init"), "."); });
    return h("section", { cls: "card", id: "enough", "aria-label": "Had enough?" }, h("p", { cls: "section-label" }, "Had enough?"), h("div", { cls: "row" }, own, kit.sure("Remove the demo", "Remove it now", function (b) { kit.run(b, function () { return kiln.post("/demo/remove", { confirmed: true }); }, gone); })), how);
  }
  function gone() { document.querySelector(".demo-line").remove(); view.replaceChildren(h("div", { cls: "page-header" }, h("div", {}, h("h1", { tabindex: "-1", id: "gone" }, "The demo is removed"), h("p", { cls: "page-header__subtext" }, "Nothing of it is left on this machine."))), card("Your own", [d.leave ? h("div", { cls: "row" }, h("a", { cls: "button button--primary", href: d.leave }, "Set up my own")) : h("p", {}, "Type ", h("code", {}, "kiln init"), " in a terminal.")])); document.getElementById("gone").focus(); }
  function show(moved) {
    var i = at(), g = d.gates[i]; document.title = "KILN — Demo: " + g.name;
    view.replaceChildren(h("div", { cls: "page-header" }, h("div", {}, h("p", { cls: "breadcrumb" }, "Demo › " + d.factory), h("h1", {}, d.name), h("p", { cls: "page-header__subtext" }, "A finished feature, from the first question to the merge."))),
      h("div", { cls: "demo" }, card("The twelve gates", h("ol", { cls: "demo-gates" }, d.gates.map(function (x, n) { return h("li", {}, h("span", { "aria-hidden": "true" }, "✓"), h("span", {}, h("a", { href: "#" + x.key, "aria-current": n === i ? "true" : null }, x.name), h("small", {}, x.says)), h("span", { cls: "meta" }, time(x.at))); }))), h("div", { cls: "stack" }, gate(g, i), numbers(), enough())));
    if (moved) { var q = document.getElementById("asked"); q.focus({ preventScroll: true }); q.closest(".card").scrollIntoView({ block: "nearest" }); }
  }
  window.addEventListener("hashchange", function () { if (d && location.hash !== "#enough") { whole = false; show(true); } });
  kiln.get("/demo").then(function (x) { d = x; if (d.leave) document.getElementById("leave").setAttribute("href", d.leave); show(false); }, function (e) { view.replaceChildren(h("p", {}, dot(e.message))); });
})();
