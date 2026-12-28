// r63 T044 (designs 1, 1b and 2; FR-040 to FR-042; research R20): the way of a feature through its gates. The words and the state come from KILN. Here is only how they look.
// It moves only while a step of KILN runs. It stands still at once when KILN is not heard (frame.js), and always for a person who asked for less motion (screen-kit.css).
"use strict";
window.kilnTrack = function (kit) {
  var h = kit.h, SIGN = { done: "✓", out: "–", back: "↻", next: "" }, HERE = { works: "●", judge: "●", back: "↻", builds: "●", waits: "!", limit: "!", stopped: "!", host: "…", held: "‖", idle: "Ⅱ" };
  var PILL = { works: ["info", "ⓘ"], judge: ["info", "ⓘ"], back: ["info", "↻"], builds: ["info", "ⓘ"], waits: ["wait", "●"], limit: ["wait", "●"], stopped: ["danger", "!"], host: ["neutral", "–"], held: ["neutral", "‖"], idle: ["neutral", "–"] };
  /** How long, to the second: it is counted while a person looks. */
  function span(ms) { var s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60), two = function (n) { return (n < 10 ? "0" : "") + n; }; return m < 60 ? m + ":" + two(s % 60) : m < 1440 ? Math.floor(m / 60) + " h " + two(m % 60) : kit.long(ms); }
  function time(since, alone) { return since ? h("time", { cls: "track-time", "data-since": String(since), "data-word": alone ? "For " : "for " }, (alone ? "For " : "for ") + span(Date.now() - since)) : null; }
  setInterval(function () { if (document.hidden || document.body.dataset.away) return; document.querySelectorAll("[data-since]").forEach(function (e) { var t = (e.dataset.word || "for ") + span(Date.now() - Number(e.dataset.since)); if (e.textContent !== t) e.textContent = t; }); }, 1000);
  /** The pill, and what stands there instead when KILN is not heard. */
  function word(t) { var p = PILL[t.is]; return h("span", { cls: "track-says" }, h("span", { cls: "when-heard" }, kit.pill(p[0], p[1], t.word)), h("span", { cls: "when-gone" }, kit.pill("neutral", "–", "No connection")), h("span", { cls: "when-off" }, kit.pill("neutral", "–", "Not running"))); }
  /** `small`: without the names of the gates, for a card among others. */
  function line(t, small) {
    return h("ol", { cls: "track track--" + t.is + (t.moves ? " track--moves" : "") + (small ? " track--small" : ""), "aria-label": "Gates: " + (t.at ? t.at.name + ", " + t.at.n + " of " + t.at.of + ", " : "") + t.word }, t.gates.map(function (g) {
      var here = g.state === "now"; return h("li", { cls: here ? "track__at" : "track__" + g.state, "aria-current": here ? "step" : null }, h("b", { "aria-hidden": "true" }, here ? HERE[t.is] : SIGN[g.state]), h("span", { cls: "track__name" }, g.name), h("span", { cls: "visually-hidden" }, ", " + g.say));
    }));
  }
  function place(t) { return t.at ? h("p", { cls: "track-place", "aria-hidden": "true" }, t.at.name + ", gate " + t.at.n + " of " + t.at.of) : null; }
  function tasks(t) { return t.tasks ? h("div", { cls: "cb-bar", "aria-hidden": "true" }, t.tasks.states.map(function (s) { return h("i", { cls: "cb-bar__" + s }); })) : null; }
  function silent() { return [h("p", { cls: "when-gone" }, h("strong", {}, "Last heard from KILN at ", h("span", { "data-heard": true }, kit.when(Date.now())), "."), " What happened since then is not known here."), h("p", { cls: "when-off" }, h("strong", {}, "It goes on where it was when you start it."), " In a terminal: ", h("code", {}, "kiln owner"))]; }
  return {
    word: word, span: span, time: time,
    /** Only the line, for the page of a gate that waits. */
    gate: function (gates, held) { var i = gates.findIndex(function (g) { return g.state === "now"; }), t = { gates: gates, is: held ? "held" : "waits", moves: false, word: held ? "Waits for a feature" : "Waits for you", at: i < 0 ? null : { name: gates[i].name, n: i + 1, of: gates.length } }; return h("div", {}, line(t), place(t)); },
    /** All of it, in a card of its own. `listed`: the tasks stand below it one by one. */
    card: function (t, title, listed) { return h("section", { cls: "card track-box", "aria-label": "Where it is" }, h("div", { cls: "row row--between" }, h("p", { cls: "section-label" }, title), word(t)), line(t), place(t), h("p", { cls: "when-heard" }, h("strong", {}, t.line), t.more ? " " + t.more : "", t.since ? [" ", time(t.since, true)] : null), silent(), listed ? null : tasks(t)); },
    /** In the card of a factory. */
    small: function (t, name, more) { return h("div", { cls: "track-box" }, line(t, true), h("p", { cls: "when-heard" }, t.at && t.line.indexOf(t.at.name) === 0 ? h("strong", {}, t.line) : [h("strong", {}, t.at ? t.at.name : name), ": " + t.line]), silent()[0], tasks(t), h("p", { cls: "meta" }, name, t.since ? [" · ", time(t.since)] : null, more ? " · " + more : null)); },
  };
};
