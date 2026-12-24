// Draws a scene that KILN's own picture reader laid out (kiln/packages/knowledge/src/concepts/picture). It only sets shapes and text, never markup.
(function () {
  var NS = "http://www.w3.org/2000/svg";
  function el(name, attributes, parent) { var e = document.createElementNS(NS, name); for (var k in attributes) e.setAttribute(k, attributes[k]); parent.append(e); return e; }
  window.drawScene = function (host, scene, label) {
    var svg = document.createElementNS(NS, "svg"), id = "m" + Math.random().toString(36).slice(2, 8);
    svg.setAttribute("viewBox", "0 0 " + scene.width + " " + scene.height); svg.setAttribute("width", scene.width); svg.style.minWidth = Math.round(scene.width * 0.75) + "px"; /* smaller cannot be read: the frame scrolls instead */ svg.setAttribute("role", "img"); svg.setAttribute("aria-label", label || "Picture"); svg.setAttribute("class", "scene");
    var m = el("marker", { id: id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 9, markerHeight: 9, markerUnits: "userSpaceOnUse", orient: "auto" }, el("defs", {}, svg));
    el("path", { d: "M0 0L10 5L0 10z", class: "scene__point" }, m);
    scene.items.forEach(function (i) {
      if (i.kind === "line") return el("polyline", { points: i.points.map(function (p) { return p.join(","); }).join(" "), class: "scene__line scene__line--" + i.line + (i.quiet ? " scene__line--quiet" : ""), "marker-end": i.arrow ? "url(#" + id + ")" : "none" }, svg);
      if (i.kind === "text") {
        i.lines.forEach(function (l, n) { el("text", { x: i.align === "middle" ? i.x + i.w / 2 : i.x, y: i.y + i.size * (1.35 * n + 1.02), "font-size": i.size, "text-anchor": i.align, class: "scene__text" + (i.strong ? " scene__text--strong" : "") + (i.quiet ? " scene__text--quiet" : "") + (i.on ? " scene__text--on-" + i.on : "") }, svg).textContent = l; });
        return;
      }
      var c = "scene__box scene__box--" + i.look, x = i.x, y = i.y, w = i.w, h = i.h;
      if (i.shape === "decision") el("path", { d: "M" + x + " " + (y + h / 2) + "L" + (x + w / 2) + " " + y + "L" + (x + w) + " " + (y + h / 2) + "L" + (x + w / 2) + " " + (y + h) + "z", class: c }, svg);
      else if (i.shape === "store") { el("path", { d: "M" + x + " " + (y + 8) + "a" + w / 2 + " 8 0 0 1 " + w + " 0v" + (h - 16) + "a" + w / 2 + " 8 0 0 1 " + -w + " 0z", class: c }, svg); el("path", { d: "M" + x + " " + (y + 8) + "a" + w / 2 + " 8 0 0 0 " + w + " 0", class: c + " scene__box--rim" }, svg); }
      else el("rect", { x: x, y: y, width: w, height: h, rx: i.shape === "round" ? h / 2 : i.look === "screen" ? 14 : Math.min(8, h / 4), class: c }, svg);
    });
    host.replaceChildren(svg);
  };
  document.querySelectorAll("[data-scene]").forEach(function (h) { window.drawScene(h, window.SCENES[h.dataset.scene], h.dataset.label); });
})();
