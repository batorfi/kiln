// S19 Feed (r54 T025, T026; contracts/feed.md): what a person fed, what KILN drafted for it, and where they sent it. It builds elements and sets text: what was fed can come from anywhere, so it is never inserted as markup.
// Every change goes to /feed/act as a named act. Nothing is chosen beforehand: KILN's drafts come first and say so, and every place has the same button.
"use strict";
(function () {
  var kit = window.kilnScreen({ link: function (name, label) { return h("span", {}, label || name); } });
  var h = kit.h, card = kit.card, button = kit.button, linkTo = kit.linkTo, note = kit.note, pill = kit.pill, field = kit.field, when = kit.when, many = kit.many, say = kit.say, renew = kit.renew, run = kit.run, standing = kit.standing, header = kit.header, place = kit.place, kept = kit.kept;
  var visit = 0, timer = 0, filter = null, shown = 100, words = null;
  /** What was asked for a place that was left in the meantime comes to nothing: it would be shown over the next one. */
  function get(path, q) { var mine = visit, here = function (go_on) { return mine === visit ? go_on() : new Promise(function () {}); }; return kit.get(path, q).then(function (r) { return here(function () { return r; }); }, function (e) { return here(function () { throw e; }); }); }
  function act(command, fields) { return kit.post("/feed/act", Object.assign({ command: command }, fields || {})).then(function (r) { return r.done; }); }
  function go(to) { if (location.hash === "#" + to) show(); else location.hash = to; }
  function again(run_, ms) { var mine = visit; clearTimeout(timer); timer = setTimeout(function () { if (mine === visit) run_(); }, ms); }
  var cap = function (s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }, dot = function (s) { return cap(s) + (/[.!?…]$/.test(s) ? "" : "."); }, cut = function (s, n) { return s.length > n ? s.slice(0, n - 1) + "…" : s; };
  var facts = function (rows) { return h("dl", { cls: "facts" }, rows.filter(Boolean).map(function (f) { return [h("dt", {}, f[0]), h("dd", {}, f[1])]; })); };
  var runs = function (where) { return where === "local" ? "on this machine" : where === "private" ? "on your own server" : "at a provider"; }, mono = function (s) { return h("span", { cls: "path" }, s); };

  // ── words ──
  /** In the order in which they stand when KILN has no draft. `ask`: what others or a model will read is shown first. */
  var PLACES = [
    ["candidate", "Feature candidate", "A possible feature of a factory. You see first what others will read. Can be taken back.", true],
    ["roadmap-input", "Input to the roadmap", "The planner reads it when it next proposes features. Can be taken back."],
    ["note", "Keep as a note", "A copy in your private notebook, labelled “fed”. Can be taken back."],
    ["gate-evidence", "Evidence for a gate", "Stands on the page of a gate that is open. Can be taken back until the gate is decided.", true],
    ["step-question", "Question for a step", "The next step of the kind you choose reads it once. Can be taken back until then.", true],
    ["knowledge-page", "Knowledge page", "KILN writes pages from it, with this as their source. Taken back on the Knowledge screen.", true],
    ["suggestion", "Suggestion in Needs you", "A reminder to yourself, under “Worth knowing”. Can be taken back."],
    ["not-now", "Not now", "Puts it aside. It creates nothing."],
  ];
  var nameOf = function (p) { return (PLACES.find(function (x) { return x[0] === p; }) || [p, p])[1]; };
  var ICON = { text: "TXT", link: "LINK", screenshot: "IMG", file: "FILE", voice: "REC", ticket: "TXT", folder: "FILE" };
  function camefrom(i) {
    var o = i.origin || {}, lines = o.lines ? ", lines " + o.lines.replace("-", " to ") : "";
    return i.way === "folder" ? "From the watched folder" + (i.file ? " · " + i.file : "") : i.way === "editor" ? "From your editor" + (o.file ? " · " + (o.repo ? o.repo + ", " : "") + o.file + lines : "") : (i.file ? i.file : i.way === "terminal" ? "From a terminal" : "Typed here") + (o.page ? " · on the page " + o.page : "");
  }
  var fedBy = function (way) { return { terminal: "from a terminal", editor: "from your editor", folder: "from the watched folder", screen: "in KILN" }[way] || "by hand"; };

  // ── feeding ──
  function composer(fed) {
    var KEY = "feed", area = h("textarea", { rows: "3", value: kept.read(KEY) || "", "data-key": "feed" }), pick = h("input", { type: "file", hidden: true, tabindex: "-1", "aria-label": "A file", on: { change: function () { var f = pick.files[0]; pick.value = ""; if (f) attach(f); } } });
    area.addEventListener("input", function () { kept.write(KEY, area.value.length < 2e6 && area.value ? area.value : null); });
    var done = function (r) { say(r.again ? "You fed this before. It is still one item." : r.secret ? "It is in your Feed. It may hold a secret." : "It is in your Feed."); kit.needs(); return fed(r); };
    function attach(f) {
      if (f.size > 25 * 1024 * 1024) return kit.trouble(new Error(f.name + " is larger than 25 MB."));
      var r = new FileReader(); r.onerror = function () { kit.trouble(new Error("the file could not be read")); };
      r.onload = function () { run(file, function () { return kit.post("/feed/upload", { name: f.name, file: String(r.result).replace(/^[^,]*,/, "") }); }, done); };
      r.readAsDataURL(f);
    }
    var file = button("Attach a file", "quiet", function () { pick.click(); });
    var box = h("form", { cls: "card", "aria-label": "Feed KILN", on: {
      submit: function (e) { e.preventDefault(); if (!area.value.trim()) { say("There is no text yet."); return area.focus(); } run(e.submitter, function () { return kit.post("/feed/capture", { text: area.value }); }, function (r) { area.value = ""; kept.write(KEY, null); return done(r); }); },
      dragover: function (e) { e.preventDefault(); box.classList.add("drop"); }, dragleave: function () { box.classList.remove("drop"); },
      drop: function (e) { var f = e.dataTransfer && e.dataTransfer.files; box.classList.remove("drop"); if (!f || !f.length) return; e.preventDefault(); if (f.length > 1) return kit.trouble(new Error("drop one file at a time")); attach(f[0]); },
    } }, h("p", { cls: "section-label" }, "Feed KILN"), field("A thought, a link or an excerpt", area), h("div", { cls: "row" }, h("button", { type: "submit", cls: "button button--primary" }, "Feed it"), file, pick, h("span", { cls: "side-note" }, "or drop a file here, up to 25 MB")));
    return box;
  }

  // ── the list ──
  var FILTERS = [["waiting", "Waiting for you"], ["unsorted", "Not sorted"], ["dealt-with", "Dealt with"], ["all", "All"]];
  var UNSORTED = { failed: "Could not be sorted", sorting: "Being sorted", off: "Not sorted", "no-model": "Not sorted", elsewhere: "Not sorted", secret: "Not sorted", later: "Sorting soon" };
  function itemRow(i) {
    var to = "/item/" + i.id, state = i.standing === "waiting" ? pill("wait", "●", "Waiting for you") : i.standing === "dealt-with" ? pill("ok", "✓", "Dealt with") : pill("neutral", "○", UNSORTED[i.without ? i.without.is : "later"]);
    var chips = i.standing === "dealt-with" ? (i.went.length ? i.went : ["not-now"]).map(function (p) { return h("span", { cls: "feed-item__proposal feed-item__proposal--muted" }, nameOf(p)); }) : i.drafts.map(function (p) { return h("span", { cls: "feed-item__proposal" }, "→ " + nameOf(p)); });
    return h("div", { cls: "feed-item" }, h("span", { cls: "feed-item__icon", "aria-hidden": "true" }, i.way === "editor" ? "CODE" : ICON[i.kind] || "FILE"),
      h("div", { cls: "feed-item__body" }, h("h2", {}, linkTo(to, i.title, { "data-key": "t" + i.id })), h("p", { cls: "feed-item__meta" }, camefrom(i) + " · " + when(i.at)), i.secret ? h("p", {}, pill("danger", "!", "May hold a secret")) : null, chips.length ? h("div", { cls: "feed-item__proposals" }, chips) : null),
      h("div", { cls: "feed-item__side" }, state, linkTo(to, i.standing === "dealt-with" ? "Look at it" : "Decide", { "aria-label": (i.standing === "dealt-with" ? "Look at it: " : "Decide: ") + i.title, "data-key": "d" + i.id })));
  }
  function sortingCard(all) {
    var s = all.sorting, n = all.items.filter(function (i) { return i.without && (i.without.is === "later" || i.without.is === "sorting"); }).length, off = s.sorting === "off", not = !s.model || (s.where !== "local" && s.sorting !== "elsewhere");
    return card("Sorting", [off ? h("p", {}, "Off. You choose for each item by hand.") : not ? h("p", {}, "Nothing is sorted now. There is no model on this machine for it.") : h("p", {}, "On, with ", mono(s.model), " " + runs(s.where) + "."), !off && !not && n ? h("p", {}, many(n, "item") + (n === 1 ? " waits" : " wait") + ". The work of a factory goes first.") : null, linkTo("/settings", "Sorting and watched folder")]);
  }
  function seeList() {
    var head = h("div"), rows = h("div", { cls: "stack" }), side = h("div", { cls: "stack" }), was = "", all = null;
    function draw() {
      var c = all.counts; if (!filter || (filter !== "all" && !c[filter] && !c.all)) filter = c.waiting ? "waiting" : c.unsorted ? "unsorted" : "all";
      var those = all.items.filter(function (i) { return filter === "all" || i.standing === filter; });
      renew(head, [header(["Workshop"], !c.all ? "Nothing fed yet" : c.waiting ? many(c.waiting, "thing") + (c.waiting === 1 ? " waits" : " wait") + " for your say" : "Nothing waits for your say", c.all ? "No factory waits for them." : null)]);
      document.title = "KILN — Feed";
      renew(rows, !c.all ? [h("section", { cls: "card", "aria-label": "How it works" }, h("p", {}, h("strong", {}, "Drop anything here that you do not want to lose."), " KILN says what it is and drafts where it could go. You decide."), h("p", {}, "From a terminal: ", mono("kiln feed capture --text \"…\"")), h("p", {}, "From your editor: ", mono("kiln feed capture --code <file>:<lines>")))] : [
        h("div", { cls: "filter-row", role: "group", "aria-label": "Show" }, FILTERS.map(function (f) { return h("button", { type: "button", cls: "chip--seg", "aria-pressed": String(filter === f[0]), "data-key": "f" + f[0], on: { click: function () { filter = f[0]; shown = 100; draw(); say(those_(f[1])); } } }, f[1] + " " + c[f[0]]); }), h("span", { cls: "filter-row__order" }, "Newest first")),
        h("section", { cls: "card", "aria-label": "Fed items" }, those.length ? those.slice(0, shown).map(itemRow) : h("p", {}, "There is nothing here."), those.length > shown ? h("div", { cls: "row" }, button("Show 100 more", "secondary", function () { var first = those[shown]; shown += 100; draw(); var a = rows.querySelector("[data-key='t" + first.id + "']"); if (a) a.focus(); })) : null)]);
      renew(side, [sortingCard(all), note("Only you see what you fed. “→” is KILN’s draft. Nothing goes anywhere until you say so.")]);
    }
    function those_(name) { return name + ": " + many(all.counts[filter], "item"); }
    function look() { return get("/feed").then(function (r) { var now = JSON.stringify(r); all = r; if (now !== was) { was = now; draw(); } if (r.counts.unsorted) again(function () { look().catch(function () { again(look, 15000); }); }, 5000); }); }
    return look().then(function () { place([head, h("div", { cls: "wide" }, h("div", { cls: "stack" }, composer(function () { return look(); }), rows), side)]); document.title = "KILN — Feed"; });
  }

  // ── one item ──
  /** What a choice came to, said at the top while it stands. */
  function stands(t, i) {
    var at = t.targetName || "the gate", open = { note: ["s17-bench.html#/note/" + t.made, "Open the note"], candidate: ["s17-bench.html#/candidate/" + t.made, "Open the candidate"], "knowledge-page": ["s8-knowledge.html#/added", "See the pages"], suggestion: ["index.html", "Open Needs you"] }[t.place];
    var says = t.state === "sending" ? (t.place === "knowledge-page" ? ["A model reads it now.", "You can leave this screen."] : ["It is on its way.", "KILN carries it on by itself."]) : t.state === "used" ? (t.place === "gate-evidence" ? ["Used at " + at + ",", "which was decided. It stays there as part of the record."] : ["The next " + at + " has read it.", "It stays in the record."]) : {
      note: ["Kept as a note.", "It is a copy, and only you see it."], candidate: ["It is a candidate.", "Others see that it came from something you fed, not what it says."], "roadmap-input": ["It is input to the roadmap.", "The planner reads it when it next proposes features."],
      "gate-evidence": ["It stands at " + at + ".", "Everybody who can open this gate reads it, with your name. It approves nothing."], "step-question": ["The next " + at + (t.feature ? " of " + t.feature : "") + " reads it.", "It becomes part of that feature’s record, marked as from the Feed."], "knowledge-page": ["It is in the knowledge base.", "You can take it back there."], suggestion: ["It stands in Needs you.", "Under “Worth knowing”, until you take it back."],
    }[t.place];
    return h("div", { cls: "standing standing--" + (t.state === "used" ? "quiet" : "info") }, h("div", { cls: "row row--between" }, h("p", {}, h("strong", {}, says[0]), " " + says[1]), h("div", { cls: "row" }, open && t.state !== "sending" ? h("a", { cls: "button button--secondary", href: open[0], "aria-label": open[1] }, open[1]) : null,
      t.back ? button("Take it back", "quiet", function (e) { run(e.currentTarget, function () { return act("unroute", { choice: t.id }); }, function (r) { say(r.stays ? "Taken back, but " + r.stays + "." : "Taken back."); kit.needs(); return seeItem(i.id, true); }, retaken(i.id)); }, { "data-key": "b" + t.id, "aria-label": "Take it back: " + nameOf(t.place) }) : null)));
  }
  /** Another window was faster, or the thing has been used: the page shows how it is, with the reason above it. */
  function retaken(id) { return function (e) { if (e.status !== 409 || e.body && e.body.seen) return false; seeItem(id, true).then(function () { var n = standing("info", "Nothing was done.", dot(e.message)); n.setAttribute("role", "alert"); n.tabIndex = -1; var first = kit.view.firstElementChild; first.after(n); n.focus(); say("Nothing was done: " + e.message); }); return true; }; }
  function standsNow(i) {
    var out = i.trail.filter(function (t) { return ["sending", "active", "used"].indexOf(t.state) >= 0; }).map(function (t) { return stands(t, i); }), last = i.trail[0];
    if (i.aside && !out.length) out.push(standing("info", "Put aside.", "Nothing was created. You can still choose a place."));
    if (last && last.why && last.state === "taken-back") out.push(standing("quiet", dot(last.why), i.standing === "dealt-with" ? null : "The item waits for your say again."));
    if (last && last.state === "failed") out.push(standing("danger", "It was not sent.", dot(last.why || "it was refused") + " Nothing was changed."));
    return out;
  }
  function whyNot(i) {
    var w = i.without, set = linkTo("/settings", "Sorting and watched folder", { cls: "button button--secondary" });
    if (i.standing === "dealt-with") return null;
    if (i.kind === "screenshot" || i.kind === "voice") return i.text === null ? standing("quiet", "KILN cannot read " + (i.kind === "voice" ? "recordings" : "pictures") + " yet.", "You can still choose where it goes.") : null;
    if (!w) return null;
    if (w.is === "failed") return [standing("quiet", "Could not be sorted.", w.reason ? dot(w.reason) + " You can still choose by hand." : "You can still choose by hand."), h("div", { cls: "row" }, resort(i, "Sort it again"))];
    if (w.is === "off") return [standing("info", "Sorting is off.", "Choose for each item by hand."), h("div", { cls: "row" }, set)];
    if (w.is === "no-model" || w.is === "elsewhere") return [standing("info", "Nothing is sorted now.", "There is no model on this machine for it. Items are kept, and you can choose for each by hand."), h("div", { cls: "row" }, set)];
    if (w.is === "secret") return null; // said with the secret itself
    return standing("info", w.is === "sorting" ? "KILN is sorting it." : "Not sorted yet.", w.is === "sorting" ? "You need not wait for it." : w.reason ? dot(w.reason) : "KILN does it when no factory needs the model.");
  }
  function resort(i, label) { return button(label, "quiet", function (e) { run(e.currentTarget, function () { return act("sort", { id: i.id }); }, function () { say("It will be sorted again."); return seeItem(i.id, true); }); }, { "data-key": "sort" }); }
  function secretOf(i) {
    if (!i.secret) return null;
    var elsewhere = i.without && i.without.is === "secret";
    return [standing("danger", elsewhere ? "Not sorted, because it may hold a secret." : "It may hold a secret.", (i.line ? "Line " + i.line + " looks like a password or a key. " : "") + (elsewhere ? "Sorting uses a model that is not on this machine, and this does not go there." : "It stays on this machine.")),
      h("div", { cls: "row" }, i.line ? button("Show line " + i.line, "secondary", function () { var l = document.getElementById("line"); if (l) { l.focus(); l.scrollIntoView({ block: "center" }); } }) : null, button("It is no secret", "secondary", function (e) { run(e.currentTarget, function () { return act("clear", { id: i.id }); }, function () { say("It counts as holding no secret, because you looked."); return seeItem(i.id, true); }); }, { "data-key": "clear" }))];
  }
  function original(i) {
    var src = "/feed/original?id=" + encodeURIComponent(i.id);
    if (i.picture) return h("img", { cls: "picture", src: src, alt: "The picture you fed" + (i.file ? ": " + i.file : "") });
    if (i.text === null) return h("p", {}, i.bytes === null ? "What you fed is not there any more." : "KILN cannot show this file here.");
    var lines = i.line ? i.text.split("\n") : null;
    return h("pre", { cls: "given", tabindex: "0", "aria-label": "The text you fed" }, lines && lines.length >= i.line ? [lines.slice(0, i.line - 1).map(function (l) { return l + "\n"; }), h("mark", { id: "line", tabindex: "-1" }, lines[i.line - 1]), lines.length > i.line ? "\n" + lines.slice(i.line).join("\n") : null] : i.text);
  }
  var size = function (n) { return n < 1024 ? n + " bytes" : n < 1024 * 1024 ? (n / 1024).toFixed(1) + " KB" : (n / 1024 / 1024).toFixed(1) + " MB"; };
  function whatYouFed(i) {
    var o = i.origin || {}, get_ = i.bytes === null ? null : h("a", { href: "/feed/original?save=1&id=" + encodeURIComponent(i.id), download: "" }, "Save the original");
    return card("What you fed", [original(i), i.cut ? note("This is the beginning. The whole text is in the original.") : null, facts([["Fed", when(i.at) + ", " + (i.way === "screen" && !i.file ? "typed here" : fedBy(i.way))], i.times.length ? ["Fed again", i.times.map(function (t) { return when(t.at) + " " + fedBy(t.way); }).join(", ") + ". It is one item."] : null,
      o.page ? ["On the page", o.page] : o.file ? ["From", [o.repo ? o.repo + ", " : null, mono(o.file), o.lines ? ", lines " + o.lines.replace("-", " to ") : null]] : i.file ? ["File", [i.file, i.bytes !== null ? ", " + size(i.bytes) : null]] : null, o.file ? ["Commit", o.commit ? o.commit.slice(0, 7) + (o.uncommitted ? ", and the file had changes that were not committed" : "") : "none yet"] : null,
      i.text !== null || i.secret ? ["Secrets", i.secret ? "it may hold one" : i.cleared ? "none, you said" : "none found"] : null, get_ ? ["Original", get_] : null])]);
  }
  function draftOf(i) {
    var d = i.draft; if (!d) return null;
    return card("KILN’s draft", [h("p", {}, h("strong", {}, dot(d.gist))), d.findings.length ? h("ul", { cls: "links" }, d.findings.map(function (f) { return h("li", {}, f); })) : null, d.places.map(function (p) { return h("p", {}, "→ " + nameOf(p.destination) + ": " + p.wording); }), note("Sorted by ", mono(d.model), d.where ? " " + runs(d.where) : null, ", " + when(d.at)), i.standing === "dealt-with" ? null : h("div", { cls: "row" }, resort(i, "Sort it again"))]);
  }
  function trailOf(i) {
    var PAST = { note: "Kept as a note", candidate: "Made a candidate", "roadmap-input": "Given to the roadmap", suggestion: "Put into Needs you", "knowledge-page": "Sent to the knowledge base" }, me = function (by) { return by === i.you ? "you" : by; }, rows = [];
    i.trail.forEach(function (t) {
      var did = t.place === "gate-evidence" ? "Put on " + (t.targetName || "a gate") : t.place === "step-question" ? "Asked of the next " + t.targetName + (t.feature ? " of " + t.feature : "") : PAST[t.place] || nameOf(t.place);
      if (t.until && t.state !== "failed") rows.push([t.until, { "taken-back": "Taken back: " + nameOf(t.place) + (t.why ? ". " + cap(t.why) : ""), used: t.place === "gate-evidence" ? "The gate was decided with it" : "Read by the " + t.targetName, withdrawn: "Its place is gone: " + nameOf(t.place) }[t.state]]);
      rows.push([t.at, [h("strong", {}, t.state === "failed" ? "Not sent: " + nameOf(t.place) : did), " by " + me(t.by), t.state === "sending" ? ", on its way" : t.state === "failed" && t.why ? ". " + dot(t.why) : null]]);
    });
    if (i.aside) rows.push([i.aside, "Put aside by you"]);
    if (i.cleared) rows.push([i.cleared, "You said that it holds no secret"]);
    if (i.draft) rows.push([i.draft.at, ["Sorted by ", mono(i.draft.model), i.draft.where ? " " + runs(i.draft.where) : null]]);
    if (i.sharing.shared) rows.push([i.sharing.shared.at, "Shared with the team by you" + (i.sharing.shared.version > 1 ? ", version " + i.sharing.shared.version : "")]);
    i.times.forEach(function (t) { rows.push([t.at, "Fed again " + fedBy(t.way)]); });
    rows.sort(function (a, b) { return b[0] - a[0]; }); rows.push([i.at, "Fed " + fedBy(i.way)]);
    return card("Its trail", [i.trail.length || i.aside ? null : h("p", {}, "You have chosen nothing yet. Whatever you choose stands here, with what became of it."), h("ul", { cls: "log" }, rows.map(function (r) { return h("li", {}, h("time", { datetime: new Date(r[0]).toISOString() }, when(r[0])), h("p", {}, r[1])); }))]);
  }
  function places(i) {
    var drafts = i.drafts, there = i.trail.filter(function (t) { return t.state === "active" || t.state === "sending"; }).map(function (t) { return t.place; }), first = PLACES.filter(function (p) { return drafts.indexOf(p[0]) >= 0; }), rest = PLACES.filter(function (p) { return drafts.indexOf(p[0]) < 0; }), text = i.text !== null && i.text.trim() !== "";
    return h("section", { cls: "card", "aria-label": "Where it could go" }, h("p", { cls: "section-label" }, "Where it could go"), h("p", {}, "You can choose more than one, now or later."), first.concat(rest).map(function (p) {
      var id = p[0], name = p[1], ask = p[3], many_ = id === "gate-evidence" || id === "step-question", no = there.indexOf(id) >= 0 && !many_ ? "Chosen" : id === "not-now" && i.standing === "dealt-with" ? (i.aside ? "Chosen" : null) : ["gate-evidence", "step-question", "knowledge-page"].indexOf(id) >= 0 && !text ? "Needs text" : id === "gate-evidence" && !i.gates.length ? "No gate is open" : "";
      if (no === null) return null;
      var label = id === "not-now" ? "Put aside" : ask ? "Choose…" : "Choose";
      return h("div", { cls: "place" }, h("p", {}, h("strong", {}, name), drafts.indexOf(id) >= 0 ? [" ", h("span", { cls: "draft" }, "→ KILN’s draft")] : null), h("p", { cls: "side-note" }, p[2]), no ? h("span", { cls: "place__is" }, no) :
        ask ? linkTo("/item/" + i.id + "/" + id, label, { cls: "button button--secondary", "aria-label": label + ": " + name }) :
        button(label, "secondary", function (e) { run(e.currentTarget, function () { return act("route", { id: i.id, place: id }); }, function () { say({ note: "Kept as a note.", "roadmap-input": "The planner reads it next time.", suggestion: "It stands in Needs you.", "not-now": "Put aside. Nothing was created." }[id]); kit.needs(); return seeItem(i.id, true).then(top); }, retaken(i.id)); }, { "aria-label": label + ": " + name, "data-key": "p" + id }));
    }));
  }
  /** Only for somebody who is in a team. It is no place of the item: it can wait here and be shared, or be dealt with and not. */
  function teamCard(i) {
    var s = i.sharing; if (!s.team) return null;
    return card("Your team", [s.shared ? h("p", {}, "You shared it " + when(s.shared.at) + ".") : h("p", {}, "You can share this one item. You see first what leaves."), s.no ? h("p", { cls: "side-note" }, dot(s.no)) : h("div", { cls: "row" }, linkTo("/item/" + i.id + "/share", s.shared ? "Share it again…" : "Share with the team…", { cls: "button button--secondary" }))]);
  }
  function seeShare(id) {
    return get("/feed/item", { id: id }).then(function (i) {
      var crumbs = [linkTo("/", "Feed"), linkTo("/item/" + id, cut(i.title, 60))], back = function (words_) { return linkTo("/item/" + id, words_, { cls: "button button--quiet" }); };
      var page = function (children) { place([header(crumbs, "Share with the team"), h("div", { cls: "stack narrow" }, children)]); };
      function draw(r, changed) {
        var s = r.seen, li = function (words_) { return h("li", {}, h("span", { cls: "ok", "aria-hidden": "true" }, "✓"), words_); };
        page([changed ? standing("", "It changed while you looked.", "This is what would leave now. Nothing was shared.") : null, h("section", { cls: "card", "aria-label": "This is what leaves" }, h("h2", { cls: "doc-title" }, "This is what leaves"), h("p", {}, h("strong", {}, s.title)), unseenIn(s), h("pre", { cls: "given", tabindex: "0", "aria-label": "The text" }, s.unseen ? s.unseen.text : s.text), h("ul", { cls: "checks" }, li("No secret found"), li("Nothing restricted in it")),
          h("p", {}, "It is signed by you, as " + s.by + ". It changes no roadmap, knowledge or rule of the team."), s.version > 1 ? h("p", {}, "It takes the place of version " + (s.version - 1) + ".") : null, standing("info", "You cannot take it back completely.", "The team space keeps its history."),
          h("div", { cls: "row" }, button("Share it, signed by you", "primary", function (e) { run(e.currentTarget, function () { return act("share", { id: id, confirmed: r.digest }); }, function (d) {
            if (d.arrived) { say("Shared with the team."); return go("/item/" + id); }
            page([standing("info", "Signed and ready.", "It leaves with the next exchange with the team, because their repository does not answer now."), d.why ? note(dot(d.why)) : null, h("div", { cls: "row" }, back("Back to the item"))]); say("Signed and ready. It has not left yet.");
          }, function (e_) { if (e_.status === 409 && e_.body.seen) { draw(e_.body, true); return true; } if (e_.status === 422) { no(e_); return true; } return false; }); }), back("Cancel")))]);
      }
      function no(e) {
        var b = e.body || {}; if (!b.secret) return page([standing("danger", "This was not shared.", dot(e.message)), h("div", { cls: "row" }, back("Back to the item"))]);
        var lines = b.line && i.text ? i.text.split("\n") : [], line_ = lines[b.line - 1], show_ = h("div");
        page([standing("danger", "This was not shared.", (b.line ? "Line " + b.line : "It") + " looks like a password or a key."), h("div", { cls: "row" }, line_ !== undefined ? button("Show line " + b.line, "secondary", function () { renew(show_, [h("pre", { cls: "given", tabindex: "-1", id: "line", "aria-label": "Line " + b.line }, line_)]); document.getElementById("line").focus(); }) : null,
          button("I looked: it is no secret", "secondary", function (e_) { run(e_.currentTarget, function () { return act("clear", { id: id }); }, function () { say("It counts as holding no secret, because you looked."); return ask(); }); }), back("Cancel")), show_]);
      }
      function ask() { return act("share", { id: id }).then(function (r) { draw(r); }, function (e) { if (e.status !== 422) throw e; no(e); }); }
      return ask();
    });
  }
  /** After a choice the page begins with what came of it. */
  function top() { var h1 = kit.view.querySelector("h1"); if (h1) { h1.focus({ preventScroll: true }); window.scrollTo(0, 0); } }
  function seeItem(id, keep) {
    return get("/feed/item", { id: id }).then(function (i) {
      var all = [header([linkTo("/", "Feed")], i.title), h("div", {}, standsNow(i)), h("div", { cls: "halves" }, h("div", { cls: "stack" }, h("div", {}, secretOf(i), whyNot(i)), whatYouFed(i), draftOf(i), trailOf(i)), h("div", { cls: "stack" }, places(i), teamCard(i)))];
      if (keep) { renew(kit.view, all); document.title = "KILN — " + i.title; } else place(all);
      var busy = i.trail.some(function (t) { return t.state === "sending"; }), soon = i.without && ["sorting", "later"].indexOf(i.without.is) >= 0 && i.standing === "unsorted";
      if (busy || soon) { var was = JSON.stringify(i), look = function () { again(function () { get("/feed/item", { id: id }).then(function (n) { if (JSON.stringify(n) !== was) return seeItem(id, true); look(); }, look); }, busy ? 1500 : 5000); }; look(); }
      return i;
    });
  }

  // ── choosing with a word before ──
  /** Shows what others or a model would read, and does exactly that. `ask()` gives the fields, or null while something is missing. */
  function agree(o) {
    var out = h("div", { cls: "stack", "aria-live": "polite" }), turn = 0, seen = null, fields = null;
    var same = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };
    function draw(r, changed) { seen = r; renew(out, [changed ? standing("", "It changed while you looked.", "This is how it would be now.") : null, o.see(r.seen)]); }
    function look() {
      var mine = ++turn, f = o.ask(); seen = null; fields = f;
      if (!f) { renew(out, [o.empty || null]); return Promise.resolve(null); }
      return act("route", f).then(function (r) { if (mine !== turn) return null; draw(r); return r; }, function (e) { if (mine !== turn) return null; renew(out, [standing("danger", "Not like this.", dot(e.message))]); return null; });
    }
    function send(b) {
      var f = o.ask(); if (!f) return o.missing();
      if (!seen || !same(f, fields)) return run(b, look, function (r) { if (r) say("This is what they will read. Press again to agree."); });
      return run(b, function () { return act("route", Object.assign({}, f, { confirmed: seen.digest })); }, function (r) { o.done(r); kit.needs(); go("/item/" + o.id); }, function (e) { if (e.status === 409 && e.body.seen) { draw(e.body, true); say("It changed while you looked. Nothing was done."); return true; } return false; });
    }
    return { out: out, look: look, send: send };
  }
  var form = function (name, submit, children) { return h("form", { cls: "card", "aria-label": name, on: { submit: function (e) { e.preventDefault(); submit(e.submitter); } } }, children); };
  var buttons = function (id, words_) { return h("div", { cls: "row" }, h("button", { type: "submit", cls: "button button--primary" }, words_), linkTo("/item/" + id, "Cancel", { cls: "button button--quiet" })); };
  var radio = function (group, value, label, more, on) { return h("label", { cls: "choice" }, h("input", { type: "radio", name: group, value: value, on: { change: on } }), label, more ? h("span", {}, more) : null); };
  function unseenIn(s) { return s.unseen ? standing("danger", "It holds " + (s.unseen.count === 1 ? "a character" : s.unseen.count + " characters") + " that nobody can see.", "A model reads them all the same. They stand here as codes, such as <U+200B>.") : null; }
  function read(title, text, warn, s) { return [unseenIn(s), h("section", { cls: "card", "aria-label": "What they will read" }, h("p", { cls: "section-label" }, "What they will read"), title ? h("p", {}, h("strong", {}, title)) : null, h("pre", { cls: "given", tabindex: "0", "aria-label": "The text" }, text)), warn ? standing("danger", "It may hold a secret.", "Look closely before you agree.") : null]; }
  function seeChoose(id, to) {
    return get("/feed/item", { id: id }).then(function (i) {
      var crumbs = [linkTo("/", "Feed"), linkTo("/item/" + id, cut(i.title, 60))], a, ground = { id: id, place: to };
      var page = function (title, left, right) { place([header(crumbs, title), h("div", { cls: "halves" }, left, right)]); };
      if (to === "gate-evidence") {
        var gate = "", first = null;
        a = agree({ id: id, ask: function () { return gate ? Object.assign({ target: gate }, ground) : null; }, missing: function () { say("Choose a gate first."); first.focus(); }, done: function () { say("It stands at the gate."); }, see: function (s) { return read(s.title, s.unseen ? s.unseen.text : s.text, s.secret, s); } });
        var set = h("fieldset", {}, h("legend", {}, "Which gate?"), i.gates.length ? i.gates.map(function (g) { return radio("gate", g.id, g.title, i.factory, function () { gate = g.id; a.look(); }); }) : h("p", {}, "No gate is open now.")); first = set.querySelector("input");
        return page("Choose where it goes", form("Evidence for a gate", a.send, [set, standing("info", "Everybody who can open this gate reads the item,", "all of it, with your name. It stays in the factory’s record."), h("p", {}, "It approves nothing, and no judge is asked again."), i.gates.length ? buttons(id, "Put it on the gate") : linkTo("/item/" + id, "Back", { cls: "button button--quiet" })]), a.out);
      }
      if (to === "step-question") {
        var step = null, pick = h("select", { on: { change: function () { a.look(); } } }), which = field("For which feature?", pick), begin = null; which.hidden = true;
        a = agree({ id: id, ask: function () { return step ? Object.assign({ target: step.step }, pick.value ? { feature: pick.value } : {}, ground) : null; }, missing: function () { say("Choose a step first."); begin.focus(); }, done: function () { say("The next " + step.name + " reads it."); }, see: function (s) { return read(null, s.unseen ? s.unseen.text : s.text, s.secret, s); } });
        var steps = h("fieldset", {}, h("legend", {}, "Which step should read it?"), i.steps.map(function (s) { return radio("step", s.step, "The next " + s.name, null, function () { step = s; pick.replaceChildren(h("option", { value: "" }, "Whichever comes first"), s.features.map(function (f) { return h("option", { value: f.id }, f.name); }).reduce(function (all, o) { all.append(o); return all; }, document.createDocumentFragment())); which.hidden = false; a.look(); }); })); begin = steps.querySelector("input");
        return page("Choose where it goes", form("Question for a step", a.send, [steps, which, standing("info", "It becomes part of that feature’s record,", "marked as from the Feed, with your name."), buttons(id, "Ask it")]), a.out);
      }
      if (to === "knowledge-page") {
        a = agree({ id: id, ask: function () { return ground; }, missing: function () {}, done: function () { say("It is being read. You can leave this screen."); }, see: function (s) { return [s.where === "local" ? standing("info", "The text stays on this machine.", s.model + " runs here.") : standing("info", "The text goes to " + s.model + ",", runs(s.where) + "."), read(null, s.unseen ? s.unseen.text : s.text, s.secret, s)]; } });
        page("Make it knowledge", form("Knowledge page", a.send, [h("p", {}, "KILN keeps this text unchanged as a source, and a model writes or updates pages from it. Everybody who reads the factory’s knowledge can read them."), h("p", {}, "You see every page it changed on the Knowledge screen, and can take it all back there."), buttons(id, "Send it")]), a.out);
        return a.look();
      }
      if (to === "candidate") return seeCandidate(i, crumbs);
      var e = new Error("there is no such place"); e.status = 404; throw e;
    });
  }
  // ── a candidate ──
  var READY = { ready: ["ok", "✓", "Ready"], thin: ["wait", "◷", "Thin"], unknown: ["neutral", "–", "Unknown"] };
  function seeCandidate(i, crumbs) {
    var draft = (i.draft ? i.draft.places : []).find(function (p) { return p.destination === "candidate"; }) || {}, had = words && words.id === i.id ? words : { id: i.id, name: draft.name || "", sentence: draft.sentence || "", assumes: "" }, wait = 0; words = had;
    var typed = function () { had.name = name.value; had.sentence = sentence.value; had.assumes = assumes.value; clearTimeout(wait); wait = setTimeout(a.look, 400); };
    var name = h("input", { type: "text", value: had.name, autocomplete: "off", maxlength: "120", "data-key": "name", on: { input: typed } }), sentence = h("textarea", { rows: "2", value: had.sentence, "data-key": "sentence", on: { input: typed } }), assumes = h("textarea", { rows: "2", value: had.assumes, "data-key": "assumes", on: { input: typed } });
    var a = agree({ id: i.id, empty: standing("quiet", "Give it a name and one sentence.", "Then you see here what others will read."),
      ask: function () { var n = name.value.trim(), s = sentence.value.trim(); return n && s ? { id: i.id, place: "candidate", name: n, sentence: s, assumes: assumes.value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean) } : null; },
      missing: function () { say("Give it a name and one sentence."); (name.value.trim() ? sentence : name).focus(); }, done: function () { words = null; clearTimeout(wait); say("Proposed. Everybody in this factory sees it."); },
      see: function (s) { var c = s.candidate; return [h("section", { cls: "card", "aria-label": "What others will see" }, h("p", { cls: "section-label" }, "What others will see"), h("h2", { cls: "doc-title" }, c.name), h("p", {}, c.sentence), c.assumptions.length ? h("ul", {}, c.assumptions.map(function (x) { return h("li", {}, x.text + " (unproven)"); })) : null, h("p", {}, pill.apply(null, READY[c.readiness.word] || READY.unknown), " " + dot(c.readiness.because)), note("Proposed by you, from the Feed")),
        s.like.map(function (l) { return standing("", "Something like it " + (l.state === "closed" ? "was closed before: " : "is there: ") + l.name + ".", l.sentence); })]; } });
    place([header(crumbs, "Make it a candidate"), h("div", { cls: "halves" }, form("The candidate", a.send, [facts([["Factory", i.factory]]), field("Name", name), field("In one sentence", sentence), field("What it assumes", assumes, "One on each line."), draft.name ? note("Name and sentence are KILN’s draft. Change them as you like.") : null, buttons(i.id, "Propose it")]),
      h("div", { cls: "stack" }, a.out, standing("quiet", "What you fed stays private.", "Others see that this came from something you fed, not what it says."), standing("quiet", "A fed item is not evidence.", "It can say anything, so it never makes a candidate ready.")))]);
    return a.look();
  }

  // ── who sorts, and the watched folder ──
  var SORTED = { local: "What you feed is sorted on this machine.", elsewhere: "What you feed may be sorted by a model elsewhere, as you allowed.", off: "Nothing is sorted, because you turned that off." };
  function folderCards(all) {
    var out = h("div", { cls: "stack" }), f = all.folder, path = null, me = function (x) { return x.by === all.you ? "you" : x.by; };
    var show_ = function (children, focus) { renew(out, children); if (focus) { var to = out.querySelector(focus); if (to) to.focus(); } };
    var off = function () { return button("Turn it off", "secondary", function (e) { run(e.currentTarget, function () { return act("settings", { folder: "off" }); }, function (r) { f = r.folder; say("KILN does not look there any more."); draw("input"); }); }, { "data-key": "off" }); };
    function draw(focus) {
      if (f.state === "off") {
        var given = h("input", { type: "text", value: path || "", autocomplete: "off", spellcheck: "false", placeholder: "~/Desktop/for-kiln", "data-key": "folder" }), why = h("div", { "aria-live": "polite" });
        return show_([form("Watched folder", function (b) { path = given.value.trim(); if (!path) { say("Name a folder first."); return given.focus(); } renew(why, []); run(b, function () { return act("settings", { folder: path }); }, function (r) { before(r); }, function (e) { if (e.status !== 422) return false; renew(why, [standing("danger", "Not this folder.", dot(e.message))]); given.focus(); return true; }); },
          [h("p", { cls: "section-label" }, "Watched folder"), h("p", {}, pill("neutral", "○", "Off")), h("p", {}, "KILN can feed itself every file you put into one folder of your choice."), field("Folder", given, "The whole path. Use a folder for nothing else."), why, h("div", { cls: "row" }, h("button", { type: "submit", cls: "button button--secondary" }, "Look at it first"))])], focus);
      }
      show_([card("Watched folder", [h("p", {}, f.state === "on" ? pill("ok", "✓", "On") : pill("wait", "◷", "Not read now"), " ", mono(f.path)), h("p", { cls: "side-note" }, "Turned on by " + me(f) + ", " + when(f.at)),
        f.state === "gone" ? standing("info", f.path + " is not there.", "KILN creates nothing, and goes on when it is back.") : f.state === "refused" ? standing("danger", "KILN does not read this folder now.", dot(f.why)) : h("p", {}, "KILN copies each new file from here into your Feed. It never moves, changes or deletes a file in it."), h("div", { cls: "row" }, off())]),
        f.state === "on" && (f.left.length || f.before) ? card("Left out", [f.left.length ? h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "File"), h("th", { scope: "col" }, "Why"))), h("tbody", {}, f.left.map(function (l) { return h("tr", {}, h("td", { cls: "path" }, l.name), h("td", {}, l.why)); }))) : h("p", {}, "Nothing since you turned it on."), f.before ? note(f.before === 1 ? "The file that was there before you turned it on was not fed." : "The " + f.before + " files that were there before you turned it on were not fed.") : null]) : null], focus);
    }
    function before(r, changed) {
      var s = r.seen, li = function (words_) { return h("li", {}, h("span", { cls: "shown", "aria-hidden": "true" }, "•"), words_); };
      show_([h("section", { cls: "card", "aria-label": "Before it is on" }, changed ? standing("", "It changed while you looked.", "This is how it is now.") : null, h("h2", { cls: "doc-title", tabindex: "-1" }, "Watch " + s.path + "?"),
        h("ul", { cls: "checks" }, [li("Every file you put there from now on is copied into your Feed."), li(s.files === 0 ? "No file is there now." : s.files === 1 ? "The file that is there now is not." : "The " + s.files + " files that are there now are not."), li("KILN only reads there. Your files stay as they are."), li(SORTED[s.sorting])]), note("This is recorded, and stands under Changes in Models & policy, without the name of the folder."),
        h("div", { cls: "row" }, button("Turn it on", "primary", function (e) { run(e.currentTarget, function () { return act("settings", { folder: path, confirmed: r.digest }); }, function (d) { f = d.folder; path = null; say("It is on. KILN looks there every few seconds."); draw("button"); }, function (e_) { if (e_.status !== 409 || !e_.body.seen) return false; before(e_.body, true); say("It changed while you looked. Nothing was turned on."); return true; }); }), button("Cancel", "quiet", function () { draw("input"); })))], "h2");
    }
    draw(); return out;
  }
  function seeSettings() {
    return get("/feed").then(function (all) {
      var s = all.sorting, here = s.where === "local", to = s.sorting, box = function (value, label, more) { var r = radio("sorting", value, label, more, function () { to = value; }); if (value === s.sorting) r.querySelector("input").checked = true; return r; };
      place([header([linkTo("/", "Feed")], "Sorting and watched folder"), h("div", { cls: "halves" }, form("Sorting", function (b) { run(b, function () { return act("settings", { sorting: to }); }, function () { say("Saved."); return seeSettings(); }); }, [h("p", { cls: "section-label" }, "Sorting"), h("fieldset", {}, h("legend", {}, "Who sorts what you feed?"),
        box("local", "A model on this machine", (here ? s.model + ". " : "None is set up for it now, so nothing is sorted. ") + "Nothing you feed leaves this machine for it."), box("elsewhere", "Also a model elsewhere", (s.model && !here ? s.model + ", " + runs(s.where) + ". What you feed is sent there." : "Only if one is set up for it. Then what you feed is sent there.") + " Never what may hold a secret."), box("off", "Nobody", "Items are kept, and you choose for each by hand.")),
        note("Sorting waits while a factory has other work."), h("div", { cls: "row" }, h("button", { type: "submit", cls: "button button--secondary" }, "Save")), note(s.by ? "Last changed by " + (s.by === all.you ? "you" : s.by) + ", " + when(s.at) + "." : "Never changed. It is as KILN came.")]), folderCards(all))]);
    });
  }

  function show() {
    var mine = ++visit, at = location.hash.replace(/^#\/?/, "").split("/").map(function (s) { try { return decodeURIComponent(s); } catch (e) { return s; } }); clearTimeout(timer); kit.quiet();
    var see = at[0] === "item" && at[1] ? (at[2] === "share" ? seeShare(at[1]) : at[2] ? seeChoose(at[1], at[2]) : seeItem(at[1])) : at[0] === "settings" ? seeSettings() : seeList();
    return see.catch(function (e) {
      if (mine !== visit) return;
      if (e.status === 404) return place([header([linkTo("/", "Feed")], "It is not there", dot(e.message)), h("p", {}, linkTo("/", "See what you fed"))]);
      if (e.status === 403) return place([header(["Feed"], "Not from here", dot(e.message)), h("p", {}, "What somebody feeds is private to that person.")]);
      place([header(["Feed"], "Your Feed could not be opened", "Nothing was changed."), kit.notice("danger", dot(e.message), [h("div", { cls: "row" }, button("Try again", "secondary", show))])]);
    });
  }
  window.addEventListener("hashchange", show);
  show(); kit.needs();
})();
