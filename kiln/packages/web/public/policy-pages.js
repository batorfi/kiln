// r61 T041, T042: Models & policy, and the roles. What may run where, leave the machine and cost. A change is shown before and after, and done only after a yes to exactly that. Every text is set as text.
"use strict";
(function () {
  var kiln = window.kiln, kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, pill = kit.pill, note = kit.note, button = kit.button, header = kit.header, clock = kit.clock, usd = kit.usd, field = kit.field, page = document.querySelector("main").dataset.page, data = null, disk = null, seen = {}, tried = {}, asking = 0;
  var feed = function () { return button("Feed KILN", "secondary", function (e) { window.kilnFeed(e.currentTarget); }, { "aria-haspopup": "dialog", "data-feed": true }); };
  /** `#/<factory>`, `#/<factory>/models`; of the roles `#/<factory>/<role>`. */
  function asked() { var p = location.hash.replace(/^#\/?/, "").split("/").map(function (x) { try { return decodeURIComponent(x); } catch (e) { return ""; } }); return { id: p[0] || "", more: p[1] || "" }; }
  var at = function (id, more) { return "#/" + encodeURIComponent(id) + (more ? "/" + encodeURIComponent(more) : ""); }, file = function (d, name) { return h("code", {}, d.folder.replace(/\/$/, "") + "/" + name); };
  var post = function (body) { return function (yes) { return kiln.post("/policy/act", Object.assign({}, body, yes)); }; }, first = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
  /** After something was done: the page again, with a word about it. */
  var done = function (said) { return function () { disk = null; return show(true).then(function () { kit.say(said); }); }; };
  var changed = function (rows) { return rows.length ? h("div", { cls: "scroll" }, kit.sourceLines(rows)) : h("p", {}, "Nothing is different in it."); };

  function tabs(d, on) {
    var t = d.factories.map(function (f) { return [at(f.id), f.name, on === "" && f.id === d.factory]; }).concat([["/policy/roles" + at(d.factory), "Roles and their models", on === "roles"], [(on === "roles" ? "/policy" : "") + at(d.factory, "models"), "Models", on === "models"], [(on === "roles" ? "/policy" : "") + at(d.factory, "flows"), "Flows", on === "flows"], ["/policy/agents", "Other agents", false], ["/policy/zed", "Zed", false], [(on === "roles" ? "/policy" : "") + at(d.factory, "changes"), "Changes", on === "changes"]]);
    return h("nav", { "aria-label": "Models and policy" }, h("ul", { cls: "tabs" }, t.map(function (x) { return h("li", {}, h("a", { href: (on === "roles" && x[0].charAt(0) === "#" ? "/policy" : "") + x[0], "aria-current": x[2] ? "page" : null }, x[1])); })));
  }
  /** On the pages that are about one factory out of several: which one. */
  function which(d, more) { return d.factories.length < 2 ? null : field("Factory", h("select", { on: { change: function (e) { location.hash = at(e.currentTarget.value, more); } } }, d.factories.map(function (f) { return h("option", { value: f.id, selected: f.id === d.factory }, f.name); }))); }

  // ── one factory ──
  function facts(d) {
    var go = d.goes.filter(function (g) { return g.remote; }).map(function (g) { return d.kinds[g.kind]; }), not = d.goes.filter(function (g) { return !g.remote; }).map(function (g) { return d.kinds[g.kind]; }), near = d.goes.filter(function (g) { return g.private; }).map(function (g) { return d.kinds[g.kind]; });
    return kit.facts([["Models may run", d.profiles[d.profile] || d.profile], ["May go elsewhere", go.length ? go.join(", ") : "nothing"], ["Never", not.concat("pages marked as restricted", "what looks like a password or a key").join(", ")], near.length ? ["May go to your own network", near.join(", ")] : null, d.special.length ? ["For single roles", h("ul", { cls: "links" }, d.special.map(function (s) { return h("li", {}, s); }))] : null,
      ["Budget", (d.budget.usd === null ? "none of its own" : usd(d.budget.usd) + " in all") + ", " + usd(d.budget.spent) + " used"]].concat(d.budget.features.map(function (f) { return ["Budget of " + f.feature, usd(f.usd) + ", " + usd(f.spent) + " used"]; }), d.keys.map(function (k) { return ["Key for " + k.provider, k.set ? "set where this page was started. KILN does not show it" : "not set where this page was started: " + k.name]; })));
  }
  function form(d) {
    var out = h("div", {}), run = h("select", {}, Object.keys(d.profiles).map(function (k) { return h("option", { value: k, selected: k === d.profile }, first(d.profiles[k])); })), all = h("input", { type: "number", min: "0", step: "0.01", inputmode: "decimal", value: d.budget.usd === null ? "" : String(d.budget.usd) });
    var send = d.goes.map(function (g) { var c = h("input", { type: "checkbox" }); c.checked = g.remote; return { kind: g.kind, was: g.remote, box: c }; }), goes = h("fieldset", { cls: "part" }, h("legend", {}, "May go to a model elsewhere"), send.map(function (s) { return h("label", { cls: "check" }, s.box, first(d.kinds[s.kind])); }), h("small", {}, "KILN tells them apart by what a request holds. Pages marked as restricted, and what looks like a password or a key, never go."));
    var one = d.budget.features.map(function (f) { return { name: f.feature, was: f.usd, input: h("input", { type: "number", min: "0", step: "0.01", inputmode: "decimal", value: String(f.usd) }) }; }), name = h("input", { type: "text", autocomplete: "off", spellcheck: "false" }), much = h("input", { type: "number", min: "0", step: "0.01", inputmode: "decimal" });
    var clear = h("input", { type: "checkbox" }), too = h("label", { cls: "check" }, clear, "Take out its rules on what may leave, and the models of its own"), here = function () { var x = run.value === "local-only"; goes.hidden = x; too.hidden = !(x && d.profile !== "local-only"); }; run.addEventListener("change", here); here();
    var amount = function (i) { return i.value.trim() === "" ? null : Number(i.value); };
    function body() {
      var b = { act: "change", factory: d.factory }, x = {}, y = {}; if (run.value !== d.profile) b.profile = run.value; if (amount(all) !== d.budget.usd) b.budgetUsd = amount(all);
      if (!goes.hidden) { send.forEach(function (s) { if (s.box.checked !== s.was) x[s.kind] = s.box.checked; }); if (Object.keys(x).length) b.send = x; } if (!too.hidden && clear.checked) b.clear = true;
      one.forEach(function (f) { if (amount(f.input) !== f.was) y[f.name] = amount(f.input); }); if (name.value.trim()) y[name.value.trim()] = amount(much); if (Object.keys(y).length) b.features = y; return b;
    }
    var go = button("Show me what changes", "primary", function (e) { kit.twice(e.currentTarget, out, "Yes, change it", post(body()), done("Changed. It holds from the next step on.")); });
    return card("Change what " + d.name + " may do", [h("div", { cls: "two" }, field("Models may run", run), field("Budget of the factory, in dollars", all, d.budget.most === null ? "Empty: no limit of its own." : "The workshop allows " + usd(d.budget.most) + " at most.")), too, goes,
      h("details", {}, h("summary", {}, "Budgets of single features"), one.map(function (f) { return field("Budget of " + f.name + ", in dollars", f.input, "Empty: none of its own."); }), h("div", { cls: "two" }, field("Another feature", name, "As it is named in its record."), field("Its budget, in dollars", much))), h("div", { cls: "row row--gap" }, go), out,
      h("p", { cls: "side-note" }, "The settings stand in ", file(d, d.file), ". You can edit it yourself.")], { id: "change", tabindex: "-1" });
  }
  function onDisk(d) {
    var x = d.disk, out = h("div", {}), shown = h("div", {}); if (!x) return null;
    var see = function (e) { kit.run(e.currentTarget, function () { return kiln.get("/policy/disk", { factory: d.factory }); }, function (r) { disk = r; paint(); }); };
    function paint() { shown.replaceChildren.apply(shown, !disk ? [] : disk.files.map(function (f) { return h("details", { open: disk.files.length < 3 }, h("summary", {}, f.words + " · " + f.file), f.first ? note("KILN has not noted this file before.") : null, changed(f.lines)); })); }
    paint();
    return card("Settings on disk", [x.refused.length ? kit.notice("danger", "The files cannot be used as they are.", h("ul", { cls: "links" }, x.refused.map(function (r) { return h("li", {}, r + "."); }))) : null,
      x.files.length ? h("p", {}, x.first ? "KILN has not noted these settings in the record yet: " : "Changed, and not in use by a factory that runs: ", x.files.map(function (f, n) { return [n ? ", " : "", h("code", {}, f.file)]; }), ".") : x.refused.length ? null : h("p", {}, "They are in use, all of them, and nothing is wrong with them."),
      x.files.length ? h("div", { cls: "row" }, button("Check and show", "secondary", see), x.refused.length || d.closed ? null : button(x.first ? "Note them" : "Use them", "secondary", function (e) { kit.twice(e.currentTarget, out, "Yes, use them", function (yes) { var send = post({ act: "use", factory: d.factory }); var look = function () { return kiln.get("/policy/disk", { factory: d.factory }).then(function (r) { disk = r; paint(); }); }; return yes && yes.confirmed ? send(yes).catch(function (x) { return look().then(function () { throw x; }); }) : look().then(function () { return send(yes); }); }, done("They are in use from the next step on.")); })) : null, out, shown]);
  }
  function concepts(d) {
    var c = d.concepts, out = h("div", {}), READ = { off: "nothing outside this machine", named: "only pages you name, and links in them", search: "the public web, by search" };
    var research = h("select", {}, [h("option", { value: "" }, c.research === null ? "Choose" : "Leave it as it is")].concat([["search", "Public search as well"], ["named", "Only pages I name, and links in them"], ["off", "Nothing: it stays on this machine"]].map(function (o) { return h("option", { value: o[0] }, o[1]); })));
    var model = h("select", {}, [h("option", { value: "" }, "Leave it as it is"), c.own ? h("option", { value: "-" }, "The usual one") : null, c.can.map(function (m) { return h("option", { value: "=" + m }, m); })].flat().filter(Boolean)), only = h("input", { type: "checkbox" });
    var body = function () { var b = { act: "concepts", factory: d.factory }; if (research.value) b.research = research.value; if (model.value === "-") b.local = true; else if (model.value) b.model = model.value.slice(1); if (only.checked) b.onlyHere = true; return b; };
    return card("For concepts", [kit.facts([["Model", c.model ? c.model.model + ", " + c.model.place : "none is set"], ["Research may read", c.research === null ? "not chosen yet: no conversation begins before that" : READ[c.research]], c.key && c.research === "search" ? ["Key for the search", c.key.set ? "set where this page was started" : "not set where this page was started: " + c.key.name] : null]),
      d.closed ? null : h("details", { open: c.research === null }, h("summary", {}, "Change it"), field("Research may read", research), field("The model of the concept maker", model, "A model that has a kind of its own in the list of models."), h("label", { cls: "check" }, only, "For this factory only, not for new ones too"), h("div", { cls: "row row--gap" }, button("Show me what it means", "primary", function (e) { kit.twice(e.currentTarget, out, "Yes, from now on", post(body()), function (r) { return done(r.noKey ? "Recorded. " + r.noKey + " is not set where this page was started. Set it where the factory runs. KILN never asks for the key." : "Recorded.")(); }); })), out)]);
  }
  function blocked(d) { return card("Requests that were blocked", d.blocked.length ? [h("ul", { cls: "plain-list" }, d.blocked.map(function (b) { return h("li", {}, h("strong", {}, b.role), h("p", {}, b.why + ". Nothing was sent."), h("p", { cls: "meta" }, (b.times > 1 ? b.times + " times, last " : "") + clock(b.last))); })), note("In all factories of this workshop. ", h("a", { href: "/health" }, "Health"))] : h("p", {}, "None is open now.")); }
  function factory(d) {
    var change = h("div", {});
    var open = d.closed ? null : button("Change", "secondary", function () { change.replaceChildren(form(d)); change.firstChild.focus(); change.firstChild.scrollIntoView({ block: "nearest" }); });
    return h("div", { cls: "wide" }, h("div", { cls: "stack" }, card(d.name, [facts(d), h("div", { cls: "row" }, open)]), change, traces(d), concepts(d)), h("div", { cls: "stack" }, onDisk(d), blocked(d), card("What cannot be changed", h("p", {}, "A judge always uses the strongest model. No setting of a factory can change that."))));
  }

  /** r36 (designs 6 and 4): whether traces go to a program on this machine, and how long the tools of a step are kept. */
  function traces(d) {
    var t = d.traces, s = t.sending, out = h("div", {}), kept = h("div", {}), act = function (more) { return post(Object.assign({ act: "traces", factory: d.factory }, more)); }, who = t.by === null ? "" : " by " + t.by, days = h("input", { type: "number", min: "1", max: "3650", step: "1", inputmode: "numeric", value: String(t.keepDays) }), to = h("input", { type: "text", autocomplete: "off", spellcheck: "false", value: t.address });
    var off = d.closed ? null : button("Turn off", "secondary", function (e) { kit.run(e.currentTarget, function () { return act({ off: true })({}); }, done("Off. Nothing is sent any more.")); }), now = d.closed ? null : button("Try again now", "secondary", function (e) { kit.run(e.currentTarget, function () { return post({ act: "traces-again", factory: d.factory })({}); }, function (r) { return done(r.traces.sending && r.traces.sending.failing ? "It still does not arrive." : "It answers, and has what was missing.")(); }); });
    var state = function () { return !t.on ? [h("p", {}, pill("neutral", "–", "Off")), h("p", {}, "If you have a program on this machine that collects traces, KILN can send it those of this factory. You see everything here without it."), d.closed ? null : [field("Where it listens", to, "Only on this machine."), h("div", { cls: "row row--gap" }, button("Turn on…", "secondary", function (e) { kit.twice(e.currentTarget, out, "Yes, send traces", act({ address: to.value }), done("On. Each part is sent when its gate is over.")); })), out]]
      : [h("p", {}, pill("ok", "✓", "On"), " since " + clock(t.at) + ", turned on" + who), s.failing ? kit.notice("wait", first(s.failing.why) + " at " + t.address + ", since " + clock(s.failing.since) + ".", h("p", {}, "Your features go on. When it answers again, KILN sends what is missing.")) : h("p", {}, "To " + t.address + ". " + (s.last === null ? "Nothing was sent yet: a part goes when its gate is over." : "Last arrived " + clock(s.last) + ".")),
        s.refused ? note((s.refused === 1 ? "One part was" : s.refused + " parts were") + " refused by that program: " + s.why + ". They are not sent again.") : null, h("div", { cls: "row row--gap" }, s.failing ? now : null, off)]; };
    var one = h("div", {}, card("Traces to another program", state(), { id: "traces" }));
    // whether they arrive changes while nobody presses anything
    var look = function () { setTimeout(function () { if (!one.isConnected) return; if (document.hidden) return look(); kiln.get("/policy", { factory: d.factory }).then(function (n) { if (n.traces && n.traces.on && JSON.stringify(n.traces.sending) !== JSON.stringify(s)) { t = n.traces; s = t.sending; kit.renew(one, [card("Traces to another program", state(), { id: "traces" })]); } }).catch(function () { /* the frame says when KILN is away */ }).then(look); }, 5000); }; if (t.on) look();
    return [one, card("How long tools are kept", [h("p", {}, "When each step used which tool, and for how long: " + t.keepDays + (t.keepDays === 1 ? " day." : " days.") + " Gates, steps and requests stay for good."),
      d.closed ? null : [field("Keep them for, in days", days, "From 1 to 3650."), h("div", { cls: "row row--gap" }, button("Change it", "secondary", function (e) { kit.twice(e.currentTarget, kept, "Yes, keep them for less", post({ act: "tools-kept", factory: d.factory, days: Number(days.value) }), done("Changed.")); })), kept]])];
  }

  // ── models and changes ──
  function trying(d, m, again) {
    var out = h("div", {}), r = tried[d.factory + "/" + m.model];
    return [r ? h("p", {}, pill("ok", "✓", "Answered " + clock(r.at)), " " + first(r.says) + ".") : m.checked ? h("p", {}, pill("ok", "✓", "First answered " + clock(m.checked.at)), " " + first(m.checked.says) + ".") : h("p", {}, pill("wait", "●", "Never tried"), " KILN has not asked it here."),
      d.closed ? null : h("div", { cls: "row" }, button("Try it now", "secondary", function (e) { kit.twice(e.currentTarget, out, "Yes, try it", post({ act: "try", factory: d.factory, model: m.model }), function (x) { tried[d.factory + "/" + m.model] = x; again(); kit.say(m.model + " answered."); }); }, { "aria-label": "Try " + m.model + " now", "data-key": "try:" + m.model }), h("span", { cls: "meta" }, m.left ? /^KILN/.test(m.price) ? "It costs a little. " + m.price + "." : "It costs a little: " + m.price + "." : "It costs nothing. The first answer can take a minute.")), out];
  }
  function models(d) {
    var host = h("div", { cls: "halves" }), draw = function () { kit.renew(host, d.models.map(function (m) { return card(m.model, [kit.facts([["Runs", m.place], ["Costs", m.price], ["Kind", m.tier], ["Used by", m.used.length ? m.used.join(", ") : "no role of this factory"]]), trying(d, m, draw)]); })); }; draw();
    return [which(d, "models"), host, h("p", { cls: "side-note" }, "Which models there are stands in ", file(d, "models.yaml"), ". You edit it yourself.")];
  }
  /** r36 (design 5): every flow with its gates, in words. It only shows them. */
  function flows(d, all) {
    var chosen = null, host = h("div", { cls: "stack" }), side = h("div", {}), times = function (n) { return n === 1 ? "1 time" : n + " times"; };
    var used = function (f) { return f.used.length ? "used by " + f.used.map(function (u) { return u.name; }).join(", ") : "no feature began with it yet"; };
    var stop = function (f, g) { var k = f.name + " " + g.key; return h("li", {}, h("button", { cls: "stop" + (g.look === "added" ? " stop--added" : g.look === "sometimes" ? " stop--maybe" : ""), type: "button", "aria-pressed": chosen === k ? "true" : "false", "data-key": "gate:" + k, on: { click: function () { chosen = chosen === k ? null : k; draw(); } } }, g.name, g.small ? h("small", {}, g.small) : null)); };
    var draw = function () {
      kit.renew(host, all.flows.map(function (f) {
        var t = f.trouble; return h("section", { cls: "card", "aria-label": f.name }, h("div", { cls: "row row--between flow__head" }, h("h2", { cls: "flow__name" }, f.name), h("span", { cls: "side-note" }, t ? [pill("danger", "!", t.unread ? "Cannot be used" : "Not right"), " "] : f.held ? [pill("wait", "●", "Cannot be used now"), " "] : null, (f.file || "KILN’s own") + " · " + used(f))),
          t ? kit.notice("danger", t.why + ".", h("p", {}, t.unread ? "No feature can begin with a flow of these files until this is put right." : "Put it right before a feature begins with it. KILN’s check refuses it: ", t.unread ? null : h("code", {}, "kiln check flow"))) : f.held ? note("Another file here is broken. Until that is put right, KILN reads none of these files.") : null,
          f.gates.length ? h("ol", { cls: "flow", "aria-label": "Gates of " + f.name + ", in order" }, f.gates.map(function (g) { return stop(f, g); })) : null, f.noSkip ? note("Nothing can be skipped in this flow.") : null);
      }).concat(all.gates.map(function (g) { return kit.notice("danger", g.file + " cannot be read.", h("p", {}, first(g.why) + ".")); }), all.gone.map(function (g) { return note((g.features === 1 ? "One feature" : g.features + " features") + " began with “" + g.name + "”, whose file is not there any more. A feature keeps the flow it began with."); }), all.left.length ? note("Not counted, because the record cannot be read: " + all.left.join(", ") + ".") : null));
      var g = null; all.flows.forEach(function (f) { f.gates.forEach(function (x) { if (f.name + " " + x.key === chosen) g = x; }); });
      side.replaceChildren(g ? card(g.name, [g.question ? h("p", {}, g.question) : null, kit.facts([g.after ? ["Stands after", g.after] : null, ["Applies when", g.when], ["Judge", g.judge || "none: a person looks alone"], ["A person may", g.may.join(", ")], g.cases ? ["So far", g.cases.all ? (g.cases.all === 1 ? "1 case" : g.cases.all + " cases") + ": applied " + times(g.cases.applied) : "no case yet"] : null].filter(Boolean))]) : card("One gate", h("p", {}, "Choose a gate to see its question, and when it applies."))); side.setAttribute("aria-live", "polite");
    }; draw();
    return [which(d, "flows"), h("div", { cls: "wide" }, host, h("div", { cls: "stack" }, side, card("What the frames mean", h("ul", { cls: "flow flow--key" }, h("li", {}, h("span", { cls: "stop" }, "always there")), h("li", {}, h("span", { cls: "stop stop--maybe" }, "only sometimes, and says when")), h("li", {}, h("span", { cls: "stop stop--added" }, "added by your team")))), card("To change a flow", h("p", {}, "Flows are files in ", file(d, "flows"), ". This page only shows them."))))];
  }
  function changes(d) {
    var rows = d.seqs.map(function (c) {
      var k = d.factory + "/" + c.seq, box = h("div", {}), paint = function () { if (seen[k]) box.replaceChildren(seen[k].first ? note("The first version that KILN noted.") : "", changed(seen[k].lines)); }; paint();
      return h("li", {}, h("div", { cls: "row row--between" }, h("div", {}, h("strong", {}, c.words), h("p", { cls: "meta" }, clock(c.at) + " · by " + c.by + (c.version === null ? "" : " · version " + c.version))), button("What was changed", "quiet", function (e) { kit.run(e.currentTarget, function () { return kiln.get("/policy/change", { factory: d.factory, seq: c.seq }); }, function (r) { seen[k] = r; paint(); }); }, { "aria-label": "What was changed: " + c.words + ", " + clock(c.at) })), box);
    }), other = d.changes.filter(function (c) { return /of the Feed$/.test(c.title); });
    return [which(d, "changes"), card("Changes", rows.length ? h("ul", { cls: "plain-list" }, rows) : h("p", {}, "Nothing was changed yet.")), other.length ? card("Changes of the Feed", [h("ul", { cls: "plain-list" }, other.map(function (c) { return h("li", {}, h("strong", {}, c.title), h("p", { cls: "meta" }, c.time + " · " + c.detail)); })), note("Which folder it is stands only in your Feed.")]) : null];
  }

  // ── roles ──
  function roles(d, r) {
    var pick = asked().more, chosen = r && h("div", { cls: "stack" });
    if (r) {
      var redraw = function () { var out = h("div", {}), kinds = d.tiers.filter(function (t) { return t.tier !== r.tier; }), to = h("select", {}, [r.own ? h("option", { value: "-" }, "The usual one") : null].concat(kinds.map(function (t) { return h("option", { value: "=" + t.tier }, t.model + ", " + t.place); })).filter(Boolean));
        kit.renew(chosen, [card(r.name, kit.facts([["Does", r.judge ? "judges" + (r.gate ? " at " + r.gate : "") + ". It decides nothing: a person does" : "works. What it makes is looked at before it counts"], ["May use", r.tools.length ? r.tools.join(", ") : "no tools: it only answers"], ["Model", r.model ? r.model.model + ", " + r.model.place : "none is set"], ["File", file(r, r.file)]])),
          card("Its instructions, version " + r.version, [r.inUse ? null : note("The file was changed and is not in use yet. This is what stands in the file."), h("div", { cls: "said as-written" }, r.text), r.before ? h("details", { "data-key": "before" }, h("summary", {}, r.inUse ? "Compare with version " + r.before.version : "Compare with the version that is in use"), changed(r.before.lines)) : note("There is no version before this one.")]),
          r.model ? card("The model", trying(d, Object.assign({ checked: r.checked }, r.model), redraw)) : null,
          r.closed ? null : card("Another model", r.judge ? h("p", {}, "A judge always uses the strongest model. No setting can change that.") : !to.options.length ? h("p", {}, "There is no other model in the settings.") : [field("In " + d.name + ", it uses", to), h("div", { cls: "row" }, button("Show me what changes", "secondary", function (e) { var m = {}; m[r.role] = to.value === "-" ? null : to.value.slice(1); kit.twice(e.currentTarget, out, "Yes, change it", post({ act: "change", factory: d.factory, models: m }), done("Changed. It holds from the next step on.")); })), out])]); }; redraw();
    }
    return h("div", { cls: "session" }, h("div", { cls: "stack" }, which(d), card("Roles", kit.table("Roles, can be scrolled", ["Role", "Model", "Version"], d.roles.map(function (x) { return [[h("a", { href: at(d.factory, x.role), "aria-current": x.role === pick ? "true" : null }, x.name), x.judge ? h("small", {}, "judge") : null], x.model ? x.model + ", " + x.place : "none", x.version]; })))), chosen || card("A role", h("p", {}, "Choose a role to read its instructions.")));
  }

  function show(keep) {
    var a = asked(), mine = ++asking;
    return kiln.get("/policy", a.id ? { factory: a.id } : {}).then(function (d) {
      if (page === "roles" && d.roles && a.more) return kiln.get("/policy/role", { factory: d.factory, role: a.more }).then(function (r) { return [d, r]; }); if (page !== "roles" && a.more === "flows" && !d.trouble && d.factory) return kiln.get("/policy/flows", { factory: d.factory }).then(function (r) { return [d, r]; }); return [d];
    }).then(function (x) {
      if (mine !== asking) return; var d = data = x[0], on = page === "roles" ? "roles" : a.more === "models" || a.more === "flows" || a.more === "changes" ? a.more : "";
      var top = page === "roles" ? header([h("a", { href: "/policy" }, "Models & policy")], "Roles and their models", "Who does what in a factory. Roles are files that you edit.", [feed()]) : on === "flows" ? header([h("a", { href: "/policy" }, "Models & policy")], "Flows", "Which gates a feature passes. A feature keeps the flow it began with.", [feed()]) : header(["Workshop"], "What may leave this machine, and what it may cost", "For each factory. Enforced, not advised.", [feed()]);
      if (!d.factories.length) return kit.place([top, card("No factory yet", [h("p", {}, "These settings belong to a factory. As soon as there is one, they stand here."), h("p", {}, h("a", { href: "/" }, "Factories"), " · ", h("a", { href: "/policy/agents" }, "Other agents"))])], keep);
      var body = d.trouble ? [kit.notice("danger", d.trouble + ".", null), d.disk ? onDisk(d) : null] : on === "roles" ? roles(d, x[1]) : on === "models" ? models(d) : on === "flows" ? flows(d, x[1]) : on === "changes" ? changes(d) : factory(d);
      kit.place([top, tabs(d, on), d.closed && !d.trouble ? kit.standing("quiet", "It can only be read now.", d.closed + ".") : null, body], keep);
    }).catch(function (e) { if (mine !== asking) return; if (keep && data) return kit.say("Not read again: " + e.message); kit.place([header(["Workshop"], "Models & policy", null, [feed()]), card("Models & policy", [h("p", {}, first(e.message) + "."), h("p", {}, h("a", { href: "/policy" }, "Models & policy"), " · ", h("a", { href: "/" }, "Factories"))])]); });
  }
  window.addEventListener("hashchange", function () { disk = null; show(); }); kiln.again(function () { show(true); }); show();
})();
