// r44 T024 (FR-031, FR-032, FR-036, designs 3, 3b and 3c): which other agents may ask KILN. The list, allowing one or changing what it may, and what one was given. Nothing is allowed before a yes to exactly that. Every text is set as text.
"use strict";
(function () {
  var kiln = window.kiln, kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, pill = kit.pill, note = kit.note, button = kit.button, many = kit.many, clock = kit.clock, facts = kit.facts, asking = 0, shown = false, fresh = null, settled = "";
  var feed = function () { return button("Feed KILN", "secondary", function (e) { window.kilnFeed(e.currentTarget); }, { "aria-haspopup": "dialog", "data-feed": true }); }, crumbs = function (more) { return [h("a", { href: "/policy" }, "Models & policy")].concat(more ? [h("a", { href: "#/" }, "Other agents")] : []); };
  /** `#/`, `#/allow`, `#/allow/<name>`, `#/change/<name>`, `#/agent/<name>`. */
  function asked() { var p = location.hash.replace(/^#\/?/, "").split("/").map(function (x) { try { return decodeURIComponent(x); } catch (e) { return ""; } }); return { at: p[0] || "", name: p[1] || "" }; }
  var to = function (at, name) { return "#/" + at + (name ? "/" + encodeURIComponent(name) : ""); }, go = function (at, name) { if (location.hash === to(at, name)) return show(); location.hash = to(at, name); }, link = function (at, name, text, look) { return h("a", { href: to(at, name), cls: look ? "button button--" + look : null }, text); };
  var post = function (body) { return function (yes) { return kiln.post("/agents/act", Object.assign({}, body, yes)); }; }, RUNS = { here: "on this machine", elsewhere: "elsewhere" }, first = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };

  function tabs(things) {
    var f = things.filter(function (t) { return t.key.indexOf("factory:") === 0; }).map(function (t) { return { id: t.key.slice(8), name: t.name }; }), at = function (more) { return "/policy#/" + encodeURIComponent(f[0].id) + "/" + more; };
    var t = f.map(function (x) { return ["/policy#/" + encodeURIComponent(x.id), x.name]; }).concat(f.length ? [["/policy/roles#/" + encodeURIComponent(f[0].id), "Agents"], [at("models"), "Models"]] : [], [["#/", "Other agents", true], ["/policy/zed", "Zed"]], f.length ? [[at("changes"), "Changes"]] : []);
    return h("nav", { "aria-label": "Models and policy" }, h("ul", { cls: "tabs" }, t.map(function (x) { return h("li", {}, h("a", { href: x[0], "aria-current": x[2] ? "page" : null }, x[1])); })));
  }

  // ── the list ──
  function list(d) {
    var leave = function (k) { return button("Leave it", "secondary", function (e) { kit.run(e.currentTarget, function () { return kiln.post("/agents/act", { act: "leave", name: k.name }); }, function () { return show(true).then(function () { kit.say(k.name + " is not shown any more. It still gets nothing."); }); }); }, { "aria-label": "Leave " + k.name }); };
    var row = function (c) { return h("div", { cls: "item" }, h("div", {}, h("p", {}, link("agent", c.name, c.name)), h("p", { cls: "meta" }, ["model runs " + RUNS[c.where], c.about.length ? "may ask about " + c.about.join(", ") : "what it could ask about is not there any more", "asked " + many(c.asked, "time") + " in seven days" + (c.held ? ", " + many(c.held, "time") + " something was held back" : "")].join(" · "))), h("div", { cls: "row" }, pill("ok", "✓", "Allowed"), h("a", { href: to("change", c.name), cls: "button button--secondary", "aria-label": "Change " + c.name }, "Change"))); };
    kit.place([kit.header(crumbs(), "What other agents may ask KILN", "An agent that helps you code can ask what KILN knows. It can only read, and only if you allow it.", [feed()]), tabs(d.things), h("div", { cls: "wide" }, h("div", { cls: "stack" },
      d.asked.length ? card("Asked, and got nothing", d.asked.map(function (k) { return h("div", { cls: "item" }, h("div", {}, h("p", {}, h("strong", {}, k.name)), h("p", { cls: "meta" }, "tried " + many(k.times, "time") + ", the last at " + clock(k.lastAt) + " · nobody has allowed it")), h("div", { cls: "row" }, h("a", { href: to("allow", k.name), cls: "button button--secondary", "aria-label": "Look at " + k.name }, "Look at it"), leave(k))); })) : null,
      card("Allowed", [d.allowed.length ? d.allowed.map(row) : h("p", {}, "No agent is allowed to ask KILN."), h("div", { cls: "row row--gap" }, link("allow", "", "Allow an agent", "primary")),
        d.ended.length ? h("details", { "data-key": "ended" }, h("summary", {}, "Not allowed any more"), h("ul", { cls: "links" }, d.ended.map(function (c) { return h("li", {}, link("agent", c.name, c.name), " · since " + clock(c.ended)); }))) : null])),
      h("div", { cls: "stack" }, card("What an agent can ask", h("ul", { cls: "links" }, ["Who is building a path", "What the knowledge base says", "Which module a file belongs to", "What calls what", "Where a factory may work, and its state"].map(function (x) { return h("li", {}, x); }))),
        card("What it never gets", [h("p", {}, "Your notebook, your Bench, your Feed, and your own questions in Explore. Nothing that looks like a secret."), h("p", {}, "It cannot decide, change or start anything.")])))], shown);
  }

  // ── allowing one, and changing what it may ──
  function form(d, was, name) {
    var out = h("div", {}), called = h("input", { type: "text", maxlength: "40", autocomplete: "off", autocapitalize: "off", spellcheck: "false", value: name }), old = d.ended.find(function (c) { return c.name === name; }), start = was || { where: "elsewhere", keys: [] };
    var radio = function (v, text, more) { var i = h("input", { type: "radio", name: "where", value: v }); i.checked = start.where === v; return h("label", { cls: "choice" }, i, text, h("span", {}, more)); }, boxes = d.things.map(function (t) { var i = h("input", { type: "checkbox", value: t.key }); i.checked = start.keys.indexOf(t.key) >= 0; return i; });
    var where = h("fieldset", { cls: "field" }, h("legend", {}, "Where does its model run?"), radio("here", "On this machine", "What KILN answers stays here."), radio("elsewhere", "Elsewhere, or I do not know", "What KILN answers leaves this machine. The rules of each factory apply."));
    // what stands on the page as the question is what was asked: another choice takes the question away
    var claude = /^\s*claude code\s*$/i, only_ = function () { var here = where.querySelector("input[value=here]"), is = claude.test(called.value); here.disabled = is; if (is) where.querySelector("input[value=elsewhere]").checked = true; }; called.addEventListener("input", only_); only_();
    var clear = function () { out.replaceChildren(); }; called.addEventListener("input", clear); where.addEventListener("change", clear);
    var about = h("fieldset", { cls: "field", on: { change: clear } }, h("legend", {}, "What may it ask about?"), d.things.length ? d.things.map(function (t, n) { return h("label", { cls: "check" }, boxes[n], t.name); }) : h("p", {}, "There is no factory and no space in Explore yet."));
    var send = function (yes) { var on = where.querySelector("input:checked"), body = { name: was ? was.name : called.value.trim(), where: on && on.value, about: boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; }) }; return kiln.post("/agents/act", Object.assign(was ? { act: "change" } : { act: "allow" }, body, yes)); };
    var done = function (r) { fresh = was ? null : r.name; settled = was ? "Changed. It holds from its next question on." : r.name + (r.settings ? " may ask now. Put the text below into its settings." : " may ask now."); go("agent", r.name); };
    var submit = function (e) { e.preventDefault(); kit.twice(look, out, was ? "Yes, change it" : "Yes, allow it", send, done, function (x) { var i = x.body && { name: called, about: boxes[0] }[x.body.field]; if (!i || !i.isConnected) return false; out.replaceChildren(kit.notice("danger", first(x.message) + ".", null)); i.focus(); return true; }); }, look = h("button", { type: "submit", cls: "button button--primary", disabled: !d.things.length }, "Look at it once more");
    kit.place([kit.header(crumbs(true).concat(was ? [link("agent", was.name, was.name)] : []), was ? "Change what " + was.name + " may ask" : "Allow an agent", null, [feed()]), h("div", { cls: "wide" }, h("form", { cls: "stack", on: { submit: submit } }, card(was ? "What it may" : "Which agent", [was ? null : kit.field("Its name", called, "The name you write into its settings. KILN shows you the text afterwards."), old ? note("You allowed an agent of this name before, and took it back.") : null, where, about, was && was.gone ? note(many(was.gone, "thing") + " that it could ask about " + (was.gone === 1 ? "is" : "are") + " not there any more.") : null, h("div", { cls: "row row--gap" }, look, h("a", { href: was ? to("agent", was.name) : "#/", cls: "button button--quiet" }, "Leave it")), out])),
      h("div", { cls: "stack" }, card("What allowing is", kit.standing("quiet", "It is your consent, and no wall.", "A program that you start can read your files without KILN, and can call itself by another name.")), card("Questions to a model", h("p", {}, "If the agent asks something that needs thinking, a model on this machine answers, after the work of your factories. KILN never spends money for another agent."))))]);
  }

  // ── one agent ──
  var STATE = { answered: ["ok", "✓", "Answered"], held: ["wait", "●", "Part held back"], refused: ["neutral", "–", "Refused"], prepared: ["info", "ⓘ", "Prepared"] };
  function settings(c) {
    var one = function (title, text) { return h("details", { open: fresh === c.name && title === "For Zed", "data-key": title }, h("summary", {}, title), h("pre", { cls: "command", tabindex: "0", "aria-label": "Settings " + title }, text), button("Copy", "secondary", function (e) { var b = e.currentTarget; navigator.clipboard.writeText(text).then(function () { kit.say("Copied."); }, function () { kit.say("The browser did not let KILN copy it."); }); b.focus(); }, { "aria-label": "Copy the text " + title })); };
    return card("Its settings", [h("p", {}, fresh === c.name ? "Put this into its settings. It names KILN on this machine, and no secret." : "The text for its settings is still the same."), one("For Zed", c.settings.zed), one("For most others", c.settings.others)]);
  }
  /** r68 (design c8): Claude Code runs the commands of KILN itself. */
  function commands(c, d, end) {
    var not = d.things.filter(function (t) { return c.keys.indexOf(t.key) < 0; }).map(function (t) { return t.name; }), at = function (g) { var s = STATE[g.state]; return [kit.clock(g.at), first(g.asked) + (g.about ? ", " + g.about : ""), [first(g.got), g.state === "held" || g.state === "refused" ? h("small", {}, s[2]) : null]]; };
    return [kit.header(crumbs(true), c.name, "Its model does not run on this machine. What it reads leaves it." + (c.ended ? " It may not ask any more, since " + clock(c.ended) + "." : ""), [feed()]), h("div", { cls: "stack" },
      card("What it may ask about", [c.ended ? h("p", {}, "Nothing any more.") : kit.table("What it may ask about, can be scrolled", ["Factory or space", "Since"], (c.about.length ? [[c.about.join(", "), clock(c.since) + ", by " + c.by]] : []).concat(not.length ? [[not.join(", "), "not allowed"]] : [])),
        h("div", { cls: "row row--gap" }, c.ended ? link("allow", c.name, "Allow it again", "secondary") : [link("change", c.name, not.length ? "Allow or end one" : "Change", "secondary"), button("End all of it", "secondary", end)])]),
      card("What it can do", [h("ul", { cls: "gd-need" }, [["✓", "Read, except what is restricted, and keys and passwords"], ["✓", "Write notes, comments and drafts of yours"], ["–", "Decide, spend, send, delete, or give a right: it can only prepare that, and you confirm it"]].map(function (x) { return h("li", {}, h("span", { "aria-hidden": "true" }, x[0]), h("span", {}, x[1])); })), h("p", {}, h("a", { href: "/prepared" }, "What it has prepared")), note("KILN knows Claude Code by marks that it sets on its commands. A program that hides them on purpose could pass for you. This protects you from mistakes, not from an attack on your account.")]),
      card("What it was given", [c.given.length ? kit.table("What it was given, can be scrolled", ["When", "What", "It got"], c.given.map(at)) : h("p", {}, "It has asked nothing yet."), note("Names and numbers, and not what stands there.")]))];
  }
  function agent(c, d) {
    var end = function (e) { kit.run(e.currentTarget, function () { return kiln.post("/agents/act", { act: "end", name: c.name }); }, function () { fresh = null; return show(true).then(function () { kit.say(c.name + " may not ask any more."); }); }); };
    if (c.commands) return kit.place(commands(c, d, end), shown);
    kit.place([kit.header(crumbs(true), c.name, "Its model runs " + RUNS[c.where] + ". " + (c.ended ? "It may not ask any more, since " + clock(c.ended) + "." : "Allowed by " + c.by + ", " + clock(c.since) + "."), [feed()]), h("div", { cls: "wide" }, h("div", { cls: "stack" }, card("What it was given", [c.given.length ? kit.table("What it was given, can be scrolled", ["When", "It asked", "It got", "What came of it"], c.given.map(function (g) { var s = STATE[g.state]; return [clock(g.at), g.asked + (g.about ? ", " + g.about : ""), [g.got, g.model ? h("small", {}, g.model + ", here, " + (g.seconds || 0) + " s") : null], pill(s[0], s[1], s[2])]; })) : h("p", {}, "It has asked nothing yet."), note("KILN keeps no words of the question or the answer.")])),
      h("div", { cls: "stack" }, card("What it may", [facts([["Ask about", c.ended ? "nothing any more" : c.about.join(", ") || "nothing: what it could ask about is not there any more"], ["Model runs", RUNS[c.where]], ["Held back so far", many(c.held, "time")]]), h("div", { cls: "row row--gap" }, c.ended ? link("allow", c.name, "Allow it again", "secondary") : [link("change", c.name, "Change", "secondary"), button("Do not allow it any more", "secondary", end)])]), c.ended ? null : settings(c)))], shown);
  }

  function show(keep) {
    var a = asked(), mine = ++asking; shown = keep === true;
    return kiln.get("/agents").then(function (d) { if (!a.name || a.at === "allow") return [d]; return kiln.get("/agents/one", { name: a.name }).then(function (c) { return [d, c]; }); }).then(function (x) {
      if (mine !== asking) return; if (a.at !== "agent") fresh = null; var d = x[0], c = x[1];
      if (a.at === "allow") form(d, null, a.name); else if (a.at === "change" && c && !c.ended) form(d, c, c.name); else if (c) agent(c, d); else list(d);
      if (settled) { kit.say(settled); settled = ""; }
    }).catch(function (e) { if (mine !== asking) return; if (keep) return kit.say("Not read again: " + e.message); kit.place([kit.header(crumbs(true), "Other agents", null, [feed()]), card("Other agents", [h("p", {}, first(e.message) + "."), h("p", {}, h("a", { href: "#/" }, "Other agents"))])]); });
  }
  // while somebody fills in a form it is not built again
  kiln.again(function () { var at = asked().at; if (at !== "allow" && at !== "change") show(true); }); window.addEventListener("hashchange", function () { show(); }); show();
})();
