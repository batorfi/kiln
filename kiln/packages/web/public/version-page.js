// r32 T018 (FR-020 to FR-024, designs p4 and p5): which KILN runs, whether there is a newer one, and the way to it and back. Every text is set as text.
"use strict";
(function () {
  var kiln = window.kiln, kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, button = kit.button, note = kit.note, many = kit.many, host = null, data = null, works = null, turn = null, KEPT = "version", went = kit.kept.read("version"); kit.kept.write(KEPT, null);
  var mb = function (n) { return Math.max(1, Math.round(n / 1048576)) + " MB"; }, dot = function (s) { return /[.!?]$/.test(s) ? s : s + "."; }, day = function (at) { return new Date(at).toLocaleDateString([], { day: "numeric", month: "long", year: "numeric" }); }, list = function (all) { return h("ul", { cls: "plain" }, all.map(function (x) { return h("li", {}, x); })); };
  var send = function (path, body) { return kiln.post("/version/" + path, body || {}, true); }, stale = function (e) { if (!e.body || !e.body.stale) return false; read(); return false; };
  /** The page is of the KILN that ran before. It is loaded again when another one answers, and then it says what came of it. */
  function started(d) { if (d.under && d.under.step !== "waits") { went = { from: d.version, to: d.under.to }; kit.kept.write(KEPT, went); } }
  function came(d) {
    var w = went; if (!w || d.under) return null; if (d.version === w.from && d.said) { went = null; kit.kept.write(KEPT, null); return null; }
    if (d.version === w.to) return { ok: true, says: "KILN " + w.to + " runs." }; return { ok: false, says: w.to + " did not start, so " + d.version + " runs again. Its reason is in the terminal in which KILN runs." };
  }
  var press = function (path, body, said) { return function (e) { kit.run(e.currentTarget, function () { return send(path, body); }, function (d) { works = null; show(d, true); kit.say(said || (d.said ? d.said.says : "")); }, function (x) { if (x.body && x.body.works) { works = x.body.works; show(data, true); kit.say(dot(works)); return true; } return stale(x); }); }; };
  var no = function () { return button("Not now", "quiet", works ? function () { works = null; show(data, true); } : press("not-now"), { "data-key": "no" }); };
  function offer(d) {
    var o = d.offer; if (works) return card("KILN works", [h("p", { cls: "as-written" }, dot(works) + " KILN changes versions when nothing runs."), h("div", { cls: "row row--gap" }, button("Update when the step is over", "primary", press("update", { to: o.version, later: true }), { "data-key": "later" }), no())]);
    var mine = [], f = o.form; if (f) mine.push("The records of " + many(f.factories, "factory", "factories") + " get a new form. KILN keeps a copy of the old one, " + mb(f.bytes) + ".");
    o.roles.forEach(function (r) { mine.push([h("code", {}, r.role + ".md"), r.own ? " is newer. You have changed yours, so it stays. After the update, Agents shows the difference." : " is newer. You have not changed yours, so you are asked whether to take it."]); });
    return card("KILN " + o.version + " is there", [h("p", {}, "You have " + d.version + "." + (o.at ? " Published on " + day(o.at) + "." : "")), o.withdrawn ? h("div", { cls: "standing" }, h("p", {}, h("strong", {}, d.version + " was withdrawn.")), h("p", { cls: "as-written" }, dot(o.withdrawn))) : null,
      o.news.length ? [h("p", { cls: "section-label" }, "What is new"), list(o.news.map(dot))] : null, o.wrong.length ? [h("p", { cls: "section-label" }, "Known to be wrong in it"), list(o.wrong.map(dot))] : null, mine.length ? [h("p", { cls: "section-label" }, "For your workshop"), list(mine)] : null,
      o.against ? h("div", { cls: "standing" }, h("p", { cls: "as-written" }, dot(o.against))) : [h("p", { cls: "meta" }, mb(o.bytes) + " from github.com. It is checked before anything is replaced."), h("div", { cls: "row row--gap" }, button("Update to " + o.version, "primary", press("update", { to: o.version }), { "data-key": "update" }), no())]]);
  }
  function doing(d) {
    var u = d.under, order = ["fetching", "checking", "trying", "starting"], at = order.indexOf(u.step); if (u.step === "waits") return card("KILN works", [h("p", { cls: "as-written" }, dot(u.does)), h("p", {}, "KILN changes to " + u.to + " when this step is over. You can leave this page."), h("div", { cls: "row" }, button("Not now", "quiet", press("not-now"), { "data-key": "no" }))]);
    var rows = (u.what === "update" ? [["Fetched from GitHub", 0], ["It is what was published", 1]] : []).concat([["It can read this workshop", 2], ["KILN starts again as " + u.to + ". This page comes back by itself.", 3]]);
    return card("While it is done", [h("ol", { cls: "version-steps", role: "status" }, rows.map(function (r) { var s = r[1] < at ? "done" : r[1] === at ? "now" : "todo"; return h("li", { cls: s, "aria-current": s === "now" ? "step" : null }, r[1] === 0 && s === "now" ? "Fetching it from GitHub" : r[0]); })), h("p", { cls: "meta" }, "Gates that wait go on waiting. Should " + u.to + " not start, " + d.version + " does.")]);
  }
  function source(d) {
    var s = d.source; if (!s || !s.behind) return null;
    return card("Version", [h("p", {}, "Runs from ", h("strong", {}, d.folder), ", " + many(s.behind, "commit") + " behind the main branch on GitHub."), s.against ? h("p", { cls: "as-written" }, dot(s.against)) : h("div", { cls: "row" }, button("Take them", "primary", press("take", { word: s.word }), { "data-key": "take" }))]);
  }
  var look = function (words) { return button(words, "secondary", press("look"), { "data-key": "look" }); };
  function said(d) {
    var s = d.said, c = came(d); if (c) return card("Version", c.ok ? h("p", {}, c.says) : h("div", { cls: "standing standing--danger" }, h("p", { cls: "as-written" }, c.says))); if (!s) return null;
    return card("Version", s.kind === "danger" ? h("div", { cls: "standing standing--danger" }, h("p", { cls: "as-written" }, s.says)) : [h("p", { cls: "as-written" }, s.says + (s.kind === "none" ? " Looked just now." : "")), s.kind === "silent" ? h("div", { cls: "row" }, look("Try again")) : null]);
  }
  function go(d) {
    var b = d.before, out = h("div", {}); if (!b) return d.installed ? card("Go back", h("p", {}, "After an update the version before stays here.")) : null;
    return card("Go back", [h("p", {}, "The version before stays here after an update."), h("p", {}, h("strong", {}, b.version), b.reads ? " reads your workshop as it is." : " cannot read what was written since " + (b.since ? kit.clock(b.since) : "the update") + ". KILN then goes back to the copy from that time, and first says what would be missing."), d.under ? null : h("div", { cls: "row" }, button("Back to " + b.version, "quiet", function (e) { kit.twice(e.currentTarget, out, "Go back to " + b.version, function (more) { return send("back", more); }, function (x) { show(x, true); }, stale); }, { "data-key": "back" })), out]);
  }
  function mine(d) {
    var once = h("input", { type: "checkbox", "data-key": "weekly", checked: d.weekly || null }); once.addEventListener("change", function () { kit.run(once, function () { return send("weekly", { on: once.checked }); }, function (x) { show(x, true); kit.say(x.weekly ? "KILN looks once a week." : "KILN looks only when you ask."); }, function () { once.checked = !once.checked; return false; }); });
    return card("This KILN", [kit.facts([["Version", d.version + (d.installed ? ", installed" : ", from its source folder")], ["Commit", d.commit || "not known"], d.installed ? ["Your things", d.home] : ["Folder", d.folder], ["Looked", d.looked ? kit.clock(d.looked) : null]]), d.under ? null : h("div", { cls: "row" }, look(d.installed ? "Look for a new version" : "Look at the main branch")),
      d.mayWeekly ? h("label", { cls: "choice" }, once, h("strong", {}, "Look once a week"), h("span", {}, "Asks GitHub for the newest number and sends nothing else. It never installs.")) : null]);
  }
  function title(d) { if (d.under) return d.under.step === "waits" ? "KILN updates when the step is over" : "KILN changes to " + d.under.to; if (d.offer) return "A new version of KILN"; return "Version " + d.version; }
  function show(d, now) {
    if (data && data.version !== d.version) { location.reload(); return; } data = d; started(d);
    var left = [d.under ? doing(d) : [said(d), d.offer ? offer(d) : null, source(d)], !d.under && !d.offer && !d.said && !came(d) && !(d.source && d.source.behind) ? card("Version", h("p", {}, d.newest ? "KILN " + d.newest + " is there. Look for it to see what is new." : "KILN looks for a newer version when you ask, and once a week if you want.")) : null];
    var top = kit.header([h("a", { href: "/health" }, "Health"), "Version"], title(d), d.installed ? "From the releases on GitHub. KILN looks only when you ask" + (d.weekly ? ", and once a week." : ".") : "From the main branch on GitHub. KILN looks only when you ask."), parts = [h("div", { cls: "wide" }, h("div", { cls: "stack" }, left), h("div", { cls: "stack" }, mine(d), go(d)))], put = now ? kit.renew : kit.refresh;
    if (!host) { host = h("div", {}); kit.place([h("div", { id: "top" }, top), host]); kit.renew(host, parts); } else { put(document.getElementById("top"), [top]); put(host, parts); } document.title = "KILN — " + title(d);
    kiln.leaves(d.under && d.under.step === "starting" ? { title: "KILN starts again as " + d.under.to + ".", more: "This page comes back by itself. Should " + d.under.to + " not start, " + d.version + " does." } : null);
    clearTimeout(turn); if (d.under) turn = setTimeout(function () { read().catch(function () { /* the frame says when KILN is away */ }); }, d.under.step === "waits" ? 2000 : 400);
  }
  function read() { return kiln.get("/version", null, true).then(function (d) { show(d); }); }
  kiln.again(function () { read().catch(function () { /* the same */ }); });
  read().then(function () { var c = data && came(data); if (c) kit.say(c.says); }, function (e) { kit.place([kit.header([h("a", { href: "/health" }, "Health")], "Version"), card("Version", h("p", {}, "This cannot be shown now: " + e.message))]); });
})();
