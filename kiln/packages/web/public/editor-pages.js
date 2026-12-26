// r44 T031 (FR-010, FR-013, design 4): KILN in Zed. The texts to copy, whether Zed is on this machine, and where the person's copies are. KILN changes nothing in Zed. Every text is set as text.
"use strict";
(function () {
  var kiln = window.kiln, kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, button = kit.button, asking = 0, changing = false, all = null;
  var feed = function () { return button("Feed KILN", "secondary", function (e) { window.kilnFeed(e.currentTarget); }, { "aria-haspopup": "dialog", "data-feed": true }); }, first = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };

  function tabs(copies) {
    var f = copies.filter(function (c) { return c.key.indexOf("factory:") === 0; }).map(function (c) { return { id: c.key.slice(8), name: c.name }; }), at = function (more) { return "/policy#/" + encodeURIComponent(f[0].id) + "/" + more; };
    var t = f.map(function (x) { return ["/policy#/" + encodeURIComponent(x.id), x.name]; }).concat(f.length ? [["/policy/roles#/" + encodeURIComponent(f[0].id), "Roles and their models"], [at("models"), "Models"]] : [], [["/policy/agents", "Other agents"], ["/policy/zed", "Zed", true]], f.length ? [[at("changes"), "Changes"]] : []);
    return h("nav", { "aria-label": "Models and policy" }, h("ul", { cls: "tabs" }, t.map(function (x) { return h("li", {}, h("a", { href: x[0], "aria-current": x[2] ? "page" : null }, x[1])); })));
  }
  function text(title, words) {
    return [h("div", { cls: "row row--between" }, h("p", {}, h("strong", {}, title)), button("Copy", "secondary", function (e) { var b = e.currentTarget; navigator.clipboard.writeText(words).then(function () { kit.say(title + " are copied."); }, function () { kit.say("The browser did not let KILN copy it. Select the text and copy it."); }); b.focus(); }, { "aria-label": "Copy the " + title.toLowerCase() })), h("pre", { cls: "command command--tall", tabindex: "0", "aria-label": title }, words)];
  }

  // ── on this machine ──
  function machine(d) {
    var with_ = d.copies.find(function (c) { return c.folder !== null; });
    var opened = function (r) {
      var what = r.file ? "The " + r.file + " of " + with_.name : "The folder of " + with_.name;
      kit.say(r.state === "opened" ? what + " is open in Zed." : r.state === "no editor" ? "KILN does not find Zed any more." : r.state === "failed" ? "Zed did not open: " + r.why + "." : "KILN does not find your copy of " + with_.name + " any more.");
    };
    return card("On this machine", d.zed ? [kit.facts([["Zed", "found"], ["Opens places", "yes"]]), with_ ? [h("div", { cls: "row row--gap" }, button("Try it", "secondary", function (e) { kit.run(e.currentTarget, function () { return kiln.post("/editor/act", { act: "open", about: with_.key }); }, opened); })), h("p", { cls: "side-note" }, "Opens the README of " + with_.name + " in your copy.")] : null]
      : [kit.facts([["Zed", "not found"], ["Opens places", "no"]]), h("p", { cls: "side-note" }, "If it is in an unusual place, set KILN_ZED to the whole path of its command, and start KILN again.")]);
  }

  // ── your copies ──
  function copies(d) {
    if (!d.copies.length) return card("Your copies", h("p", {}, "There is no factory and no space in Explore yet."));
    var why = h("p", { cls: "side-note" }, "Places from knowledge open there. Places from a gate open in the factory’s copy.");
    if (!changing) return card("Your copies", [kit.facts(d.copies.map(function (c) { return [c.name, c.folder === null ? "not known" : h("span", { cls: "path" }, c.folder)]; })), h("div", { cls: "row row--gap" }, button("Change", "secondary", function () { changing = true; draw(true); var i = document.querySelector("main select"); if (i) i.focus(); })), why]);
    var one = h("select", {}, d.copies.map(function (c) { return h("option", { value: c.key }, c.name); })), folder = h("input", { type: "text", maxlength: "1000", autocomplete: "off", autocapitalize: "off", spellcheck: "false" }), out = h("div", {}), of = function () { var c = d.copies.find(function (x) { return x.key === one.value; }); folder.value = c.folder || ""; out.replaceChildren(); }; one.addEventListener("change", of); of();
    var save = h("button", { type: "submit", cls: "button button--primary" }, "Use this folder"), send = function (e) {
      e.preventDefault(); out.replaceChildren();
      kit.run(save, function () { return kiln.post("/editor/act", { act: "copy", about: one.value, folder: folder.value }); }, function (r) { changing = false; return show(true).then(function () { kit.say("Places of " + r.name + " open in " + r.folder + "."); }); }, function (x) { if (x.status !== 422 && x.status !== 400 && x.status !== 409) return false; out.replaceChildren(kit.notice("danger", first(x.message) + ".", null)); folder.focus(); return true; });
    };
    return card("Your copies", h("form", { on: { submit: send } }, kit.field("Whose copy", one), kit.field("The folder on this machine", folder, "It has to be a copy of the same repository."), out, h("div", { cls: "row row--gap" }, save, button("Leave it", "secondary", function () { changing = false; draw(true); })), why));
  }

  // ── the page ──
  function draw(keep) {
    var d = all;
    kit.place([kit.header([h("a", { href: "/policy" }, "Models & policy")], "KILN in Zed", "KILN changes nothing in Zed. You copy what you want to have.", [feed()]), tabs(d.copies), h("div", { cls: "wide" }, h("div", { cls: "stack" },
      card("1. Tasks", [h("p", {}, "In Zed, open the command palette, run ", h("strong", {}, "zed: open tasks"), " and paste this. The paths are those of this machine."), text("Six tasks", d.tasks), h("p", { cls: "side-note" }, "Another editor that can run a command can use the same ones. If your list has tasks already, put these between its brackets.")]),
      card("2. Keys, if you like", [h("p", {}, "Run ", h("strong", {}, "zed: open keymap file"), ". Any free keys will do."), text("Three keys", d.keys)]),
      card("3. Let Zed’s agent ask KILN", [d.agents.length ? kit.standing("quiet", "Allowed now: " + d.agents.join(", ") + ".", "Each has the text for its settings on its own page.") : kit.standing("info", "Allow it first.", "Without that it gets nothing but a sentence that says so."), h("div", { cls: "row row--gap" }, h("a", { cls: "button button--secondary", href: "/policy/agents#/allow/Zed" }, "Allow Zed’s agent"), h("a", { href: "/policy/agents" }, "What it may ask"))])),
      h("div", { cls: "stack" }, machine(d), copies(d), card("Another editor", h("p", {}, "Places can be copied as file and line."))))], keep);
  }
  function show(keep) {
    var mine = ++asking; return kiln.get("/editor").then(function (d) { if (mine !== asking) return; all = d; draw(keep); }).catch(function (e) { if (mine !== asking) return; if (keep) return kit.say("Not read again: " + e.message); kit.place([kit.header([h("a", { href: "/policy" }, "Models & policy")], "KILN in Zed", null, [feed()]), card("What KILN says", h("p", {}, first(e.message) + "."))]); });
  }
  // while a folder is being written it is not built again
  kiln.again(function () { if (!changing) show(true); }); show();
})();
