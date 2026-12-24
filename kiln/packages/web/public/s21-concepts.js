// S21 Concepts (r60 T071, T072; contracts/concept-2.md, FR-050–FR-057). It builds elements and sets text: what a person or a model wrote is never inserted as markup (research.md R16).
// Every change goes to /concepts/act as a named command, with the digest of the draft it was made from. The place in the screen is the part of the address after "#".
"use strict";
(function () {
  // ── the front door ──
  var KEY = "kiln_secret", asked = new URLSearchParams(location.search).get("secret");
  var secret = asked || "";
  try { if (asked) sessionStorage.setItem(KEY, asked); else secret = sessionStorage.getItem(KEY) || ""; } catch (e) { /* no storage: it is known until the page is left */ }
  if (asked) history.replaceState(null, "", location.pathname + location.hash); // it does not stay in the address
  function told(r) { return r.json().catch(function () { return { error: r.status === 403 ? "KILN refused this. Open KILN again from the address that `kiln owner` printed." : "KILN gave no answer that can be read (" + r.status + ")." }; }).then(function (body) { if (r.ok) return body; var e = new Error(body.error || "it was refused"); e.status = r.status; e.body = body; throw e; }); }
  function away() { var e = new Error("KILN cannot be reached. Is `kiln owner` still running?"); e.status = 0; throw e; }
  function get(path, q) { var u = new URLSearchParams(q || {}).toString(); return fetch(path + (u ? "?" + u : ""), { headers: secret ? { "X-Kiln-Secret": secret } : {}, cache: "no-store" }).then(told, away); }
  function post(path, body) { return fetch(path, { method: "POST", headers: { "content-type": "application/json", "X-Kiln-Secret": secret }, body: JSON.stringify(body) }).then(told, away); }
  function act(command, name, more) { return post("/concepts/act", Object.assign({ command: command, name: name || "" }, more || {})); }

  // ── elements ──
  function h(tag, props) {
    var e = document.createElement(tag), p = props || {};
    Object.keys(p).forEach(function (k) {
      var v = p[k];
      if (v === undefined || v === null || v === false) return;
      if (k === "on") Object.keys(v).forEach(function (n) { e.addEventListener(n, v[n]); });
      else if (k === "value") e.value = v;
      else e.setAttribute(k === "cls" ? "class" : k, v === true ? "" : v);
    });
    add(e, Array.prototype.slice.call(arguments, 2));
    return e;
  }
  function add(e, children) { children.flat(Infinity).forEach(function (c) { if (c !== null && c !== undefined && c !== false && c !== "") e.append(c); }); return e; }
  var card = function (label, children, props) { return h("section", Object.assign({ cls: "card", "aria-label": label }, props), h("p", { cls: "section-label" }, label), children); };
  var button = function (text, look, run, props) { return h("button", Object.assign({ type: "button", cls: "button button--" + look, on: { click: run } }, props), text); };
  var linkTo = function (to, text, props) { return h("a", Object.assign({ href: "#" + to }, props), text); };
  var note = function () { return h("p", { cls: "side-note" }, Array.prototype.slice.call(arguments)); };
  var pill = function (look, glyph, text) { return h("span", { cls: "status-pill status-pill--" + look }, h("span", { cls: "status-pill__glyph", "aria-hidden": "true" }, glyph), " " + text); };
  var field = function (label, control, more) { return h("label", { cls: "field" }, h("span", {}, label), control, more ? h("small", {}, more) : null); };
  var notice = function (look, title, children) { return h("div", { cls: "notice notice--" + look, role: "alert" }, h("p", {}, h("strong", {}, title)), children); };
  var person = function (who) { var n = String(who || "").replace(/^human@/, ""); return set.you && String(who).replace(/^human@/, "") === set.you.replace(/^human@/, "") ? "you" : n; };
  var when = function (at) { if (!at) return ""; var d = new Date(at), today = new Date().toDateString() === d.toDateString(); return today ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "long" }); };
  var many = function (n, one, more) { return n + " " + (n === 1 ? one : more || one + "s"); };
  /** The few marks a page uses inside a line: bold, code, and a link to another page. Everything else stays the text it is. */
  function inline(text) {
    var out = [], re = /\[\[([^\]|#\n]+)(?:#[^\]|\n]+)?(?:\\?\|([^\]\n]*))?\]\]|\*\*([^*\n]+)\*\*|`([^`\n]+)`/g, at = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > at) out.push(text.slice(at, m.index));
      if (m[1]) { var page = pageOf(m[1].trim()), label = m[2] || (page ? page.title : m[1].trim()); out.push(page ? linkTo("/c/" + page.name, label) : label); }
      else out.push(m[3] ? h("strong", {}, m[3]) : h("code", {}, m[4]));
      at = re.lastIndex;
    }
    if (at < text.length) out.push(text.slice(at));
    return out;
  }
  function pieces(list) { return (list || []).map(function (p) { return p.t === "same" ? inline(p.text) : h(p.t === "gone" ? "del" : "ins", {}, p.text); }); }

  // ── pictures: a scene that KILN laid out. Shapes and text only ──
  var NS = document.querySelector(".nav-rail svg").namespaceURI, markers = 0;
  function el(name, attributes, parent) { var e = document.createElementNS(NS, name); Object.keys(attributes).forEach(function (k) { e.setAttribute(k, attributes[k]); }); if (parent) parent.append(e); return e; }
  function draw(scene, label) {
    var id = "point" + ++markers, svg = el("svg", { viewBox: "0 0 " + scene.width + " " + scene.height, width: scene.width, role: "img", "aria-label": label || "Picture", class: "scene" });
    svg.style.minWidth = Math.round(scene.width * 0.75) + "px"; // smaller cannot be read: the frame scrolls instead
    el("path", { d: "M0 0L10 5L0 10z", class: "scene__point" }, el("marker", { id: id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 9, markerHeight: 9, markerUnits: "userSpaceOnUse", orient: "auto" }, el("defs", {}, svg)));
    scene.items.forEach(function (i) {
      if (i.kind === "line") { el("polyline", { points: i.points.map(function (p) { return p.join(","); }).join(" "), class: "scene__line scene__line--" + i.line + (i.quiet ? " scene__line--quiet" : ""), "marker-end": i.arrow ? "url(#" + id + ")" : "none" }, svg); return; }
      if (i.kind === "text") {
        i.lines.forEach(function (l, n) { el("text", { x: i.align === "middle" ? i.x + i.w / 2 : i.x, y: i.y + i.size * (1.35 * n + 1.02), "font-size": i.size, "text-anchor": i.align, class: "scene__text" + (i.strong ? " scene__text--strong" : "") + (i.quiet ? " scene__text--quiet" : "") + (i.on ? " scene__text--on-" + i.on : "") }, svg).textContent = l; });
        return;
      }
      var c = "scene__box scene__box--" + i.look, x = i.x, y = i.y, w = i.w, t = i.h;
      if (i.shape === "decision") el("path", { d: "M" + x + " " + (y + t / 2) + "L" + (x + w / 2) + " " + y + "L" + (x + w) + " " + (y + t / 2) + "L" + (x + w / 2) + " " + (y + t) + "z", class: c }, svg);
      else if (i.shape === "store") { el("path", { d: "M" + x + " " + (y + 8) + "a" + w / 2 + " 8 0 0 1 " + w + " 0v" + (t - 16) + "a" + w / 2 + " 8 0 0 1 " + -w + " 0z", class: c }, svg); el("path", { d: "M" + x + " " + (y + 8) + "a" + w / 2 + " 8 0 0 0 " + w + " 0", class: c + " scene__box--rim" }, svg); }
      else el("rect", { x: x, y: y, width: w, height: t, rx: i.shape === "round" ? t / 2 : i.look === "screen" ? 14 : Math.min(8, t / 4), class: c }, svg);
    });
    return svg;
  }
  var frame = function (svg) { return h("div", { cls: "figure__frame", tabindex: "0", role: "group", "aria-label": "Picture, can be scrolled" }, svg); };
  function sourceLines(rows) { return h("pre", { cls: "source", tabindex: "0", "aria-label": "Source of the picture" }, rows.map(function (r, n) { return h("span", { "data-n": r.cls === "gone" || r.cls === "new" ? "" : String(n + 1), cls: r.cls }, r.text); })); }
  var plainSource = function (p) { return sourceLines(p.source.split("\n").map(function (text, n) { return { text: text, cls: p.fault && p.fault.line === n + 1 ? "bad" : null }; })); };
  var changedSource = function (lines) { return sourceLines(lines.flatMap(function (p) { return p.text.split("\n").map(function (text) { return { text: text, cls: p.t === "same" ? null : p.t }; }); })); };
  var MOCK = "Illustrative mock-up · not an approved design";
  function figure(p) {
    return h("figure", { cls: "figure" }, p.illustrative ? h("span", { cls: "figure__tag" }, MOCK) : null,
      p.scene ? frame(draw(p.scene, (p.illustrative ? "Illustrative mock-up. " : "") + p.sentence)) : h("p", {}, h("strong", {}, "It cannot be drawn. Line " + p.fault.line + ": " + p.fault.text)),
      h("figcaption", {}, p.sentence ? inline(p.sentence) : h("em", {}, "It has no sentence yet that says the same.")),
      h("details", {}, h("summary", {}, "Read the picture as text, or see its source"), p.words.length > 0 ? h("ul", { cls: "links" }, p.words.map(function (w) { return h("li", {}, w.trim()); })) : null, plainSource(p)));
  }

  // ── the text of a page or a draft ──
  var ORIGIN = [[/^from you \((.+?)\)/, "From "], [/^suggested, accepted by (.+)$/, "Suggested"]];
  function originOf(p) {
    if (!p.origin) return null;
    var seen = p.origin.map(function (o) { var m = ORIGIN[0][0].exec(o); if (m) return ["From " + person(m[1]), null]; m = ORIGIN[1][0].exec(o); return m ? ["Suggested", "accepted by " + person(m[1])] : [o.charAt(0).toUpperCase() + o.slice(1), null]; });
    return h("div", { cls: "idea__origin" }, seen.map(function (s) { return [h("strong", {}, s[0]), s[1]]; }), p.worded ? h("div", {}, p.worded) : null, p.assumption ? h("div", {}, "an assumption: it has no source") : null);
  }
  /** `top`: the page's own title is the heading of the screen, so that its sections come right after it. */
  function part(p, controls, top) {
    if (p.kind === "heading") return h(top ? "h2" : "h3", { cls: "doc-part" }, p.text);
    if (p.kind === "table") return h("div", { cls: "scroll" }, h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, p.rows[0].map(function (c) { return h("th", { scope: "col" }, inline(c)); }))), h("tbody", {}, p.rows.slice(1).map(function (r) { return h("tr", {}, r.map(function (c) { return h("td", {}, inline(c)); })); }))));
    if (p.kind === "code") return h("pre", { cls: "pre", tabindex: "0" }, p.text);
    if (p.kind === "said") return h("p", {}, inline(p.text));
    if (!p.id && !p.picture) return p.kind === "item" ? h("ul", {}, h("li", {}, inline(p.text))) : h("p", {}, inline(p.text));
    return h("div", { cls: "idea" + (p.picture ? " idea--picture" : ""), id: p.id ? "idea-" + (p.of ? p.of + "-" : "") + p.id : null }, p.picture ? figure(p.picture) : p.kind === "item" ? h("ul", {}, h("li", {}, inline(p.text))) : h("p", {}, inline(p.text)), add(originOf(p) || h("div", { cls: "idea__origin" }), [controls ? controls(p) : null]));
  }

  // ── moving about ──
  var set = { concepts: [] }, view = document.getElementById("view"), status = document.getElementById("status"), leave = null, visit = 0;
  var pageOf = function (name) { return set.concepts.find(function (c) { return c.name === name || c.link === name; }); };
  /** Where a page is opened: approved, one's own draft, or a draft that somebody shared. */
  var hrefOf = function (c) { return "/c/" + c.name + (c.version ? "" : c.yourDraft ? "/work" : "/shared"); };
  var titleOf = function (name) { var p = pageOf(name); return p ? p.title : name; };
  var saidAt = 0;
  function say(text) { status.textContent = ""; saidAt = Date.now(); if (text) setTimeout(function () { status.textContent = text; }, 30); }
  function go(to) { if (location.hash === "#" + to) show(); else location.hash = to; }
  function header(crumbs, title, sub, actions) {
    var h1 = h("h1", { tabindex: "-1" }, title);
    return h("div", { cls: "page-header" }, h("div", {}, h("p", { cls: "breadcrumb" }, [h("a", { href: "/" }, set.factory || "KILN")].concat(crumbs).flatMap(function (c, n) { return n ? [" › ", c] : [c]; })), h1, sub ? h("p", { cls: "page-header__subtext" }, sub) : null), actions ? h("div", { cls: "actions" }, actions) : null);
  }
  var home = function () { return linkTo("/", "Concepts"); };
  function tabs(here) { var t = function (to, name, extra) { return h("li", {}, linkTo(to, [name, extra ? h("span", { cls: "side-note" }, " " + extra) : null], here === to ? { "aria-current": "page" } : {})); }; return h("nav", { "aria-label": "Concepts" }, h("ul", { cls: "tabs" }, t("/", "Set"), t("/prd", "PRD and coverage"), t("/differences", "Differences", set.differences ? set.differences + " open" : null))); }
  function place(children, keep) { view.replaceChildren.apply(view, children.flat(Infinity).filter(Boolean)); var h1 = view.querySelector("h1"); if (h1) { document.title = "KILN — " + h1.textContent; if (!keep) { h1.focus({ preventScroll: true }); window.scrollTo(0, 0); } } }
  /** What is under a hand stays there when a part is built again. */
  function renew(host, children) {
    var had = document.activeElement, key = had && host.contains(had) ? had.getAttribute("data-key") : null, inside = had && host.contains(had), open = Array.from(host.querySelectorAll("details[open]"), function (d) { return d.getAttribute("data-key"); });
    host.replaceChildren.apply(host, children.flat(Infinity).filter(Boolean));
    open.forEach(function (k) { if (k) host.querySelectorAll("details").forEach(function (d) { if (d.getAttribute("data-key") === k) d.open = true; }); });
    if (inside) { var again = key && Array.from(host.querySelectorAll("[data-key]")).find(function (e) { return e.getAttribute("data-key") === key; }); if (!again) { host.tabIndex = -1; again = host; } again.focus({ preventScroll: true }); }
  }
  /** Runs a change once, with its button held, and says what came of it. */
  function run(b, what, then, failed) {
    var had = b && document.activeElement === b, near = b && b.closest("section, .card, #view");
    if (b) { b.disabled = true; b.setAttribute("aria-busy", "true"); }
    /** A held button gives up the focus. It comes back to it, or to the part it stood in. */
    var back = function () { if (!had || document.activeElement !== document.body) return; if (b.isConnected && !b.disabled) b.focus(); else if (near && near.isConnected) { near.tabIndex = -1; near.focus({ preventScroll: true }); } };
    var free = function () { if (b) { b.disabled = false; b.removeAttribute("aria-busy"); } };
    return what().then(function (r) { free(); var old = document.getElementById("trouble"); if (old) old.remove(); return then ? then(r) : r; }).then(function (r) { back(); return r; }, function (e) { back(); throw e; }).catch(function (e) { free(); if (failed && failed(e)) return; say("Not done: " + e.message); trouble(e); });
  }
  function trouble(e) {
    var old = document.getElementById("trouble"); if (old) old.remove();
    var n = notice("danger", "Not done: " + e.message, [e.body && e.body.findings ? h("ul", { cls: "links" }, e.body.findings.filter(function (f) { return f.stops; }).map(function (f) { return h("li", {}, f.text); })) : null, h("div", { cls: "row" }, button("Close", "quiet", function () { n.remove(); }))]);
    n.id = "trouble"; view.prepend(n); n.scrollIntoView({ block: "nearest" });
  }

  // ── the set ──
  var chosen = null;
  function statusOf(c) { return c.version ? pill("ok", "✓", "Approved") : pill("neutral", "○", "Draft"); }
  function openOf(c) { var s = []; if (c.yourDraft) s.push("your draft" + (c.suggestions ? ", " + many(c.suggestions, "suggestion") : "")); if (c.shared) s.push("a shared draft"); if (c.openQuestions) s.push(many(c.openQuestions, "question")); return s.join("; ") || "—"; }
  function linkList(names) { return names.length ? h("ul", { cls: "links" }, names.map(function (n) { return h("li", {}, pageOf(n) ? linkTo("/c/" + n, titleOf(n)) : n); })) : note("Nothing yet."); }
  var inTeam = function () { return Boolean(set.team && set.team.reads === "team"); };
  var member = function (m) { return set.team && set.team.member === m ? "you" : m; };
  var these = function (names, last) { return names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " " + (last || "and") + " " + names.at(-1); };
  var day = function (iso) { return when(Date.parse(iso)); };
  /** Who is still asked: of the deciders any will do, of an owner and a reviewer each. */
  function askedOf(p) { var some = p.to !== undefined || p.quorum || (teamPage(p.concept) || {}).byDeciders || p.concept === "vision" || p.concept === "prd"; return these(p.asked.map(member), some ? "or" : "and"); }
  function teamPage(name) { return set.team ? set.team.concepts.find(function (c) { return c.name === name; }) : undefined; }
  var changeOf = function (p) { return p.to !== undefined ? member(p.to) + " as the owner of " + titleOf(p.concept) : titleOf(p.concept) + ", version " + p.version; };
  function teamAct(words, options) { return act("team", "", { words: words, options: options || {} }); }
  function readTheirs(b) { run(b, function () { return teamAct(["use"]); }, function (r) { say("This factory reads the team’s set now." + (r.done.problems.length ? " " + r.done.problems.join(" ") : "")); refresh(false, "/"); }); }
  /** What waits for this person's signature stands above everything else; what waits for others beside it. */
  function toSign() { var mine = set.team ? set.team.proposals.filter(function (p) { return p.yours; }) : []; return mine.length ? card("Waiting for your signature", mine.map(function (p, n) { return [n ? h("div", { cls: "rule" }) : null, h("div", { cls: "row row--between" }, h("div", {}, h("p", {}, h("strong", {}, changeOf(p))), note("Proposed by " + member(p.by) + ", " + day(p.at) + ". Still asked: " + askedOf(p) + ".")), linkTo("/proposal/" + p.id, "Read and decide", { cls: "button button--secondary", "aria-label": "Read and decide: " + changeOf(p) }))]; })) : null; }
  function teamSide() {
    var t = set.team; if (!t) return [];
    if (!t.confirmed) return [card("Your team", [h("p", {}, "This workshop has not confirmed yet who decides in the team. Until then nothing of the team is shown or taken in."), note("That is done in a terminal:"), h("p", { cls: "pre id" }, "kiln team trust")])];
    var others = t.proposals.filter(function (p) { return !p.yours; });
    return [inTeam() ? card("Whose set this is", [h("p", {}, "The team’s, agreed by its members. A factory reads one set: its own or the team’s."), h("p", {}, "Features in progress keep the versions they began with."), note("Nothing agreed here opens a gate or starts a feature in anybody’s factory.")])
      : t.concepts.length ? card("The team’s set", [h("p", {}, many(t.concepts.length, "concept") + "; " + t.newest + "."), h("p", {}, "When this factory reads it, this factory’s own set stays as it is and can be read again at any time. Features in progress keep their versions. Waiting roadmap rows name requirements by their number, which may mean another one in the team’s PRD."), button("Read the team’s set", "secondary", function (e) { readTheirs(e.currentTarget); })])
      : card("The team’s set", [h("p", {}, "Nobody has shared a concept yet. You choose which ones go, and see what goes with them first."), linkTo("/share", "Choose what to share", { cls: "button button--secondary" })]),
      others.length ? card("Also waiting, not for you", h("ul", { cls: "links" }, others.map(function (p) { return h("li", {}, linkTo("/proposal/" + p.id, changeOf(p)), h("small", {}, (p.signed ? "signed by you; " : "proposed by " + member(p.by) + "; ") + "still asked: " + askedOf(p))); }))) : null];
  }
  function ownerCell(c) { var t = inTeam() && teamPage(c.name); if (!t) return person(c.owner); return t.byDeciders ? ["the deciders", h("small", {}, set.team.quorum + " of " + set.team.deciders.length + " must agree")] : [member(t.owner), t.ownerLeft ? h("small", {}, "has left the team") : null]; }
  /** The last column but one: in a team who is at it, in one's own set with a team what the team has. */
  function teamCell(c) {
    var t = teamPage(c.name); if (!inTeam()) return t ? "the team has it, version " + t.version : c.version && c.page ? "—" : c.version ? "only in this factory" : "—";
    var out = set.team.proposals.filter(function (p) { return p.concept === c.name; }).map(function (p) { return h("div", {}, linkTo("/proposal/" + p.id, p.to !== undefined ? "another owner proposed" : "version " + p.version + " proposed"), h("small", {}, "by " + member(p.by))); });
    (t ? t.revising : []).forEach(function (r) { if (member(r.member) !== "you") out.push(h("div", {}, r.member + " is revising it", h("small", {}, "since " + day(r.since) + (r.base ? ", from version " + r.base : "")))); });
    return out.length ? out : "—";
  }
  /** Asks the team space for what is new, at most once a minute. What is shown stays until the person wants the newer. */
  var askedAt = 0, asking = null;
  function news(again) {
    if (!set.team || !set.team.confirmed || !secret) return;
    if (!asking || again || Date.now() - askedAt > 60000) { askedAt = Date.now(); asking = teamAct(["list"]); } // whoever comes back within the minute gets the same answer, also one that is still on its way
    var here = visit, was = JSON.stringify([set.team, set.concepts]);
    var host = function (n) { if (here !== visit) return; var old = document.getElementById("team-news"); if (old) old.remove(); n.id = "team-news"; view.querySelector(".tabs").closest("nav").after(n); };
    asking.then(function (r) {
      if (here !== visit) return null;
      if (r.done.unreachable) { host(h("div", { cls: "notice notice--wait", role: "status" }, h("p", {}, h("strong", {}, "The team space cannot be reached")), h("p", {}, "This is what this workshop knows; " + set.team.newest + ". You can read and draft. What you sign goes out when the team space is back."), button("Try again", "secondary", function () { say("Asking again."); news(true); }))); return null; }
      return get("/concepts").then(function (s) {
        if (here !== visit) return; var old = document.getElementById("team-news"); if (old) old.remove();
        if (JSON.stringify([s.team, s.concepts]) !== was) host(h("div", { cls: "notice", role: "status" }, h("p", {}, h("strong", {}, "There is something new from the team")), button("Show it", "secondary", function () { show(); })));
        else if (again) say("Nothing is new.");
      });
    }).catch(function (e) { if (here === visit) host(h("div", { cls: "notice notice--wait", role: "status" }, h("p", {}, "KILN could not look for news from the team: " + e.message))); });
  }
  function seeSet() {
    var begin = [linkTo("/start", "Start a concept", { cls: "button button--primary" }), linkTo("/import", "Import a document", { cls: "button button--quiet" }), inTeam() ? button("Read this factory’s own set instead", "quiet", function (e) { run(e.currentTarget, function () { return teamAct(["leave"]); }, function () { say("This factory reads its own set."); refresh(false, "/"); }); }) : null, set.team && set.team.confirmed && set.concepts.length ? linkTo("/share", "Share with the team", { cls: "button button--quiet" }) : null];
    if (set.concepts.length === 0) { news(); return place([header(["Concepts"], "There is no concept yet", "A concept says what the product is for, before anything is built."), h("section", { cls: "card", "aria-label": "No concept yet" }, h("div", { cls: "empty" }, h("h2", {}, "Begin with the vision"), h("p", {}, "Why the product exists, for whom, and what it is not. A page is enough. The concept-maker asks questions, suggests wording and disagrees where it should; only you change the text."),
      h("div", { cls: "row" }, button("Start the vision", "primary", function (e) { begin_(e.currentTarget, "vision", {}); }), linkTo("/start", "Start with something else", { cls: "button button--secondary" }), linkTo("/import", "Import a document", { cls: "button button--quiet" }), linkTo("/as-is", "Read how the code is today", { cls: "button button--quiet" })), note(set.missing && set.missing.length ? "The first feature needs an approved vision, product brief and PRD." : ""))), set.team ? [tabs("/"), h("div", { cls: "stack" }, toSign(), teamSide())] : null]); }
    var side = h("div", { cls: "stack" }), rows = [], selected = pageOf(chosen) ? chosen : set.concepts[0].name, map = null;
    function select(name, byHand) {
      chosen = name; var c = pageOf(name);
      renew(side, [card(c.title, [c.sentence ? h("p", {}, inline(c.sentence)) : null, h("p", {}, statusOf(c), c.version ? " version " + c.version + ", " + (person(c.owner) === "you" ? "yours" : "by " + person(c.owner)) : " " + c.status.replace(/^draft, /, "")), c.view === "as-is" ? note("How the product is today, read from the code." + (c.changed ? " Since it was read, " + c.changed + "." : "")) : null, c.departsFrom ? h("p", {}, "It departs from ", linkTo("/c/" + c.departsFrom, titleOf(c.departsFrom))) : null,
        h("p", { cls: "section-label" }, "Links to"), linkList(c.to), h("p", { cls: "section-label" }, "Linked from"), linkList(c.from), h("p", {}, linkTo(hrefOf(c), c.version ? "Open the page" : "Open the draft", { cls: "button button--secondary" }))]), teamSide(), lately]);
      rows.forEach(function (r) { r.button.setAttribute("aria-pressed", String(r.name === name)); });
      if (map) map.pick(name);
      if (byHand) say(c.title + ": links to " + many(c.to.length, "page") + ", linked from " + c.from.length + ".");
    }
    var lately = set.lately.length ? card("Changed lately", h("ul", { cls: "links" }, set.lately.map(function (l) { return h("li", {}, linkTo("/c/" + l.name + (l.version > 1 ? "/versions" : ""), titleOf(l.name) + ", version " + l.version), h("small", {}, "approved by " + person(l.by) + ", " + when(l.at))); }), set.differences ? h("li", {}, linkTo("/differences", many(set.differences, "difference") + " from the code"), h("small", {}, "found by KILN")) : null)) : null;
    if (set.map) {
      var svg = draw(set.map.scene, "Map of the concept set. The list below holds the same pages, with their links."), boxes = svg.querySelectorAll(".scene__box");
      var at = function (p) { return Array.from(boxes).find(function (b) { return Number(b.getAttribute("x")) === p.x && Number(b.getAttribute("y")) === p.y; }); };
      set.map.places.forEach(function (p) { var b = at(p); if (b && p.draft) b.classList.add("scene__box--draft"); el("rect", { x: p.x, y: p.y, width: p.w, height: p.h, class: "scene__hit" }, svg).addEventListener("click", function () { select(p.name, true); }); });
      map = { svg: svg, pick: function (name) { set.map.places.forEach(function (p) { var b = at(p); if (b) b.classList.toggle("scene__box--chosen", p.name === name); }); } };
    }
    var list = h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, ["Page", "Status", "Version", "Owner", "Still open", set.team && set.team.confirmed ? (inTeam() ? "Being changed" : "In the team") : null, "Links"].filter(Boolean).map(function (t) { return h("th", { scope: "col" }, t); }))), h("tbody", {}, set.concepts.map(function (c) {
      var b = h("button", { type: "button", cls: "linklike", "aria-pressed": "false", "aria-label": "Show the links of " + c.title, on: { click: function () { select(c.name, true); } } }, String(c.to.length + c.from.length)); rows.push({ name: c.name, button: b });
      return h("tr", {}, h("td", {}, linkTo(hrefOf(c), h("strong", {}, c.title)), h("small", {}, inline(c.sentence || (c.view === "as-is" ? "How the product is today" : c.status)))), h("td", {}, statusOf(c)), h("td", {}, c.version ? String(c.version) : "—"), h("td", {}, ownerCell(c)), h("td", {}, c.yourDraft ? linkTo("/c/" + c.name + "/work", openOf(c)) : openOf(c)), set.team && set.team.confirmed ? h("td", {}, teamCell(c)) : null, h("td", {}, b));
    })));
    place([header(["Concepts"], inTeam() ? "The idea this product shares with the team" : "The shared idea of this product", (inTeam() ? "This factory reads the team’s set. " : set.team ? "This factory reads its own set. " : "The roadmap is drawn from these pages. ") + "Your private drafts are shown only to you.", begin), tabs("/"),
      set.missing.length ? h("p", { cls: "side-note" }, "Still needed before the first feature: " + set.missing.join(", ") + ".") : null,
      h("div", { cls: "wide" }, h("div", { cls: "stack" }, toSign(), map ? card("Map", h("figure", { cls: "figure" }, frame(map.svg), h("figcaption", {}, "An arrow leads from a page to one it links to. Choose a page to see its links. A dashed frame is a draft; a dashed arrow leads to how the product is today."))) : null, card("List", h("div", { cls: "scroll", tabindex: "0", role: "group", "aria-label": "List of pages, can be scrolled" }, list))), side)]);
    select(selected); news();
  }

  // ── a proposal, to read and to sign ──
  var inOne = function (p) { return p.oneSentence ? h("p", {}, h("strong", {}, "In one sentence: "), inline(p.oneSentence)) : null; };
  function seeProposal(id, moved) {
    return get("/concepts/proposal", { id: id }).then(function (p) {
      var owner = p.to !== undefined, name = titleOf(p.concept), what = owner ? member(p.to) + " as the owner of " + name : name + ", version " + p.version, open = p.state === "pending" && !p.bad;
      var title = p.state === "in force" ? "The team agreed: " + what : p.bad || p.state === "void" ? "This proposal cannot be signed" : p.state === "expired" ? "This proposal has lapsed" : p.state === "signed" ? "Signed by all who were asked" : p.signed ? "You have signed it; it waits for " + askedOf(p) : owner ? what + "?" : "Agree to version " + p.version + " of " + name + "?";
      var sign = function (e) { run(e.currentTarget, function () { return teamAct(["agree", id], { digest: p.digest }); }, function (r) { if (r.done.signed === false) return seeProposal(id, true); say(r.done.arrived === false ? "Signed, and not with the team yet." : r.done.inForce ? "Signed. It is in force in the team." : "Signed."); return refreshed().then(function () { return seeProposal(id); }); }); };
      var decision = p.bad || p.state === "void" ? [h("p", {}, "Nothing can be signed here.")] : p.state === "expired" ? [h("p", {}, "It was not agreed within fourteen days. " + (p.by === p.you ? "You can" : "Its author can") + " propose it again.")] : p.state === "in force" ? [h("p", {}, pill("ok", "✓", "In force"), " in the team."), h("p", {}, inTeam() ? "This factory has it. Features in progress keep the versions they have." : "This factory reads its own set, so nothing changes here.")]
        : p.signed ? [h("p", {}, p.state === "signed" ? "It comes into force once it has reached the team." : "It is in force when " + askedOf(p) + " has signed too. Until then the earlier version stays."), h("p", {}, "If the team space could not be reached when you signed, send it now."), button("Send it again", "secondary", sign)]
        : [h("p", {}, owner ? "The deciders name another owner. " + p.quorum.needed + " of " + p.quorum.of + " must agree." : "You would sign exactly this text. When all who are asked have signed, it is in force for the team, and every factory that reads the team’s set takes it in."), h("p", {}, "Features in progress keep the versions they have, and no gate moves."), p.yours ? null : note("Nobody waits for your signature."), h("div", { cls: "row row--gap" }, p.yours ? button(owner ? "Sign for " + member(p.to) : "Sign version " + p.version, "primary", sign) : null), note("Without the signatures nothing happens: it lapses on " + day(p.lapses) + ". To object, talk to " + (p.by === p.you ? "the others" : p.by) + ".")];
      var rows = p.signatures.map(function (s) { return [s.member, "✓ signed" + (s.at ? ", " + day(s.at) : "")]; }).concat(p.asked.map(function (m) { return [m, "still asked"]; }));
      place([header([home(), what], title, p.state === "in force" ? null : "Proposed by " + member(p.by) + ", " + day(p.at) + "." + (owner && p.ownerLeft ? " " + p.owner + ", who owned it, has left the team." : ""), linkTo("/", "Back to the set", { cls: "button button--quiet" })), moved ? h("div", { cls: "notice notice--wait", role: "alert" }, h("p", {}, h("strong", {}, "The proposal is not the one you were shown")), h("p", {}, "Below is the text as it is now. Nothing was signed.")) : null,
        h("div", { cls: "wide" }, h("div", { cls: "stack" }, p.bad || p.why ? card("Why", h("ul", { cls: "checks" }, h("li", {}, h("span", { cls: "stop", "aria-hidden": "true" }, "✕"), h("span", {}, (p.bad ? "The page cannot be in the team’s set: " + p.bad + ". Tell " + p.by + "." : p.why))))) : null,
          owner ? card("What changes", h("p", {}, "Later versions of " + name + " would need " + (member(p.to) === "you" ? "your" : p.to + "’s") + " signature. Its text and its version stay as they are.")) : null,
          p.changes ? h("section", { cls: "card doc", "aria-label": "What changes" }, h("p", { cls: "section-label" }, p.from ? "What changes from version " + p.from : "The team has no version of it yet"), p.from ? [h("p", {}, inShort(p)), changeList(p)] : h("p", {}, "All of the text below is new to the team.")) : null,
          p.parts ? h("section", { cls: "card doc", "aria-label": "The whole text" }, h("p", { cls: "section-label" }, "The whole text"), note("It says: " + p.says.join("; ") + ". Named in it: " + (p.contributors.map(member).join(", ") || "nobody") + ". KILN shows who gave ideas; it never counts or ranks them."), h("details", { open: !p.from }, h("summary", {}, "Read version " + p.version + " from beginning to end"), h("h2", { cls: "doc-title" }, p.title), p.parts.map(function (x) { return part(x); }), inOne(p))) : null),
          h("div", { cls: "stack" }, card(open && p.yours ? "Your decision" : "How it stands", decision), card("Signatures", [h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Member"), h("th", { scope: "col" }, "Signature"))), h("tbody", {}, rows.map(function (r) { return h("tr", {}, h("td", {}, member(r[0]), r[0] === p.by ? h("small", {}, "proposed it") : r[0] === p.owner && !p.quorum ? h("small", {}, "the owner") : null), h("td", {}, r[1])); }))), p.quorum && p.state === "pending" ? note(p.quorum.needed + " of " + p.quorum.of + " deciders must agree.") : null])))]);
      if (moved) say("The text is not the one you were shown. Nothing was signed.");
    });
  }

  // ── placing concepts in the team's set ──
  function seeShare() {
    return get("/concepts/shareable").then(function (d) {
      if (d.concepts.length === 0) return place([header([home(), "Share"], "There is nothing to share", "The team has every approved concept of this factory’s own set, or there is none yet."), h("p", {}, linkTo("/", "Back to the set"))]);
      var boxes = [], would = h("div", { "aria-live": "polite" }), send = button("Send", "primary", function (e) {
        var some = picked(); run(e.currentTarget, function () { return teamAct(["share"].concat(some.map(function (c) { return c.name; })), { yes: true, digest: some.map(function (c) { return c.name + ":" + c.digest.slice(0, 12); }).sort().join(",") }); }, function (r) {
          if (!r.done.shared.length) { return seeShare().then(function () { view.prepend(notice("wait", "Nothing was shared: a concept has changed since you looked", h("p", {}, "This is what would go now."))); }); }
          return refreshed().then(function () { sent(r.done, some); });
        });
      }, { disabled: true });
      function picked() { return boxes.filter(function (b) { return b.box.checked; }).map(function (b) { return b.c; }); }
      function redraw() {
        var some = picked(), known = d.inTeam.concat(some.map(function (c) { return d.linkNames[c.name]; })), lost = some.flatMap(function (c) { return c.links.filter(function (l) { return known.indexOf(l) < 0; }).map(function (l) { return "“" + l + "”, in " + c.title; }); });
        send.disabled = some.length === 0; send.textContent = some.length ? "Send " + many(some.length, "concept") : "Send"; hint.hidden = some.length > 0;
        would.replaceChildren.apply(would, some.length ? [card("What would be sent", h("ul", { cls: "checks" }, [["ok", "✓", "The approved text of " + these(some.map(function (c) { return c.title; })) + ", with where each idea came from. Under its name you can read what the others will read."], ["ok", "✓", "Nothing marked restricted and nothing that looks like a secret was found."]].concat(lost.length ? [["shown", "→", (lost.length === 1 ? "One link leads" : lost.length + " links lead") + " nowhere for the others: " + lost.join("; ")]] : []).map(function (x) { return h("li", {}, h("span", { cls: x[0], "aria-hidden": "true" }, x[1]), h("span", {}, x[2])); })))] : []);
      }
      var hint = note("Choose at least one concept.");
      var choices = d.concepts.map(function (c, n) {
        var box = h("input", { type: "checkbox", id: "share-" + n, disabled: Boolean(c.no), on: { change: redraw } }); boxes.push({ box: box, c: c });
        return h("div", { cls: "choice" }, h("label", { "for": "share-" + n }, box, h("strong", {}, c.title), ", version " + c.version), c.no ? h("span", {}, h("strong", {}, "✕ Cannot go: " + c.no + "."), " Take that out in a new version first.") : [h("span", {}, "Named in it: " + (c.contributors.map(member).join(", ") || "nobody")), h("span", {}, c.byDeciders ? "Goes to the deciders: in force when " + d.quorum + " of " + d.deciders.length + " have agreed" : "Yours in the team: later versions need your signature"), h("details", {}, h("summary", {}, "Read " + c.title), c.parts.map(function (x) { return part(Object.assign({ of: c.name }, x), null, true); }), inOne(c))]);
      });
      function sent(r, some) {
        var away_ = r.arrived === false;
        place([header([home(), "Share"], away_ ? "Signed, and not with the team yet" : many(some.length, "concept") + " went to the team", inTeam() ? "This factory reads the team’s set." : "This factory still reads its own set."), away_ ? h("div", { cls: "notice notice--wait" }, h("p", {}, "The team space could not be reached. Open each proposal and send it again when it is back.")) : null, h("div", { cls: "wide" }, card("What happened", h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Concept"), h("th", { scope: "col" }, "In the team"))), h("tbody", {}, r.shared.map(function (x) { var c = some.find(function (y) { return y.name === x.name; }); return h("tr", {}, h("td", {}, linkTo("/proposal/" + x.proposal, c ? c.title : x.name)), h("td", {}, x.inForce ? [pill("ok", "✓", "Approved"), h("small", {}, "version 1 there" + (c && c.byDeciders ? "" : ", and yours"))] : [pill("wait", "◷", "Waiting"), h("small", {}, x.asked && x.asked.length ? "still asked: " + these(x.asked.map(member), c && c.byDeciders ? "or" : "and") : "not sent yet")])); })))),
          inTeam() ? null : card("Next", [h("p", {}, "To build on what the team agrees, let this factory read the team’s set. Its own set stays as it is."), button("Read the team’s set", "secondary", function (e) { readTheirs(e.currentTarget); })]))]);
      }
      place([header([home(), "Share"], "What should the team have?", "Choose the concepts. You see all that would go before anything is sent."), h("div", { cls: "wide" }, h("div", { cls: "stack" }, h("section", { cls: "card", "aria-label": "Concepts that the team does not have" }, h("fieldset", {}, h("legend", {}, "Concepts that the team does not have"), choices)), would),
        card("Your decision", [h("p", {}, "Every member of the team can read what you send, and ", h("strong", {}, "it cannot be taken back"), "."), h("p", {}, "Your conversations, drafts and second opinions stay with you."), h("div", { cls: "row row--gap" }, send, linkTo("/", "Cancel", { cls: "button button--quiet" })), hint]))]);
    });
  }
  function begin_(b, name, options) { return run(b, function () { return act("start", name, { options: options }); }, function (r) { say(r.done.resumed ? "Here is your draft again." : "A new draft. Only you can see it."); go("/c/" + name + "/work"); }); }
  function seeStart() {
    var name = h("input", { id: "name", autocomplete: "off", spellcheck: "false", required: true }), like = h("select", {}, h("option", { value: "" }, "with an empty page"), set.concepts.filter(function (c) { return c.version && c.view !== "as-is"; }).map(function (c) { return h("option", { value: c.name }, "from the text of " + c.title); }));
    var departs = h("select", {}, h("option", { value: "" }, "nothing: it is new"), set.concepts.filter(function (c) { return c.view === "as-is" && c.version; }).map(function (c) { return h("option", { value: c.name }, c.title); })), feel = h("input", { type: "checkbox" }), withBrief = h("input", { type: "checkbox" });
    var known = [["vision", "Vision", "Why it exists, for whom, and what it is not"], ["brief", "Product brief", "Problem, users, outcomes, limits"], ["prd", "PRD", "What the product has to do, one requirement at a time"], ["map", "Overview", "The building blocks and how they relate"], ["vocabulary", "Vocabulary", "The words of this product"], ["decisions", "Open decisions", "What is settled and what is not"]];
    place([header([home(), "Start"], "What do you want to work out?", "A draft is yours alone until you share or approve it."), h("div", { cls: "two" },
      card("A part every set has", h("ul", { cls: "links" }, known.map(function (k) { var c = pageOf(k[0]); return h("li", {}, h("button", { type: "button", cls: "linklike", on: { click: function (e) { begin_(e.currentTarget, k[0], k[0] === "vision" && withBrief.checked ? { "with-brief": true } : {}); } } }, h("strong", {}, k[1])), h("small", {}, k[2] + (c && c.yourDraft ? " · you have a draft" : c && c.version ? " · approved: this begins its next version" : ""))); }), h("li", {}, h("label", {}, withBrief, " The vision's page holds the brief too: for something small")))),
      card("A concept of its own", h("form", { on: { submit: function (e) { e.preventDefault(); var o = {}; if (like.value) o.concept = like.value; if (departs.value) o["departs-from"] = departs.value; if (feel.checked) o.experience = true; begin_(e.submitter, name.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""), o); } } },
        field("Its name", name, "For example: offline capture. Others link to it by this name."), field("Begin", like), field("It means to change how this is today", departs), h("p", {}, h("label", {}, feel, " It is about how the product feels to use")), h("button", { type: "submit", cls: "button button--primary" }, "Start"))))]);
  }
  function seeImport() {
    var file = h("input", { type: "file", accept: ".md,.markdown,.txt,text/markdown,text/plain", required: true }), as = h("input", { autocomplete: "off", spellcheck: "false", required: true, placeholder: "prd, vision, brief, or a name of your own" });
    place([header([home(), "Import"], "Bring in a document you already have", "A text or Markdown file, up to 500 kB. It becomes a draft, marked as brought in; nothing is approved."), card("The document", h("form", { on: { submit: function (e) { e.preventDefault(); var f = file.files[0], name = as.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); if (!f) return; if (f.size > 500000) { trouble(new Error("the file is larger than 500 kB")); return; }
      run(e.submitter, function () { return f.text().then(function (t) { return act("import", name, { options: { text: t, file: f.name } }); }); }, function (r) { var d = r.done || {}; say("A draft from " + f.name + "." + (d.renumbered && d.renumbered.length ? " " + many(d.renumbered.length, "requirement") + " got a new number, because the old one was used already." : "")); go("/c/" + name + "/work"); }); } } },
      field("File", file, "It is read on this machine and stays here."), field("What it is", as), h("button", { type: "submit", cls: "button button--primary" }, "Import")))]);
  }
  function seeAsIs() {
    var out = h("div", { role: "status" });
    var ask = function (b, options) { out.replaceChildren(h("p", {}, "KILN is reading the code. This page can be closed; the draft appears in the set.")); run(b, function () { return act("as-is", "", { options: options }); }, function (r) { if (r.done) out.replaceChildren(h("p", {}, "Done. The drafts are in the set."), linkTo("/", "See the set")); }, function (e) { out.replaceChildren(h("p", {}, "Not done: " + e.message)); return true; }); };
    place([header([home(), "How it is today"], "Read how the product is today", "Pages that say what the code does now, each sentence with the place it was read from. They become drafts for you to correct."), card("Read the code", [h("p", {}, "Measured: counted by KILN, without a model. It takes a moment."), h("p", {}, "With a model: it also says what parts are for. That can take many minutes, on the model chosen for the explorer."), h("div", { cls: "row" }, button("Measured only", "primary", function (e) { ask(e.currentTarget, { "measured-only": true, yes: true }); }), button("With a model", "secondary", function (e) { ask(e.currentTarget, { yes: true }); })), out])]);
  }

  // ── a page ──
  function seePage(name, version) {
    return Promise.all([get("/concepts/page", version ? { name: name, version: version } : { name: name }), get("/concepts/trace", { name: name })]).then(function (got) {
      var p = got[0], t = got[1], old = p.version !== p.inForce, trail = [h("li", { cls: "here" }, h("strong", {}, p.title), h("small", {}, "version " + p.version))];
      var built = function (f) { var files = t.files[f.feature] || []; return [h("li", {}, linkTo("/feature/" + encodeURIComponent(f.feature), "Feature " + f.feature.slice(0, 24) + ", " + f.status), h("small", {}, f.version === null ? "admitted without this page" : ["built from version " + f.version + ". ", f.version < p.inForce ? linkTo("/c/" + name + "/versions?from=" + f.version + "&to=" + p.inForce, "See what changed since") : null])), files.length ? h("li", {}, many(files.length, "file"), h("small", {}, files.slice(0, 4).join(", ") + (files.length > 4 ? " and " + (files.length - 4) + " more" : ""))) : null]; };
      t.requirements.forEach(function (r) { trail.push(h("li", {}, linkTo("/prd", [h("span", { cls: "id" }, r.id), " " + bare(r.text)]), h("small", {}, "requirement, " + r.priority + (r.state === "deferred" ? ", put off" : "")))); r.rows.forEach(function (x) { trail.push(h("li", {}, x.short, h("small", {}, "roadmap row" + (x.feature ? "" : ", waiting")))); if (x.feature) trail.push(built(x.feature)); }); });
      t.features.forEach(function (f) { trail.push(built(f)); });
      place([header([home(), p.title], p.title, [pill(old ? "neutral" : "ok", old ? "○" : "✓", old ? "An older version" : "Approved"), " version " + p.version + ", approved by " + person(p.approvedBy) + ", " + when(p.approvedAt)], [p.yourDraft ? linkTo("/c/" + name + "/work", "Go on with your draft", { cls: "button button--primary" }) : button("Revise", "primary", function (e) { begin_(e.currentTarget, name, {}); }), p.versions.length > 1 ? linkTo("/c/" + name + "/versions", "Compare versions", { cls: "button button--quiet" }) : null]),
        old ? h("div", { cls: "notice notice--wait" }, h("p", {}, "This is not the version in force. ", linkTo("/c/" + name, "Open version " + p.inForce))) : null, p.view === "as-is" ? h("div", { cls: "notice" }, h("p", {}, h("strong", {}, "How the product is today"), p.commit ? ", read from the code at commit " + p.commit.slice(0, 8) : ""), pageOf(name) && pageOf(name).changed ? h("p", {}, "Since it was read, " + pageOf(name).changed + ".") : null) : null,
        h("div", { cls: "wide" }, h("section", { cls: "card doc", "aria-label": "The page" }, p.parts.map(function (x) { return part(x, null, true); }), p.oneSentence && !p.parts.some(function (x) { return x.kind === "said" && /In one sentence/.test(x.text); }) ? h("p", {}, h("strong", {}, "In one sentence: "), inline(p.oneSentence)) : null),
          h("div", { cls: "stack" }, card("What came from this page", [h("ul", { cls: "trail" }, trail), trail.length === 1 ? note("No requirement leads to it yet.") : null]), card("Links", [note("To"), h("ul", { cls: "links" }, p.to.length ? p.to.map(function (l) { return h("li", {}, l.name ? linkTo("/c/" + l.name, l.title) : l.link); }) : h("li", {}, "Nothing yet.")), note("From"), h("ul", { cls: "links" }, p.from.length ? p.from.map(function (l) { return h("li", {}, l.name ? linkTo("/c/" + l.name, l.title) : l.link); }) : h("li", {}, "Nothing yet."))]),
            card("Versions", h("ul", { cls: "links" }, p.versions.map(function (v) { return h("li", {}, v.version === p.version ? [h("strong", {}, "Version " + v.version), ", this one"] : linkTo("/c/" + name + (v.version === p.inForce ? "" : "?version=" + v.version), "Version " + v.version), h("small", {}, person(v.by) + ", " + when(v.at))); }))), inTeam() ? (teamPage(name) && !teamPage(name).byDeciders ? card("Owner in the team", [h("p", {}, member(teamPage(name).owner) + (teamPage(name).ownerLeft ? ", who has left the team" : "")), member(teamPage(name).owner) === "you" || (teamPage(name).ownerLeft && set.team.deciders.indexOf(set.team.member) >= 0) ? handOver(name) : null]) : null) : person(p.owner) === "you" || set.decider ? card("Owner", [h("p", {}, person(p.owner)), handOver(name)]) : null))]);
    });
  }
  function seeShared(name) {
    return get("/concepts/page", { name: name, shared: "1" }).then(function (p) {
      place([header([home(), p.title, "Shared draft"], p.title, [pill("neutral", "○", "Draft"), " shared by " + person(p.shared.by) + ", " + when(p.shared.at) + ". It is not approved."], [p.yourDraft ? linkTo("/c/" + name + "/approve", "Check and approve your draft", { cls: "button button--primary" }) : null, p.inForce ? linkTo("/c/" + name, "See version " + p.inForce, { cls: "button button--quiet" }) : null]), h("section", { cls: "card doc", "aria-label": "The draft" }, p.parts.map(function (x) { return part(x, null, true); }))]);
    });
  }
  var bare = function (text) { return text.replace(/^\*\*[^*]+\*\*\s*(?:\([^)]*\))?\s*/, "").replace(/\s*→\s*\[\[.*$/, ""); };
  function handOver(name) { var to = h("input", { autocomplete: "off", required: true }); return h("details", { cls: "more", "data-key": "owner" }, h("summary", {}, "Hand it over"), h("form", { on: { submit: function (e) { e.preventDefault(); if (inTeam()) { run(e.submitter, function () { return teamAct(["owner", name], { to: to.value.trim() }); }, function (r) { say(r.done.inForce ? "It is " + to.value.trim() + "’s in the team now." : "Proposed to the team."); refresh(false, "/proposal/" + r.done.proposal); }); return; } run(e.submitter, function () { return act("owner", name, { options: { to: to.value.trim() } }); }, function (r) { say("It is " + person(r.done.to) + "'s now."); refresh(true); }); } } }, field("To whom", to, inTeam() ? "A member of the team, by the name they have there." : null), h("button", { type: "submit", cls: "button button--secondary" }, "Hand over"))); }

  // ── what changed ──
  function changeList(c) {
    if (c.changes.length === 0) return h("p", {}, "Nothing differs.");
    var out = [], section = null, WORD = { "new": "Added", gone: "Taken out", changed: "Changed" };
    c.changes.forEach(function (x) {
      if (x.section !== section) { section = x.section; out.push(h("h2", { cls: "doc-part" }, section || "The idea")); }
      var what = (x.picture ? (x.picture.illustrative ? "Mock-up " : "Picture ") + WORD[x.what].toLowerCase() : WORD[x.what]), lines = x.lines && x.lines.some(function (l) { return l.t !== "same"; });
      out.push(h("div", { cls: "idea" }, h("div", {}, h("p", {}, pieces(x.words)), lines ? [changedSource(x.lines), note("− was removed, + was added.")] : null, x.picture && x.what === "new" ? figure(x.picture) : null), h("div", { cls: "idea__origin" }, h("strong", {}, what), originOf(x) ? Array.from(originOf(x).childNodes) : null)));
    });
    return out;
  }
  function inShort(c) { var n = function (w) { return c.changes.filter(function (x) { return x.what === w; }).length; }; return [n("changed") ? many(n("changed"), "idea") + " changed" : "", n("new") ? n("new") + " added" : "", n("gone") ? n("gone") + " taken out" : "", c.same + " unchanged"].filter(Boolean).join(", ") + "."; }
  function seeVersions(name, q) {
    return get("/concepts/versions", Object.assign({ name: name }, q.get("from") ? { from: q.get("from") } : {}, q.get("to") ? { to: q.get("to") } : {})).then(function (v) {
      var choose = function (label, now, change) { return h("select", { "aria-label": label, on: { change: change } }, v.versions.map(function (n) { var o = h("option", { value: n }, "version " + n); o.selected = n === now; return o; })); };
      place([header([home(), linkTo("/c/" + name, v.title), "Versions"], v.from ? "What changed from version " + v.from + " to version " + v.to : "Version " + v.to + " was the first", inShort(v), v.versions.length > 1 ? h("div", { cls: "row" }, "Compare ", choose("Older version", v.from, function (e) { go("/c/" + name + "/versions?from=" + e.target.value + "&to=" + v.to); }), " with ", choose("Newer version", v.to, function (e) { go("/c/" + name + "/versions?from=" + v.from + "&to=" + e.target.value); })) : null), h("section", { cls: "card doc", "aria-label": "Changes" }, changeList(v))]);
    });
  }

  // ── a session beside its draft ──
  var unsaid = {}; // what was typed and not sent, while the person looks at something else
  function seeWork(name, side) {
    var op = null, opinionHost = h("div"), other = null, askAgain = false;
    var draft = null, session = null, editing = null, conflict = h("div"), talk = h("div", { cls: "talk" }), page = h("section", { cls: "card doc", "aria-label": "Draft" }), more = h("div"), said = h("textarea", { id: "say", placeholder: "Answer, argue, or ask for a picture" }), send = h("button", { type: "submit", cls: "button button--primary" }, "Send"), seen = {}, gone = false, timer = null;
    said.value = unsaid[name] || ""; said.addEventListener("input", function () { unsaid[name] = said.value; });
    leave = function () { gone = true; clearTimeout(timer); };
    /** A change that was made from this draft. When it has moved on, nothing was saved and both texts are shown. */
    function change(b, command, more_, done, mine) {
      return run(b, function () { return act(command, name, Object.assign({ read: draft.digest }, more_)); }, function (r) { conflict.replaceChildren(); return look().then(function () { if (done) done(r); }); }, function (e) {
        if (e.status !== 409) return false;
        var now = e.body.now, keep = h("textarea", { cls: "pre", readonly: true, "aria-label": "What you wrote here" }); keep.value = mine || ""; say("Your change was not saved: the draft was changed in another place.");
        var n = h("div", { cls: "notice notice--wait", role: "alert", tabindex: "-1" }, h("p", {}, h("strong", {}, "Your change was not saved: the draft was changed in another place")), h("div", { cls: "two" }, h("div", {}, h("p", { cls: "section-label" }, "In the draft now"), h("pre", { cls: "pre", tabindex: "0" }, now.text)), h("div", {}, h("p", { cls: "section-label" }, "What you wrote here"), mine ? h("pre", { cls: "pre", tabindex: "0" }, mine) : h("p", {}, "You wrote nothing: you chose something that was made for the text before."))),
          h("div", { cls: "row row--gap" }, mine ? button("Edit the text that is there now", "secondary", function () { editing = null; look().then(function () { editText(); }); }) : null, button(mine ? "Keep the draft as it is" : "Close", "quiet", function () { conflict.replaceChildren(); editing = null; look(); })), mine ? note("What you wrote stays here until you close this message.") : null);
        conflict.replaceChildren(n); n.focus(); editing = null; look(); return true;
      });
    }
    function editText() {
      var box = h("textarea", { cls: "whole", value: draft.text, spellcheck: "true" }); editing = "text";
      renew(page, [h("p", { cls: "section-label" }, "Draft · only you can see it"), h("form", { on: { submit: function (e) { e.preventDefault(); change(e.submitter, "text", { options: { text: box.value } }, function () { editing = null; seen.draft = null; look(); say("Saved in your draft."); }, box.value); editing = "saving"; } } }, field("The whole text, as Markdown", box, "The marks ^i1, ^i2 … at the end of a line keep an idea the same idea. Leave them where they are."), h("div", { cls: "row" }, h("button", { type: "submit", cls: "button button--primary" }, "Save to the draft"), button("Leave it as it was", "quiet", function () { editing = null; seen.draft = null; drawDraft(); })))]); box.focus();
    }
    function correct(p, host) { var box = h("textarea", { value: p.text }); editing = "idea"; host.replaceChildren(h("form", { on: { submit: function (e) { e.preventDefault(); var text = box.value; change(e.submitter, "correct", { words: [p.id], options: { "with": text } }, function () { editing = null; seen.draft = null; drawDraft(); say("Changed. It is marked as from you, or as reworded by you."); }, text); } } }, field("The idea in your words", box), h("div", { cls: "row" }, h("button", { type: "submit", cls: "button button--secondary" }, "Save"), button("Leave it", "quiet", function () { editing = null; seen.draft = null; drawDraft(); })))); box.focus(); }
    var OPS = { add: "Suggested", change: "Suggested change", remove: "Suggested to take out", compose: "Suggested text for this section" };
    function suggestion(s) {
      var pic = s.picture;
      return h("div", { cls: "idea idea--suggested", role: "group", "aria-label": "Suggestion " + s.n }, h("div", { cls: "idea__origin" }, h("strong", {}, "→ " + (s.opinion ? "From the second opinion: " : "") + (pic && s.op === "add" ? "Suggested picture" : OPS[s.op]) + (s.section ? ", under “" + s.section + "”" : "")), s.yours ? "you said this yourself: it will be marked as from you" : null, s.assumption ? "an assumption: it has no source" : null),
        s.op === "compose" ? [s.paragraphs.map(function (p) { return h("p", {}, inline(p.text)); }), s.replaces.length ? h("details", { "data-key": "replaces-" + s.n }, h("summary", {}, "In place of " + many(s.replaces.length, "idea")), h("ul", {}, s.replaces.map(function (r) { return h("li", {}, r.text); }))) : null] : s.op === "remove" ? h("p", {}, h("del", {}, s.was.picture ? s.was.picture.sentence : s.was.text)) : [s.words && (!pic || s.op === "change") ? h("p", {}, pieces(s.words)) : pic ? null : h("p", {}, inline(s.text)), s.lines ? changedSource(s.lines) : null, pic ? figure(pic) : null],
        s.citations.length ? note("Rests on: " + s.citations.join(", ")) : null, s.reason ? h("p", { cls: "idea__reason" }, s.reason) : null,
        h("div", { cls: "row" }, button("Accept", "secondary", function (e) { change(e.currentTarget, "accept", { words: [String(s.n)] }, function (r) { say(r.done.accepted.length ? "Accepted. It is in your draft." : "Not taken in: the words it was made for have changed."); }); }, { "data-key": "accept-" + s.n, "aria-label": "Accept suggestion " + s.n }), pic && s.op !== "remove" ? linkTo("/c/" + name + "/picture/s" + s.n, "Edit the source", { cls: "button button--quiet" }) : null, button("Drop", "quiet", function (e) { change(e.currentTarget, "drop", { words: [String(s.n)] }, function () { say("Dropped."); }); }, { "data-key": "drop-" + s.n, "aria-label": "Drop suggestion " + s.n })));
    }
    /** Beside an idea: the remarks that name it. */
    function remarksOn(id) { return side === "opinion" && op && op.last && !op.working ? op.last.remarks.filter(function (r) { return !r.outdated && r.ideas.some(function (i) { return i.id === id; }); }).map(function (r) { return h("button", { type: "button", cls: "linklike", "data-key": "remark-of-" + id + "-" + r.n, "aria-label": "Go to remark " + r.n, on: { click: function () { var e = document.getElementById("remark-" + r.n); if (e) { e.focus(); e.scrollIntoView({ block: "nearest" }); } } } }, "Remark " + r.n); }) : null; }
    function askOpinion(b, model) { return run(b, function () { return act("opinion", name, { options: { model: model } }); }, function () { askAgain = false; return look().then(function () { if (op.working || op.running) say(model + " is reading your draft. Its remarks will appear here."); }); }, function (e) { if (e.status !== 422) return false; look().then(function () { if (op.failed) { say("No opinion: " + op.failed.why); } else { say("Not done: " + e.message); trouble(e); } }); return true; }); }
    function planOf() {
      var p = op.plan, pick = h("select", { "data-key": "model", "aria-label": "Model", on: { change: function () { other = pick.value; look(); } } }, op.offered.map(function (m) { var x = h("option", { value: m.model }, m.model + ", " + m.where); x.selected = m.model === p.model; return x; }));
      var not = p.leftOut.map(function (n) { return titleOf(n) + ": linked, but too long for this model"; }).concat(p.notLinked.length ? [these(p.notLinked.map(titleOf)) + ": nothing links " + (p.notLinked.length === 1 ? "it" : "them") + " with the draft"] : [], ["your conversation"]);
      return [h("div", { cls: "plan" }, h("dl", {}, h("dt", {}, "Model"), h("dd", {}, pick), h("dt", {}, "Runs"), h("dd", {}, p.where), h("dt", {}, "It reads"), h("dd", {}, [p.inPart ? "part of your draft, which is too long for it" : "your draft"].concat(p.reads.map(function (r) { return r.title; })).join(", ")), h("dt", {}, "Not read"), h("dd", {}, not.map(function (x) { return h("div", {}, x); })), h("dt", {}, "Looks for"), h("dd", {}, "contradictions, weak premises, missing parts")),
        h("p", {}, op.tookPart.length ? "It took no part in this draft: " + these(op.tookPart) + " did." : "No model took part in this draft."), op.runs ? null : note("The factory does not run, so nobody answers."), op.empty ? note("There is nothing in the draft to have an opinion on yet.") : null, h("div", { cls: "row" }, button("Ask " + p.model, "primary", function (e) { askOpinion(e.currentTarget, p.model); }, { "data-key": "ask", disabled: !op.runs || op.empty }), askAgain && op.last ? button("Back to the remarks", "quiet", function () { askAgain = false; drawOpinion(); }, { "data-key": "back" }) : null)), whyNot()];
    }
    function whyNot() { return op.notOffered.length ? h("details", { cls: "more", "data-key": "why-not" }, h("summary", {}, "Why other models are not offered"), h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Model"), h("th", { scope: "col" }, "Why not"))), h("tbody", {}, op.notOffered.map(function (m) { return h("tr", {}, h("td", {}, m.id), h("td", {}, m.why)); })))) : null; }
    function remark(r) {
      var where_ = r.ideas.map(function (i) { return h("div", { cls: "said" }, h("small", {}, "In your draft"), h("div", {}, inline(i.text || "It is not there any more."))); }).concat(r.pages.map(function (p) { return h("div", { cls: "said" }, h("small", {}, linkTo("/c/" + p.page, p.title), ", approved"), h("div", {}, inline(p.text))); }));
      var END = { open: "✓ A suggestion beside your draft now.", accepted: "✓ Taken in.", dropped: "You dropped it." };
      return h("div", { cls: "turn remark", id: "remark-" + r.n, tabindex: "-1", role: "group", "aria-label": "Remark " + r.n }, h("p", { cls: "turn__who" }, r.n + " · " + r.what.charAt(0).toUpperCase() + r.what.slice(1) + (r.section && !r.ideas.length ? ", in “" + r.section + "”" : "")), where_, h("p", {}, inline(r.why)), r.instead ? h("p", { cls: "turn__why" }, "It could read: ", inline(r.instead)) : null,
        r.taken ? note(END[r.taken] || r.taken) : r.outdated ? note("You have changed these words since.") : button("Make it a suggestion", "secondary", function (e) { change(e.currentTarget, "opinion-take", { words: [String(r.n)] }, function () { say("It is a suggestion beside your draft now."); }); }, { "data-key": "take-" + r.n, "aria-label": "Make remark " + r.n + " a suggestion" }));
    }
    function drawOpinion() {
      var w = op.working, l = op.last, bad = w || op.running ? null : op.failed || (op.trouble ? { why: op.trouble.error } : null);
      renew(opinionHost, [
        w || op.running ? h("div", { cls: "turn", role: "status" }, h("p", { cls: "turn__who" }, w ? w.model : "The other model"), h("p", {}, h("strong", {}, "Reading your draft"), w ? h("span", { id: "since-opinion", "aria-hidden": "true" }) : null), h("p", { cls: "turn__why" }, (w && w.waitingFor ? "It waits: " + w.waitingFor + ". " : "") + "You can edit the draft meanwhile, or close this page: the remarks will be here."), button("Stop", "quiet", function (e) { run(e.currentTarget, function () { return act("stop", name, { options: { opinion: true } }); }, function () { say("Stopped."); return look(); }); }, { "data-key": "stop-opinion" }))
        : !op.plan && !l ? h("div", { cls: "empty" }, h("h2", {}, "There is no other model to ask"), h("p", {}, "A second opinion comes from a model that took no part in the draft, and that your drafts may go to."), h("p", {}, h("a", { cls: "button button--secondary", href: "s9-models-and-policy.html" }, "Models and policy")), note("You can approve without an opinion."), whyNot())
        : [bad ? notice(bad.stopped ? "wait" : "danger", bad.stopped ? "You stopped it" : "No opinion: " + bad.why, h("p", {}, (bad.detail ? bad.detail + " " : "") + "Your draft is unchanged, and you can approve it without an opinion.")) : null,
          l && !l.usable && !bad ? notice("danger", "No opinion: its answer had no form that KILN can read", h("p", {}, l.model + " was asked twice. Your draft is unchanged, and you can approve it without an opinion.")) : null,
          l && l.usable && !askAgain ? h("div", { cls: "talk" }, h("div", {}, h("p", {}, h("strong", {}, l.model), " · " + when(l.at)), note("A model’s opinion, which nobody checked. KILN only looked that the ideas it names exist.")), l.remarks.length ? l.remarks.map(remark) : h("p", {}, "It has nothing to remark. That does not mean that there is nothing."), l.dropped ? note(many(l.dropped, "remark") + " left out: named what does not exist, or came after the tenth.") : null, l.notRead.length ? note("It did not read: " + l.notRead.map(titleOf).join(", ")) : null, op.plan ? h("div", { cls: "row" }, button("Ask again, or another model", "quiet", function () { askAgain = true; drawOpinion(); }, { "data-key": "again-opinion" })) : null) : op.plan ? planOf() : whyNot()]]);
    }
    function drawDraft() {
      var left = draft.suggestions.slice(), under = function (section) { var out = left.filter(function (s) { return (s.section || "").toLowerCase() === section.toLowerCase(); }); left = left.filter(function (s) { return out.indexOf(s) < 0; }); return out.map(suggestion); }, body = [], section = "";
      draft.parts.forEach(function (p) { if (p.kind === "heading") { body.push(under(section)); section = p.text; } body.push(part(p, function (q) { return [remarksOn(q.id), q.picture ? linkTo("/c/" + name + "/picture/" + q.id, "Edit the source", { "data-key": "edit-" + q.id }) : h("button", { type: "button", cls: "linklike", "data-key": "edit-" + q.id, "aria-label": "Change the idea: " + q.text.slice(0, 60), on: { click: function (e) { correct(q, e.currentTarget.closest(".idea")); } } }, "Change")]; })); });
      body.push(under(section)); var rest = left.map(suggestion); // for a heading that is not there yet
      renew(page, [h("div", { cls: "row row--between" }, h("p", { cls: "section-label" }, "Draft · only you can see it"), button("Edit the text", "quiet", editText, { "data-key": "edit-text" })), h("h2", { cls: "doc-title" }, draft.title || name), draft.movedOn ? h("div", { cls: "notice notice--wait" }, h("p", {}, "Version " + draft.inForce + " was approved after you began. ", h("button", { type: "button", cls: "linklike", on: { click: function (e) { change(e.currentTarget, "diff", { options: { confirm: true } }, function () { say("Your draft goes on from version " + draft.inForce + "."); }); } } }, "Go on from that version"), ". See what differs before you approve: what your draft leaves out will be gone.")) : null, draft.parts.length === 0 && draft.suggestions.length === 0 ? note("Nothing here yet. Write to the concept-maker, or edit the text yourself.") : null, body, rest]);
    }
    function turn(m) {
      var d = m.detail || {};
      return h("div", { cls: "turn" + (m.from === "person" ? " turn--you" : "") }, h("p", { cls: "turn__who" }, (m.from === "person" ? "You" : "Concept-maker") + " · " + when(m.at)), m.text.split(/\n{2,}/).map(function (t) { return h("p", {}, inline(t)); }), d.open && d.open.length ? [h("p", { cls: "turn__why" }, "Still open:"), h("ul", {}, d.open.map(function (o) { return h("li", {}, o); }))] : null, d.tooDeep ? h("p", { cls: "turn__why" }, "For later, not for a concept: " + d.tooDeep) : null, (d.notes || []).map(function (n) { return h("p", { cls: "turn__why" }, "KILN: " + n); }), d.question ? [h("p", { cls: "turn__question" }, d.question.text), d.question.why ? h("p", { cls: "turn__why" }, d.question.why) : null] : null);
    }
    function drawTalk() {
      var s = session, w = s.working, model = s.model.model ? s.model.model + ", " + s.model.where : s.model.where, bad = s.trouble ? { why: s.trouble.error, detail: null, said: null } : !w && !s.running && s.failed ? s.failed : null;
      renew(talk, [s.messages.length === 0 ? note("Say what you have in mind, in your own words. The concept-maker (" + model + ") answers, asks one question at a time, and suggests wording.") : null, s.messages.map(turn),
        w || s.running ? h("div", { cls: "turn", role: "status" }, h("p", { cls: "turn__who" }, "Concept-maker · now"), h("p", {}, h("strong", {}, w && w.section !== null && w.task !== "talk" ? "Writing up " + (w.section ? "“" + w.section + "”" : "the opening") : "Working on an answer"), w ? h("span", { id: "since", "aria-hidden": "true" }) : null), h("p", { cls: "turn__why" }, (w && w.waitingFor ? "It waits: " + w.waitingFor + ". " : "") + model + ". You can edit the draft meanwhile, or close this page: the answer will be here."), button("Stop", "quiet", function (e) { run(e.currentTarget, function () { return act("stop", name); }, function () { say("Stopped. What you wrote is kept."); return look(); }); }, { "data-key": "stop" })) : null,
        bad ? h("div", { cls: "turn" }, h("p", { cls: "turn__who" }, "Concept-maker"), notice(bad.stopped ? "wait" : "danger", bad.stopped ? "You stopped the answer" : "No answer: " + bad.why, [bad.detail ? h("p", {}, bad.detail) : null, h("p", {}, model + ". Your message and the draft are kept."), bad.said ? h("div", { cls: "row" }, button("Ask again", "secondary", function (e) { tell(e.currentTarget, bad.said); }, { "data-key": "again" })) : null])) : null]);
    }
    function tell(b, text) { return run(b, function () { return act("say", name, { words: [text] }); }, function () { if (said.value.trim() === text) { said.value = ""; delete unsaid[name]; } return look().then(function () { if (session.working || session.running) say("Sent. The answer will appear here."); }); }, quietly); }
    /** A model that gave no answer is told in the conversation, with a way to ask again: not a second time above it. */
    function quietly(e) { if (e.status !== 422) return false; look().then(function () { if (session.failed) say("No answer: " + session.failed.why + ". What you wrote is kept."); else { say("Not done: " + e.message); trouble(e); } }); return true; }
    function drawMore() {
      var section = h("select", {}, h("option", { value: "" }, "the whole draft"), draft.sections.map(function (s) { return h("option", { value: s }, s); })), q = h("input", { required: true, autocomplete: "off" }), web = h("textarea"), plan = h("div", { role: "status" });
      var found = session.research.filter(function (r) { return r.state !== "planned"; });
      renew(more, [h("details", { cls: "more", "data-key": "more" }, h("summary", {}, "More you can do with this draft"), h("div", {},
        h("section", { "aria-label": "Write up" }, h("p", { cls: "section-label" }, "Have it written up"), h("p", {}, "Your ideas as finished text, for you to accept or not. Pictures stay as they are."), field("Which part", section), button("Write it up", "secondary", function (e) { run(e.currentTarget, function () { return act("write-up", name, { options: section.value ? { section: section.value } : {} }); }, function () { return look().then(function () { if (session.working || session.running) say("It is being written."); }); }, quietly); })),
        h("section", { "aria-label": "Research" }, h("p", { cls: "section-label" }, "Research a question"), session.searchMissing ? note(session.searchMissing) : null, h("form", { on: { submit: function (e) { e.preventDefault(); run(e.submitter, function () { return act("research", name, { words: [q.value], options: web.value.trim() ? { web: web.value } : {} }); }, function (r) { drawPlan(plan, r.done); }); } } }, field("Your question", q), field("Pages to read, one address on each line (may stay empty)", web), h("button", { type: "submit", cls: "button button--secondary" }, "Show the plan")), plan, found.length ? [h("p", { cls: "section-label" }, "Asked before"), h("ul", { cls: "links" }, found.map(function (r) { var out = h("div"); return h("li", {}, r.question, h("small", {}, r.state + ", " + when(r.at)), r.state === "complete" ? h("button", { type: "button", cls: "linklike", "aria-label": "See what was found: " + r.question, on: { click: function (e) { findings(e.currentTarget, r.id, out); } } }, "See what was found") : null, out); }))] : null),
        inTeam() ? null : h("section", { "aria-label": "Share" }, h("p", { cls: "section-label" }, "Share as a draft"), h("p", {}, "Everybody who works on this product then sees the text, marked as a draft. The conversation stays yours." + (draft.shared ? " Last shared: " + when(draft.shared.at) + "." : "")), button("Share it", "secondary", function (e) { change(e.currentTarget, "share", {}, function () { say("Shared, marked as a draft."); }); })),
        h("section", { "aria-label": "Your file" }, h("p", { cls: "section-label" }, "Your own editor"), h("p", {}, "The draft is a file that only you can read. Open it in any editor; this page notices what you change."), h("p", { cls: "id pre" }, draft.path)),
        h("section", { "aria-label": "Give up" }, h("p", { cls: "section-label" }, "Give up or delete"), sure("Give the draft up", "It is not worked on any more. Its file stays where it is.", "Give it up", function (b) { change(b, "drop", { options: { draft: true } }, null); setTimeout(function () { refresh(false, "/"); }, 600); }), sure("Delete the conversation", "Every message and open suggestion about this concept is deleted for good. The draft stays.", "Delete for good", function (b) { run(b, function () { return act("forget", name, { options: { yes: true } }); }, function () { say("The conversation is deleted."); return look(); }); }))))]);
    }
    function sure(title, why, yes, then) { var box = h("div"); return h("div", {}, button(title, "quiet", function () { box.replaceChildren(h("div", { cls: "notice notice--wait" }, h("p", {}, why), h("div", { cls: "row" }, button(yes, "danger", function (e) { then(e.currentTarget); }), button("No", "quiet", function () { box.replaceChildren(); })))); box.querySelector("button").focus(); }), box); }
    function drawPlan(host, p) {
      var x = p.plan;
      host.replaceChildren(h("div", { cls: "plan" }, h("p", {}, h("strong", {}, "Nothing has started. This is the plan:")), h("dl", {}, h("dt", {}, "Reads"), h("dd", {}, many(p.files === undefined ? 0 : typeof p.files === "number" ? p.files : p.files.length, "file") + (x.web.addresses.length ? ", " + many(x.web.addresses.length, "page") + " you named" : "") + (x.web.searchHost ? ", public search with " + x.web.searchHost : "")), h("dt", {}, "Model"), h("dd", {}, x.model + (x.locality === "local" ? ", on this machine" : ", not on this machine")), h("dt", {}, "Leaves this machine"), h("dd", {}, x.leaves.length ? h("ul", {}, x.leaves.map(function (l) { return h("li", {}, l); })) : "nothing"), p.web ? [h("dt", {}, "Web"), h("dd", {}, p.web)] : null),
        h("div", { cls: "row" }, button("Start it", "primary", function (e) { run(e.currentTarget, function () { return act("research-start", p.id, { options: { digest: p.digest } }); }, function () { host.replaceChildren(h("p", {}, "It runs when no feature work is waiting. What it finds appears below.")); seen.more = null; return look(); }); }), button("Do not start it", "quiet", function () { host.replaceChildren(); }))));
    }
    function findings(b, id, host) {
      change(b, "take", { words: [id] }, function (r) {
        var boxes = r.done.map(function (f) { return h("input", { type: "checkbox", value: f.n, disabled: f.citations.length === 0 }); });
        editing = "findings"; host.replaceChildren(h("form", { on: { submit: function (e) { e.preventDefault(); var ns = boxes.filter(function (x) { return x.checked; }).map(function (x) { return x.value; }); if (!ns.length) return; change(e.submitter, "take", { words: [id].concat(ns) }, function () { editing = null; host.replaceChildren(); seen.draft = null; drawDraft(); say(many(ns.length, "finding") + " in your draft, marked as from research."); }); } } }, r.done.map(function (f, n) { return h("p", {}, h("label", {}, boxes[n], " " + f.text), h("small", {}, f.citations.length ? " — " + f.citations.map(function (c) { return c.ref; }).join(", ") : " — no source: it cannot be taken in")); }), h("div", { cls: "row" }, h("button", { type: "submit", cls: "button button--secondary" }, "Take in what is ticked"), button("Close", "quiet", function () { editing = null; host.replaceChildren(); }))));
      });
    }
    function look() {
      return Promise.all([get("/concepts/draft", { name: name }), get("/concepts/session", { name: name }), side === "opinion" ? get("/concepts/opinion", Object.assign({ name: name }, other ? { model: other } : {})) : null]).then(function (got) {
        if (gone) return;
        var had = session ? session.messages.length : null; draft = got[0]; session = got[1];
        var before = op && op.last ? op.last.id : null, first = !op; op = got[2];
        var a = JSON.stringify([draft.digest, draft.suggestions, draft.movedOn, op && op.last && op.last.remarks, op && Boolean(op.working)]), b = JSON.stringify([session.messages.length, session.failed, session.trouble, session.running, session.working && [session.working.id, session.working.waitingFor]]), c = JSON.stringify([draft.sections, draft.shared, session.research, session.searchMissing]);
        if (a !== seen.draft && !editing) { seen.draft = a; drawDraft(); }
        if (b !== seen.talk) { seen.talk = b; drawTalk(); if (had !== null && session.messages.length > had && session.messages.at(-1).from !== "person") say("The concept-maker has answered." + (draft.suggestions.length ? " " + many(draft.suggestions.length, "suggestion") + " beside the draft." : "")); }
        if (c !== seen.more && editing !== "findings") { seen.more = c; drawMore(); }
        if (op) {
          var d = JSON.stringify([op.last, op.plan, op.failed, op.trouble, op.running, op.runs, op.empty, op.working && [op.working.since, op.working.waitingFor]]);
          if (op.last && !first && op.last.id !== before) { askAgain = false; say(op.last.usable ? op.last.model + " has answered: " + many(op.last.remarks.length, "remark") + "." : "Its answer could not be read."); }
          if (d !== seen.opinion) { seen.opinion = d; drawOpinion(); }
          var sinceO = document.getElementById("since-opinion"); if (sinceO && op.working) sinceO.textContent = ", for " + Math.max(0, Math.round((op.working.now - op.working.since) / 1000)) + " seconds";
        }
        send.disabled = Boolean(session.working || session.running || session.notChosen);
        var since = document.getElementById("since"); if (since && session.working) since.textContent = ", for " + Math.max(0, Math.round((session.working.now - session.working.since) / 1000)) + " seconds";
      });
    }
    /** An open page looks for changes every two seconds: from the terminal, an editor, or the model. */
    function again() { timer = setTimeout(function () { look().then(function () { lost.hidden = true; }, function (e) { if (!gone) { if (e.status === 404) { say("This draft is no longer open."); go("/c/" + name); return; } lost.hidden = false; } }).finally(function () { if (!gone) again(); }); }, 2000); }
    var lost = h("div", { cls: "notice notice--danger", role: "alert", hidden: true }, h("p", {}, h("strong", {}, "KILN cannot be reached at the moment")), h("p", {}, "What is shown may be out of date. This page goes on trying."));
    var form = h("form", { cls: "composer", on: { submit: function (e) { e.preventDefault(); var t = said.value.trim(); if (t) tell(send, t); } } }, h("label", { "for": "say" }, "Your message"), said, h("div", { cls: "row row--between row--gap" }, h("span", { cls: "side-note" }, "Not shared with anyone. You can delete it. Ctrl or ⌘ with Enter sends."), send));
    said.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!send.disabled) form.requestSubmit(send); } });
    return look().then(function () {
      if (gone) return;
      var here = side === "opinion", tab = function (to, text, on) { return h("li", {}, linkTo(to, text, on ? { "aria-current": "page" } : {})); }, beside = h("nav", { "aria-label": "Beside the draft" }, h("ul", { cls: "tabs" }, tab("/c/" + name + "/work", "Conversation", !here), tab("/c/" + name + "/opinion", "Second opinion", here)));
      place([header([home(), draft.title || name].concat(here ? ["Second opinion"] : []), here ? "What does another model make of it?" : "Work out the idea together", here ? "Advice for you alone. Approving does not need it and never mentions it." : "The concept-maker asks and suggests. Only you change the draft.", [linkTo("/c/" + name + "/approve", "Check and approve", { cls: "button button--primary" }), draft.inForce ? linkTo("/c/" + name, "See version " + draft.inForce, { cls: "button button--quiet" }) : null]), lost, conflict,
        session.notChosen ? h("div", { cls: "notice notice--wait" }, h("p", {}, h("strong", {}, "Before a model is asked, choose what may leave this machine")), h("p", {}, "That is chosen in a terminal, once for this factory. You can write the draft yourself without it."), h("p", { cls: "pre id" }, session.setup)) : null, !session.runs ? h("div", { cls: "notice notice--wait" }, h("p", {}, "The factory does not run, so nobody answers. The draft can be edited.")) : null,
        h("div", { cls: "session" }, h("section", { cls: "card", "aria-label": here ? "Second opinion, private to you" : "Conversation, private to you" }, beside, here ? opinionHost : [note("Private to you."), talk, form]), h("div", {}, page, more))]);
      again();
    });
  }

  // ── a picture as text ──
  function seePicture(name, which) {
    return get("/concepts/draft", { name: name }).then(function (d) {
      var s = which[0] === "s" ? d.suggestions.find(function (x) { return "s" + x.n === which; }) : null, p = s ? s.picture : (d.parts.find(function (x) { return x.id === which; }) || {}).picture;
      if (!p) { place([header([home(), linkTo("/c/" + name + "/work", d.title || name), "Picture"], "This picture is not there any more", "It was taken out, or the suggestion was answered.")]); return; }
      var source = h("textarea", { cls: "code", value: p.source, spellcheck: "false", id: "source" }), sentence = h("textarea", { value: p.sentence }), out = h("div"), fault = h("div", { role: "alert" }), label = h("p", { cls: "section-label" }, "Picture"), h1, sub, timer = null, asked_ = 0, last = p.scene ? p : null, dirty = false;
      var stop = function (e) { if (dirty) e.preventDefault(); }; window.addEventListener("beforeunload", stop); leave = function () { clearTimeout(timer); window.removeEventListener("beforeunload", stop); };
      var back = "/c/" + name + "/work", save = function (e) { run(e.currentTarget, function () { return act("picture", name, { read: d.digest, options: Object.assign({ source: source.value, sentence: sentence.value }, s ? { suggestion: String(s.n) } : { idea: which }) }); }, function () { dirty = false; say("Saved in your draft."); go(back); }, function (x) { if (x.status !== 409) return false; fault.replaceChildren(notice("wait", "Not saved: the draft was changed in another place", [h("p", {}, "What you wrote is still here. Go on from the draft as it is now, and save again."), button("Go on", "secondary", function () { d.digest = x.body.now.digest; fault.replaceChildren(); say("Save again to put it in the draft as it is now."); })])); return true; }); };
      function show_(x) {
        if (x.scene) last = x;
        label.textContent = x.scene ? "Picture" : "The last picture that could be drawn"; h1.textContent = x.scene ? "Edit the picture as text" : "This source cannot be drawn"; sub.textContent = x.scene ? "A picture has a source and a sentence that says the same thing." : "You can save it and go on later. The page cannot be approved until it is mended or removed.";
        fault.replaceChildren.apply(fault, x.fault ? [h("p", {}, h("strong", {}, "Line " + x.fault.line + ": " + x.fault.text)), plainSource({ source: source.value, fault: x.fault })] : []);
        out.replaceChildren(last ? h("figure", { cls: "figure" }, p.illustrative ? h("span", { cls: "figure__tag" }, MOCK) : null, frame(draw(last.scene, sentence.value)), h("figcaption", {}, "Drawn on this machine. The source is only read, never run.")) : note("There is no picture yet."));
      }
      function redraw() { var n = ++asked_; post("/concepts/picture", { kind: p.kind, source: source.value, sentence: sentence.value }).then(function (x) { if (n === asked_) show_(x); }, function (e) { if (n === asked_) say(e.message); }); }
      source.addEventListener("input", function () { dirty = true; clearTimeout(timer); timer = setTimeout(redraw, 350); }); sentence.addEventListener("input", function () { dirty = true; });
      var HELP = { system: 'Shapes: ["box"] ("round") {"decision"} [("store")]. Arrows: --> -.-> ==>. Words on an arrow: -->|words|', flow: "participant P as Phone. P->>O: Send. O-->>P: Received. Note over P: No signal", mockup: "screen, and in it heading, text, field, choice, button, picture, list with item, row. Two spaces for each step inwards.", infographic: "title, point with text, steps with step. Two spaces for each step inwards." };
      var top = header([home(), linkTo(back, d.title || name), "Picture"], "Edit the picture as text", "A picture has a source and a sentence that says the same thing.", [button(s ? "Take it into the draft" : "Save to the draft", "primary", save), linkTo(back, "Leave it as it was", { cls: "button button--quiet" })]); h1 = top.querySelector("h1"); sub = top.querySelector(".page-header__subtext");
      place([top, h("div", { cls: "two" }, h("section", { cls: "card", "aria-label": "Source" }, field("Source", source), fault, note(HELP[p.kind]), h("div", { cls: "row--gap" }, field("The same in a sentence", sentence)), note("Or ask in the session: “make the choice clearer”.")), h("section", { cls: "card", "aria-label": "Picture" }, label, out))]); show_(p);
    });
  }

  // ── an approval ──
  function seeApprove(name, was, choice) {
    var interface_ = choice, wait = [header([home(), linkTo("/c/" + name + "/work", titleOf(name)), "Approve"], "Approve this concept?", "You read the text; KILN checks what can be checked."), h("div", { role: "status" }, card("Checks", [h("p", {}, h("strong", {}, "Checking the draft")), note("This takes a few seconds. Nothing can be approved until it is done.")]))];
    if (!was) place(wait);
    return get("/concepts/check", Object.assign({ name: name }, interface_ === undefined ? {} : { "interface": interface_ })).then(function (c) {
      var stops = c.findings.filter(function (f) { return f.stops; }), shown = c.findings.filter(function (f) { return !f.stops; }), can = stops.length === 0 && c.movedTo === undefined, t = c.touches, names = function (ids) { return ids.map(function (id) { return t.names[id] || id; }); };
      var pic = c.parts.find(function (p) { return p.picture && (p.picture.fault || !p.picture.sentence); }), mend = function (f) { return /^picture/.test(f.code) && pic && pic.id ? [" ", linkTo("/c/" + name + "/picture/" + pic.id, "Mend it")] : null; };
      var team = c.inTeam, needs = team && !team.enough ? these(team.asked.map(member), team.byDeciders ? "or" : "and") : null;
      var go_ = button(needs ? "Sign and send to " + (team.byDeciders ? "the deciders" : needs) : "Approve version " + c.version, "primary", function (e) {
        run(e.currentTarget, function () { return act("approve", name, { read: c.read, options: Object.assign({ digest: c.digest }, interface_ === undefined ? {} : { "interface": interface_ }) }); }, function (r) {
          if (r.done && r.done.approved === false) return seeApprove(name, c, interface_);
          if (r.done && r.done.proposal && !r.done.inForce) { say(r.done.arrived ? "Signed and sent to the team." : "Signed, and not with the team yet."); refresh(false, "/proposal/" + r.done.proposal); return null; }
          say("Approved: " + c.title + ", version " + r.done.version + "."); refresh(false, "/c/" + name);
        }, function (x) { if (x.status !== 409) return false; seeApprove(name, c, interface_); return true; });
      }, can ? {} : { disabled: true });
      var title = was ? "The draft changed after you opened this page" : stops.length ? many(stops.length, "thing stops", "things stop") + " this approval" : c.movedTo !== undefined ? "Somebody approved another version meanwhile" : needs ? "Send version " + c.version + " of this concept to " + (team.byDeciders ? "the deciders" : needs) + "?" : "Approve version " + c.version + (team ? " for the team?" : " of this concept?");
      var radio = function (v, text) { var i = h("input", { type: "radio", name: "interface", value: v, on: { change: function () { seeApprove(name, null, v); } } }); i.checked = interface_ === v; return h("p", {}, h("label", {}, i, " " + text)); };
      place([header([home(), linkTo("/c/" + name + "/work", c.title || name), "Approve"], title, was ? "Nothing was approved. The checks ran again on the text as it is now." : stops.length ? "Mend it in the draft, then come back." : "You read the text; KILN checked what can be checked."),
        c.movedTo !== undefined ? h("div", { cls: "notice notice--wait", role: "alert" }, h("p", {}, "It is at version " + c.movedTo + " now, and your draft was made from version " + c.from + ". ", linkTo("/c/" + name + "/work", "Go on from that version in the draft"), ".")) : null,
        h("div", { cls: "wide" }, h("div", { cls: "stack" }, stops.length ? card("Stops the approval", h("ul", { cls: "checks" }, stops.map(function (f) { return h("li", {}, h("span", { cls: "stop", "aria-hidden": "true" }, "✕"), h("span", {}, f.text, mend(f))); }))) : card("Checks", h("ul", { cls: "checks" }, ["Every idea has an origin", "Every link leads somewhere"].concat(c.inTeam ? ["Nothing that looks like a secret was found"] : []).concat(c.parts.some(function (p) { return p.picture; }) ? ["Every picture can be drawn and has a sentence"] : []).map(function (x) { return h("li", {}, h("span", { cls: "ok", "aria-hidden": "true" }, "✓"), h("span", {}, x)); }))),
          shown.length || c.waiting || (team && team.revising.length) ? card("For you to judge", h("ul", { cls: "checks" }, (team ? team.revising : []).map(function (v) { return { text: v.member + " is revising this concept too, since " + day(v.since) + ". Whoever is second has to take in the other’s change first." }; }).concat(shown).map(function (f) { return h("li", {}, h("span", { cls: "shown", "aria-hidden": "true" }, "→"), h("span", {}, f.text)); }), c.waiting && !shown.some(function (f) { return /suggestion/.test(f.text); }) ? h("li", {}, h("span", { cls: "shown", "aria-hidden": "true" }, "→"), h("span", {}, many(c.waiting, "suggestion") + " not answered. They are not part of what you approve.")) : null)) : null,
          c.from ? h("section", { cls: "card doc", "aria-label": "What changes from version " + c.from }, h("p", { cls: "section-label" }, "What changes from version " + c.from), h("p", {}, inShort(c)), changeList(c)) : null,
          h("section", { cls: "card doc", "aria-label": "The text you approve" }, h("p", { cls: "section-label" }, "The text you approve"), h("h2", { cls: "doc-title" }, c.title), c.parts.map(function (p) { return part(p); }))),
          h("div", { cls: "stack" }, card("Your decision", [c.needsInterface ? h("fieldset", {}, h("legend", {}, "Has the product an interface that people see?"), radio("true", "Yes"), radio("false", "No")) : null, team ? h("p", {}, "The text goes to every member of the team in your name, and ", h("strong", {}, "it cannot be taken back"), ". " + (needs ? "The version in force stays until " + needs + " has signed too." : (c.title || name) + " becomes version " + c.version + " for the whole team.")) : h("p", {}, (c.title || name) + " becomes version " + c.version + ", in your name. Everybody who works on this product sees it from then on."), team ? note("Your conversation and your second opinions stay with you.") : null, t.inProgress.length ? h("p", {}, many(t.inProgress.length, "feature") + " in progress " + (t.inProgress.length === 1 ? "keeps" : "keep") + " the version " + (t.inProgress.length === 1 ? "it has" : "they have") + " until somebody adopts the new one.") : null, note("KILN checks for what is missing, not whether it is right or well written: that is yours to judge."), h("div", { cls: "row row--gap" }, go_, linkTo("/c/" + name + "/work", "Back to the draft", { cls: "button button--quiet" })), can ? null : note("Not possible until that is mended.")]),
            card("What it touches", [h("ul", { cls: "links" }, t.requirements.map(function (r) { return h("li", {}, linkTo("/prd", h("span", { cls: "id" }, r)), h("small", {}, "requirement")); }), names(t.waiting).map(function (r) { return h("li", {}, r, h("small", {}, "roadmap row, waiting: it will be marked at the next Roadmap gate")); }), t.inProgress.map(function (f, n) { return h("li", {}, linkTo("/feature/" + encodeURIComponent(f), names(t.inProgress)[n]), h("small", {}, "in progress")); }), t.merged.map(function (f, n) { return h("li", {}, linkTo("/feature/" + encodeURIComponent(f), names(t.merged)[n]), h("small", {}, "merged")); }), c.linkedFrom.map(function (l) { return h("li", {}, pageOf(l) ? linkTo("/c/" + pageOf(l).name, titleOf(l)) : l, h("small", {}, "a page that links to it")); })), t.requirements.length + t.waiting.length + t.inProgress.length + t.merged.length + c.linkedFrom.length === 0 ? note("Nothing yet.") : null, c.differences.length ? h("p", {}, linkTo("/differences", many(c.differences.length, "difference") + " from the code"), " not decided yet.") : null])))]);
      if (was) say(title);
    });
  }

  // ── the PRD ──
  function seePrd() {
    return get("/concepts/prd").then(function (p) {
      var on = p.yourDraft ? linkTo("/c/prd/work", "Go on with the PRD", { cls: "button button--primary" }) : button(p.version ? "Revise the PRD" : "Start the PRD", "primary", function (e) { begin_(e.currentTarget, "prd", {}); });
      if (!p.version) { place([header([home(), "PRD"], "There is no approved PRD yet", "It says what the product has to do, one requirement at a time, each from an approved concept.", on), tabs("/prd")]); return; }
      var state = function (r) { if (r.state === "deferred") return ["neutral", "–", "Put off"]; var f = r.rows.map(function (x) { return x.feature; }).filter(Boolean); return f.some(function (x) { return x.status === "merged"; }) ? ["ok", "✓", "Merged"] : f.some(function (x) { return x.status === "in progress"; }) ? ["info", "→", "In progress"] : r.rows.length ? ["neutral", "○", "Planned"] : ["wait", "!", "Not covered"]; };
      var active = p.requirements.filter(function (r) { return r.state !== "deferred"; }), bareOnes = active.filter(function (r) { return r.rows.length === 0; }), must = bareOnes.filter(function (r) { return r.priority === "Must"; }).length;
      var later = function (r) { var host = h("div"); return r.state === "deferred" ? h("div", {}, h("small", {}, r.reason), h("button", { type: "button", cls: "linklike", "aria-label": "Take " + r.id + " back", on: { click: function (e) { run(e.currentTarget, function () { return act("defer", "", { words: [r.id], options: { undo: true } }); }, function () { say(r.id + " is no longer put off."); return seePrd(); }); } } }, "Take it back")) : h("div", {}, "no row yet ", h("button", { type: "button", cls: "linklike", "aria-label": "Put " + r.id + " off", on: { click: function () { var why = h("input", { required: true, autocomplete: "off" }); host.replaceChildren(h("form", { on: { submit: function (e) { e.preventDefault(); run(e.submitter, function () { return act("defer", "", { words: [r.id], options: { reason: why.value } }); }, function () { say(r.id + " is put off."); return seePrd(); }); } } }, field("Why", why), h("button", { type: "submit", cls: "button button--secondary" }, "Put it off"))); why.focus(); } } }, "Put it off"), host); };
      place([header([home(), "PRD"], (active.length - bareOnes.length) + " of " + active.length + " requirements are covered", bareOnes.length ? (must ? many(must, "Must has", "Musts have") + " no roadmap row yet." : "No Must is missing.") : "A roadmap row names every one.", [on, linkTo("/c/prd", "Read the page", { cls: "button button--quiet" }), bareOnes.length ? h("a", { cls: "button button--quiet", href: "/#roadmap-shape-form" }, "Ask the planner for the missing rows") : null]), tabs("/prd"), card("Requirements", [h("div", { cls: "scroll", tabindex: "0", role: "group", "aria-label": "Requirements, can be scrolled" }, h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, ["Requirement", "Priority", "From", "Coverage", "Where"].map(function (x) { return h("th", { scope: "col" }, x); }))), h("tbody", {}, p.requirements.map(function (r) { var s = state(r); return h("tr", {}, h("td", {}, h("span", { cls: "id" }, r.id), " ", inline(bare(r.text))), h("td", {}, r.priority), h("td", {}, r.conceptId ? linkTo("/c/" + r.conceptId, r.title) : "—"), h("td", {}, pill(s[0], s[1], s[2])), h("td", {}, r.rows.map(function (x) { return h("div", {}, x.feature ? linkTo("/feature/" + encodeURIComponent(x.feature.feature), x.short) : "row: " + x.short); }), r.rows.length === 0 || r.state === "deferred" ? later(r) : null)); })))), note("Covered means: a roadmap row names it. Whether the row is right is for a person at the Roadmap gate."), p.servingNone.length ? note("Rows that name no requirement: " + p.servingNone.join(", ")) : null])], true);
      view.querySelector("h1").focus({ preventScroll: true });
    });
  }

  // ── where the code and the concept disagree ──
  function seeDifferences(all) {
    return get("/concepts/differences", all ? { all: "1" } : {}).then(function (d) {
      var open = d.differences.filter(function (x) { return x.state === "open"; }), decided = d.differences.filter(function (x) { return x.state !== "open"; });
      var decide = function (x, how, options, b) { return run(b, function () { return act("resolve", "", { words: [x.id, how], options: options }); }, function (r) { if (how === "revise") { say("A draft was begun, and the conversation opens with this difference."); refresh(false, "/c/" + r.done.ref + "/work"); } else { say(how === "propose" ? "Proposed for the roadmap. Nothing is admitted." : "Both stay as they are."); refresh(true); } }); };
      var one = function (x) {
        var ask = h("div"), form = function (label, needed, yes, then) { var why = h("input", { required: needed, autocomplete: "off" }); ask.replaceChildren(h("form", { on: { submit: function (e) { e.preventDefault(); then(why.value.trim(), e.submitter); } } }, field(label, why), h("button", { type: "submit", cls: "button button--secondary" }, yes))); why.focus(); };
        return card(x.concepts.map(function (c) { return titleOf(c.id); }).join(", ") + " · after " + x.feature.slice(0, 24), [x.mayBeOutOfDate ? note("It may be out of date: " + x.mayBeOutOfDate + ".") : null, h("div", { cls: "two" }, h("div", {}, note("The concept says"), h("p", { cls: "said" }, inline(x.sentence)), x.concepts.map(function (c) { return h("p", { cls: "side-note" }, linkTo("/c/" + c.id + "?version=" + c.version, titleOf(c.id) + ", version " + c.version)); })), h("div", {}, note("The code does, as KILN reads it"), h("p", { cls: "said" }, x.why || "The model gave no reason.", x.places.map(function (p) { return h("span", { cls: "id" }, h("br"), p.file + ":" + p.from + (p.to === p.from ? "" : "-" + p.to)); })), note("At commit " + x.commit.slice(0, 8)))), note("Inferred by a model, and not checked by a person. It can be wrong: open the place in the code."),
          x.state === "open" ? [h("div", { cls: "row row--gap" }, x.concepts.map(function (c) { return button("Revise " + (x.concepts.length > 1 ? titleOf(c.id) : "the concept"), "secondary", function (e) { decide(x, "revise", x.concepts.length > 1 ? { concept: c.id } : {}, e.currentTarget); }); }), button("Propose a row that changes the code", "secondary", function () { form("Why (may stay empty)", false, "Propose it", function (why, b) { decide(x, "propose", why ? { reason: why } : {}, b); }); }), button("Accept it as it is, with a reason", "quiet", function () { form("Why it may stay", true, "Accept it", function (why, b) { decide(x, "accept", { reason: why }, b); }); })), ask] : note(({ revise: "The concept is revised", propose: "A row was proposed", accept: "Accepted as it is" })[x.resolution.how] + ", by " + person(x.resolution.by) + ".")]);
      };
      var missing = d.notCompared.length ? card("Merged, and not compared", h("ul", { cls: "links" }, d.notCompared.map(function (m) { return h("li", {}, linkTo("/feature/" + encodeURIComponent(m.feature), m.feature.slice(0, 40)), h("small", {}, m.why), m.waiting ? null : h("button", { type: "button", cls: "linklike", "aria-label": "Compare " + m.feature + " now", on: { click: function (e) { run(e.currentTarget, function () { return act("compare", "", { words: [m.feature] }); }, function () { say("The explorer compares it. Open this page again in a few minutes."); }); } } }, "Compare it now")); }))) : null;
      place([header([home(), "Differences"], open.length ? many(open.length, "place") + " where the product and the concept disagree" : "Nothing disagrees at the moment", open.length ? "Found by comparing merged features with the pages they were built from." : "KILN compares each feature with its concepts after the merge."), tabs("/differences"), h("div", { cls: "stack" }, open.map(one), open.length === 0 ? h("section", { cls: "card", "aria-label": "No differences" }, h("div", { cls: "empty" }, h("h2", {}, "No open differences"), all && decided.length === 0 ? h("p", {}, "None was found so far.") : null)) : null, missing, all ? decided.map(one) : h("p", {}, linkTo("/differences?all=1", "Show the ones that were decided")))]);
    });
  }

  // ── from a feature back ──
  function seeFeature(feature) {
    return get("/concepts/trace", { feature: feature }).then(function (t) {
      var newer = t.versions.filter(function (v) { return v.now > v.version; }), why = h("input", { required: true, autocomplete: "off" });
      place([header([home(), "Feature"], t.short, "Feature " + feature + ", " + t.feature.status), h("div", { cls: "two" }, card("Where it comes from", h("ul", { cls: "trail" }, h("li", { cls: "here" }, h("strong", {}, t.short), h("small", {}, "feature, " + t.feature.status)), t.requirements.map(function (r) { return [h("li", {}, linkTo("/prd", h("span", { cls: "id" }, r.id)), h("small", {}, "requirement" + (r.priority ? ", " + r.priority : ", retired since"))), r.conceptId ? h("li", {}, linkTo("/c/" + r.conceptId, titleOf(r.conceptId)), h("small", {}, "concept")) : null]; }))),
        h("div", { cls: "stack" }, card("Built from", [h("ul", { cls: "links" }, t.versions.map(function (v) { return h("li", {}, linkTo("/c/" + v.id + "?version=" + v.version, titleOf(v.id) + ", version " + v.version), v.now > v.version ? h("small", {}, linkTo("/c/" + v.id + "/versions?from=" + v.version + "&to=" + v.now, "version " + v.now + " is in force: see what changed")) : null); })), newer.length && t.feature.status === "in progress" ? h("form", { on: { submit: function (e) { e.preventDefault(); run(e.submitter, function () { return act("adopt", "", { words: [feature], options: { reason: why.value } }); }, function () { say("Steps that begin from now on get the newer versions."); return seeFeature(feature); }); } } }, field("Take the newer versions for this feature. Why?", why, "Steps that begin from now on get them. No settled gate opens again."), h("button", { type: "submit", cls: "button button--secondary" }, "Take them")) : null]), card("The code", t.files.length ? h("ul", { cls: "links" }, t.files.map(function (f) { return h("li", { cls: "id" }, f); })) : note(t.feature.status === "merged" ? "Which files it changed was not recorded." : "Nothing is merged yet."))))]);
    });
  }

  // ── which of them ──
  function show() {
    if (leave) { leave(); leave = null; }
    if (Date.now() - saidAt > 3000) status.textContent = ""; // what was said about the place before
    var mine = ++visit, raw = location.hash.slice(1) || "/", cut = raw.indexOf("?"), q = new URLSearchParams(cut < 0 ? "" : raw.slice(cut + 1)), at = (cut < 0 ? raw : raw.slice(0, cut)).split("/").filter(Boolean).map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } });
    Promise.resolve(refreshed()).then(function () {
      if (mine !== visit) return null;
      if (at.length === 0) return seeSet();
      if (at[0] === "start") return seeStart();
      if (at[0] === "import") return seeImport();
      if (at[0] === "as-is") return seeAsIs();
      if (at[0] === "share") return seeShare();
      if (at[0] === "proposal" && at[1]) return seeProposal(at[1]);
      if (at[0] === "prd") return seePrd();
      if (at[0] === "differences") return seeDifferences(q.has("all"));
      if (at[0] === "feature" && at[1]) return seeFeature(at[1]);
      if (at[0] === "c" && at[1]) { if (at[2] === "work") return seeWork(at[1]); if (at[2] === "opinion") return seeWork(at[1], "opinion"); if (at[2] === "shared") return seeShared(at[1]); if (at[2] === "approve") return seeApprove(at[1]); if (at[2] === "versions") return seeVersions(at[1], q); if (at[2] === "picture" && at[3]) return seePicture(at[1], at[3]); if (!at[2]) return seePage(at[1], q.get("version")); }
      return place([header([home()], "There is no such page", null), h("p", {}, linkTo("/", "See the set"))]);
    }).catch(function (e) {
      if (mine !== visit) return;
      if (e.status === 404) { place([header([home()], "It is not there", e.message), h("p", {}, linkTo("/", "See the set"))]); return; }
      place([header(["Concepts"], "The concepts could not be read", "Nothing was changed."), notice("danger", e.message.charAt(0).toUpperCase() + e.message.slice(1), [h("p", {}, "Your drafts are kept elsewhere and are not affected."), h("div", { cls: "row" }, button("Try again", "secondary", show))])]);
    });
  }
  function refreshed() { return get("/concepts").then(function (s) { set = s; }); }
  function refresh(here, to) { if (here) show(); else go(to); }
  function needs() { get("/needs").then(function (items) { var n = items.filter(function (i) { return i.section === "waiting-on-you"; }).length, b = document.getElementById("frame-needs-badge"); b.hidden = n === 0; b.textContent = String(n); b.setAttribute("aria-label", n + " waiting"); }, function () { /* the badge stays away */ }); }
  window.addEventListener("hashchange", show);
  show(); needs();
  if (!secret) say("You can read here. To change something, open KILN from the address that `kiln owner` printed.");
})();
