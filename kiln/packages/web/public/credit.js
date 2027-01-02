/* r32 T021 (design p7): what the account has left at the host of the models, and whether it covers the limit of the feature. It is asked when the page opens and when the person presses "Ask again". It never holds a feature back. */
window.kilnCredit = function (kit, o) {
  var h = kit.h, seen = null, asking = false, el = h("div", { "data-key": "credit" });
  function limit() { var n = o.limit ? o.limit() : null; return typeof n === "number" && isFinite(n) ? n : null; }
  function short() { var n = limit(); return !!seen && n !== null && seen.hosts.some(function (x) { return x.left !== null && x.left < n; }); }
  function again(role) { return h("div", { cls: "row" }, kit.button(asking ? "Asking …" : "Ask again", role, function () { read(true); }, { "data-key": "credit-again", disabled: asking })); }
  function rows(x) {
    if (x.left === null) return h("p", {}, x.tells ? x.host + " did not tell what is left" + (x.why === "no key" ? ", because its key is not set where KILN runs" : x.why === "refused" ? ": this key may not ask for it" : "") + ", so KILN does not know whether it is enough." : "This host does not tell what is left, so KILN does not know whether it is enough.");
    var own = x.key && x.key.left === x.left && x.account !== x.key.left, per = x.key && x.key.per ? " " + x.key.per : "";
    return h("div", {}, kit.facts([x.account === null ? null : ["Left at " + x.host, own ? kit.usd(x.account) : h("span", {}, h("strong", {}, kit.usd(x.account)), ", asked at " + new Date(seen.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))], x.key && (own || x.account === null) ? ["Left for this key", h("span", {}, h("strong", {}, kit.usd(x.key.left)), per)] : null]), own && x.account !== null ? h("p", {}, "The limit of the key ends first. You change it at openrouter.ai.") : null);
  }
  function draw() {
    if (!seen) { el.replaceChildren(h("p", { cls: "meta" }, asking ? "KILN asks what is left at the host of the models …" : "KILN could not ask what is left. You can begin all the same.")); if (!asking) el.append(again("quiet")); return; }
    if (!seen.hosts.length) { el.replaceChildren(); return; }
    var low = short();
    el.replaceChildren.apply(el, seen.hosts.map(rows).concat([low ? h("div", { cls: "standing", role: "status" }, h("p", {}, h("strong", {}, "The account does not cover the limit.")), h("p", {}, "KILN would stop in the middle, most likely at the first judge. Nothing would be lost. Add credit at openrouter.ai, or begin all the same.")) : null, seen.hosts.some(function (x) { return x.tells; }) && (low || o.always || seen.hosts.some(function (x) { return x.tells && x.left === null; })) ? again(low ? "secondary" : "quiet") : null].filter(Boolean)));
  }
  function read(pressed) { if (asking) return; asking = true; var had = el.contains(document.activeElement); draw(); window.kiln.get(o.path).then(function (x) { seen = x; }, function () { seen = null; }).then(function () { asking = false; draw(); if (had) { var b = el.querySelector("button"); if (b) b.focus({ preventScroll: true }); } if (pressed) kit.say(!seen ? "KILN could not ask." : short() ? "The account still does not cover the limit." : "Asked again."); if (o.changed) o.changed(); }); }
  read(false); return { el: el, short: short, draw: draw };
};
