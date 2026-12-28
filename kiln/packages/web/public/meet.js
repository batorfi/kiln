// r66 T025, T026 (designs f1 to f3, f5, f6): what other features of this project have to do with this one. The words come from KILN. Nothing here decides anything, and every text is set as text.
"use strict";
/** `at`: the pages of a factory. `gate`: the id of the gate, or null on the page of all factories. `after(what)`: something was asked for, and the page reads the gate again. */
window.kilnMeet = function (kit, o) {
  var kiln = window.kiln, h = kit.h, card = kit.card, button = kit.button, note = kit.note, many = kit.many, shown = null, open = {}, frame = null;
  kiln.watch(function (f) { frame = f; });
  var named = function (x) { return x.name === null ? "another feature" : "“" + x.name + "”"; }, path = function (p) { return h("code", { cls: "mt-path" }, p); };
  /** A factory as the door knows it. A name alone would not do: the page must be there. */
  function factoryOf(x) { return frame && frame.factories.find(function (f) { return f.id === (x.address || x.factory); }); }
  function to(x, words, look) { var f = factoryOf(x); return x.feature && f && f.state !== "cannot be read" ? h("a", { href: "/f/" + encodeURIComponent(f.id) + "/feature#/" + encodeURIComponent(x.feature), cls: look ? "button button--" + look : null, "data-key": "open:" + x.id }, words || "Open " + named(x)) : null; }
  var rests = function (x) { var f = factoryOf(x); return f && f.state === "not running" ? " This factory does not run now." : ""; };
  var side = function (s) { return [s.what, h("small", {}, s.more)]; };
  /** At a narrow width each row becomes a list, so that no path is cut into pieces. */
  function table(label, head, rows) { return h("div", { cls: "scroll", tabindex: "0", role: "group", "aria-label": label }, h("table", { cls: "plain mt-rows" }, h("thead", {}, h("tr", {}, head.map(function (x) { return x ? h("th", { scope: "col" }, x) : h("th", { scope: "col", "aria-label": "What can be done" }); }))), h("tbody", {}, rows.map(function (r) { return h("tr", {}, r.map(function (c, i) { return h("td", { "data-head": head[i] || null }, c); })); })))); }
  var keys = {}, last = {};
  /** One key for one wish, also when it is asked for again because no answer came. */
  function ask(b, act, more, words) { var sign = JSON.stringify([act, more]); if (last[act] !== sign) { last[act] = sign; keys[act] = kit.newKey(); } kit.run(b, function () { return kiln.post("/gate/act", Object.assign({ act: act, key: keys[act] }, o.gate ? { gateId: o.gate } : {}, more)); }, function () { last[act] = null; return Promise.resolve(o.after(act)).then(function () { kit.say(words); }); }); }

  /** What the other one changed in one file. It is asked for when somebody wants to see it. */
  function theirs(x, file, words) {
    var k = x.id + ":" + file, body = h("div", {}), d = h("details", { cls: "mt-diff", "data-key": "theirs:" + k, open: open[k] === true, on: { toggle: function () { open[k] = d.open; if (!d.open || body.firstChild) return; body.append(h("p", {}, "Reading…")); kiln.get("/gate/change", { id: o.gate, file: file, other: x.id }).then(function (r) {
      body.replaceChildren(r.binary ? note("It is no text.") : r.lines.length === 0 ? note("Nothing is different in this file.") : h("pre", { cls: "code mt-code mt-out", tabindex: "0", "aria-label": "What changed in " + file }, r.lines.map(function (l) { return l.kind === "skip" ? h("span", { cls: "mt-skip" }, "…\n") : l.kind === "same" ? "  " + l.text + "\n" : h(l.kind === "new" ? "ins" : "del", {}, (l.kind === "new" ? "+ " : "- ") + l.text + "\n"); })), r.more ? note("And " + many(r.more, "more line") + ".") : "");
    }, function (e) { body.replaceChildren(note("It cannot be shown: " + e.message + ".")); }); } } }, h("summary", {}, words), body); return d;
  }

  // ── Work plan, and every gate from Architecture on ──
  function meeting(w) {
    var mine = w.files.length === 1 ? "a file" : many(w.files.length, "file");
    return h("div", { cls: "mt-one" }, w.files.length ? [h("p", { cls: "gd-ask" }, h("strong", {}, (w.name === null ? "Another feature" : named(w)) + " changes " + mine + " of this one too.")), h("p", {}, "It is in the factory " + w.factory + ", at " + w.at + "." + rests(w)),
      table("Files that both change, can be scrolled", ["File", "Here", "There", ""], w.files.map(function (f) { return [path(f.path), side(f.here), side(f.there), button("Needs no warning", "quiet", function (e) { ask(e.currentTarget, "no-warning", { path: f.path, on: true }, f.path + " needs no warning in this project."); }, { "data-key": "quiet:" + w.id + ":" + f.path, "aria-label": f.path + " needs no warning" })]; })),
      w.files.filter(function (f) { return f.shows; }).map(function (f) { return theirs(w, f.path, "See what it changed in " + f.path); })] : null,
      w.folders.length ? h("p", {}, w.files.length ? "Both also work in " : "This feature and " + named(w) + " both work in ", w.folders.map(function (p, i) { return [i ? ", " : "", path(p)]; }), ", in different files. That is only a remark.") : null, w.files.length ? h("p", {}, to(w)) : null);
  }
  function meets(m) {
    var none = m.with.every(function (w) { return !w.files.length; }), said = m.compared === 0 ? "No other feature of this project is under way." : (none ? "No other feature changes a file of this one. " : "") + (m.compared === 1 ? "The files of one other feature were" : "The files of " + m.compared + " other features were") + " compared at " + m.when + ".";
    return card(none ? "Other features" : m.with.filter(function (w) { return w.files.length; }).length === 1 ? "Meets another feature" : "Meets other features", [m.with.map(meeting), note(said + (none || o.merges ? "" : " If both change the same lines, it shows at Merge.")), silent(m)]);
  }
  /** What needs no warning, so that it can be taken back. */
  function silent(m) { return m.quiet.length ? h("details", { "data-key": "quiet" }, h("summary", {}, many(m.quiet.length, "file or folder needs", "files and folders need") + " no warning in this project"), h("ul", { cls: "plain-list" }, m.quiet.map(function (p) { return h("li", {}, h("div", { cls: "row row--between" }, path(p), button("Warn again", "quiet", function (e) { ask(e.currentTarget, "no-warning", { path: p, on: false }, "KILN warns again when two features change " + p + "."); }, { "data-key": "warn:" + p, "aria-label": "Warn again of " + p }))); }))) : null; }
  /** What another feature found at its own Merge gate. */
  function follows(m) { return m.found.length ? card("What this feature has to follow", m.found.map(function (f) { return h("div", { cls: "mt-one" }, h("p", { cls: "as-written" }, f.says.join(" ")), note(f.note), h("p", {}, to(f))); })) : null; }
  // ── waiting for another feature ──
  function wait(w) {
    var again = !w.on && w.again;
    return card(w.title, [w.facts.length ? kit.facts(w.facts) : null, w.says.map(function (s) { return w.on ? note(s) : h("p", {}, s); }), w.points.length ? h("ul", { cls: "gd-need" }, w.points.map(function (p) { return h("li", {}, h("span", { "aria-hidden": "true" }, p.ok ? "✓" : "!"), h("div", {}, h("span", {}, p.text), p.file ? theirs(w, p.file, "See what " + named(w) + " changed in this file") : null)); })) : null,
      h("div", { cls: "row row--gap" }, w.on ? button("Do not wait any longer", "secondary", function (e) { ask(e.currentTarget, "wait-end", {}, "It does not wait any longer. This gate stands under Needs you again."); }, { "data-key": "wait-end" }) : again ? button("Go on waiting", "secondary", function (e) { ask(e.currentTarget, "wait", { other: w.id }, "It waits for " + named(w) + " again."); }, { "data-key": "wait:" + w.id }) : null, to(w, null, "secondary"))], { "data-key": "waits" });
  }
  // ── Merge ──
  function pill(t) { return h("span", {}, kit.pill.apply(null, t.pill), t.began ? h("small", { "data-since": String(t.began), "data-word": "for " }, "") : t.small ? h("small", {}, t.small) : null); }
  function together(g) {
    var body = !g.can ? [h("p", {}, "KILN cannot try features together here.")] : !g.trials.length ? [h("p", {}, "No other feature of this project is past Implementation.")] : [
      h("p", {}, "KILN puts this feature together with each one whose code is written, in a place of its own, and runs the project’s commands. No branch is changed. You can decide without waiting for it."),
      table("Features that were tried together with this one, can be scrolled", ["Feature", "Is at", "Together", ""], g.trials.map(function (t) { return [[h("strong", {}, t.name === null ? "Another feature" : t.name), h("small", {}, t.factory)], t.at, pill(t), t.again ? button("Try again", "quiet", function (e) { ask(e.currentTarget, "pair-again", { other: t.id }, "It is tried again next."); }, { "data-key": "again:" + t.id, "aria-label": "Try again with " + named(t) }) : null]; })),
      g.trials.filter(function (t) { return t.title; }).map(function (t) { return h("div", { cls: "mt-one" }, h("h2", { cls: "part-title" }, t.title), t.says.map(function (s) { return h("p", { cls: "as-written" }, s); }), t.output ? h("details", { "data-key": "output:" + t.id, open: true }, h("summary", {}, "What the command said at its end"), h("pre", { cls: "code mt-out", tabindex: "0", "aria-label": "Output" }, t.output)) : null,
        t.places.length ? [h("p", {}, h("strong", {}, "What the two have to do with each other")), table("Places that touch, can be scrolled", ["Name", "This feature", t.name === null ? "The other one" : t.name], t.places.map(function (p) { return [path(p.name), side(p.here), side(p.there)]; }))] : null, h("p", {}, to(t))); }),
      g.all ? h("p", {}, kit.pill.apply(null, g.all.pill), " ", g.all.says) : null, g.follow ? note(g.follow) : null];
    return card("Together with other features", body);
  }
  /** Everything of a gate, in the order in which it matters. */
  function all(m) {
    shown = m; if (!m) return []; if (!m.known) return [card("Other features", h("p", { cls: "missing" }, h("span", { "aria-hidden": "true" }, "– "), "What other features do is not known now. KILN cannot read the board of this machine."))];
    return [m.wait ? wait(m.wait) : null, m.together ? together(m.together) : null, follows(m), m.together && !m.with.length && !m.quiet.length ? null : meets(m)].filter(Boolean);
  }
  return {
    all: all, to: to, side: side, table: table, path: path, ask: ask,
    title: function (m) { return m && m.wait && m.wait.on ? "This gate waits for " + named(m.wait) : null; },
    /** Beside the decisions: it decides nothing. */
    moves: function (m) { return (m ? m.canWait : []).slice(0, 4).map(function (c) { return h("div", { cls: "gd-move" }, button("Let it wait for " + named(c), "secondary", function (e) { ask(e.currentTarget, "wait", { other: c.id }, "It waits for " + named(c) + ". Nothing is decided."); }, { "data-key": "wait:" + c.id }), h("p", {}, "Decides nothing. The gate comes back when " + (c.name === null ? "the other feature" : named(c)) + " is merged, dropped or stopped.")); }); },
    /** At Roadmap. */
    under: function (u) {
      if (!u) return null; if (!u.known) return card("Under way in the same project", h("p", { cls: "missing" }, h("span", { "aria-hidden": "true" }, "– "), "What other features do is not known now. KILN cannot read the board of this machine.")); if (!u.features.length) return card("Under way in the same project", h("p", {}, "Nothing else is under way in this project."));
      return card("Under way in the same project", [table("Features under way, can be scrolled", ["Feature", "Factory", "Gate", "Changes"], u.features.map(function (x) { return [h("strong", {}, x.name === null ? "Another feature" : to(x, x.name) || x.name), x.factory, x.at, x.folders.length ? h("ul", { cls: "mt-folders" }, x.folders.map(function (p) { return h("li", {}, path(p)); })) : "not known yet"]; })), note("Which files a new feature changes is not known yet. KILN compares them when its design is there, at Architecture, and again at Work plan.")]);
    },
    live: function () { return !!(shown && shown.live); },
  };
};
