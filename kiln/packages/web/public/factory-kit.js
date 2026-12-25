// r61 T033: what every page of a factory shares: its name, its tabs, its links, and a text that stays in the tab until it is used. Taken out of factory-pages.js when the Roadmap got a script of its own.
"use strict";
window.kilnFactory = function (kit) {
  var kiln = window.kiln, h = kit.h, card = kit.card, button = kit.button, header = kit.header, kept = kit.kept, name = "", names = [];
  var a = function (href, text, look) { return h("a", { href: href, cls: look ? "button button--" + look : null }, text); }, to = function (p) { return kiln.to(p); }, gateAt = function (id) { return to("gate#/" + encodeURIComponent(id)); }, featureAt = function (f) { return to("feature#/" + encodeURIComponent(f)); };
  var feed = function () { return button("Feed KILN", "secondary", function (e) { window.kilnFeed(e.currentTarget); }, { "aria-haspopup": "dialog", "data-feed": true }); }, asked = function () { try { return decodeURIComponent(location.hash.replace(/^#\/?/, "")); } catch (e) { return ""; } };
  kiln.watch(function (f) { var me = f.factories.find(function (x) { return x.id === kiln.factory; }); if (!me || me.name === name) return; name = me.name; names.forEach(function (n) { n.textContent = name; }); });
  var factory = function () { var n = h("a", { href: to("") }, name || "Factory"); names.push(n); return n; };
  var tabs = function (on) { return h("nav", { "aria-label": "This factory" }, h("ul", { cls: "tabs" }, [["", "Now"], ["roadmap", "Roadmap"], ["record", "Record"], ["code", "Code"], ["foundations", "Foundations"]].map(function (t) { return h("li", {}, h("a", { href: to(t[0]), "aria-current": t[0] === on ? "page" : null }, t[1])); }))); };
  function failed(what) { return function (e) { kit.place([header([factory()], what, null, [feed()]), card(what, [h("p", {}, e.message.charAt(0).toUpperCase() + e.message.slice(1) + "."), h("p", {}, a("/needs", "What waits for you"), " · ", a(to("record"), "The features of this factory"))])]); }; }
  /** A text that a person writes. It stays in this tab until it is used. */
  function writing(key, props) { var t = h("textarea", Object.assign({ rows: "3", value: kept.read(key) || "", on: { input: function () { kept.write(key, t.value); } } }, props)); return t; }
  return { a: a, to: to, gateAt: gateAt, featureAt: featureAt, feed: feed, asked: asked, factory: factory, called: function () { return name; }, tabs: tabs, failed: failed, writing: writing };
};
