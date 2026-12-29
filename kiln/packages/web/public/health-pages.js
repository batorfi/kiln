// r61 T040: Health: what is wrong, what nobody knows, and what to try. What was not looked at is never shown as well. Every text is set as text.
"use strict";
(function () {
  var kiln = window.kiln, kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, pill = kit.pill, note = kit.note, button = kit.button, header = kit.header, clock = kit.clock, many = kit.many;
  var GLYPH = { ok: "✓", wait: "●", danger: "!", info: "ⓘ" }, host = null, data = null, bundle = null;
  var feed = function () { return button("Feed KILN", "secondary", function (e) { window.kilnFeed(e.currentTarget); }, { "aria-haspopup": "dialog", "data-feed": true }); };
  function title(d) {
    var open = d.checks.filter(function (c) { return c.word === "unknown"; }).length, n = d.needs.length, one = n === 1 ? "One entry needs a look" : n + " entries need a look", dark = open === 1 ? "one thing nobody knows" : open + " things nobody knows";
    if (n) return one + (open ? ", and " + dark : ""); if (open) return "Nothing is reported, but " + dark; if (d.checks.some(function (c) { return c.kind !== "ok"; })) return "Something is not as it should be"; return "All that KILN looks at is well";
  }
  function change(e, body, said) { return kit.run(e.currentTarget, function () { return kiln.post("/health/act", body); }, function () { return read().then(function () { kit.say(said); }); }, function (x) { if (x.body && x.body.stale) { read().then(function () { kit.say(x.message); }); return true; } return false; }); }
  function entry(x, more, seen) {
    return h("li", {}, h("div", { cls: "row row--between" }, h("strong", { cls: "as-written" }, x.title), seen ? pill("quiet", "–", "Seen") : pill(x.kind, GLYPH[x.kind], x.word)), h("p", { cls: "meta" }, "since " + clock(x.since) + (x.times > 1 ? " · seen " + x.times + " times, last " + clock(x.last) : "") + (x.until ? " · comes back " + clock(x.until) : "")),
      h("p", { cls: "as-written" }, x.means), x.try ? h("p", { cls: "as-written" }, h("strong", {}, "Try: "), x.try) : null, h("p", { cls: "meta" }, x.closes), more || null);
  }
  function acts(x) {
    var about = function (t) { return t + ": " + x.title; };
    return h("div", { cls: "row row--gap" }, button("I know, I am on it", "secondary", function (e) { change(e, { act: "know", id: x.id }, "It stands under “Seen, still open” now."); }, { "data-key": "know:" + x.id, "aria-label": about("I know, I am on it") }),
      x.mayWait ? [["1h", "Remind me in 1 hour"], ["1d", "Remind me tomorrow"]].map(function (t) { return button(t[1], "quiet", function (e) { change(e, { act: "later", id: x.id, "for": t[0] }, "It comes back when the time is over."); }, { "data-key": t[0] + ":" + x.id, "aria-label": about(t[1]) }); }) : null);
  }
  var list = function (all, none, more, seen) { return all.length ? h("ul", { cls: "plain-list" }, all.map(function (x) { return entry(x, more && more(x), seen); })) : h("p", {}, none); };
  function supported() {
    if (!bundle) return h("div", { cls: "row" }, button("Show what is in it", "secondary", function (e) { kit.run(e.currentTarget, function () { return kiln.get("/health/bundle"); }, function (b) { bundle = b; draw(); }); }, { "data-key": "bundle" }));
    var save = function () { var u = URL.createObjectURL(new Blob([bundle.text], { type: "application/json" })), a = h("a", { href: u, download: bundle.name }); document.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 10000); kit.say("Your browser saves it. KILN sends it to nobody."); };
    return [h("p", {}, many(bundle.entries, "entry", "entries") + ", " + many(bundle.events, "event") + " of the workshop, and the marks of " + many(bundle.files.length, "file") + " of the settings, without what is in them."),
      bundle.secret ? kit.notice("danger", "Line " + bundle.secret + " looks like a password or a key.", h("p", {}, "Read it before you give this to anybody.")) : null,
      h("details", { "data-key": "bundle-text", open: true }, h("summary", {}, "All of it, as it would be saved"), h("div", { cls: "pre pick", tabindex: "0", role: "group", "aria-label": "The bundle, can be scrolled" }, bundle.text)),
      h("div", { cls: "row row--gap" }, button("Save it on this machine", "primary", save, { "data-key": "save" }), button("Close", "quiet", function () { bundle = null; draw(); }, { "data-key": "close" }))];
  }
  function draw() {
    var d = data, top = header(["Workshop"], title(d), (d.looked === null ? "KILN has never looked by itself here. It does while a workshop runs: kiln workshop start." : (d.unknown ? "KILN looked last at " + clock(d.looked) + ", and not since." : "KILN looked at " + clock(d.looked) + ".")) + " Work goes on where it can.", [feed()]);
    var parts = [h("div", { cls: "wide" }, h("div", { cls: "stack" },
      card("Needs a look", list(d.needs, d.unknown ? "Nothing is reported. That is not the same as well: nobody looked." : "Nothing.", acts)),
      card("All checks", kit.table("All checks, can be scrolled", ["What", "State", "As of"], d.checks.map(function (c) { return [c.what, pill(c.kind, GLYPH[c.kind], c.word), c.since === null ? "not known" : c.kind === "ok" || c.word === "unknown" ? clock(c.since) : "since " + clock(c.since)]; })))),
    h("div", { cls: "stack" },
      card("Seen, still open", list(d.seen, "Nothing.", null, true)), d.later.length ? card("Left for later", list(d.later, "", function (x) { return h("div", { cls: "row row--gap" }, button("I know, I am on it", "quiet", function (e) { change(e, { act: "know", id: x.id }, "It stands under “Seen, still open” now."); }, { "data-key": "know:" + x.id, "aria-label": "I know, I am on it: " + x.title })); })) : null,
      card("Last crash", d.crash ? [h("p", {}, h("strong", {}, clock(d.crash.at) + ". "), d.crash.means), h("p", {}, h("a", { href: "/coming-back" }, "Coming back")), d.crash.known ? null : h("div", { cls: "row" }, button("I have seen it", "quiet", function (e) { change(e, { act: "know", id: d.crash.id }, "Noted."); }, { "data-key": "crash" }))] : h("p", {}, "None that KILN knows of.")),
      card("This KILN", [h("p", {}, "Version " + d.kiln.version + (d.kiln.installed ? "." : ", from its source folder.") + (d.kiln.newest ? " " + d.kiln.newest + " is there." : "")), h("p", {}, h("a", { href: "/version" }, d.kiln.newest ? "See what is new" : "Look for a new version"))]),
      card("A bundle for support", [h("p", {}, "Versions, checks and the last events of the workshop. No code, no texts of yours, no keys. It names this machine and folders of your factories."), supported()]), note("“Unknown” is never shown as healthy.")))];
    if (!host) { host = h("div", {}); kit.place([h("div", { id: "top" }, top), host]); kit.refresh(host, parts); } else { kit.refresh(document.getElementById("top"), [top]); kit.refresh(host, parts); }
    document.title = "KILN — " + title(d);
  }
  function read() { return kiln.get("/health").then(function (d) { data = d; draw(); }).catch(function (e) { if (host) return kit.say("Not read again: " + e.message); kit.place([header(["Workshop"], "Health", null, [feed()]), card("Health", [h("p", {}, "This cannot be shown now: " + e.message), h("div", { cls: "row" }, button("Try again", "secondary", function () { location.reload(); }))])]); }); }
  var soon = kit.live(read), count = null; kiln.watch(function (f) { if (count !== null && f.health !== count) soon(); count = f.health; }); setInterval(soon, 30000); kiln.again(read); read();
})();
