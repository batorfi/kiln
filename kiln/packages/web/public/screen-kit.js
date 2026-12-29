// What the screens share that are built from the front door's own answers (r60 S21, r56 S8). They build elements and set text: what a person or a model wrote is never inserted as markup (r60 research.md R16).
"use strict";
/** `own.link(name, label)`: what a link to another page becomes: an element, or the text alone where there is no such page. */
window.kilnScreen = function (own) {
  var view = document.getElementById("view"), status = document.getElementById("status"), saidAt = 0, spots = null;
  var secret = window.kiln.secret, get = window.kiln.get, post = window.kiln.post;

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
  var when = function (at) { if (!at) return ""; var d = new Date(at), today = new Date().toDateString() === d.toDateString(); return today ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "long" }); };
  var many = function (n, one, more) { return n + " " + (n === 1 ? one : more || one + "s"); };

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
  function sourceLines(rows, label) { return h("pre", { cls: "source", tabindex: "0", "aria-label": label || "Line by line" }, rows.map(function (r, n) { return h("span", { "data-n": r.cls === "gone" || r.cls === "new" ? "" : String(n + 1), cls: r.cls }, r.text); })); }
  var plainSource = function (p) { return sourceLines(p.source.split("\n").map(function (text, n) { return { text: text, cls: p.fault && p.fault.line === n + 1 ? "bad" : null }; }), "Source of the picture"); };
  var MOCK = "Illustrative mock-up · not an approved design";
  function figure(p) {
    return h("figure", { cls: "figure" }, p.illustrative ? h("span", { cls: "figure__tag" }, MOCK) : null,
      p.scene ? frame(draw(p.scene, (p.illustrative ? "Illustrative mock-up. " : "") + p.sentence)) : h("p", {}, h("strong", {}, "It cannot be drawn. Line " + p.fault.line + ": " + p.fault.text)),
      h("figcaption", {}, p.sentence ? inline(p.sentence) : h("em", {}, "It has no sentence yet that says the same.")),
      h("details", {}, h("summary", {}, "Read the picture as text, or see its source"), p.words.length > 0 ? h("ul", { cls: "links" }, p.words.map(function (w) { return h("li", {}, w.trim()); })) : null, plainSource(p)));
  }

  // ── a page of the screen ──
  function say(text) { status.textContent = ""; saidAt = Date.now(); if (text) setTimeout(function () { status.textContent = text; }, 30); }
  function place(children, keep) { view.replaceChildren.apply(view, children.flat(Infinity).filter(Boolean)); var h1 = view.querySelector("h1"); if (h1) { document.title = "KILN — " + h1.textContent; if (!keep) { h1.focus({ preventScroll: true }); window.scrollTo(0, 0); } } }
  /** What is under a hand stays there when a part is built again. */
  /** Something is being asked or done here at this moment. A page that renews itself now would take the question away under the hand. */
  var held = function (host) { return !!host.querySelector('.standing[role="group"], [aria-busy="true"]'); }, missed = false, /* a page is renewing itself, and nobody asked for it */ itself = false;
  /** The hand is in a field or a list of this part. */
  var writesIn = function (host) { var a = document.activeElement; return !!a && host.contains(a) && /^(TEXTAREA|SELECT|INPUT)$/.test(a.tagName); };
  // the hand may have come while the answer was on its way, so it is looked at once more here
  function refresh(host, children) { if (held(host) || (itself && writesIn(host))) missed = true; else renew(host, children); }
  function renew(host, children) {
    var chosen = Array.from(host.querySelectorAll("select[data-key], input[type=checkbox][data-key]"), function (e) { return [e.getAttribute("data-key"), e.type === "checkbox" ? e.checked : e.value]; });
    var had = document.activeElement, key = had && host.contains(had) ? had.getAttribute("data-key") : null, inside = had && host.contains(had), open = Array.from(host.querySelectorAll("details[open]"), function (d) { return d.getAttribute("data-key"); });
    host.replaceChildren.apply(host, children.flat(Infinity).filter(Boolean));
    open.forEach(function (k) { if (k) host.querySelectorAll("details").forEach(function (d) { if (d.getAttribute("data-key") === k) d.open = true; }); });
    chosen.forEach(function (c) { host.querySelectorAll("select[data-key], input[type=checkbox][data-key]").forEach(function (e) { if (e.getAttribute("data-key") !== c[0]) return; if (e.type === "checkbox") e.checked = c[1]; else if (Array.from(e.options).some(function (o) { return o.value === c[1]; })) e.value = c[1]; }); });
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
  /** The few marks a page uses inside a line: bold, code, and a link to another page. Everything else stays the text it is. */
  function inline(text) {
    var out = [], re = /\[\[([^\]|#\n]+)(?:#[^\]|\n]+)?(?:\\?\|([^\]\n]*))?\]\]|\*\*([^*\n]+)\*\*|`([^`\n]+)`|([^\s|`]+:\d+(?:-\d+)?)(?=, at [0-9a-f]{7,64}\b)/g, at = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > at) out.push(text.slice(at, m.index));
      if (m[1]) out.push(own.link(m[1].trim(), m[2]));
      else if (m[3]) out.push(h("strong", {}, m[3]));
      else { var w = m[4] || m[5], p = spots && Object.prototype.hasOwnProperty.call(spots, w) ? spots[w] : null; out.push(p ? spotOf(p) : m[4] ? h("code", {}, w) : w); }
      at = re.lastIndex;
    }
    if (at < text.length) out.push(text.slice(at));
    return out;
  }
  /** r44: a place in the code, as place.js shows it. */
  var placed = null, spotOf = function (p) { return (placed = placed || window.kilnPlace(kit))(p); };
  /** A text in its parts, as KILN read them: headings, lists, tables, pictures. `title`: it stands above it already. `places`: those that it names, by how they are written. `read`: how a line becomes elements, where a page has marks of its own. */
  function text(parts, title, places, read) { spots = places || null; try { return written(parts, title, read || inline); } finally { spots = null; } }
  function written(parts, title, read) {
    var out = [], stack = [], level = 1, first = true;
    parts.forEach(function (p) {
      if (p.kind !== "item") stack = [];
      if (p.kind === "heading") { if (first && title && p.level === 1) { first = false; return; } level = Math.min(Math.max(2, p.level), level + 1, 4); out.push(h("h" + level, {}, read(p.text))); }
      else if (p.kind === "item") {
        while (stack.length && stack.at(-1).depth > p.depth) stack.pop();
        var top = stack.at(-1);
        if (!top || top.depth < p.depth || top.ordered !== p.ordered) {
          if (top && top.depth === p.depth) { stack.pop(); top = stack.at(-1); }
          var n = parseInt(p.mark, 10), list = h(p.ordered ? "ol" : "ul", p.ordered && n > 1 ? { start: n } : {});
          if (top && top.list.lastElementChild) top.list.lastElementChild.append(list); else out.push(list);
          stack.push({ depth: p.depth, ordered: p.ordered, list: list });
        }
        stack.at(-1).list.append(h("li", {}, read(p.text)));
      }
      else if (p.kind === "table") out.push(h("div", { cls: "scroll", tabindex: "0", role: "group", "aria-label": "Table, can be scrolled" }, h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, (p.rows[0] || []).map(function (c) { return h("th", { scope: "col" }, read(c)); }))), h("tbody", {}, p.rows.slice(1).map(function (r) { return h("tr", {}, r.map(function (c) { return h("td", {}, read(c)); })); })))));
      else if (p.kind === "code") out.push(h("pre", { cls: "pre", tabindex: "0" }, p.text));
      else if (p.kind === "picture") out.push(figure(p.picture));
      else if (p.kind === "rule") out.push(h("hr"));
      else out.push(h(p.kind === "quote" ? "blockquote" : "p", {}, read(p.text)));
      first = false;
    });
    return h("div", { cls: "prose" }, out);
  }
  var standing = function (look, title, more) { return h("div", { cls: "standing" + (look ? " standing--" + look : "") }, h("p", {}, h("strong", {}, title), more ? [" ", more] : null)); };
  function header(crumbs, title, sub, actions) { return h("div", { cls: "page-header" }, h("div", {}, h("p", { cls: "breadcrumb" }, crumbs.flatMap(function (c, n) { return n ? [" › ", c] : [c]; })), h("h1", { tabindex: "-1" }, title), sub ? h("p", { cls: "page-header__subtext" }, sub) : null), actions ? h("div", { cls: "row" }, actions) : null); }
  /** A second press is needed for what cannot be had back. */
  function sure(text, ask, run_, look) { var armed = false, b = button(text, look || "quiet", function () { if (!armed) { armed = true; b.textContent = ask; b.className = "button button--danger"; setTimeout(function () { if (b.isConnected && !b.disabled) { armed = false; b.textContent = text; b.className = "button button--" + (look || "quiet"); } }, 6000); return; } run_(b); }); return b; }
  /** What was typed and not saved stays in this tab, and nowhere else. */
  var kept = { read: function (k) { try { return JSON.parse(sessionStorage.getItem("kiln_text:" + k)); } catch (e) { return null; } }, write: function (k, v) { try { if (v) sessionStorage.setItem("kiln_text:" + k, JSON.stringify(v)); else sessionStorage.removeItem("kiln_text:" + k); } catch (e) { /* no room, or no storage: it is on the screen */ } } };
  // ── what the pages of r61 part 2 share ──
  var facts = function (rows) { return h("dl", { cls: "facts" }, rows.filter(function (r) { return r && r[1] !== null && r[1] !== undefined && r[1] !== ""; }).map(function (r) { return [h("dt", {}, r[0]), h("dd", {}, r[1])]; })); };
  var table = function (label, heads, rows) { return h("div", { cls: "scroll", tabindex: "0", role: "group", "aria-label": label }, h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, heads.map(function (x) { return h("th", { scope: "col" }, x); }))), h("tbody", {}, rows.map(function (r) { return h("tr", {}, r.map(function (c) { return h("td", {}, c); })); })))); };
  var long = function (ms) { var m = Math.round(ms / 60000); return m < 1 ? "less than a minute" : m < 60 ? many(m, "minute") : m < 1440 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "") : many(Math.floor(m / 1440), "day"); };
  var usd = function (n) { return "$" + (n > 0 && n < 0.01 ? n.toFixed(4) : n.toFixed(2)); };
  /** Shorter and finer than `long`, for numbers that stand below each other and add up. */
  var lasting = function (ms) { var m = Math.round(ms / 60000), two = function (n) { return (n < 10 ? "0" : "") + n; }; return ms <= 0 ? "–" : m < 1 ? "under 1 min" : m < 60 ? m + " min" : m < 1440 ? Math.floor(m / 60) + " h " + two(m % 60) : Math.floor(m / 1440) + " d " + Math.floor((m % 1440) / 60) + " h"; };
  var clock = function (at) { return at ? new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""; };
  /** One key for one intention: pressing again after a lost answer is not a second decision. */
  var newKey = function () { return window.crypto.randomUUID(); };
  /** What would leave, word for word, and the lines that would be others. */
  function leaves(s) {
    return [(s.files || []).map(function (f, n, all) { return h("details", { open: all.length === 1 }, h("summary", {}, f.what.charAt(0).toUpperCase() + f.what.slice(1)), h("p", { cls: "meta" }, h("code", {}, f.file)), h("pre", { cls: "pre", tabindex: "0", "aria-label": f.what }, f.text), f.cut ? note("It is longer. The rest stands in the file.") : null); }),
      s.lines && s.lines.length ? h("details", {}, h("summary", {}, "The whole change, line by line"), sourceLines(s.lines)) : null];
  }
  /** An act that KILN first shows and does only when the person says yes to exactly that. An act that needs no second word is done at once. `out`: where the question stands. */
  function twice(b, out, words, send, done, failed) {
    function draw(x, again) {
      var s = x.seen, m = s.model, yes = button(words, "primary", function (e) { run(e.currentTarget, function () { return send({ confirmed: x.digest }); }, function (r) { out.replaceChildren(); return done(r); }, refused); });
      out.replaceChildren(h("div", { cls: "standing", role: "group", "aria-label": s.title, tabindex: "-1" }, h("p", {}, h("strong", {}, s.title)), again ? h("p", {}, "It has changed since you looked. Nothing was done.") : null, (s.changes || []).map(function (c) { return h("p", { cls: "as-written" }, c.what + ": " + c.before + " → ", h("strong", {}, c.after)); }), s.commands ? h("pre", { cls: "command", tabindex: "0", "aria-label": "Commands" }, s.commands.join("\n")) : null, s.example ? h("pre", { cls: "command command--as-is", tabindex: "0", "aria-label": "What would be sent, as an example" }, s.example.join("\n")) : null, s.says.map(function (t) { return h("p", { cls: "as-written" }, t); }), s.held ? facts([["Held back", s.held.join("; ")], ["Recorded", s.recorded]]) : null, leaves(s),
        m ? h("p", {}, m.model + " runs " + m.place + ". It costs: " + m.price + "." + (m.left ? " What it reads leaves this machine." : " Nothing leaves this machine.")) : null, h("div", { cls: "row row--gap" }, yes, button(s.no || "Not now", "quiet", function () { out.replaceChildren(); if (b.isConnected) b.focus(); }))));
      say(""); out.firstChild.focus(); out.firstChild.scrollIntoView({ block: "nearest" });
    }
    function refused(e) { if (e.status === 409 && e.body && e.body.seen) { draw(e.body, true); return true; } return failed ? failed(e) : false; }
    return run(b, function () { return send({}); }, function (r) { if (r && r.seen && r.digest) { draw(r); return; } return done(r); }, refused);
  }
  /** Reads again a moment after something happened, and not while somebody writes on the page. */
  function live(read) {
    var due = null, wanted = false, busy = false, writes = function () { return writesIn(view); };
    function go() { due = null; if (busy || writes()) { wanted = true; return; } if (held(view)) { soon(); return; } wanted = missed = false; busy = itself = true; Promise.resolve(read()).catch(function () { /* the frame says when KILN is away */ }).then(function () { busy = itself = false; if (wanted || missed) soon(); }); }
    function soon() { if (!due) due = setTimeout(go, 400); }
    view.addEventListener("focusout", function () { setTimeout(function () { if (wanted && !writes()) soon(); }, 0); });
    return soon;
  }
  /** The blocks of a brief, as `gate-words.ts` made them. Text is set as text. */
  var GLYPH = { ok: "✓", wait: "●", danger: "!", info: "ⓘ", neutral: "–" }, RAIL = { done: "✓", now: "●", next: "○", out: "–", back: "↻" };
  var rail = function (gates) { return h("ol", { cls: "rail" }, gates.map(function (g) { return h("li", { cls: "rail__" + g.state, "aria-current": g.state === "now" ? "step" : null }, h("span", { "aria-hidden": "true" }, RAIL[g.state] + " "), g.name, h("small", {}, g.say)); })); };
  function blocks(list, to) {
    return list.map(function (b) {
      switch (b.kind) {
        case "say": return h("p", { cls: "as-written" }, b.strong ? h("strong", {}, b.text) : b.text);
        case "note": return note(b.text);
        case "title": return h("h2", { cls: "part-title" }, b.text);
        case "missing": return h("p", { cls: "missing" }, h("span", { "aria-hidden": "true" }, "– "), b.text);
        case "facts": return facts(b.rows);
        case "table": return table("Table, can be scrolled", b.head, b.rows);
        case "rail": return kit.track ? kit.track.gate(b.gates, b.held) : rail(b.gates);
        case "quote": return h("details", { "data-key": "q:" + b.title }, h("summary", {}, b.title), h("div", { cls: "pre" }, b.text));
        default: return h("ul", { cls: "plain-list" }, b.items.map(function (i) { return h("li", {}, h("div", { cls: "row row--between" }, i.to ? h("a", { href: to(i.to) }, i.text) : h("span", { cls: "as-written" }, i.text), i.pill ? pill(i.pill.kind, GLYPH[i.pill.kind], i.pill.word) : null), i.meta ? h("p", { cls: "meta" }, i.meta) : null, (i.places || []).map(function (p) { return h("div", {}, p.seal ? spotOf(p) : h("p", { cls: "meta" }, p.missing)); }), (i.more || []).map(function (m) { return h("p", { cls: "as-written" }, m); })); }));
      }
    });
  }
  function quiet() { if (Date.now() - saidAt > 3000) status.textContent = ""; }
  /** The name of a role in a sentence, as `roleSaid` in `contracts/src/flow/work.ts` writes it. */
  function role(r) { return r.replace(/-/g, " ").replace(/^ui\b/, "UI"); }
  var kit = { role: role, view: view, spot: spotOf, secret: secret, quiet: quiet, get: get, post: post, h: h, add: add, card: card, button: button, linkTo: linkTo, note: note, pill: pill, field: field, notice: notice, when: when, many: many, el: el, draw: draw, frame: frame, sourceLines: sourceLines, plainSource: plainSource, figure: figure, inline: inline, say: say, place: place, renew: renew, refresh: refresh, run: run, trouble: trouble, MOCK: MOCK, facts: facts, table: table, long: long, lasting: lasting, usd: usd, clock: clock, newKey: newKey, twice: twice, live: live, rail: rail, blocks: blocks, text: text, standing: standing, header: header, sure: sure, kept: kept }; return kit;
};

/** r44 T030: a question that begins with a place in a file, opened from an editor. It is only written down: the person says the rest and asks. */
window.kilnAbout = function (place) { var t = String(place).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, "").slice(0, 400); return t ? "About " + t + ": " : ""; };
/** Puts the cursor behind it. */
window.kilnTypeOn = function () { var q = document.querySelector('main [data-key="question"]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } };
