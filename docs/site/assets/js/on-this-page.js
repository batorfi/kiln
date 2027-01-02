// The contents of a page beside it, where there is room. Without this script the page is complete.
(function () {
  var main = document.querySelector("#main-content main"), heads = main ? [].slice.call(main.querySelectorAll("h2[id]")) : [];
  if (heads.length < 2 || document.querySelector(".k-home")) return;
  var box = document.createElement("nav"); box.className = "k-toc"; box.setAttribute("aria-labelledby", "k-toc");
  var title = document.createElement("b"); title.id = "k-toc"; title.textContent = "On this page"; box.append(title);
  var links = heads.map(function (h) { var a = document.createElement("a"); a.href = "#" + h.id; a.textContent = h.textContent.trim(); box.append(a); return a; });
  document.querySelector(".main-content-wrap").append(box);
  var mark = function () { var at = 0; heads.forEach(function (h, i) { if (h.getBoundingClientRect().top < 140) at = i; }); links.forEach(function (a, i) { if (i === at) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }); };
  addEventListener("scroll", mark, { passive: true }); mark();
})();
