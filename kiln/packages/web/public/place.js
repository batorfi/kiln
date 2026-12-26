// r44 T009 (FR-001, FR-003, FR-007, design 2): a place in the code, the same on every page. Its name unfolds the lines; then come whose copy it is, *Open in Zed* and *Copy*. The page sends back only the sealed text it was given.
"use strict";
window.kilnPlace = function (kit) {
  var kiln = window.kiln, h = kit.h, button = kit.button, link = function (text, run, props) { return h("button", Object.assign({ type: "button", cls: "linklike", on: { click: run } }, props), text); }, start = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
  /** Asked once for a page: whether there is a Zed on this machine. */
  var zed = null, has = function () { return zed || (zed = kiln.get("/place/editor").then(function (r) { return r.zed === true; }, function () { zed = null; return false; })); };
  var spot = function (p) { return p.from > 0 ? p.file + ":" + p.from + (p.to > p.from ? "–" + p.to : "") : p.file; }, plain = function (p) { return p.file + (p.from > 0 ? ":" + p.from : ""); }, OF = { work: "in the factory’s copy", own: "in your copy" };
  function standing(title, more) { return h("div", { cls: "standing", role: "status" }, h("p", {}, h("strong", {}, title), more ? [" ", more] : null)); }
  function lines(r) {
    var pre = kit.sourceLines(r.lines.map(function (t, n) { return { text: t || " ", cls: r.first + n >= r.from && r.first + n <= r.to ? "here" : null }; }), "Lines of " + r.file); Array.from(pre.children).forEach(function (s, n) { s.setAttribute("data-n", String(r.first + n)); });
    return h("div", {}, pre, r.as === "now" ? h("p", { cls: "meta" }, "The cited lines were not kept. This is the file as it is now.") : null, r.cut ? h("p", { cls: "meta" }, "It is longer.") : null);
  }
  function copy(b, p) { navigator.clipboard.writeText(plain(p)).then(function () { kit.say(plain(p) + " is copied."); }, function () { kit.say("The browser did not let KILN copy it. It reads " + plain(p) + "."); }); b.focus(); }

  function place(p) {
    var said = h("span", { cls: "place__more" }), under = h("span", { cls: "place__more" }), name = h("button", { type: "button", cls: "linklike", "aria-expanded": "false", on: { click: unfold } }, h("code", {}, spot(p)));
    function unfold() { if (under.firstChild) { under.replaceChildren(); name.setAttribute("aria-expanded", "false"); return; } kit.run(name, function () { return kiln.get("/place/lines", { seal: p.seal }); }, function (r) { under.replaceChildren(lines(r)); name.setAttribute("aria-expanded", "true"); }, stale); }
    function stale(e) { if (!e.body || !e.body.stale) return false; said.replaceChildren(standing(start(e.message) + ".")); return true; }
    var open = link("Open in Zed", function (e) { press(e.currentTarget, false); }, { "aria-label": "Open " + spot(p) + " in Zed", hidden: true }), actions = function () { return h("span", { cls: "row row--gap" }, Array.prototype.slice.call(arguments)); };
    var cited = function () { return link("Show the cited lines", function () { if (!under.firstChild) unfold(); }); }, anyway = function (words) { return button(words, "primary", function (e) { press(e.currentTarget, true); }); };
    function press(b, yes) { kit.run(b, function () { return kiln.post("/place/open", yes ? { seal: p.seal, anyway: true } : { seal: p.seal }); }, answer, stale); }
    function answer(r) {
      var now = function (r) { return h("dl", { cls: "facts" }, h("dt", {}, "Then"), h("dd", {}, h("code", { cls: "as-written" }, r.then.join("\n") || "not kept")), h("dt", {}, "Now"), h("dd", {}, h("code", { cls: "as-written" }, r.now.join("\n") || "nothing stands there"))); };
      if (r.state !== "opened") kit.say("");
      switch (r.state) {
        case "opened": said.replaceChildren(); kit.say((!p.file ? "The folder" : p.from > 0 && r.line !== p.from ? p.file + ":" + r.line : spot(p)) + " is open in Zed" + (r.copy !== p.copy ? ", in your copy: the factory’s is gone" : "") + "."); return;
        case "moved": said.replaceChildren(standing("The same " + (p.to > p.from ? "lines begin" : "line stands") + " at " + r.line + " " + OF[p.copy] + "."), actions(anyway("Open at line " + r.line), cited())); break;
        case "changed": said.replaceChildren(standing(p.from > 0 ? "This has changed since it was written down." : "This file has changed since it was written down."), p.from > 0 ? now(r) : null, actions(anyway("Open it anyway"), cited())); break;
        case "cannot compare": said.replaceChildren(standing("KILN cannot tell whether it still says the same.", "The version that was read is not here."), actions(anyway("Open it anyway"))); break;
        case "gone": said.replaceChildren(standing("The file is not " + OF[p.copy] + " any more."), actions(cited())); break;
        case "outside": said.replaceChildren(standing("This leads to a file outside of the repository.", "KILN does not open it.")); break;
        case "no editor": zed = Promise.resolve(false); open.hidden = true; said.replaceChildren(standing("There is no Zed on this machine any more.", "The place can be copied.")); break;
        case "no copy": nowhere(); break;
        default: said.replaceChildren(standing("Zed did not open.", "KILN started it, and " + (r.why || "it ended") + ". The place can be copied."));
      }
      said.firstChild.scrollIntoView({ block: "nearest" });
    }
    function nowhere() {
      var folder = h("input", { type: "text", maxlength: "1000", autocomplete: "off", spellcheck: "false", placeholder: "~/code/that-program" });
      said.replaceChildren(standing("KILN does not know where your copy of this repository is."), h("form", { "aria-label": "Your copy", on: { submit: function (e) { e.preventDefault(); kit.run(e.submitter, function () { return kiln.post("/place/copy", { seal: p.seal, folder: folder.value }); }, function (r) { kit.say("Your copy is " + r.folder + "."); press(open, false); }, stale); } } }, kit.field("Folder of your copy", folder, "KILN opens files there, and changes nothing."), h("span", { cls: "row row--gap" }, button("Use this folder", "secondary", null, { type: "submit" })))); folder.focus();
    }
    has().then(function (yes) { open.hidden = !yes; if (!yes && !p.file) root.hidden = true; });
    if (!p.file) { open.textContent = p.words || "Open this folder in Zed"; open.removeAttribute("aria-label"); var root = h("span", { cls: "place" }, open, said); return root; }
    return h("span", { cls: "place" }, h("span", { cls: "place__row" }, name, h("span", { cls: "meta" }, OF[p.copy]), open, link("Copy", function (e) { copy(e.currentTarget, p); }, { "aria-label": "Copy " + plain(p) })), said, under);
  }
  return place;
};
