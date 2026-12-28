// r67 T034, T035 (FR-016a, FR-016b, FR-025 to FR-027; designs d6, d8, d9): what the Bench, Knowledge and Concepts share of a research: numbers that lead to a source, words that stand out, and the link that a concept could have. It sets text, never markup.
"use strict";
window.kilnResearch = function (kit) {
  var h = kit.h, button = kit.button, run = kit.run, say = kit.say;
  function seeAt(e) { if (!e) return; var d = e.closest("details"); while (d) { d.open = true; d = d.parentElement.closest("details"); } if (!e.hasAttribute("tabindex")) e.tabIndex = -1; e.focus({ preventScroll: true }); e.scrollIntoView({ block: "center" }); }
  /** The n-th source of the page that this number stands on. */
  function source(from, n) { var page = from.closest(".paper"); seeAt(page && page.querySelectorAll("[data-source]")[n - 1]); }
  function numbers(s) { return h("sup", {}, s.match(/\d+/g).map(function (n) { return h("button", { type: "button", cls: "source-n", "aria-label": "Source " + n, on: { click: function (e) { source(e.currentTarget, Number(n)); } } }, "[" + n + "]"); })); }
  /** A text with its numbers as links to the sources. */
  function cited(text) { return String(text).split(/(\s*(?:\[\d+\])+)/).map(function (s, i) { return i % 2 ? numbers(s) : s; }); }
  /** What KILN escaped when it wrote the file is the character itself, and no mark. */
  function leaf(s) { return s.split(/(\\[\\[\]=#>(^])/).map(function (x, i) { return i % 2 ? x[1] : x ? kit.inline(x) : null; }); }
  var web = function (a) { try { var u = new URL(a); return u.protocol === "https:" || u.protocol === "http:" ? u.href : null; } catch (e) { return null; } };
  function outside(address, title) { var to = web(address); return to ? h("a", { href: to, target: "_blank", rel: "noreferrer noopener" }, title) : title; }
  /** One line of a research page as it stands in the file. */
  function line(text) {
    var out = [], at = 0, m, re = /==((?:[^=\\]|\\.|=(?!=))+)==|(\s*(?:\[\d+\])+)|\s*\(\[the passage\]\(#\^([\w-]+)\)\)|\s\^([\w-]+)$|\[((?:[^\]\\]|\\.)+)\]\(<([^<>]+)>\)|^\*((?:[^*\\]|\\.)+)\*$/g;
    while ((m = re.exec(text))) {
      if (m.index > at) out.push(leaf(text.slice(at, m.index)));
      if (m[1] !== undefined) out.push(h("span", { cls: "passage" }, inside(m[1])));
      else if (m[2] !== undefined) out.push(numbers(m[2]));
      else if (m[3] !== undefined) out.push(" ", passageLink(m[3]));
      else if (m[4] !== undefined) out.push(h("span", { "data-at": m[4] }));
      else if (m[5] !== undefined) out.push(h("span", { "data-source": "" }, outside(m[6], leaf(m[5]))));
      else out.push(h("em", {}, inside(m[7])));
      at = re.lastIndex;
    }
    if (at < text.length) out.push(leaf(text.slice(at)));
    return out;
  }
  function inside(s) { return s.split(/(\s*(?:\[\d+\])+)/).map(function (x, i) { return i % 2 ? numbers(x) : leaf(x); }); }
  function passageLink(id) { return button("the passage", "none", function (e) { var page = e.currentTarget.closest(".paper"), mark = page && page.querySelector('[data-at="' + id + '"]'); if (mark) seeAt(mark.parentElement.querySelector(".passage") || mark.parentElement); }, { cls: "linklike" }); }

  // ── the line that a concept could have (d8) ──
  /** Asks again for what is there after each act. `about`: the word above it. */
  function suggested(l, refresh) {
    var to = "concepts#/c/" + encodeURIComponent(l.concept), out = h("div", {});
    function act(b, command, fields, said) { return run(b, function () { return kit.post("/concepts/act", { command: command, name: l.concept, words: [String(l.n)], options: fields || {} }); }, function () { say(said); return refresh(); }, function (e) { if (e.status !== 409) return false; out.replaceChildren(kit.standing("", "The concept is another one now.", "Nothing was approved. Look at it again.")); refresh(); return true; }); }
    return h("div", { cls: "part", "data-key": "link-" + l.n }, h("h3", {}, h("a", { href: to }, l.title)), h("p", {}, l.reason),
      l.waits ? kit.standing("quiet", l.waits.charAt(0).toUpperCase() + l.waits.slice(1) + (/[.!?]$/.test(l.waits) ? "" : "."), "The link can be added when that is approved or dropped.")
        : [h("p", {}, "KILN would add one line, as version " + l.version + ":"), h("div", { cls: "newline" }, h("p", {}, l.phrase + " ", h("a", { href: "knowledge#workshop/" + l.page.split("/").map(encodeURIComponent).join("/") }, l.pageTitle), ": " + l.reason)), h("p", { cls: "meta" }, "Version " + l.from + " stays as it is. No row of the roadmap and no feature is marked as changed."),
          h("details", { "data-key": "whole-" + l.n }, h("summary", {}, "Look at the whole version"), h("pre", { cls: "pre", tabindex: "0", "aria-label": "Version " + l.version + " of " + l.title }, l.text))],
      h("div", { cls: "row" }, l.waits ? null : button("Approve version " + l.version, "primary", function (e) { act(e.currentTarget, "approve-link", { digest: l.digest }, "Approved. “" + l.title + "” leads to the research now."); }, { "data-key": "approve-link-" + l.n }), button("Turn down", "quiet", function (e) { act(e.currentTarget, "turn-down-link", {}, "Turned down. KILN does not suggest it again."); }, { "data-key": "turn-down-" + l.n })), out);
  }
  return { cited: cited, line: line, outside: outside, seeAt: seeAt, suggested: suggested };
};
