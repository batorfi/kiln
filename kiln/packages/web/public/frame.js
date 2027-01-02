// r61 T010 (S0, contracts/front-door.md): what every page has around itself. The way to KILN with the secret, the menu with what is built, the factories as they are, and what a page says when KILN was ended. Every text is set as text.
"use strict";
window.kiln = (function () {
  // ── the way to KILN ──
  var asked = new URLSearchParams(location.search).get("secret"), secret = asked || "", KEY = "kiln_secret";
  // it is kept for this address alone (another port is another origin), so that an address that was kept opens again
  try { if (asked) localStorage.setItem(KEY, asked); else secret = localStorage.getItem(KEY) || ""; } catch (e) { /* no storage: it is known until the page is left */ }
  if (asked) { var rest = new URLSearchParams(location.search); rest.delete("secret"); history.replaceState(null, "", location.pathname + (rest.toString() ? "?" + rest : "") + location.hash); } // it does not stay in the address
  var in_ = /^\/f\/([^/]+)\//.exec(location.pathname), factory = in_ ? decodeURIComponent(in_[1]) : null, base = in_ ? "/f/" + in_[1] + "/api" : "/api";
  var UNKNOWN = "KILN does not know this browser. Open the address that `kiln workshop start` or `kiln owner` printed.", GONE = "KILN does not answer. Is it still running?";
  /** `path` as the factory knows it, or with `whole` as the workshop knows it. The answer as it came, for a page that reads it itself. */
  function raw(path, o) { var p = Object.assign({}, o), at = p.whole ? "/api" : p.of ? "/f/" + encodeURIComponent(p.of) + "/api" : base; delete p.whole; delete p.of; return fetch(at + path, Object.assign({ cache: "no-store" }, p, { headers: Object.assign({}, p.headers, secret ? { "X-Kiln-Secret": secret } : {}) })); }
  function told(r) { return r.json().catch(function () { return { error: r.status === 403 ? UNKNOWN : "KILN gave no answer that can be read (" + r.status + ")." }; }).then(function (body) { if (r.ok) return body; var e = new Error(body.error || "it was refused"); e.status = r.status; e.body = body; throw e; }); }
  function away() { var e = new Error(GONE); e.status = 0; throw e; }
  function get(path, q, whole) { var u = new URLSearchParams(q || {}).toString(); return raw(path + (u ? "?" + u : ""), { whole: whole }).then(told, away).catch(function (e) { if (in_ && !whole && e.status === 503) missed(); throw e; }); }
  /** `of`: another factory than the one of this page. True: the workshop, also on a page of a factory. */
  function post(path, body, of) { return raw(path, { of: of === true ? null : of, whole: of === true, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(told, away); }
  /** A stream that goes on after a break. The browser's own kind cannot send the secret in a header. */
  function follow(path, on, whole) {
    var wait = 500, last = 0, still = false, over = function () { if (on.broken) on.broken(); setTimeout(begin, wait); wait = Math.min(wait * 2, 5000); };
    function begin() {
      fetch((whole ? "/api" : base) + path, { headers: secret ? { "X-Kiln-Secret": secret } : {}, cache: "no-store" }).then(function (r) {
        if (r.status === 403 && on.refused) return on.refused();
        if (!r.ok) { r.body.cancel(); return over(); }
        var reader = r.body.pipeThrough(new TextDecoderStream()).getReader(), text = "";
        return (function next() { return reader.read().then(function (x) { if (x.done) { last = 0; return over(); } last = Date.now(); if (still) { still = false; if (on.back) on.back(); } text += x.value; for (var i; (i = text.indexOf("\n\n")) >= 0; text = text.slice(i + 2)) told_(text.slice(0, i)); return next(); }); })();
      }).catch(over);
    }
    function told_(block) { var name = "message", data = []; block.split("\n").forEach(function (l) { if (l.indexOf("event: ") === 0) name = l.slice(7); else if (l.indexOf("data: ") === 0) data.push(l.slice(6)); }); if (data.length && on[name]) { wait = 500; try { on[name](JSON.parse(data.join("\n"))); } catch (e) { console.error(e); } } }
    // nobody is heard for ten seconds, though the connection looks open: the other side stands still, or this machine has slept
    if (on.back) setInterval(function () { if (last && !still && Date.now() - last > 10000) { still = true; on.broken(); } }, 1000);
    begin();
  }

  // ── the frame ──
  function h(tag, props) { var e = document.createElement(tag); Object.keys(props || {}).forEach(function (k) { if (props[k] !== null && props[k] !== false) e.setAttribute(k, props[k]); }); Array.prototype.slice.call(arguments, 2).flat().forEach(function (c) { if (c !== null && c !== undefined && c !== false) e.append(c); }); return e; }
  var nav = document.querySelector(".nav-rail"), main = document.querySelector("main"), now = null, watchers = [], again = [], wasAway = false, missing = false;
  var STATE = { working: ["working", "ok"], waiting: ["a gate waits", "wait"], stopped: ["stopped", "bad"], asks: ["waits for you", "wait"], held: ["waits for a feature", "info"], idle: ["nothing to do", "info"], "not running": ["not running", "off"], "cannot be read": ["cannot be read", "bad"] };
  /** The address of a page of a factory: of this one, or of the one that was used last. */
  function to(page, id) { var f = id || factory || (now && now.usual); return f ? "/f/" + encodeURIComponent(f) + "/" + page : "/" + (page || "now"); }
  function rail(f) {
    var had = document.activeElement && nav.contains(document.activeElement) ? document.activeElement.getAttribute("href") : null;
    var badge = function (n, what) { return n ? h("span", { "class": "nav-rail__badge", "aria-label": n + " " + what }, String(n)) : null; };
    var items = f.menu.filter(function (m) { return !m.ofFactory || factory || f.usual; }).map(function (m) {
      var href = m.ofFactory ? to(m.to) : m.to;
      return h("li", {}, h("a", { "class": "nav-rail__item", href: href, "aria-current": href === location.pathname ? "page" : href !== "/" && location.pathname.indexOf(href + "/") === 0 || href === "/needs" && location.pathname === "/prepared" || href === "/health" && location.pathname === "/version" ? "true" : null }, m.name, m.to === "/feed" ? badge(f.fed, "waiting for your say") : m.to === "/needs" ? badge(f.waits, "waiting for you") : m.to === "/health" ? badge(f.health, f.health === 1 ? "needs a look" : "need a look") : null));
    });
    var all = (f.demo ? [] : f.factories).map(function (x) {
      var s = STATE[x.state] || [x.state, "off"];
      return h("li", {}, h("a", { "class": "nav-rail__factory", href: to("", x.id), "aria-current": x.id === factory ? "true" : null }, h("span", { "class": "nav-rail__factory-row" }, h("span", { "class": "nav-rail__dot nav-rail__dot--" + s[1] }), h("span", { "class": "nav-rail__factory-name" }, x.name)), h("span", { "class": "nav-rail__factory-state" }, s[0])));
    });
    var m = f.memory, fill = m ? h("div", { "class": "nav-rail__meter-fill" }) : null; if (fill) fill.style.width = Math.round((m.used / m.total) * 100) + "%";
    while (nav.children.length > 1) nav.lastElementChild.remove(); // the name of KILN stands in the page itself
    nav.append(h("ul", { "class": "nav-rail__list" }, items));
    if (all.length) nav.append(h("p", { "class": "nav-rail__section-label" }, "Factories"), h("ul", { "class": "nav-rail__list nav-rail__list--factories" }, all));
    if (!f.demo) nav.append(h("div", { "class": "nav-rail__spacer" }), h("div", { "class": "nav-rail__host" }, h("strong", {}, "This machine"), m ? "memory " + m.used + " of " + m.total + " GB in use" : "its memory is not known", m ? h("div", { "class": "nav-rail__meter" }, fill) : null));
    if (had) nav.querySelectorAll("a").forEach(function (a) { if (a.getAttribute("href") === had) a.focus({ preventScroll: true }); });
  }
  /** What the person typed stays where it is. Nothing can be pressed until KILN is back. */
  function trouble(title, more, off) {
    var old = document.getElementById("kiln-away"); if (old && title && old.dataset.title === title) return; if (old) old.remove();
    if (title) { if (!document.body.dataset.away) document.querySelectorAll("[data-heard]").forEach(function (e) { e.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }); document.body.dataset.away = title; document.body.dataset.why = off ? "off" : "gone"; } else { delete document.body.dataset.away; delete document.body.dataset.why; }
    if (title && main) main.prepend(h("div", { id: "kiln-away", "data-title": title, "class": "standing standing--danger", role: "alert" }, h("p", {}, h("strong", {}, title)), h("p", {}, more)));
  }
  document.addEventListener("click", function (e) { var b = document.body.dataset.away && e.target.closest && e.target.closest("main button"); if (b) { e.preventDefault(); e.stopImmediatePropagation(); var t = document.getElementById("kiln-away"); if (t) t.scrollIntoView({ block: "nearest" }); } }, true);
  document.addEventListener("submit", function (e) { if (document.body.dataset.away) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  /** r32: KILN starts again because the person wants it, so its silence is no fault. */
  var leaving = null;
  var typed = function () { return Array.from(document.querySelectorAll("main textarea, main input[type=text], main input:not([type])")).some(function (i) { return i.value !== i.defaultValue; }); };
  /** A page asked while its factory was not up yet. When the frame hears that it is, the page goes on; and when it was heard before the page knew, it goes on from here. */
  function missed() {
    if (missing) return; missing = true;
    setTimeout(function () { missing = false; if (!now || document.body.dataset.away) { wasAway = true; return; } if (!typed()) again.forEach(function (go) { go(); }); }, 1000);
  }
  /** r32: each page of the demo says that it is one. */
  function demo() { document.documentElement.setAttribute("data-demo", ""); if (main && !document.querySelector(".demo-line")) main.prepend(h("div", { "class": "demo-line", role: "note" }, h("span", {}, h("strong", {}, "This is a demo."), " An invented shop and invented people. Nothing runs, nothing costs, and nothing can be decided."), h("a", { href: "/" }, "Back to the twelve gates"))); }
  function heard(f) {
    now = f; rail(f); if (f.demo) demo();
    var me = f.factories.find(function (x) { return x.id === factory; }), off = me && !f.demo && !(main && main.hasAttribute("data-record")) && (me.state === "not running" || me.state === "cannot be read"); // the front door reads a record itself, also when its factory does not run
    if (off) { trouble(me.state === "not running" ? me.name + " is not running." : me.name + " cannot be read.", me.state === "not running" ? "Start it in a terminal with kiln owner, and this page goes on by itself. What you typed is kept in this window." : "Its folder is not there, or another KILN made it. KILN changed nothing there.", true); wasAway = true; }
    else { trouble(null); if (wasAway) { wasAway = false; if (!typed()) again.forEach(function (go) { go(); }); } }
    watchers.forEach(function (w) { w(f); });
  }
  if (nav) follow("/frame/events", {
    message: heard, back: function () { if (now) heard(now); },
    broken: function () { wasAway = true; if (leaving) trouble(leaving.title, leaving.more); else trouble("KILN does not answer.", "What you typed is kept in this window. The page goes on by itself when KILN runs again. It is started in a terminal, with kiln workshop start."); },
    refused: function () { trouble("KILN does not know this browser.", "Open the address that kiln workshop start or kiln owner printed in the terminal."); },
  }, true);
  return {
    factory: factory, secret: secret, api: function (path) { return base + path; }, raw: raw, get: get, post: post, follow: follow, to: to,
    /** Calls it with the frame now, and each time it changes. */
    watch: function (w) { watchers.push(w); if (now) w(now); },
    /** What a page does when KILN is back, unless somebody is writing on it. */
    again: function (go) { again.push(go); },
    /** What is said when KILN goes away and it was meant to. */
    leaves: function (x) { leaving = x; },
  };
})();
