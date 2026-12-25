// What the screens share that are built from the front door's own answers (r60 S21, r56 S8). They build elements and set text: what a person or a model wrote is never inserted as markup (r60 research.md R16).
"use strict";
/** `own.link(name, label)`: what a link to another page becomes: an element, or the text alone where there is no such page. */
window.kilnScreen = function (own) {
  var view = document.getElementById("view"), status = document.getElementById("status"), saidAt = 0;
  // ── the front door ──
  var KEY = "kiln_secret", asked = new URLSearchParams(location.search).get("secret");
  var secret = asked || "";
  try { if (asked) sessionStorage.setItem(KEY, asked); else secret = sessionStorage.getItem(KEY) || ""; } catch (e) { /* no storage: it is known until the page is left */ }
  if (asked) history.replaceState(null, "", location.pathname + location.hash); // it does not stay in the address
  function told(r) { return r.json().catch(function () { return { error: r.status === 403 ? "KILN refused this. Open KILN again from the address that `kiln owner` printed." : "KILN gave no answer that can be read (" + r.status + ")." }; }).then(function (body) { if (r.ok) return body; var e = new Error(body.error || "it was refused"); e.status = r.status; e.body = body; throw e; }); }
  function away() { var e = new Error("KILN cannot be reached. Is `kiln owner` still running?"); e.status = 0; throw e; }
  function get(path, q) { var u = new URLSearchParams(q || {}).toString(); return fetch(path + (u ? "?" + u : ""), { headers: secret ? { "X-Kiln-Secret": secret } : {}, cache: "no-store" }).then(told, away); }
  function post(path, body) { return fetch(path, { method: "POST", headers: { "content-type": "application/json", "X-Kiln-Secret": secret }, body: JSON.stringify(body) }).then(told, away); }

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
  function sourceLines(rows) { return h("pre", { cls: "source", tabindex: "0", "aria-label": "Source of the picture" }, rows.map(function (r, n) { return h("span", { "data-n": r.cls === "gone" || r.cls === "new" ? "" : String(n + 1), cls: r.cls }, r.text); })); }
  var plainSource = function (p) { return sourceLines(p.source.split("\n").map(function (text, n) { return { text: text, cls: p.fault && p.fault.line === n + 1 ? "bad" : null }; })); };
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
  function needs() { get("/needs").then(function (items) { var n = items.filter(function (i) { return i.section === "waiting-on-you" && !i.held; }).length, b = document.getElementById("frame-needs-badge"); b.hidden = n === 0; b.textContent = String(n); b.setAttribute("aria-label", n + " waiting"); }, function () { /* the badge stays away */ });
    get("/feed", { only: "count" }).then(function (r) { var b = document.getElementById("frame-feed-badge"); b.hidden = r.waiting === 0; b.textContent = String(r.waiting); b.setAttribute("aria-label", r.waiting + " waiting"); }, function () { /* the badge stays away */ }); }
  /** The few marks a page uses inside a line: bold, code, and a link to another page. Everything else stays the text it is. */
  function inline(text) {
    var out = [], re = /\[\[([^\]|#\n]+)(?:#[^\]|\n]+)?(?:\\?\|([^\]\n]*))?\]\]|\*\*([^*\n]+)\*\*|`([^`\n]+)`/g, at = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > at) out.push(text.slice(at, m.index));
      if (m[1]) out.push(own.link(m[1].trim(), m[2]));
      else out.push(m[3] ? h("strong", {}, m[3]) : h("code", {}, m[4]));
      at = re.lastIndex;
    }
    if (at < text.length) out.push(text.slice(at));
    return out;
  }
  /** A text in its parts, as KILN read them: headings, lists, tables, pictures. `title`: it stands above it already. */
  function text(parts, title) {
    var out = [], stack = [], level = 1, first = true;
    parts.forEach(function (p) {
      if (p.kind !== "item") stack = [];
      if (p.kind === "heading") { if (first && title && p.level === 1) { first = false; return; } level = Math.min(Math.max(2, p.level), level + 1, 4); out.push(h("h" + level, {}, inline(p.text))); }
      else if (p.kind === "item") {
        while (stack.length && stack.at(-1).depth > p.depth) stack.pop();
        var top = stack.at(-1);
        if (!top || top.depth < p.depth || top.ordered !== p.ordered) {
          if (top && top.depth === p.depth) { stack.pop(); top = stack.at(-1); }
          var n = parseInt(p.mark, 10), list = h(p.ordered ? "ol" : "ul", p.ordered && n > 1 ? { start: n } : {});
          if (top && top.list.lastElementChild) top.list.lastElementChild.append(list); else out.push(list);
          stack.push({ depth: p.depth, ordered: p.ordered, list: list });
        }
        stack.at(-1).list.append(h("li", {}, inline(p.text)));
      }
      else if (p.kind === "table") out.push(h("div", { cls: "scroll", tabindex: "0", role: "group", "aria-label": "Table, can be scrolled" }, h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, (p.rows[0] || []).map(function (c) { return h("th", { scope: "col" }, inline(c)); }))), h("tbody", {}, p.rows.slice(1).map(function (r) { return h("tr", {}, r.map(function (c) { return h("td", {}, inline(c)); })); })))));
      else if (p.kind === "code") out.push(h("pre", { cls: "pre", tabindex: "0" }, p.text));
      else if (p.kind === "picture") out.push(figure(p.picture));
      else if (p.kind === "rule") out.push(h("hr"));
      else out.push(h(p.kind === "quote" ? "blockquote" : "p", {}, inline(p.text)));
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
  function quiet() { if (Date.now() - saidAt > 3000) status.textContent = ""; }
  return { view: view, secret: secret, quiet: quiet, get: get, post: post, h: h, add: add, card: card, button: button, linkTo: linkTo, note: note, pill: pill, field: field, notice: notice, when: when, many: many, el: el, draw: draw, frame: frame, sourceLines: sourceLines, plainSource: plainSource, figure: figure, inline: inline, say: say, place: place, renew: renew, run: run, trouble: trouble, needs: needs, MOCK: MOCK, text: text, standing: standing, header: header, sure: sure, kept: kept };
};
