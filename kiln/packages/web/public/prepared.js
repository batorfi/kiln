// r68 T020, T021 (FR-011 to FR-015, designs c4 and c5): what Claude Code prepared, and the person confirms. One card for one step, the same on its own page and at its gate. Every text is set as text.
"use strict";
/** `at`: only the steps of this gate, or null for all. `after(how)`: something was done, and the page reads again. */
window.kilnPrepared = function (kit, o) {
  var kiln = window.kiln, h = kit.h, card = kit.card, button = kit.button, note = kit.note, el = h("div", { cls: "stack prep" }), shown = "", said = {}, more = null;
  var KILN = "What KILN says about it", day = function (at) { return new Date(at).toLocaleDateString([], { day: "numeric", month: "long" }); };
  /** The page is of a factory or of none, and the steps are of the workshop. */
  var read = function () { return kiln.get("/prepared", null, true); }, send = function (does, s) { return kiln.post("/prepared/act", Object.assign({ number: s.number }, does), true); };
  var HOW = { "older-state": "Things have changed since it was prepared, so nothing was done. What was written at a gate is kept.", over: "Its gate is decided already. Nothing was done.", gone: "It does not wait any more. Nothing was done here." };
  var written = function (t) { return h("div", { cls: "prep-with" }, note(t.at), t.text.length > 1200 || t.text.split("\n").length > 14 ? h("details", { "data-key": "text:" + t.at }, h("summary", {}, "Read it (" + kit.many(t.text.split("\n").length, "line") + ")"), h("pre", { cls: "command", tabindex: "0", "aria-label": t.at }, t.text)) : h("p", { cls: "as-written prep-text" }, t.text)); };
  function done(s, r) {
    if (r.how === "refused") said[s.number] = r.answer || "KILN gave no reason."; shown = "";
    return again(true).then(function () { kit.say(r.how === "done" ? "Done. It is recorded under your name." : r.how === "running" ? "KILN carries it out now." : r.how === "dropped" ? "It is thrown away. Nothing was done." : r.how === "refused" ? "KILN refused it. Nothing else was done." : HOW[r.how]); return o.after(r.how); });
  }
  var stale = function (x) { if (x.status !== 409 && x.status !== 404) return false; shown = ""; again(true); return false; };
  function step(s) {
    var press = function (does) { return function (e) { kit.run(e.currentTarget, function () { return send(does, s); }, function (r) { return done(s, r); }, stale); }; }, title = "Prepared with " + s.client + " at " + kit.when(s.at), away = button("Throw it away", "secondary", press({ act: "drop" }), { "data-key": "drop:" + s.number, "aria-label": "Throw away: " + s.says });
    if (s.state === "running") return card(title, [h("p", {}, h("strong", {}, s.says)), h("p", { role: "status" }, "KILN carries it out now.")], { "data-key": "step:" + s.number });
    if (s.older) return card("This was prepared for an older state", [h("p", {}, h("strong", {}, s.says)), h("p", {}, "Something about this gate has changed since " + s.client + " prepared it, so it is not carried out. What was written at the gate is kept."), h("div", { cls: "row row--gap" }, o.at ? null : s.to ? h("a", { href: s.to, cls: "button button--primary" }, "Open the gate") : null, away)], { "data-key": "step:" + s.number });
    return card(title, [h("p", {}, h("strong", {}, s.says)), s.gate && s.does === "Approve it" ? h("p", {}, "The factory goes on. No other gate is decided by this.") : null,
      kit.facts([["Costs", s.costs], ["Leaves this machine", s.sends], ["Deletes", s.deletes], ["For", o.at ? null : s.about], ["Ends", "on " + day(s.endsAt) + ", if nobody confirms it"]]), s.texts.map(written), s.texts.some(function (t) { return t.at !== KILN; }) ? note(s.client + " wrote these words. They count as yours when you confirm.") : null,
      h("div", { cls: "row row--gap" }, button(s.does, "primary", press({ act: "confirm" }), { "data-key": "yes:" + s.number, "aria-label": s.does + ": " + s.says }), o.at ? button("Change something", "secondary", function () { o.change(); }, { "data-key": "change:" + s.number }) : s.to ? h("a", { href: s.to, cls: "button button--secondary", "aria-label": "Open the gate of: " + s.says }, "Open the gate") : null, away),
      h("details", { "data-key": "line:" + s.number }, h("summary", {}, "The command"), h("pre", { cls: "command", tabindex: "0", "aria-label": "The command" }, s.line), o.at ? null : note("To change it, throw it away here and run it in a terminal of your own, with other words."))], { "data-key": "step:" + s.number });
  }
  /** KILN's own answer to what was confirmed and refused stays until the page is left. */
  var refused = function (s) { return said[s.number] ? card("KILN refused it", [h("p", {}, h("strong", {}, s.says)), h("pre", { cls: "command", tabindex: "0", "aria-label": "What KILN said" }, said[s.number])]) : null; };
  var over = function (all) { return all.length ? h("details", { cls: "card", "data-key": "ended" }, h("summary", {}, "What was before"), h("ul", { cls: "plain-list" }, all.map(function (s) { return h("li", {}, h("p", { cls: "as-written" }, s.says + (s.about ? " (" + s.about + ")" : "")), h("p", { cls: "meta" }, s.words + (s.endedAt ? ", " + kit.clock(s.endedAt) : ""))); }))) : null; };
  function again(now) {
    return read().then(function (d) {
      var mine = function (s) { return !o.at || s.gate === o.at && (!kiln.factory || s.factory === kiln.factory); }, steps = d.steps.filter(mine), ended = d.ended.filter(mine), sign = JSON.stringify([steps, ended.map(function (s) { return [s.number, s.state]; })]);
      if (steps.some(function (s) { return s.state === "running"; })) { clearTimeout(more); more = setTimeout(function () { again().catch(function () { /* the frame says when KILN is away */ }); }, 1500); }
      if (sign === shown) return d; var was = shown; shown = sign;
      (now ? kit.renew : kit.refresh)(el, [ended.map(refused), steps.map(step), o.at ? null : [steps.length ? note("There is no button for all of them. A step that nobody confirms ends after seven days, and nothing happens.") : card("Prepared steps", h("p", {}, "Nothing that was prepared waits for you.")), over(ended)]]); if (was && !now && o.moved) o.moved(d); return d;
    });
  }
  // it is prepared by another program, so the page looks by itself
  var turn = setInterval(function () { if (el.isConnected && !document.hidden) again().catch(function () { /* the frame says when KILN is away */ }); }, 4000); kiln.again(function () { again().catch(function () { /* the same */ }); });
  return { el: el, read: function () { return again(true); }, end: function () { clearInterval(turn); el.remove(); } };
};
(function () {
  if (document.querySelector("main").dataset.page !== "prepared") return;
  var kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), box = window.kilnPrepared(kit, { at: null, after: function () {} }), h = kit.h;
  box.read().then(function () { kit.place([kit.header([h("a", { href: "/needs" }, "Needs you")], "Prepared steps", "What Claude Code asked KILN to do, and what waits for your yes. Each one is confirmed for itself.", [kit.button("Feed KILN", "secondary", function (e) { window.kilnFeed(e.currentTarget); }, { "aria-haspopup": "dialog", "data-feed": true })]), box.el]); },
    function (e) { kit.place([kit.header([h("a", { href: "/needs" }, "Needs you")], "Prepared steps"), kit.card("Prepared steps", h("p", {}, "This cannot be shown now: " + e.message))]); });
})();
