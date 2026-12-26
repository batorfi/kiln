// r61 T023 to T026: Now, the gate brief, a feature from its record and the record of one factory. A page names what it shows; the folder, the model and the person are KILN's to know. Every text is set as text.
"use strict";
(function () {
  var kiln = window.kiln, kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, pill = kit.pill, note = kit.note, button = kit.button, header = kit.header, many = kit.many, field = kit.field, kept = kit.kept, page = document.querySelector("main").dataset.page, of = window.kilnFactory(kit), a = of.a, to = of.to, gateAt = of.gateAt, featureAt = of.featureAt, feed = of.feed, asked = of.asked, factory = of.factory, tabs = of.tabs, failed = of.failed, writing = of.writing, past = window.kilnPast ? window.kilnPast(kit) : null;

  // ── Now ──
  function command(c) {
    var press = function (decision, words) { return function (e) { kit.run(e.currentTarget, function () { return kiln.post("/gate/decide", { act: "command", unit: c.unit, callId: c.callId, tool: c.tool, decision: decision, digest: c.digest }); }, function () { kit.say(words); soon(); }, function (x) { if (x.status !== 409) return false; soon(); return false; }); }; };
    return h("section", { cls: "card", "aria-label": "A command waits" }, h("div", { cls: "row row--between" }, h("h2", { cls: "doc-title" }, "A command waits for you"), pill("danger", "!", "Your word is needed")), h("p", {}, "The step wants to use ", h("strong", {}, c.shown), ". It stands until you allow or refuse it. This is all of it:"),
      c.says.map(function (s) { return [note(s.name), h("pre", { cls: "command", tabindex: "0" }, s.text)]; }), c.hidden ? h("p", { cls: "missing" }, many(c.hidden, "character does", "characters do") + " not print. Each stands here as its code, like <U+200B>.") : null, h("div", { cls: "row" }, button("Allow this once", "secondary", press("allow", "Allowed. The step goes on."), { "data-key": "allow:" + c.callId }), button("Refuse", "secondary", press("refuse", "Refused. The step goes on without it."), { "data-key": "refuse:" + c.callId })), note("Recorded under your name. It decides no gate."));
  }
  function handOver(f, x) {
    if (x.state === "on") return [pill("delegated", "◆", "On"), h("p", {}, x.by.charAt(0).toUpperCase() + x.by.slice(1) + " turned it on, " + kit.clock(x.at) + ". KILN approves in that name as long as no judge objects: " + x.covers.join(", ") + "."), h("p", {}, x.merge ? "The merge is in it." : "The merge is not in it."), h("div", { cls: "row" }, button("End it", "secondary", function (e) { kit.run(e.currentTarget, function () { return kiln.post("/gate/act", { act: "end-hand-over", feature: f, key: kit.newKey() }); }, function () { kit.say("It is ended. Every gate waits for you again."); return again(); }); }, { "data-key": "end:" + f }))];
    if (x.state === "ended") return h("p", {}, "It ended, because " + x.why + ". A feature can be handed over once.");
    if (x.state === "cannot") return h("p", {}, x.why + ".");
    var merge = h("input", { type: "checkbox", "data-key": "merge:" + f }), out = h("div", {}), key = kit.newKey();
    return [h("p", {}, "KILN can approve the rest in your name as long as no judge objects: " + x.covers.join(", ") + "."), h("label", { cls: "check" }, merge, "The merge too"), h("div", { cls: "row" }, button("Hand over the rest…", "secondary", function (e) { kit.twice(e.currentTarget, out, "Hand it over", function (c) { return kiln.post("/gate/act", Object.assign({ act: "hand-over", feature: f, key: key, merge: merge.checked }, c)); }, function () { kit.say("It is handed over."); return again(); }); }, { "data-key": "hand:" + f })), out];
  }
  var again = function () {}, soon = function () {};
  function step(s) {
    var key = "steer:" + kiln.factory + ":" + s.unit, box = s.judge ? null : writing(key, { "data-key": key, maxlength: "10000" });
    return card("The running step", [h("p", {}, h("strong", {}, s.what)), h("p", { cls: "meta" }, [s.role, s.model, s.place, s.since ? "for " + kit.long(Date.now() - s.since) : null].filter(Boolean).join(" · ")), s.again ? note("KILN took it up again after a stop.") : null,
      s.judge ? h("p", {}, "This step judges, so nobody can say something to it.") : [field("Say something to the step", box, "It reads this before it goes on. It decides no gate."), h("div", { cls: "row" }, button("Send", "secondary", function (e) { kit.run(e.currentTarget, function () { return kiln.post("/gate/act", { act: "steer", unit: s.unit, text: box.value }); }, function () { kept.write(key, null); box.value = ""; kit.say("The step will read it."); }); }, { "data-key": "send:" + s.unit }))]]);
  }
  /** r63 (FR-050): the next request could go over the limit. Nothing was sent, and nothing is lost. */
  function atLimit(f) {
    var l = f.limit; if (!l || !l.stopped) return null; var key = kit.newKey(), least = l.spentUsd + l.stopped.needsUsd, to = h("input", { type: "number", min: "0", step: "0.01", inputmode: "decimal", "data-key": "limit:" + f.feature, value: (Math.ceil(Math.max(least, l.limitUsd * 2) * 100) / 100).toFixed(2) });
    return h("section", { cls: "card", "aria-label": "The limit is reached" }, h("div", { cls: "row row--between" }, h("h2", { cls: "doc-title" }, "It has reached its limit"), pill("wait", "●", "Waits for you")), h("p", {}, "It has cost " + kit.usd(l.spentUsd) + " of at most " + kit.usd(l.limitUsd) + ". The next request can cost up to " + kit.usd(l.stopped.needsUsd) + ", so it was not sent. Everything that was finished is kept."),
      field("The most it may cost from now on, in dollars", to, "It goes on when there is room for the next request: from " + kit.usd(Math.ceil(least * 100) / 100) + "."), h("div", { cls: "row" }, button("Raise the limit", "secondary", function (e) { kit.run(e.currentTarget, function () { return kiln.post("/gate/decide", { act: "raise-limit", feature: f.feature, key: key, toUsd: Number(to.value) }); }, function (r) { kit.say("The limit is " + kit.usd(r.limitUsd) + " now. It is recorded under your name."); return again(); }, function () { key = kit.newKey(); return false; }); }, { "data-key": "raise:" + f.feature })));
  }
  function sendBack(f) {
    if (!f.sendBack.length) return null; var key = "back:" + kiln.factory + ":" + f.feature, why = writing(key, { "data-key": key }), where = h("select", { "data-key": "where:" + f.feature }, h("option", { value: "" }, "Choose a place"), f.sendBack.map(function (s) { return h("option", { value: s.value }, s.name); })), out = h("div", {}), id = kit.newKey();
    return h("details", { cls: "more", "data-key": "more:" + f.feature }, h("summary", {}, "Send it back…"), h("div", {}, h("p", {}, "To a place before, also when no gate waits."), field("Back to", where), field("Why", why, "The next author reads this."), h("div", { cls: "row" }, button("Send back…", "secondary", function (e) { kit.twice(e.currentTarget, out, "Send it back", function (c) { return kiln.post("/gate/decide", Object.assign({ act: "send-back", feature: f.feature, key: id, target: where.value, note: why.value }, c)); }, function (r) { kept.write(key, null); kit.say("It goes back to " + r.to + "."); return again(); }); })), out));
  }
  function one(f, alone) {
    var g = f.gate, s = f.stopped;
    return h("section", { "aria-label": f.name }, alone ? null : h("h2", { cls: "doc-title" }, f.name), card("Where it is", kit.rail(f.rail)),
      h("div", { cls: "session" }, h("div", { cls: "stack" }, atLimit(f), f.command ? command(f.command) : null,
        g ? h("section", { cls: "card", "aria-label": "A gate waits" }, h("div", { cls: "row row--between" }, h("h2", { cls: "doc-title" }, g.name), pill("wait", "●", "Waits for you")), h("p", {}, "Since " + kit.clock(g.since) + (g.round > 1 ? ", round " + g.round : "") + "."), h("div", { cls: "row" }, a(gateAt(g.gateId), "Open the brief", "primary"))) : null,
        s ? h("section", { cls: "card", "aria-label": "It has stopped" }, h("div", { cls: "row row--between" }, h("h2", { cls: "doc-title" }, "It has stopped"), pill("danger", "!", "Stopped")), s.what ? h("p", {}, "The last step that failed: " + s.what + ".") : null, s.why ? h("p", { cls: "pre" }, s.why) : null, h("p", {}, a(featureAt(f.feature), "See all its steps"))) : null,
        f.step ? step(f.step) : g || s ? null : card("The running step", h("p", {}, "Nothing runs at this moment. " + f.now.charAt(0).toUpperCase() + f.now.slice(1) + "."))),
        h("div", { cls: "stack" }, card("Your delegation", handOver(f.feature, f.handOver)), card("What comes next", h("p", {}, f.next.length ? f.next.join(", then ") + "." : "Nothing after this.")),
          card("So far", [kit.facts([["Steps finished", String(f.soFar.steps)], ["Gates decided", String(f.soFar.gates)], ["Spent", f.limit ? kit.usd(f.limit.spentUsd) + " of at most " + kit.usd(f.limit.limitUsd) : kit.usd(f.soFar.usd)], ["Left this machine", many(f.soFar.left, "request")]]), h("p", {}, a(featureAt(f.feature), "Its whole record")), sendBack(f)]))));
  }
  function now() {
    var host = h("div", {}), top = h("div", {}), told = h("div", {}), begun = false, prefs = h("div", {}), calm = h("div", { id: "focus-region" });
    function draw(d) {
      var n = d.features.length, f = d.features[0], c = d.features.find(function (x) { return x.command; });
      var title = !n ? "Nothing is worked on" : c ? "A command waits for you" : n > 1 ? n + " features are under way" : f.gate ? f.name + " waits at " + f.gate.name : f.stopped ? f.name + " has stopped" : f.name + " is under way";
      var head = [header([a("/", "Factories"), factory()], title, n === 1 && f.step && !f.gate ? "Now: " + f.step.what : null, [feed()]), tabs("")];
      var body = [n ? d.features.map(function (x) { return one(x, n === 1); }) : card("What comes next", [h("p", {}, "A feature begins when you approve it at the Roadmap gate."), h("p", {}, a(to("roadmap"), "Look at the roadmap"), " · ", a("/needs", "What waits for you"))]),
        d.over.length ? card("Finished before", [h("ul", { cls: "plain-list" }, d.over.map(function (o) { return h("li", {}, a(featureAt(o.feature), o.name), h("p", { cls: "meta" }, o.now + (o.ended ? " · " + kit.clock(o.ended) : ""))); })), h("p", {}, a("/records#factory=" + encodeURIComponent(kiln.factory), "All " + d.all + " features"))]) : null];
      if (!begun) { begun = true; top.append.apply(top, head); host.append.apply(host, body.flat().filter(Boolean)); kit.place([top, told, host, calm, prefs]); notify(prefs); focus(calm); } else { kit.refresh(top, head); kit.refresh(host, body); document.title = "KILN — " + title; }
    }
    var read = function () { return kiln.get("/now").then(draw).then(function () { focus(calm); }); }; soon = kit.live(read); again = read; kiln.again(read);
    read().then(function () { kiln.follow("/events", { snapshot: soon, message: function (e) { if (e.notifyWorthy) told.replaceChildren(h("div", { cls: "standing", role: "status" }, h("p", {}, h("strong", {}, "A gate came to you."), " ", a(gateAt(e.subject), "Open the brief")))); soon(); } }); }, failed("Now"));
  }
  /** r35 T045 (FR-066): a person's own focus. It holds back notices; what waits is always whole in Needs you. */
  function focus(out) {
    var act = function (fields, words) { return function (e) { kit.run(e.currentTarget, function () { return kiln.post("/bench/act", Object.assign({ command: "note settings" }, fields)); }, function () { kit.say(words); return focus(out); }); }; };
    return kiln.get("/bench/focus").then(function (f) {
      var list = function () { return h("ul", { cls: "plain-list" }, f.held.map(function (x) { var at = { research: "bench#/research/", spike: "bench#/spike/" }[x.where.kind]; return h("li", {}, at ? a(to(at + encodeURIComponent(x.where.id)), x.text) : x.where.kind === "suggestions" ? a(to("bench"), x.text) : x.text); })); };
      kit.renew(out, [card("Your focus", f.on ? [h("p", {}, "It is on since " + kit.clock(f.since) + ". Judged gates and policy stops still reach you."), f.held.length ? h("details", { "data-key": "held" }, h("summary", {}, many(f.held.length, "notice is", "notices are") + " held back"), list()) : h("p", {}, "Nothing is held back."), h("div", { cls: "row row--gap" }, button("End focus", "secondary", act({ focus: false }, "Focus is ended."), { "data-key": "focus" }))]
        : [f.held.length ? [h("p", {}, h("strong", {}, "While you were working")), list(), button("I have seen it", "quiet", act({ focusSeen: true }, "Noted."))] : h("p", {}, "Focus holds back notices while you work on something. Everything stays in Needs you."), h("div", { cls: "row row--gap" }, button("Turn focus on", "secondary", act({ focus: true }, "Focus is on."), { "data-key": "focus" }))])]);
    }).catch(function () { /* the page stands without it */ });
  }
  function notify(out) {
    kiln.get("/notify/prefs").then(function (p) {
      var boxes = p.gates.map(function (g) { return h("label", { cls: "check" }, h("input", { type: "checkbox", value: g.value, checked: p.on.indexOf(g.value) >= 0 }), g.name); });
      out.replaceChildren(h("details", { cls: "more" }, h("summary", {}, "Notify me about…"), h("div", {}, h("p", {}, "When one of these gates comes to you, this page says so at its top. Every gate waits in Needs you, also those that are not chosen here."), h("fieldset", {}, h("legend", {}, "Gates of this factory"), boxes), h("div", { cls: "row" }, button("Save", "secondary", function (e) { kit.run(e.currentTarget, function () { return kiln.post("/notify/set-prefs", { notifyOn: Array.from(out.querySelectorAll("input:checked"), function (i) { return i.value; }) }); }, function () { kit.say("Saved."); }); })))));
    }).catch(function () { /* the page stands without it */ });
  }

  // ── the gate brief ──
  function gate() {
    var id = asked(), mine = false, soonAgain = null, paper = null, about = null, lookKey = kit.newKey(), rest = false; if (!id) return void failed("Gate brief")(new Error("no gate is named in this address"));
    var noteKey = "gate:" + id, read = function () { return kiln.get("/gate/read", { id: id }); };
    function decided(d, fresh) {
      kit.place([header([factory(), a(featureAt(d.feature), d.name)], d.gate + (d.by ? " is decided" : " does not wait any more"), null, [a("/needs", "What waits for you", fresh ? "primary" : "secondary"), feed()]),
        card("The decision", [kit.facts([["Who", d.by], ["What", d.move], ["When", d.at ? kit.clock(d.at) : null], ["Sent to", d.target], ["Round", d.round > 1 ? String(d.round) : null], ["Note", d.note ? h("span", { cls: "as-written" }, d.note) : null]]), h("p", {}, a(to(""), "What this factory does now"), " · ", a(featureAt(d.feature), "The record of " + d.name))]),
        d.handOver ? card("The rest of this feature", handOver(d.feature, d.handOver)) : null]);
      again = function () { return read().then(function (x) { decided(x); }); }; if (rest) { rest = false; var on = kit.view.querySelector("[data-key^=\"hand:\"]"); if (on) on.click(); }
    }
    function draw(d) {
      if (d.state === "decided") return decided(d);
      var part = function (n) { var p = d.parts.find(function (x) { return x.n === n; }); return p ? card(p.n + ". " + p.title, [kit.blocks(p.blocks, to), n === 3 && d.folder ? h("p", {}, kit.spot(d.folder)) : null, n === 5 && d.objections ? objections(d) : null]) : null; }, changed = h("div", {});
      if (d.document) { // r63 T020 (designs g02, g05, g06): the document in parts, with the moves in view beside it
        paper = paper || window.kilnDocument(kit, id, about = { roadmap: to("roadmap"), history: gateAt }); about.objections = d.objections; about.look = d.objections && d.objections.canLook && !d.objections.looking ? lookAgain : null; var work = part(3);
        kit.place([header([factory(), a(featureAt(d.feature), d.name)], d.question, d.gate + " · " + (d.round > 1 ? "round " + d.round : "first round") + " · waits " + kit.long(Date.now() - d.since), [pill("wait", "●", "Waits for you"), feed()]), changed, part(1),
          h("div", { cls: "gd-brief" }, h("div", { cls: "stack" }, part(2), paper.sum, paper.work, [4, 5, 6, 7, 8].map(part), work ? h("details", { cls: "card" }, h("summary", {}, "Who worked on it"), work.lastElementChild && Array.from(work.children).slice(1)) : null, whose(d), usual(d)), h("div", { cls: "stack gd-side" }, paper.yours(), paperMoves(d), other(d)))]);
        paper.load(); return follow(d);
      }
      var begins = d.settings && d.settings.whole; // r63 (design g01): about the factory, with the decision beside the work
      kit.place([header(begins ? [factory()] : [factory(), a(featureAt(d.feature), d.name)], d.question, d.gate + (d.round > 1 ? " · round " + d.round : "") + " · waits " + kit.long(Date.now() - d.since) + (d.roadmap ? " · only a person decides here" : ""), [pill("wait", "●", "Waits for you"), feed()]), changed, part(1),
        begins ? h("div", { cls: "session" }, h("div", { cls: "stack" }, [2, 3, 4, 5, 6, 7, 8].map(part), usual(d)), h("div", { cls: "stack" }, settings(d), move(d), other(d))) : null,
        begins ? null : h("div", { cls: "session" }, h("div", { cls: "stack" }, [2, 3, 4, 5].map(part)), h("div", { cls: "stack" }, [6, 7, 8].map(part), whose(d), usual(d))), begins ? null : h("div", { cls: "session" }, d.settings ? h("div", { cls: "stack" }, move(d), other(d)) : move(d), d.settings ? settings(d) : other(d))]);
      follow(d);
      function follow(d) {
      function look() { if (mine) return; read().then(function (x) { if (mine) return; if (x.state === "decided") { kit.say("This gate was decided in the meantime."); return decided(x); } if (x.stateVersion === d.stateVersion && x.briefRef === d.briefRef && JSON.stringify([x.parts, x.objections]) === JSON.stringify([d.parts, d.objections])) return; changed.replaceChildren(h("div", { cls: "standing", role: "status" }, h("p", {}, h("strong", {}, "Something about this gate has changed since you read it."), d.document ? " What you wrote is kept." : " Your note is kept."), h("div", { cls: "row row--gap" }, button("Read it again", "secondary", function () { draw(x); })))); }, function () { /* the frame says when KILN is away */ }); }
      soonAgain = function () { clearTimeout(look.t); look.t = setTimeout(look, 600); };
      }
    }
    /** r36 (design 1b): how it usually goes at this gate. It is asked beside the brief, so the brief never waits for it. */
    function usual() {
      var key = id.split(":")[2], box = h("div", {}); if (key) kiln.get("/insights/gate", { key: key }, true).then(function (r) { if (r.says) box.append(card("Good to know", [h("p", {}, r.says.join(" ")), note("Only for your information. ", a("/insights#days=0&of=" + encodeURIComponent(r.measure) + "&group=" + encodeURIComponent(r.group), "How this is counted"))])); }, function () { /* a brief is whole without it */ }); return box;
    }
    /** r44 (design 1): said until the person has read it once. */
    function whose(d) {
      if (!d.folder || d.folder.copy !== "work" || !JSON.stringify(d.parts).includes("\"seal\"")) return null; try { if (localStorage.getItem("kiln_read_copy")) return null; } catch (e) { return null; }
      var box = card("Opening in Zed", [h("p", {}, h("strong", {}, "This is the factory’s copy.")), h("p", {}, "Read and try it there. What you change in it is not part of the feature. Say what should change with your decision."), h("div", { cls: "row" }, button("I have read it", "secondary", function () { try { localStorage.setItem("kiln_read_copy", "yes"); } catch (e) { /* it is said again */ } box.remove(); }))]); box.hidden = true;
      kiln.get("/place/editor").then(function (r) { box.hidden = r.zed !== true; }, function () {}); return box;
    }
    function objections(d) { return window.kilnObjections.box(kit, d.objections, { right: d.document ? function (e, who) { paper.right(e, who); } : null }); }
    /** What the person wrote is kept first: the judge reads the document with it. */
    function lookAgain(e) {
      kit.run(e.currentTarget, function () { return paper.flush().then(function () { return kiln.post("/gate/act", { act: "look-again", gateId: id, key: lookKey }); }); }, function (r) { lookKey = kit.newKey(); return read().then(draw).then(function () { kit.say("The " + r.role + " reads it again. This page says when that is done."); }); }, function (x) { if (x.body && x.body.stale) soonAgain(); return false; });
    }
    var chosen = null;
    /** What the Roadmap gate sets for this feature and this factory. Only what differs is sent. */
    function settings(d) {
      var s = d.settings, sel = function (list, now) { var x = h("select", {}, list.map(function (o) { return h("option", { value: String(o.value) }, o.name); })); x.value = String(now); return x; };
      var where = sel(s.profiles, s.profile), usd = h("input", { type: "number", min: "0", step: "0.01", inputmode: "decimal", value: s.budgetUsd === null ? "" : String(s.budgetUsd) }), rounds = sel(Array.from({ length: s.fixRoundsMost + 1 }, function (_, n) { return { value: n, name: n === 0 ? "Never: it asks you each time" : many(n, "time") }; }), s.fixRounds), all = h("input", { type: "checkbox" }), need = s.require.map(function (r) { return h("input", { type: "checkbox", value: r.value }); });
      var limit = h("input", { type: "number", min: "0", step: "0.01", inputmode: "decimal", value: s.begins ? s.begins.limitUsd.toFixed(2) : "" });
      chosen = function () { var o = s.whole && !s.begins ? {} : { fixRounds: Number(rounds.value) }, r = need.filter(function (i) { return i.checked; }).map(function (i) { return i.value; }); if (where.value !== s.profile) o.profile = where.value; if (usd.value !== "" && Number(usd.value) !== s.budgetUsd) o.budgetUsd = Number(usd.value); if (r.length) o.require = r; if (all.checked) o.overrideTriage = true; if (s.begins) { o.row = s.begins.id; if (limit.value !== "") o.limitUsd = Number(limit.value); } return o; };
      return card("How it runs, if you approve", [h("p", {}, "These are the settings as they are now. They count only with an approval."), s.begins ? field("The most this feature may cost, in dollars", limit, "Before a request could go over it, KILN stops and asks you.") : null, field("Where models may run", where, "For this factory, from the next step on."), field("Budget of this factory, in dollars", usd, "Work stops and asks when it is reached."), s.whole && !s.begins ? null : field("How often KILN may repair by itself", rounds),
        s.triage ? h("label", { cls: "check" }, all, "Cross Concept and Architecture too. KILN proposes to leave them out for this small change") : null, s.require.length ? h("fieldset", {}, h("legend", {}, "Gates to have in any case"), need.map(function (i, n) { return h("label", { cls: "check" }, i, s.require[n].name); }), note("Without this, KILN has them when the change touches an interface.")) : null, note("Which kinds of data may leave this machine is set on ", a("/policy", "Models & policy"), ".")]);
    }
    function move(d) {
      var why = writing(noteKey, { maxlength: "10000" }), out = h("div", {}), key = kit.newKey(), pick = null, send = button("Choose a move first", "primary", null, { type: "submit", disabled: true });
      var target = h("select", {}, h("option", { value: "" }, "Choose a place")), place = field("Send the work to", target, "Only places that this gate allows."), needs = h("small", {}); place.hidden = true; var over = window.kilnObjections.reasons(kit, id, d.objections); over.el.hidden = true; over.fields.forEach(function (f) { f.addEventListener("input", function () { fresh(); }); }); var fresh = function () { key = kit.newKey(); out.replaceChildren(); };
      var radios = d.moves.map(function (m) { return h("label", { cls: "choice" }, h("input", { type: "radio", name: "move", value: m.kind, on: { change: function () { pick = m; fresh(); send.disabled = false; send.textContent = m.name; place.hidden = !m.targets; over.el.hidden = m.kind !== "approve" || !over.any; over.fields.forEach(function (f) { f.required = m.kind === "approve"; }); target.replaceChildren.apply(target, [h("option", { value: "" }, "Choose a place")].concat((m.targets || []).map(function (t) { return h("option", { value: t.value }, t.name); }))); needs.textContent = m.note ? "Needed. It becomes the instruction for the next step." : "Not needed. It stays in the record."; } } }), m.name, h("span", {}, m.leads)); });
      why.addEventListener("input", fresh); target.addEventListener("change", fresh);
      var form = h("form", { on: { submit: function (e) {
        e.preventDefault(); if (!pick) return; if (pick.targets && !target.value) { kit.trouble(new Error("choose where the work goes")); return target.focus(); } if (pick.note && !why.value.trim()) { kit.trouble(new Error("write a note first")); return why.focus(); } if (pick.kind === "approve" && !over.full()) { kit.trouble(new Error("say why you accept what is still open")); return over.first(); } var m = pick;
        kit.twice(send, out, m.name, function (c) { return kiln.post("/gate/decide", Object.assign({ act: "move", gateId: id, key: key, kind: m.kind, briefRef: d.briefRef, stateVersion: d.stateVersion }, why.value.trim() ? { note: why.value } : {}, m.targets ? { target: target.value } : {}, chosen && m.kind === "approve" ? { settings: chosen() } : {}, over.any && m.kind === "approve" ? { accepts: over.read() } : {}, c)); },
          function () { mine = true; kept.write(noteKey, null); over.done(); return read().then(function (x) { decided(x, true); kit.say(d.gate + ": " + m.name + ". It is recorded under your name."); }); }, function (x) { if (x.body && x.body.stale) soonAgain(); return false; });
      } } }, h("fieldset", {}, h("legend", {}, "Nothing is chosen for you"), radios), place, over.el, h("label", { cls: "field" }, h("span", {}, "Your note"), why, needs), h("div", { cls: "row" }, send), out, d.not.length ? note("Not possible at this gate: " + d.not.join(", ") + ".") : null, note("It is recorded under your name."));
      return card("9. Your move", form);
    }
    /** A move for each button, beside the document. Pressing one shows what it does and asks what it needs (design g-moves). What was written goes with it. */
    function paperMoves(d) {
      var box = h("div", {}), panel = h("div", { role: "group", tabindex: "-1" }), key = kit.newKey(), last = null, going = false, on = null, x = d.objections, whole = writing(noteKey, { maxlength: "10000" }), why = window.kilnObjections.reasons(kit, id, x);
      var close = function () { var k = on; on = null; panel.replaceChildren(); var b = k && box.querySelector("[data-key=\"" + k + "\"]"); if (b) b.focus(); };
      function written(v) {
        var out = [], n = 0, short = function (s) { s = s.replace(/\s+/g, " ").trim(); return s.length > 140 ? s.slice(0, 139) + "…" : s; }, li = function (m, text) { out.push(h("li", {}, h("span", {}, m), h("span", { cls: "as-written" }, text))); };
        v.files.forEach(function (f) { f.rows.forEach(function (r) { if (r.comment !== undefined) li(String(++n), (r.id || r.title || "A part") + ": " + short(r.comment)); }); }); v.drawings.forEach(function (s) { s.comments.forEach(function (c) { li(String(++n), s.title + ": " + short(c.text)); }); });
        v.files.forEach(function (f) { f.rows.forEach(function (r) { if (r.answer !== undefined) li("?", r.question.asks + " " + short(r.answer)); }); }); return out.length ? h("ul", { cls: "gd-need" }, out) : null;
      }
      function show(m, hand) {
        var v = paper.view(), k = "move:" + (hand ? "hand" : m.kind), out = h("div", {}), w = v.written, asks = m.kind === "approve" && why.any; on = k;
        var title = m.kind === "approve" ? (asks ? (x.open.length === 1 ? "One objection is still open" : x.open.length + " objections are still open") : "Approve " + d.gate + "?") : m.kind === "revise" ? (v.digest ? "Send back" + (w.comments ? " with " + many(w.comments, "comment") : "") : "What should change?") : m.name + ": " + d.gate;
        var words = m.kind === "approve" ? (asks ? (x.open.length === 1 ? "Approve with this reason" : "Approve with these reasons") : hand ? "Approve and hand over" : "Approve") : m.kind === "revise" ? "Send back" : m.name;
        var target = m.targets ? h("select", { "data-key": "target" }, h("option", { value: "" }, "Choose a place"), m.targets.map(function (t) { return h("option", { value: t.value }, t.name); })) : null, needs = m.kind === "revise" ? !v.digest && !paper.pending() : m.kind !== "approve" && m.note;
        var ok = function () { return (!needs || whole.value.trim() !== "") && (!target || target.value !== "") && (!asks || why.full()); }, look = function () { send.disabled = going || !ok(); }, send = button(words, "primary", function (e) { go(e.currentTarget, m, words, target ? target.value : null, hand, out); }, { "data-key": "do" });
        [whole].concat(target ? [target] : [], why.fields).forEach(function (f) { f.oninput = f.onchange = look; });
        var note_ = h("label", { cls: "field" }, h("span", {}, m.kind === "approve" ? "Your note" : needs && m.kind !== "revise" ? "Why? (needed)" : v.digest ? "Something for the whole document (not needed)" : "For the whole document"), whole);
        panel.setAttribute("aria-label", title); panel.replaceChildren.apply(panel, [h("div", { cls: "gd-panel" }, h("h3", {}, title),
          m.kind === "approve" ? [asks ? why.el : null, h("p", {}, "It is committed to the branch of this feature. " + m.leads + (/[.!?]$/.test(m.leads) ? "" : ".")), v.unseen && v.unseen.length ? h("p", {}, "The " + (x ? x.judge : "judge") + " has not seen " + many(v.unseen.length, "part") + " as " + (v.unseen.length === 1 ? "it stands" : "they stand") + " now. The record says so.") : null, w.comments ? h("p", {}, "Your " + many(w.comments, "comment") + " " + (w.comments === 1 ? "stays" : "stay") + " in the record. Nobody answers " + (w.comments === 1 ? "it" : "them") + ".") : null, h("details", { open: whole.value.trim() !== "" }, h("summary", {}, "Add a note"), note_)]
            : [written(v), w.words ? h("p", {}, "Your changed words in " + many(w.words, "part") + " stay as they are.") : null, m.kind === "revise" && !v.digest ? h("p", {}, "The writer needs at least one comment, one answer or a few words.") : null, target ? h("label", { cls: "field" }, h("span", {}, "Who begins again"), target) : null, note_],
          h("div", { cls: "row row--gap" }, send, button("Not yet", "quiet", close, { "data-key": "not-yet" })), out)]);
        look(); var first = asks && !why.full() ? null : target || (needs ? whole : null); if (first) first.focus(); else if (asks && !why.full()) why.first(); else panel.focus(); panel.scrollIntoView({ block: "nearest" });
      }
      function go(b, m, words, target, hand, out) {
        var note_ = whole.value.trim(); if (going) return; going = true; b.disabled = true; paper.flush().then(function () {
          var digest = paper.view().digest, accepts = m.kind === "approve" && why.any ? why.read() : null, sign = JSON.stringify([m.kind, note_, target, digest, accepts]); if (sign !== last) { last = sign; key = kit.newKey(); } b.disabled = false; going = false;
          kit.twice(b, out, words, function (c) { return kiln.post("/gate/decide", Object.assign({ act: "move", gateId: id, key: key, kind: m.kind, briefRef: d.briefRef, stateVersion: d.stateVersion }, note_ ? { note: note_ } : {}, digest ? { answers: digest } : {}, accepts ? { accepts: accepts } : {}, target ? { target: target } : {}, c)); },
            function () { mine = true; rest = hand === true; kept.write(noteKey, null); why.done(); return read().then(function (r) { decided(r, true); kit.say(d.gate + ": " + words + ". It is recorded under your name."); }); }, function (r) { if (r.body && r.body.stale) soonAgain(); return false; });
        }, function (e) { going = false; b.disabled = false; kit.trouble(e); });
      }
      function draw() {
        var v = paper.view(), open = v ? v.questions.open : 0, c = v ? v.written.comments : 0, wait = open ? " " + many(open, "question") + " must be answered first." : "", reason = why.any ? " With " + (x.open.length === 1 ? "the objection" : x.open.length + " objections") + " open, it needs your reason." : "";
        var at = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute("data-key") : null;
        box.replaceChildren.apply(box, d.moves.flatMap(function (m) {
          var words = m.kind === "approve" ? "Approve" : m.kind === "revise" ? "Send back" + (c ? " with " + many(c, "comment") : "") : m.name, off = !v || (m.kind === "approve" && open > 0);
          var one = h("div", { cls: "gd-move" }, button(words, "secondary", function () { show(m); }, { disabled: off, "data-key": "move:" + m.kind }), h("p", {}, m.leads + (/[.!?]$/.test(m.leads) ? "" : ".") + (m.kind === "approve" ? wait + reason : m.kind === "revise" ? " The writer answers each comment. Your own words stay." : "")));
          return m.kind === "approve" && d.canHandOver ? [one, h("div", { cls: "gd-move" }, button("Approve and hand over the routine gates", "secondary", function () { show(m, true); }, { disabled: off, "data-key": "move:hand" }), h("p", {}, "The same. KILN then asks once more which gates it may pass by itself as long as no judge objects."))] : [one];
        })); if (at) { var b = box.querySelector("[data-key=\"" + at + "\"]"); if (b) b.focus({ preventScroll: true }); }
        if (v && on === "move:approve" && open > 0) close();
      }
      /** The person says who is right about an objection: over it with a reason, or back to the writer with it. */
      paper.right = function (e, who) {
        if (!paper.view()) return; if (who === "writer") { var a = d.moves.find(function (m) { return m.kind === "approve"; }); if (a && paper.view().questions.open === 0) { show(a); why.first(e.n); } else kit.trouble(new Error(many(paper.view().questions.open, "question") + " must be answered before you can approve")); return; }
        var r = d.moves.find(function (m) { return m.kind === "revise"; }), line = "Objection O" + e.n + ", “" + e.title + "”: the " + e.by + " is right. Change it."; if (!r) return; if (whole.value.indexOf("Objection O" + e.n + ",") < 0) { whole.value = (whole.value.trim() ? whole.value.trim() + "\n" : "") + line; whole.dispatchEvent(new Event("input")); } show(r); whole.focus();
      };
      paper.changed = draw; draw(); return card("9. Your move", [box, panel, d.not.length ? note("Not possible at this gate: " + d.not.join(", ") + ".") : null, note("It is recorded under your name. KILN recommends none of them.")]);
    }
    /** Somebody else of this workshop is asked to decide. Whoever could decide before still can. */
    function colleague(d) {
      var o = d.others, key = kit.newKey(), who = h("select", { "aria-label": "Whom" }, o.can.map(function (p) { return h("option", { value: p.value }, p.name); }));
      return h("li", {}, h("strong", {}, "Hand this gate to somebody"), o.to ? h("p", {}, (o.by.charAt(0).toUpperCase() + o.by.slice(1)) + " handed it to " + o.to + " on " + kit.clock(o.at) + ".") : null, o.can.length ? [h("p", { cls: "meta" }, "They are named as the one who decides here. You still can."), h("div", { cls: "row row--gap" }, who, button("Hand it over", "secondary", function (e) { kit.run(e.currentTarget, function () { return kiln.post("/gate/act", { act: "to-colleague", gateId: id, key: key, to: who.value }); }, function (r) { key = kit.newKey(); return read().then(draw).then(function () { kit.say("Handed to " + r.to + "."); }); }); }))] : h("p", { cls: "meta" }, "Nobody else may decide in this workshop. ", a("/people", "People and roles")), o.team ? h("p", {}, a("/team#/ask", "Ask a colleague in the team")) : null);
    }
    function other(d) {
      var ask = function (x, act, words, title, done) { var out = h("div", {}), key = kit.newKey(); return h("li", {}, h("strong", {}, title), x.can ? [h("p", { cls: "meta" }, x.model + ", " + x.place + ". It costs: " + x.price + "."), h("div", { cls: "row row--gap" }, button(words + "…", "secondary", function (e) { kit.twice(e.currentTarget, out, words, function (c) { return kiln.post("/gate/act", Object.assign({ act: act, gateId: id, key: key }, c)); }, function (r) { key = kit.newKey(); return done(r, out); }); })), out] : h("p", { cls: "meta" }, "Not possible: " + x.why + ".")); };
      return card("10. Other actions", h("ul", { cls: "plain-list" }, ask(d.evidence, "more-evidence", "Gather it", "Ask for more evidence", function (r) { kit.say(r.ready ? "It is there. Read the brief again." : "It is being gathered. This page says when it is there."); soonAgain(); }),
        ask(d.opinion, "opinion", "Ask it", "Ask for KILN’s opinion", function (r, out) { out.replaceChildren(h("div", { cls: "said", tabindex: "-1" }, h("p", {}, h("strong", {}, "What " + r.model + " thinks. It decides nothing.")), h("p", { cls: "as-written" }, r.text))); out.firstChild.focus(); }),
        colleague(d),
        h("li", {}, h("strong", {}, "Keep a note for yourself"), h("p", { cls: "meta" }, "On your bench. Only you see it."), h("p", {}, a(to("bench#/keep/brief/" + encodeURIComponent(id)), "Note this brief")))));
    }
    var first = function () { read().then(draw).catch(failed("Gate brief")); }; first(); kiln.again(function () { if (soonAgain) soonAgain(); else first(); });
    kiln.follow("/events", { snapshot: function () { if (soonAgain) soonAgain(); }, message: function (e) { if (soonAgain && String(e.correlation).indexOf("run:" + id.split(":")[1]) === 0) soonAgain(); } });
  }

  // ── a feature, and the record ──
  var STATE = { waits: ["wait", "●", "Waits"], decided: ["ok", "✓", "Decided"], "sent back": ["neutral", "↻", "Sent back"], "does not apply": ["neutral", "–", "Does not apply"], "left out": ["neutral", "–", "Left out"] }, STEP = { "waits its turn": ["neutral", "○"], runs: ["info", "ⓘ"], done: ["ok", "✓"], failed: ["danger", "!"], ended: ["neutral", "–"] };
  function whole(of) {
    var out = h("div", { role: "status" }), b = button("Check it now", "secondary", function (e) { out.replaceChildren(h("p", {}, "Reading…")); kit.run(e.currentTarget, function () { return kiln.get("/record/whole", of ? { feature: of } : {}); }, function (r) { out.replaceChildren(h("p", {}, pill(r.ok ? "ok" : "danger", r.ok ? "✓" : "!", r.ok ? "Whole" : "Not whole"), " " + many(r.examined, "entry", "entries") + " read, " + kit.clock(Date.now()) + (r.ok ? ". None is missing and none was changed." : ".")), r.faults.length ? h("ul", { cls: "links" }, r.faults.map(function (f) { return h("li", { cls: "as-written" }, typeof f === "string" ? f : f.detail || f.message || JSON.stringify(f)); })) : null, r.more ? note("And " + r.more + " more.") : ""); }, function () { out.replaceChildren(); return false; }); });
    return card("Is the record whole?", [h("p", {}, "KILN reads it from the beginning and says whether an entry is missing or was changed."), h("div", { cls: "row" }, b), out]);
  }
  /** The director answers from the record. */
  /** r36: what led to an entry stands on the page of its moment. It is read from the record alone, so no factory has to run. */
  function because(seq) { return h("div", { cls: "row row--gap" }, a(to("record#/at/" + seq), "Why is it there?", "secondary")); }
  var traced = window.kilnTrace && window.kilnTrace(kit, { a: a, entry: function (n) { return to("record#/entry/" + n); }, policy: "/policy#/" + encodeURIComponent(kiln.factory) });
  /** Where an entry about a step or a gate stands in the trace. */
  function part(x) { var g = /^gate:.*:([^:]+):(\d+)$/.exec(x.what), p = x.feature === null ? null : Number.isInteger(x.data.unit) ? "step/" + x.data.unit : g ? "gate/" + g[1] + "/" + g[2] : null; return p ? h("p", {}, a(featureAt(x.feature) + "/trace/" + encodeURIComponent(p), "See it in the trace")) : null; }
  function entries(of, at, until) {
    var body = h("ul", { cls: "plain-list" }), older = at || until ? (at || until) + 1 : null, more = button("Show older ones", "secondary", function (e) { kit.run(e.currentTarget, read); }), host = h("div", {});
    function read() { var q = {}; if (of) q.feature = of; if (older !== null) q.before = String(older); return kiln.get("/record/entries", q).then(function (d) { d.entries.forEach(function (x) { body.append(h("li", {}, h("details", {}, h("summary", {}, x.seq + " · " + x.type + " · " + kit.clock(x.at)), h("p", { cls: "meta" }, x.what + " · by " + x.by), h("pre", { cls: "pre", tabindex: "0" }, JSON.stringify(x.data, null, 2)), because(x.seq), part(x)))); }); older = d.older; more.hidden = older === null; }); }
    host.append(button("Read entry by entry", "secondary", function (e) { kit.run(e.currentTarget, read, function () { host.replaceChildren(body, h("div", { cls: "row row--gap" }, more)); host.tabIndex = -1; host.focus(); }); })); if (at) read().then(function () { host.replaceChildren(body, h("div", { cls: "row row--gap" }, more)); var first = body.querySelector("details"); if (first) { first.open = true; first.firstChild.focus(); first.scrollIntoView({ block: "center" }); } }, function (e) { kit.trouble(e); }); return card("The entries themselves", [note(until ? "As KILN keeps them, from that moment back." : "As KILN keeps them, the newest first."), host]);
  }
  // ── a feature: where its time went, its steps, its entries (r36, designs 1 and 1b) ──
  var last = kit.lasting, often = function (n) { return n === 1 ? "once" : n + " times"; }, PARTS = [["worked", "c1", "KILN worked"], ["waited", "c2", "waited for a person"], ["neither", "c0", "neither"]], big = function (w) { return w.charAt(0).toUpperCase() + w.slice(1); };
  function split(t, look) { var parts = PARTS.filter(function (p) { return t[p[0]] > 0; }); return h("div", { cls: "split" + (look || ""), role: "img", "aria-label": PARTS.map(function (p) { return p[2] + " " + (t[p[0]] > 0 ? last(t[p[0]]) : "nothing"); }).join(", ") }, parts.map(function (p) { var i = h("i", { cls: p[1] }); i.style.flex = String(t[p[0]] / 1000); return i; })); }
  function said(note) { return note.length > 160 ? h("details", {}, h("summary", {}, "The note, " + many(note.length, "character")), h("p", { cls: "said as-written" }, note)) : h("p", { cls: "said as-written" }, note); }
  /** One round of a gate, in words. */
  function round(r, only, name) {
    var waits = r.state === "waits", back = !waits && r.move !== "approved", to = r.target && r.target !== name ? ", back to " + r.target : "";
    var words = waits ? h("strong", {}, "● waits since " + kit.clock(r.opened)) : back ? [h("span", { cls: "back" }, "↩ " + (r.move || "sent back") + to), ", " + r.by + ", " + kit.clock(r.at)] : (r.delegated ? "◆ " : "") + r.move + ", " + r.by + ", " + kit.clock(r.at);
    return h("li", {}, only ? null : r.round + "  ", words, r.waited === null ? h("small", {}, "How long it waited is not known: the clock of this machine was set back while it waited.") : null);
  }
  var AHEAD = { ahead: "ahead", "does not apply": "does not apply", "left out": "left out" };
  function gatesOf(j) {
    var most = Math.max.apply(null, j.stops.map(function (s) { return s.times ? s.times.worked + s.times.waited + s.times.neither : 0; }).concat(1));
    return h("div", { cls: "scroll", tabindex: "0", role: "group", "aria-label": "Gate by gate, can be scrolled" }, h("table", { cls: "plain gates" }, h("thead", {}, h("tr", {}, ["Gate", "Rounds and decisions", "", "KILN worked", "Waited", "Neither"].map(function (x) { return x ? h("th", { scope: "col" }, x) : h("th", { scope: "col", "aria-label": "The three as a bar" }); }))), h("tbody", {}, j.stops.map(function (s) {
      var none = s.rounds.length === 0 && AHEAD[s.state], t = s.times, all = t ? t.worked + t.waited + t.neither : 0, bar = null;
      if (t && all > 0) { bar = h("div", {}, split(t)); bar.style.width = Math.max(3, all / most * 100) + "%"; }
      var words = none ? s.state === "ahead" ? s.maybe ? "ahead, if it applies" : "ahead" : s.state + (s.by && s.by !== "KILN" ? ", " + s.by : "") + (s.why ? ": " + s.why : "") : [h("ul", { cls: "rounds" }, s.rounds.map(function (r) { return round(r, s.rounds.length === 1, s.name); }), s.state === "works" ? h("li", {}, "ⓘ worked on now") : s.state === "stopped" ? h("li", {}, "! stopped here: " + (s.why || "a step failed")) : null), s.again ? h("small", {}, "It must be passed again.") : null, s.fixes ? h("small", {}, "Repaired by itself " + often(s.fixes) + ".") : null, s.key === "gate0" ? h("small", {}, "The time before it is not the feature’s.") : null];
      return h("tr", { cls: none ? "ahead" : null }, h("td", {}, h("strong", {}, s.name)), h("td", {}, words), h("td", {}, bar), PARTS.map(function (p) { return h("td", { cls: "num", "data-name": p[0] }, t && all > 0 ? last(t[p[0]]) : ""); }));
    }))));
  }
  var UNTIL = { merged: "From its admission to the merge", "given up": "From its admission until it was given up", stopped: "From its admission until it stopped" };
  function timeOf(r, j) {
    var w = j.whole, of = [], day = function (x) { return new Date(x).toLocaleDateString([], { day: "numeric", month: "long" }); }, days = j.off.map(function (x) { return day(x[1]); }).filter(function (d, i, all) { return all.indexOf(d) === i; });
    if (w.off > 0) of.push(last(w.off) + " in which KILN did not run" + (days.length === 1 ? ", until " + days[0] : ", " + often(j.off.length))); if (w.turn > 0) of.push(last(w.turn) + " in which a step waited until the model was free"); if (w.neither - w.off - w.turn > 0) of.push((of.length ? "" : last(w.neither) + " ") + "between steps");
    return card("Where the time went", [h("p", {}, (UNTIL[r.line.outcome] || "Since its admission") + ": ", h("strong", {}, last(j.to - j.from)), ".", j.mostly.length ? " Most of it is " + many(j.mostly.length, "wait") + ": " + j.mostly.map(function (x) { return x.name + (x.round > 1 ? ", round " + x.round : ""); }).join("; ") + "." : ""), split(w, " split--big"),
      h("ul", { cls: "key" }, PARTS.map(function (p) { return h("li", {}, h("i", { cls: p[1], "aria-hidden": "true" }), p[2] + " ", h("strong", {}, last(w[p[0]]))); })), note("Waiting has no penalty. Steps at the same time count once." + (of.length ? " Neither is " + of.join(", and ") + "." : "") + (j.clock ? " The clock of this machine was set back " + often(j.clock) + " while a gate waited: that wait is not in these numbers." : ""))]);
  }
  function journey(r) {
    var j = r.journey, l = r.line, left = r.requests.filter(function (q) { return q.left; }), t = r.archive, again = r.steps.filter(function (s) { return s.again; }).length, d = r.delegation;
    var gone = t && t.trouble ? h("div", { cls: "standing standing--quiet" }, h("p", {}, h("strong", {}, "About its archive: "), t.trouble + "."), h("p", {}, "Gates, decisions and times are complete: they come from the record.")) : null, notes = r.gates.filter(function (g) { return g.note; });
    if (!j) return [gone, card("Its journey has not begun", [h("p", {}, l.outcome === "not admitted" ? "It was not admitted, so nothing was done for it." : "It begins when the feature is admitted."), r.gates.map(function (g) { return [h("p", {}, g.name + ": " + (g.by ? g.move + ", " + g.by + ", " + kit.clock(g.ended) : "waits since " + kit.clock(g.opened)) + "."), g.note ? said(g.note) : null]; })])];
    return [gone, timeOf(r, j), card("Gate by gate", [gatesOf(j), note("A gate’s time begins when the gate before it was settled. After work was sent back, the time counts for the gate that is reached next." + (j.over ? "" : " KILN does not guess when the gates ahead come."))]),
      h("div", { cls: "halves" }, h("div", { cls: "stack" }, card("Where work went back", j.back.length ? h("ul", { cls: "plain-list" }, j.back.map(function (b) { return h("li", {}, h("p", {}, h("strong", {}, b.from + " → " + b.to), ", round " + b.round + ", " + b.by + ", " + kit.clock(b.at) + "."), b.note ? said(b.note) : null, h("p", { cls: "meta" }, b.again.length ? "Passed before, and to be passed again: " + b.again.join(", ") + "." : "No gate that had been passed came again.")); })) : h("p", {}, l.outcome === "given up" ? "The feature as a whole went back to the roadmap." : "It never did.")),
        notes.some(function (g) { return !j.back.some(function (b) { return b.note === g.note; }); }) ? card("Other notes", h("ul", { cls: "plain-list" }, notes.filter(function (g) { return !j.back.some(function (b) { return b.note === g.note; }); }).map(function (g) { return h("li", {}, h("p", {}, h("strong", {}, g.name), ", round " + g.round + ", " + g.move + ", " + g.by + "."), said(g.note)); }))) : null),
        card("What it used", h("dl", { cls: "facts" }, [["Steps", String(r.steps.length) + (again ? ", " + again + " taken up again after a stop" : "")], ["Requests", String(r.requests.length) + (left.length ? ", of which " + left.length + " left this machine" : ", none left this machine")], ["Spent", kit.usd(r.usd)], ["Decided by", l.decided.map(function (x) { return x.by + " " + x.gates; }).join(", ") || "nobody yet"], d ? ["Handed over", big(d.by) + ", " + kit.clock(d.at) + (d.ended ? ". It ended on " + kit.clock(d.ended.at) + ": " + d.ended.why + "." : "")] : null].filter(Boolean).map(function (x) { return [h("dt", {}, x[0]), h("dd", {}, x[1])]; }))))];
  }
  function stepsOf(r) {
    var left = r.requests.filter(function (q) { return q.left; }), t = r.archive;
    return [card("Steps", r.steps.length ? kit.table("Steps, can be scrolled", ["Step", "Role and model", "State", "Began", "Took"], r.steps.map(function (s) { var p = STEP[s.state]; return [s.what, [s.role ? s.role.replace(/-/g, " ") : "KILN itself", s.model ? h("small", {}, s.model) : null], [pill(p[0], p[1], big(s.state)), s.reason ? h("small", {}, s.reason) : null, s.again ? h("small", {}, "taken up again " + often(s.again)) : null], kit.clock(s.began), s.began && s.ended ? last(s.ended - s.began) || "under 1 min" : ""]; })) : h("p", {}, "No step yet.")),
      h("div", { cls: "halves" }, card("What left this machine", left.length ? kit.table("Requests, can be scrolled", ["When", "Role", "Model and place", "Cost"], left.map(function (q) { return [kit.clock(q.at), q.role, [q.model, h("small", {}, q.place)], kit.usd(q.usd)]; })) : h("p", {}, "Nothing. All its models ran here.")),
        card("Its archive", t ? (t.trouble ? h("p", {}, pill("danger", "!", "Trouble"), " " + t.trouble) : h("p", {}, "Kept as " + t.name + ", " + Math.ceil(t.bytes / 1024) + " KB, since " + kit.clock(t.at) + ".")) : h("p", {}, "It is not archived. That happens some time after it ended.")))];
  }
  function feature() {
    var parts = location.hash.replace(/^#\/?/, "").split("/"), id = ""; try { id = decodeURIComponent(parts[0]); } catch (e) { /* no such name */ } if (!id) { location.replace(to("record")); return; } var on = parts[1] === "steps" || parts[1] === "entries" || parts[1] === "trace" ? parts[1] : "", place = null; if (on === "trace" && parts[2] && parts[2] !== "at") try { place = decodeURIComponent(parts[2]); } catch (e) { /* no such part */ } var m = /\/at\/(\d{1,12})$/.exec(location.hash), n = m ? Number(m[1]) : 0;
    var q = n ? { name: id, entry: String(n) } : { name: id }, readTrace = function () { return kiln.get("/record/trace", q); };
    Promise.all([kiln.get("/record/feature", q), on === "trace" ? readTrace() : null]).then(function (got) { var r = got[0];
      var l = r.line, tab = function (t) { return h("li", {}, h("a", { href: featureAt(id) + (t[0] ? "/" + t[0] : "") + (n ? "/at/" + n : ""), "aria-current": t[0] === on ? "page" : null }, t[1])); };
      kit.place([header([a("/records", "Records"), factory()], r.name, big(l.now) + (l.ended ? ", " + kit.clock(l.ended) : "") + ".", n ? null : [l.gateId && r.running ? a(gateAt(l.gateId), "Open the brief", "primary") : null, feed()]),
        n ? past.bar(r.name + " in " + r.factoryName + " on " + past.exact(r.moment.at) + ", after entry " + past.number(n) + ".", featureAt(id), a(to("record#/at/" + n), "The factory at that moment", "secondary")) : null,
        r.running || n ? null : h("div", { cls: "standing standing--quiet" }, h("p", {}, r.factoryName + " is not running. This is read from its record alone.")),
        h("nav", { "aria-label": "This feature" }, h("ul", { cls: "tabs" }, [["", "Journey"], ["trace", "Trace"], ["steps", "Steps and models"], ["entries", "Entries"]].map(tab))), h("div", { cls: "stack" }, on === "trace" ? traced(got[1], readTrace, place, function (p) { history.replaceState(null, "", featureAt(id).replace(/^[^#]*/, "") + "/trace/" + encodeURIComponent(p) + (n ? "/at/" + n : "")); }) : on === "steps" ? stepsOf(r) : on === "entries" ? [whole(id), entries(id, 0, n)] : journey(r), (r.today || []).map(function (t) { return note(t); }))]);
    }).catch(failed("Feature record"));
  }
  function record() {
    var then = /^#\/at\/(\d{1,12})$/.exec(location.hash); if (then) { past.record(of, whole, { entry: then[1] }); return; }
    var m = /^#\/entry\/(\d{1,12})$/.exec(location.hash), entry = m ? Number(m[1]) : 0;
    kiln.get("/records", { factory: kiln.factory }, true).then(function (d) {
      kit.place([header([a("/", "Factories"), factory()], "The record", "What this factory did and what people decided, read from the record alone.", [feed()]), tabs("record"),
        card("Features", d.features.length ? [kit.table("Features, can be scrolled", ["Feature", "State", "Gates decided by", "Cost"], d.features.slice(0, 20).map(function (l) { return [a(featureAt(l.feature), l.name), l.now, l.decided.map(function (x) { return x.by + " " + x.gates; }).join(", ") || "nobody yet", kit.usd(l.usd)]; })), d.found > 20 ? h("p", {}, a("/records#factory=" + encodeURIComponent(kiln.factory), "All " + d.found + " features")) : null] : h("p", {}, d.trouble.length ? "The record cannot be read now." : "No feature was begun yet.")),
        past.door(function (q, b) { kit.run(b, function () { return kiln.get("/record/at", q); }, function (r) { if (r.moment) location.hash = "#/at/" + r.moment.entry; else kit.say(r.first ? "The record begins later, on " + past.exact(r.first.at) + "." : "This record has no entry yet."); }); }, true, "See this factory and its features as they were, and what led to it. Nothing changes by looking."),
        h("div", { cls: "halves" }, whole(null), entries(null, entry))]);
    }).catch(failed("The record"));
  }
  var begin = { now: now, gate: gate, feature: feature, record: record }[page]; begin(); if (page !== "now") window.addEventListener("hashchange", function () { location.reload(); });
})();
