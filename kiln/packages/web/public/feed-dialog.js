// r54 T027 (FR-005): "Feed KILN" on every screen that shows it. It opens on the page where the person is, says which page that was if they want, and leaves them there. It also says in the rail how many fed items wait.
// It stands alone, because most of these screens are not built by screen-kit.js. It builds elements and sets text.
"use strict";
(function () {
  var asked = new URLSearchParams(location.search).get("secret"), secret = asked || "", from = null, dialog = null, fresh = null;
  try { if (asked) sessionStorage.setItem("kiln_secret", asked); else secret = sessionStorage.getItem("kiln_secret") || ""; } catch (e) { /* no storage: it is known until the page is left */ }
  function told(r) { return r.json().catch(function () { return {}; }).then(function (b) { if (r.ok) return b; throw new Error(r.status === 403 ? "KILN refused this. Open KILN again from the address that `kiln owner` printed" : b.error || "it was refused"); }); }
  function away() { throw new Error("KILN cannot be reached. Is `kiln owner` still running?"); }
  function post(path, body) { return fetch(path, { method: "POST", headers: { "content-type": "application/json", "X-Kiln-Secret": secret }, body: JSON.stringify(body) }).then(told, away); }
  function h(tag, props) {
    var e = document.createElement(tag), p = props || {};
    Object.keys(p).forEach(function (k) { if (k === "on") Object.keys(p.on).forEach(function (n) { e.addEventListener(n, p.on[n]); }); else if (p[k] !== false && p[k] !== null) e.setAttribute(k, p[k] === true ? "" : p[k]); });
    Array.prototype.slice.call(arguments, 2).forEach(function (c) { if (c) e.append(c); });
    return e;
  }
  /** The page by the name a person knows it by. Never its address: that can carry the secret of the session. */
  function where() {
    var line = document.querySelector(".page-header .breadcrumb"), title = document.title.replace(/^KILN(?: — )?/, "").trim(), h1 = document.querySelector("h1");
    return [title || (h1 ? h1.textContent.replace(/^KILN — /, "") : ""), line ? line.textContent : ""].map(function (s) { return s.replace(/\s+/g, " ").trim(); }).filter(function (s, n, all) { return s && all.indexOf(s) === n; }).join(", ").slice(0, 200);
  }
  function badge() {
    var b = document.getElementById("frame-feed-badge"); if (!b || location.protocol === "file:") return;
    fetch("/feed?only=count", { headers: secret ? { "X-Kiln-Secret": secret } : {}, cache: "no-store" }).then(told).then(function (r) { b.hidden = r.waiting === 0; b.textContent = String(r.waiting); b.setAttribute("aria-label", r.waiting + " waiting"); }, function () { /* it stays as it is */ });
  }
  function open(button) {
    from = button; if (dialog) { fresh(); dialog.querySelector("[data-where]").textContent = where(); dialog.showModal(); return dialog.querySelector("textarea").focus(); }
    var area = h("textarea", { rows: "4", id: "feed-dialog-text" }), say = h("input", { type: "checkbox", checked: true }), out = h("p", { role: "alert", "class": "feed-dialog__trouble" }), main = h("div"), pick = h("input", { type: "file", hidden: true, tabindex: "-1", "aria-label": "A file" }), busy = false;
    var page = function () { return say.checked ? { page: where() } : {}; };
    function send(b, what) {
      if (busy) return; busy = true; b.setAttribute("aria-busy", "true"); out.textContent = "";
      what().then(function (r) { area.value = ""; done(r); badge(); }, function (e) { out.textContent = "Not done: " + e.message; }).then(function () { busy = false; b.removeAttribute("aria-busy"); });
    }
    /** Also called on opening: the browser reports a closing late, and by then the dialog can be open again with a text in it. */
    fresh = function () { out.textContent = ""; main.hidden = false; dialog.querySelectorAll(".feed-dialog__after").forEach(function (e) { e.remove(); }); };
    function done(r) {
      var close = h("button", { type: "button", "class": "button button--primary", on: { click: function () { dialog.close(); } } }, "Close"), after = h("div", { "class": "feed-dialog__after" }, h("p", { role: "status" }, r.again ? "You fed this before. It is still one item." : r.secret ? "It is in your Feed. It may hold a secret." : "It is in your Feed."), h("div", { "class": "feed-dialog__row" }, close, h("a", { "class": "button button--quiet", href: "s19-feed.html#/item/" + encodeURIComponent(r.id) }, "Look at it")));
      main.hidden = true; dialog.append(after); close.focus();
    }
    var file = h("button", { type: "button", "class": "button button--quiet", on: { click: function () { pick.click(); } } }, "Attach a file");
    pick.addEventListener("change", function () {
      var f = pick.files[0]; pick.value = ""; if (!f) return; if (f.size > 25 * 1024 * 1024) { out.textContent = f.name + " is larger than 25 MB."; return; }
      send(file, function () { return new Promise(function (yes, no) { var r = new FileReader(); r.onload = function () { yes(String(r.result).replace(/^[^,]*,/, "")); }; r.onerror = function () { no(new Error("the file could not be read")); }; r.readAsDataURL(f); }).then(function (data) { return post("/feed/upload", Object.assign({ name: f.name, file: data }, page())); }); });
    });
    main.append(h("form", { on: { submit: function (e) { e.preventDefault(); if (!area.value.trim()) { out.textContent = "There is no text yet."; return area.focus(); } send(e.submitter || file, function () { return post("/feed/capture", Object.assign({ text: area.value }, page())); }); } } },
      h("label", { "for": "feed-dialog-text", "class": "feed-dialog__label" }, "A thought, a link or an excerpt"), area,
      h("label", { "class": "feed-dialog__where" }, say, " Say where I was", h("span", { "data-where": true }, where())), out,
      h("div", { "class": "feed-dialog__row" }, h("button", { type: "submit", "class": "button button--primary" }, "Feed it"), file, pick, h("button", { type: "button", "class": "button button--quiet", on: { click: function () { dialog.close(); } } }, "Cancel")),
      h("p", { "class": "side-note" }, "You stay on this page. Nothing on it changes.")));
    dialog = h("dialog", { "class": "feed-dialog", "aria-labelledby": "feed-dialog-title" }, h("h2", { id: "feed-dialog-title" }, "Feed KILN"), main);
    dialog.addEventListener("close", function () { if (dialog.open) return; fresh(); if (from) from.focus(); });
    document.body.append(dialog); dialog.showModal(); area.focus();
  }
  document.querySelectorAll("[data-feed]").forEach(function (b) { b.setAttribute("aria-haspopup", "dialog"); b.addEventListener("click", function () { open(b); }); });
  badge();
})();
