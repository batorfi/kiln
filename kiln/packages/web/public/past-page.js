// r36 T027 (designs 3 and 3b, FR-030 to FR-034): the past. A factory after any entry of its record, a feature at that moment, and the workshop at a time. The blue bar stands on each of them. Nothing here decides or changes anything, so there is no button for it, and the Feed is not offered either.
"use strict";
window.kilnPast = function (kit) {
  var kiln = window.kiln, h = kit.h, card = kit.card, button = kit.button, note = kit.note, pill = kit.pill, many = kit.many;
  var big = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); }, number = function (n) { return n.toLocaleString([]); }, a = function (href, text, look) { return h("a", { href: href, cls: look ? "button button--" + look : null }, text); };
  var exact = function (at) { return new Date(at).toLocaleString([], { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }); }, minute = function (at) { return new Date(at).toLocaleString([], { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }); }, day = function (at) { return new Date(at).toLocaleDateString([], { day: "numeric", month: "long", year: "numeric" }); };
  /** What a date field holds, in the time of this machine. */
  var typed = function (at) { var d = new Date(at), two = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + "T" + two(d.getHours()) + ":" + two(d.getMinutes()); };
  var momentAt = function (f, n) { return "/f/" + encodeURIComponent(f) + "/record#/at/" + n; };
  function bar(says, now, more) { return h("div", { cls: "past", role: "status" }, h("p", {}, h("strong", {}, "You are looking at the past."), " " + says + " Nothing can be decided here."), h("div", { cls: "row" }, more, a(now, "Back to now", "primary"))); }
  var STATE = { "under way": ["info", "ⓘ", "Under way"], waits: ["wait", "●", "Waits"], stopped: ["danger", "!", "Stopped"] };
  /** Day and time, and for one factory also a number. `last`: how many entries there are, true where the page does not know, 0 for no number. `go` gets what is asked for. */
  function chooser(at, entry, last, go) {
    var time = h("input", { type: "datetime-local", value: at ? typed(at) : "", "data-key": "time" }), had = time.value, no = last ? h("input", { type: "number", min: "1", max: last === true ? null : String(last), step: "1", value: entry ? String(entry) : "", "data-key": "number" }) : null, was = no ? no.value : "";
    return h("form", { novalidate: true, on: { submit: function (e) { e.preventDefault(); var b = e.currentTarget.querySelector("button[type=submit]"), t = time.value ? new Date(time.value).getTime() + 59999 : NaN; // a minute is meant with all its seconds
      if (no && no.value !== was) { if (/^\d+$/.test(no.value)) go({ entry: no.value }, b); else kit.say("Say which entry, as a number."); } else if (time.value !== had && Number.isFinite(t)) go({ time: String(t) }, b); else kit.say("Say a day and a time" + (no ? ", or the number of an entry." : ".")); } } },
      h("div", { cls: "field-row" }, kit.field("Day and time", time), no ? h("label", { cls: "field field--number" }, h("span", {}, "or entry number"), no) : null, h("div", { cls: "field field--go" }, h("button", { type: "submit", cls: "button button--secondary", "data-key": "go" }, "Go"))));
  }

  /** The record of a factory at a moment. `of`: what the pages of a factory share. `whole`: the card that reads the record from its beginning. */
  function record(of, whole, first) {
    var host = null, turn = 0, crumbs = function () { return kit.header([a("/records", "Records"), of.factory()], "The record", "", null); };
    function go(q, b) {
      var mine = ++turn, under = document.activeElement && document.activeElement.getAttribute("data-key"); return kit.run(b, function () { return kiln.get("/record/at", q).then(function (d) { if (!d.moment) return { d: d, why: null }; return kiln.get("/record/why", { entry: String(d.moment.entry) }).then(function (w) { return { d: d, why: w }; }); }); }, function (r) {
        if (mine !== turn) return; if (!r.d.moment) { kit.say(r.d.first ? "The record begins later, on " + exact(r.d.first.at) + "." : "This record has no entry yet."); if (!host) location.replace(of.to("record")); return; }
        var to = "#/at/" + r.d.moment.entry; if (location.hash !== to) history.pushState(null, "", to); draw(r.d, r.why, under);
      }, host ? null : function (e) { of.failed("The record")(e); return true; });
    }
    function draw(d, w, under) {
      var n = d.moment.entry, last = d.last.seq, press = function (text, look, to, key) { return button(text, look, function (e) { go({ entry: String(to) }, e.currentTarget); }, { disabled: !to || to < 1 || to > last, "data-key": key }); };
      if (!host) { host = h("div", {}); kit.place([crumbs(), h("div", { id: "past" }), host]); }
      var h1 = document.querySelector("h1"); h1.textContent = "The record of " + d.factoryName; document.title = "KILN — " + h1.textContent; document.querySelector(".page-header__subtext") || h1.after(h("p", { cls: "page-header__subtext" })); document.querySelector(".page-header__subtext").textContent = many(last, "entry", "entries").replace(/^\d+/, number(last)) + ", from " + day(d.first.at) + " until now.";
      var had = document.querySelector("#past .past"), next = bar(d.factoryName + " on " + exact(d.written) + ", after entry " + number(n) + ".", of.to("record")); if (had) had.firstChild.replaceWith(next.firstChild); else document.getElementById("past").replaceWith(h("div", { id: "past", cls: "past-host" }, next)); // the bar stays, and says each new moment aloud
      var scrub = h("input", { type: "range", cls: "scrub", min: "1", max: String(last), value: String(n), "aria-label": "Moment, from the first entry to now", "aria-valuetext": "entry " + n + ", " + exact(d.written), "data-key": "scrub", on: { input: function () { here.textContent = "entry " + number(Number(scrub.value)); scrub.setAttribute("aria-valuetext", "entry " + scrub.value); }, change: function () { go({ entry: scrub.value }); } } }), here = h("span", {}, "entry " + number(n));
      kit.renew(host, [h("div", { cls: "session" },
        h("div", { cls: "stack" },
          card("Go to a moment", [chooser(d.written, n, last, go), scrub, h("div", { cls: "ticks" }, h("span", {}, "first entry, " + day(d.first.at)), here, h("span", {}, "now, entry " + number(last))),
            h("div", { cls: "row row--gap" }, press("← One entry back", "secondary", n - 1, "back"), press("One entry on →", "secondary", n + 1, "on"), press("Next decision", "quiet", d.decision, "decision"), press("Next stop of KILN", "quiet", d.stop, "stop"))]),
          card("The factory at that moment", [d.features.length ? h("ul", { cls: "plain-list" }, d.features.map(function (f) { var s = STATE[f.outcome] || STATE["under way"]; return h("li", {}, h("div", { cls: "row row--between" }, a(of.featureAt(f.feature) + "/at/" + n, f.name), pill(s[0], s[1], s[2])), h("p", { cls: "meta" }, big(f.now) + ", since " + kit.clock(f.since))); })) : h("p", {}, "No feature was under way."),
            kit.facts([["The lane", d.lane ? "held by " + (d.lane.model || "a model that the record does not name") + ": " + d.lane.does + (d.lane.feature ? ", for " + d.lane.feature : "") : "free"], ["Waits its turn", d.turn.length ? d.turn.map(function (t) { return t.does + (t.feature ? ", for " + t.feature : ""); }).join("; ") : "nothing"], ["Finished until then", d.finished ? many(d.finished, "feature") : "none"], d.again ? ["KILN itself", "wrote nothing more until it was started again on " + kit.clock(d.again)] : null]), d.today.map(function (t) { return note(t); })])),
        h("div", { cls: "stack" },
          card("Why did this happen?", [w.more ? note("It goes back further. These are the nearest entries.") : null, h("ol", { cls: "timeline" }, w.links.map(function (l) { var me = l.seq === n; return h("li", {}, h("strong", {}, kit.clock(l.at)), h("p", {}, l.says, me ? [" ", pill("info", "ⓘ", "this entry")] : null), h("span", {}, me ? "Entry " + number(l.seq) + (l.name ? ", in " + l.name : ", of no feature") : [h("a", { href: "#/at/" + l.seq }, "Entry " + number(l.seq)), { named: ". The next one names it as its cause", step: ". Here the step was planned", before: ". The next one names no cause: this is the decision before it" }[l.how]])); })),
            w.links.length === 1 ? h("p", {}, "The record names no cause for it, and there was no decision before it in the same feature.") : null, note("KILN follows what an entry names as its cause. Where it names none, you see the decision before it in the same feature.")]),
          card("What came next", [d.next.length ? kit.table("What came next, can be scrolled", ["Entry", "Time", "What happened", "Feature", "By"], d.next.map(function (x) { return [h("a", { href: "#/at/" + x.seq }, number(x.seq)), kit.clock(x.at), x.says, x.name || "", x.by]; })) : h("p", {}, n === last ? "Nothing yet. This is the last entry." : "Nothing that KILN has words for. Go on entry by entry."),
            h("div", { cls: "row row--gap" }, d.more ? press("Read on", "secondary", d.next[d.next.length - 1].seq, "read-on") : null, a("#/entry/" + n, "This entry as KILN keeps it", "quiet"), button("Is the record whole?", "quiet", function (e) { var c = whole(null); e.currentTarget.replaceWith(c); var b = c.querySelector("button"); if (b) b.focus(); }))])))]);
      if (under && !(document.activeElement && document.activeElement.getAttribute("data-key") === under)) { var b = host.querySelector('[data-key="' + under + '"]'); (b && !b.disabled ? b : scrub).focus({ preventScroll: true }); } kit.say(""); // a button that is held while KILN reads gives up the focus, and one at the end of the record cannot have it
    }
    /** One of the numbers on the page: the page stays, only the moment changes. */
    kit.view.addEventListener("click", function (e) { var l = e.target.closest && e.target.closest("a[href^='#/at/']"); if (!l || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); go({ entry: l.getAttribute("href").slice(5) }); });
    go(first);
  }
  /** On the page of now: where the past begins. */
  function door(to, last, words, at) { return card("Go to a moment", [words ? h("p", {}, words) : null, chooser(at || 0, 0, last, function (q, b) { to(q, b); })]); }

  /** Every factory at its own last entry before a time. */
  function workshop(time) {
    return kiln.get("/past", { time: String(time) }).then(function (d) {
      var since = function (f) { return f.name + ": " + f.now + ", since " + kit.clock(f.since); }, list = function (all, none) { return all.length ? h("ul", { cls: "rounds rounds--words" }, all.map(function (f) { return h("li", {}, since(f)); })) : none; };
      kit.place([kit.header([a("/records", "Records")], "The workshop as it was", "Each factory at its own last entry before that time.", null), bar("All factories on " + minute(d.time) + ".", "/records"),
        h("div", { cls: "stack" }, door(function (q) { location.hash = "at=" + q.time; }, 0, "", d.time),
          card("Factories", [d.factories.length ? kit.table("Factories, can be scrolled", ["Factory", "What it did", "Gates that waited", "Entry"], d.factories.map(function (f) { return f.trouble ? [f.name, big(f.trouble), "", ""] : f.entry === null ? [f.name, "It did not exist yet", "", ""] : [a(momentAt(f.id, f.entry), f.name), [list(f.does, "Nothing" + (f.waits.length ? ": it waited" : "")), f.again ? h("small", {}, "KILN wrote nothing from " + kit.clock(f.written) + " until it was started again on " + kit.clock(f.again)) : null], list(f.waits, "none"), number(f.entry)]; })) : h("p", {}, "This workshop has no factory."), note("Names of factories and features are today’s. A record does not keep older names.")]))]);
    });
  }
  return { bar: bar, record: record, door: door, workshop: workshop, exact: exact, number: number, momentAt: momentAt };
};
