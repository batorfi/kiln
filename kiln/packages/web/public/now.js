// The page of a factory (S4, S6, S7): what grew row by row, taken out of index.html in r61 so that no page holds a script. Parts 2 and 3 of r61 replace it.
(function () {
  "use strict";
  var kiln = window.kiln;

  // Every value folded from the record (a gate key, a decider, a step label, ...) is free-form text that
  // ultimately traces back to a `kiln` CLI argument or a committed event's own data — never assumed safe to
  // drop into innerHTML unescaped, the same discipline a server-rendered page would need.
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // r55 (status-pill.md): the ONE place every status in the page is built — a word and a glyph, the
  // glyph aria-hidden (component spec: "the word is real text; the glyph is aria-hidden") — never color
  // alone (FR-010). `role` is one of wait/ok/delegated/info, matching a `.status-pill--<role>` CSS rule.
  function statusPill(role, glyph, word) {
    return '<span class="status-pill status-pill--' + role + '">' +
      '<span class="status-pill__glyph" aria-hidden="true">' + glyph + '</span>' +
      '<span class="status-pill__word">' + escapeHtml(word) + '</span></span>';
  }

  function renderWorkshop(workshop, metrics) {
    document.getElementById("workshop-status").textContent = "";
    document.getElementById("workshop-attention").textContent = workshop.needsAttention
      ? "Needs your attention: a gate is waiting."
      : "Idle — nothing is waiting on you right now.";
    var body = document.querySelector("#metrics-table tbody");
    body.innerHTML = "";
    var types = Object.keys(metrics).sort();
    if (types.length === 0) {
      body.innerHTML = '<tr><td colspan="3" class="empty">No events yet.</td></tr>';
      return;
    }
    for (var i = 0; i < types.length; i++) {
      var t = types[i], m = metrics[t];
      var tr = document.createElement("tr");
      tr.innerHTML = "<td>" + escapeHtml(t) + "</td><td>" + escapeHtml(m.count) + "</td><td>" + escapeHtml(m.lastAt || "") + "</td>";
      body.appendChild(tr);
    }
  }

  // r21 WEB-5 (T037): set from a LIVE push frame only (applyEvent, below) — never from the snapshot, since
  // "notify-worthy" is a fact about a gate's own OPENING moment, not a durable property to show forever.
  var notifyWorthyGateId = null;
  // r21 HITL-1/HITL-2 (T022/T031): per-unit result messages for the steer/allow/refuse forms below —
  // the SAME transient-message pattern moveMessage/evidenceMessage/opinionMessage already use.
  var steerMessage = "";
  var riskyMessage = "";

  function renderFactory(factory) {
    var gateRegion = document.getElementById("gate-region");
    gateRegion.innerHTML = factory.openGates.length
      ? factory.openGates.map(function (g) { return "<p>" + statusPill("wait", "●", "Gate open") + " " + (g.gateId === notifyWorthyGateId ? statusPill("info", "🔔", "notify") + " " : "") + '<a href="#gate-brief-region" data-gate="' + escapeHtml(g.gateId) + '">' + escapeHtml(g.gateKey) + " (" + escapeHtml(g.gateId) + ")</a></p>"; }).join("")
      : statusPill("ok", "✓", "No gate waiting");
    var stepRegion = document.getElementById("step-region");
    if (!factory.runningStep) {
      stepRegion.textContent = "Nothing is running right now.";
    } else {
      var step = factory.runningStep;
      var html = factory.running.filter(function (r) { return r !== step; }).map(function (r) { return "<p>Running: " + escapeHtml(r.label) + " (unit " + escapeHtml(r.unit) + ")</p>"; }).join("") + "Running: " + escapeHtml(step.label) + " (unit " + escapeHtml(step.unit) + ")";
      if (step.awaitingApproval) {
        // HITL-2: a risky call never executes blind — allow/refuse is the ONLY control offered here, never a silent default.
        html += '<form class="move-form" id="risky-form">' +
          statusPill("wait", "●", "awaiting approval: " + step.awaitingApproval.tool) +
          '<input type="hidden" name="unit" value="' + escapeHtml(step.unit) + '">' +
          '<input type="hidden" name="callId" value="' + escapeHtml(step.awaitingApproval.callId) + '">' +
          '<input type="hidden" name="tool" value="' + escapeHtml(step.awaitingApproval.tool) + '">' +
          '<button class="button button--primary" type="submit" name="decision" value="allow">Allow</button>' +
          '<button class="button button--secondary" type="submit" name="decision" value="refuse">Refuse</button>' +
          (riskyMessage ? '<span role="status">' + escapeHtml(riskyMessage) + "</span>" : "") +
          "</form>";
      } else if (step.label.indexOf("judge:") !== 0) {
        // HITL-1 (constitution I): a judge step is never rendered here — `label`'s own "judge:<gate>:<round>"
        // shape (walk.ts's own unit-role naming) is the ONE signal available; no new backend field was needed.
        html += '<form class="move-form" id="steer-form">' +
          '<input type="hidden" name="unit" value="' + escapeHtml(step.unit) + '">' +
          '<label>Steer<input type="text" name="text" placeholder="a short message"></label>' +
          '<button class="button button--primary" type="submit">Send</button>' +
          (steerMessage ? '<span role="status">' + escapeHtml(steerMessage) + "</span>" : "") +
          "</form>";
      }
      stepRegion.innerHTML = html;
      var riskyForm = document.getElementById("risky-form");
      if (riskyForm) riskyForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var form = ev.target;
        var decision = (ev.submitter && ev.submitter.value) || "allow";
        riskyMessage = "deciding…";
        renderFactory(currentFactory);
        kiln.raw("/unit/decide-risky", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ unit: Number(form.unit.value), callId: form.callId.value, tool: form.tool.value, decision: decision }),
        }).then(function (r) { return r.json(); }).then(function (outcome) {
          riskyMessage = outcome.status === "accepted" ? "" : "refused: " + (outcome.reason || JSON.stringify(outcome));
          renderFactory(currentFactory);
        }).catch(function () { riskyMessage = "could not reach the server."; renderFactory(currentFactory); });
      });
      var steerForm = document.getElementById("steer-form");
      if (steerForm) steerForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var form = ev.target;
        var text = form.text.value.trim();
        if (!text) return;
        steerMessage = "sending…";
        renderFactory(currentFactory);
        kiln.raw("/unit/steer", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ unit: Number(form.unit.value), text: text }),
        }).then(function (r) { return r.json(); }).then(function (outcome) {
          steerMessage = outcome.status === "accepted" ? "sent." : "refused: " + (outcome.reason || JSON.stringify(outcome));
          renderFactory(currentFactory);
        }).catch(function () { steerMessage = "could not reach the server."; renderFactory(currentFactory); });
      });
    }
    var list = document.getElementById("up-next-list");
    list.innerHTML = "";
    if (!factory.upNext || factory.upNext.length === 0) {
      list.innerHTML = '<li class="empty">Nothing queued.</li>';
    } else {
      for (var i = 0; i < factory.upNext.length; i++) {
        var li = document.createElement("li");
        li.className = "card";
        li.textContent = factory.upNext[i].label;
        list.appendChild(li);
      }
    }
  }

  // S2 Needs you (r20, DIR-6): the three sections, re-fetched from /needs (never re-folded client-side —
  // "worth knowing" is a server-side projection of the read model, FR-005/022 same discipline as the brief
  // above) whenever a real committed event could have changed the open-gate set or the settled history.
  var needsEmptyText = { "waiting-on-you": "Nothing is waiting on you.", suggestions: "No suggestions right now.", "worth-knowing": "Nothing new to report." };

  // r58 (quick patch): "waited" text from the real waitingSince (ms epoch) — the SAME field /needs already
  // returns, never a fabricated duration. Matches the approved design's own "waited 40 min"/"waited 2 h"/
  // "waited 1 day" wording at three granularities; anything under a minute reads "waited <1 min".
  function waitedText(waitingSinceMs) {
    var ms = Date.now() - waitingSinceMs;
    var mins = Math.floor(ms / 60000);
    if (mins < 1) return "waited <1 min";
    if (mins < 60) return "waited " + mins + " min";
    var hours = Math.floor(mins / 60);
    if (hours < 24) return "waited " + hours + " h";
    return "waited " + Math.floor(hours / 24) + " day" + (Math.floor(hours / 24) === 1 ? "" : "s");
  }

  // r35 T041 (FR-061): a person's own spike. The command is shown whole and as text; the decision is made on the spike's page, where everything about it stands.
  function benchLine(b) {
    return (b.command ? '<pre class="bench-command">' + escapeHtml(b.command) + "</pre>" : "") + '<p class="gate-card__meta">' + escapeHtml(b.about) + '</p><p class="gate-card__meta">Only you see this.' + (b.command ? " You decide on the spike’s page." : "") + '</p><div class="gate-card__footer"><a class="button button--quiet" href="bench#/spike/' + encodeURIComponent(b.spike) + '">' + (b.command ? "Read and decide" : "Open the spike") + "</a></div>";
  }
  /** r54 (FR-010): a reminder from the Feed leads to its item, not to a command. */
  function fedLine(text) { var m = /^(From your feed: [\s\S]*) \(kiln feed item --id ([0-9a-f-]+)\)$/.exec(text); return m ? escapeHtml(m[1]) + ' <a href="/feed#/item/' + m[2] + '">Open it in the Feed</a>' : escapeHtml(text); }
  function renderNeeds(items) {
    var bySection = { "waiting-on-you": [], suggestions: [], "worth-knowing": [] };
    items.forEach(function (i) { (bySection[i.section] || bySection.suggestions).push(i); });
    var openGate = function (id) { return currentFactory.openGates.some(function (g) { return g.gateId === id; }); };
    var waiting = document.getElementById("needs-waiting");
    var waitingRows = bySection["waiting-on-you"];
    waiting.innerHTML = !waitingRows.length ? '<p class="empty-state">' + escapeHtml(needsEmptyText["waiting-on-you"]) + "</p>" :
      waitingRows.map(function (i) {
        // r58: "Open gate brief" only when this item IS the one gate this single-page app can actually
        // open (the live gate rendered in Gate brief below) — never a link to a brief this page has no
        // way to show, and never a fabricated "kind" badge (Gate/Policy stop/Question) the real
        // NeedsYouItem shape (packages/durable/src/types.ts) does not carry.
        var openLink = i.gateId && openGate(i.gateId) ? '<div class="gate-card__footer"><a class="button button--quiet" href="#gate-brief-region" data-gate="' + escapeHtml(i.gateId) + '">Open gate brief</a></div>' : i.proposalId ? '<div class="gate-card__footer"><a class="button button--quiet" href="concepts#/proposal/' + encodeURIComponent(i.proposalId) + '">Read and decide</a></div>' : i.conceptId ? '<div class="gate-card__footer"><a class="button button--quiet" href="concepts#/c/' + encodeURIComponent(i.conceptId) + '/shared">Read the draft</a></div>' : "";
        return '<div class="card gate-card">' +
          '<div class="gate-card__top">' + statusPill("wait", "●", "Waiting for you") +
          '<span class="gate-card__waited">' + escapeHtml(waitedText(i.waitingSince)) + '</span></div>' +
          '<p class="gate-card__question">' + escapeHtml(i.headline) + '</p>' +
          (i.blocks ? '<p class="gate-card__meta">blocks: ' + escapeHtml(i.blocks) + '</p>' : "") +
          (i.bench ? benchLine(i.bench) : openLink) + "</div>";
      }).join("");

    ["suggestions", "worth-knowing"].forEach(function (section) {
      var el = document.getElementById(section === "suggestions" ? "needs-suggestions" : "needs-worth-knowing");
      var rows = bySection[section];
      el.innerHTML = !rows.length ? '<p class="empty-state">' + escapeHtml(needsEmptyText[section]) + "</p>" :
        rows.map(function (i) {
          return '<div class="card note-card"><h3>' + fedLine(i.headline) + "</h3>" + (i.blocks ? "<p>blocks: " + escapeHtml(i.blocks) + "</p>" : "") + "</div>";
        }).join("");
    });
  }

  // r35 T045 (FR-066): a person's own focus. It holds back notices; the list below is always whole.
  function focusAct(fields) { return kiln.raw("/bench/act", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.assign({ command: "note settings" }, fields)) }).then(fetchNeeds); }
  function fetchFocus() {
    return kiln.raw("/bench/focus").then(function (r) { return r.ok ? r.json() : null; }).then(function (f) {
      var out = document.getElementById("focus-region"); if (!f) { out.innerHTML = ""; return; }
      var had = document.activeElement && out.contains(document.activeElement), open = out.querySelector("details") && out.querySelector("details").open;
      var list = "<ul>" + f.held.map(function (x) { var to = { research: "bench#/research/", spike: "bench#/spike/" }[x.where.kind]; return "<li>" + (to ? '<a href="' + to + encodeURIComponent(x.where.id) + '">' + escapeHtml(x.text) + "</a>" : x.where.kind === "suggestions" ? '<a href="bench">' + escapeHtml(x.text) + "</a>" : escapeHtml(x.text)) + "</li>"; }).join("") + "</ul>";
      out.innerHTML = f.on
        ? '<div class="card note-card"><h3>Focus is on</h3><p>Since ' + escapeHtml(new Date(f.since).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })) + ". Judged gates and policy stops still reach you.</p>" + (f.held.length ? "<details" + (open ? " open" : "") + "><summary>" + f.held.length + (f.held.length === 1 ? " notice is" : " notices are") + " held back</summary>" + list + "</details>" : "<p>Nothing is held back.</p>") + '<div><button class="button button--secondary" type="button" data-focus="off">End focus</button></div></div>'
        : (f.held.length ? '<div class="card note-card"><h3>While you were working</h3>' + list + '<div><button class="button button--quiet" type="button" data-focus="seen">I have seen it</button></div></div>' : "") + '<button class="button button--quiet" type="button" data-focus="on">Turn focus on</button>';
      if (had && out.querySelector("[data-focus]")) out.querySelector("[data-focus]").focus();
    }).catch(function () { /* the list stands without it */ });
  }
  document.getElementById("focus-region").addEventListener("click", function (e) { var b = e.target.closest("[data-focus]"); if (b) focusAct(b.getAttribute("data-focus") === "seen" ? { focusSeen: true } : { focus: b.getAttribute("data-focus") === "on" }); });

  function fetchNeeds() {
    var order = document.getElementById("needs-order-select").value;
    kiln.raw("/needs?order=" + encodeURIComponent(order))
      .then(function (r) { return r.json(); })
      .then(renderNeeds).then(fetchFocus)
      .catch(function () { /* the brief/workshop regions already report a lost connection */ });
  }
  document.getElementById("needs-order-select").addEventListener("change", fetchNeeds);

  var currentWorkshop = { needsAttention: false };
  var currentFactory = { openGates: [], running: [], liveGate: null, runningStep: null, upNext: [] };
  var currentMetrics = {};

  // S6 Gate brief (r20): the brief is ALWAYS re-fetched from /gate — never re-folded client-side from SSE
  // frames the way the workshop/factory regions above are, since the ten-part shape is assembled server-side
  // from the real record on every read (FR-002/003) and must never be a second, independently-derived copy.
  var currentGateId = null;
  var briefPartLabels = [
    ["orientation", "1. Orientation"], ["decision", "2. The decision"], ["work", "3. The work"],
    ["yardstick", "4. The yardstick"], ["evidence", "5. The evidence"], ["risks", "6. Risks and open issues"],
    ["provenance", "7. Provenance"], ["history", "8. History"], ["options", "9. The options"], ["otherActions", "10. Other actions"],
  ];
  var moveMessage = "";
  // code review finding: the browser used to render "10. Other actions" as raw JSON only — no control existed
  // anywhere in the browser to actually request evidence or ask KILN's opinion (BRIEF-6, T042/T045). These two
  // stay visually separate (own <h4>, own message, own result area) — an opinion is never blended into the
  // evidence region above it (contracts/more-evidence.md "No recommendation, ever").
  var evidenceMessage = "";
  var opinionMessage = "";
  var opinionResult = null;
  // r21 GATE-4 (T016): {feature, specGateId} right after an approve-at-Specification commits — the SAME
  // actor who just approved it is the only one allowed to arm (contracts/delegation.md), so the prompt is
  // offered immediately, in the same breath, rather than asking the person to go find the control again.
  var armPrompt = null;
  var armMessage = "";
  var disarmMessage = "";

  // r21 (constitution VII, T016): "delegated" is never fabricated — it is read directly off a REAL
  // `decidedBy` the brief itself already carries (`delegation:<feature>`), never inferred or guessed.
  function delegatedBadge(decidedBy) {
    return typeof decidedBy === "string" && decidedBy.indexOf("delegation:") === 0
      ? " " + statusPill("delegated", "🤖", "delegated") : "";
  }

  // r56 (FR-005): the pages of the knowledge base that a brief names, each with its labels; they open on the Knowledge screen
  function knowledgeLinks(labels) {
    var pages = Object.keys(labels); if (!pages.length) return "";
    return "<h4>Pages of the knowledge base</h4><ul>" + pages.map(function (page) {
      var base = (/^(factory|workshop|team):/.exec(page) || [0, "factory"])[1], name = page.replace(/^[a-z]+:/, "").replace(/^pages\//, "").replace(/\.md$/, "");
      return '<li><a href="knowledge#' + base + "/" + name.split("/").map(encodeURIComponent).join("/") + '">' + escapeHtml(name) + "</a> (" + escapeHtml(labels[page]) + ")</li>";
    }).join("") + "</ul>";
  }

  // r35 (FR-050 to FR-055): what speaks for the planned features. For the gate brief and the Roadmap page. It recommends no move, and nothing here starts any work.
  var readinessPill = { ready: ["ok", "✓", "Ready"], thin: ["wait", "◷", "Thin"], unknown: ["neutral", "–", "Unknown"] };
  function pageLink(ref, title) { return '<a href="' + (ref.indexOf("shared/") === 0 ? "bench#/" : "knowledge#") + ref.split("/").map(encodeURIComponent).join("/") + '">' + escapeHtml(title) + "</a>"; }
  function dayOf(at) { return escapeHtml(new Date(at).toISOString().slice(0, 10)); }
  function evidenceHtml(e) {
    return "<li>" + pageLink(e.ref, e.title) + " (" + escapeHtml(e.labels || "the page is gone") + ")<br>" + escapeHtml(e.says) +
      (e.flags || []).map(function (f) { return "<br>" + escapeHtml(f); }).join("") + (e.why ? "<br>It does not count towards “ready”: " + escapeHtml(e.why) : "") + "</li>";
  }
  function roadmapEvidenceHtml(e, live) {
    if (e.problem || e.error) return '<p class="empty">' + escapeHtml(e.problem || e.error) + ". This stops no decision.</p>";
    var html = e.features.length ? "" : '<p class="empty">No planned feature waits.</p>';
    e.features.forEach(function (x, i) {
      var pill = readinessPill[x.readiness.word] || readinessPill.unknown, open = x.assumptions.filter(function (a) { return !a.proven; });
      html += '<div class="numbered-item"><span class="numbered-item__index">' + (i + 1) + '</span><div class="numbered-item__body"><strong>' + escapeHtml(x.name) + "</strong>" + statusPill(pill[0], pill[1], pill[2]) +
        "<p>" + escapeHtml(x.readiness.because) + "</p><p>" + escapeHtml(x.from) + "</p>" +
        (x.evidence.length ? "<h4>Evidence</h4><ul>" + x.evidence.map(evidenceHtml).join("") + "</ul>" : "") +
        (open.length ? "<h4>Unproven assumptions</h4><ul>" + open.map(function (a) { return "<li>" + escapeHtml(a.text) + "</li>"; }).join("") + "</ul>" : "") +
        (x.evidence.some(function (y) { return y.spike; }) ? "<p>The spike’s code is not taken over.</p>" : "") +
        (x.offers ? "<p>" + escapeHtml(x.offers.say) + ' Nothing starts by itself.</p><p class="bench-links" data-ask="' + escapeHtml(x.offers.ask) + '"><a class="button button--secondary" href="bench#/ask">Research this</a> <a class="button button--secondary" href="bench#/start' + (x.offers.candidate ? "/candidate/" + encodeURIComponent(x.offers.candidate) : "") + '">Try it in a spike</a></p>' : "") + "</div></div>";
    });
    html += "<h4>" + (e.learned.since === null ? "Learned so far (this gate was never approved)" : "Learned since your last approval, on " + dayOf(e.learned.since)) + "</h4>" +
      (e.learned.pages.length ? "<ul>" + e.learned.pages.map(function (p) { return "<li>" + pageLink(p.ref, p.title) + " (" + escapeHtml(p.labels) + "), " + dayOf(p.at) + "</li>"; }).join("") + "</ul>" + (e.learned.more ? "<p>and " + e.learned.more + " more</p>" : "") : '<p class="empty">Nothing.</p>');
    if (e.corrections.length) {
      html += "<h4>Speaks against a planned feature</h4>" + e.corrections.map(function (c) {
        return '<div class="card note-card"><p><strong>' + escapeHtml(c.name) + "</strong>: " + escapeHtml(c.why) + "</p><p>" + pageLink(c.ref, c.title) + ". Marked by " + escapeHtml(c.by) + " on " + dayOf(c.at) + ". The roadmap has not changed.</p>" +
          (live ? '<form class="move-form correction-form" data-id="' + escapeHtml(c.id) + '"><label>Why it no longer applies<input type="text" name="because" maxlength="500" required></label><button class="button button--secondary" type="submit">No longer applies</button><span role="status"></span></form>' : "") + "</div>";
      }).join("");
    }
    return html + "<p>" + escapeHtml(e.note) + "</p>";
  }
  // r35 T042: the question goes with a link to the Bench in this tab's own storage, never in an address
  document.addEventListener("click", function (e) { var at = e.target.closest && e.target.closest(".bench-links a"); if (at) try { sessionStorage.setItem("kiln_text:bench-ask", JSON.stringify(at.parentNode.getAttribute("data-ask"))); } catch (x) { /* no storage: it is asked for there */ } });
  function beganWithHtml(b) {
    if (b.problem) return '<p class="empty">' + escapeHtml(b.problem) + ". This stops no decision.</p>";
    return "<ul>" + b.reports.map(evidenceHtml).join("") + "</ul><p>" + escapeHtml(b.note) + "</p>";
  }

  // r35 (FR-065): pages from work that was linked to this gate, and what one could look into. Nothing starts by itself.
  function forGateHtml(b) {
    if (b.problem) return '<p class="empty">' + escapeHtml(b.problem) + ". This stops no decision.</p>";
    return (b.linked.length ? "<ul>" + b.linked.map(evidenceHtml).join("") + "</ul>" : "") + (b.look.length ? "<h4>Look into this first</h4>" + b.look.map(function (x) {
      return '<div class="card note-card"><p>' + (x.ref ? pageLink(x.ref, x.text) : escapeHtml(x.text)) + "<br>" + escapeHtml(x.why) + '</p><p class="bench-links" data-ask="' + escapeHtml(x.ask) + '"><a class="button button--quiet" href="bench#/ask">Research this</a></p></div>';
    }).join("") + "<p>" + escapeHtml(b.note) + "</p>" : "");
  }

  /** r54 (FR-012): what a person put here. It stands beside the evidence and not in it. */
  function fromFeedHtml(facts) {
    return facts.map(function (f) {
      return "<div><p><strong>" + escapeHtml(f.title || "An item from the Feed") + "</strong></p><p>Put here by " + escapeHtml(String(f.attachedBy).replace(/^human@/, "")) + ", " + dayOf(f.attachedAt) + ". Not checked by KILN, and no judge has seen it. " +
        '<a href="/feed#/item/' + encodeURIComponent(f.itemId) + '">Where it is from</a></p>' + (f.text === undefined ? "<p>Its text was not kept.</p>" : "<details open><summary>What it says</summary><pre>" + escapeHtml(f.text) + "</pre></details>") + "</div>";
    }).join("");
  }
  function renderGateBrief(brief) {
    var region = document.getElementById("gate-brief-region");
    // FR-005: the tab title and the live-view badge above use ONLY the brief's own small `headline` object —
    // never a move control of their own; a move is only ever possible from the full brief rendered here.
    document.title = brief ? "KILN — " + brief.headline.gateKey + " (" + brief.headline.feature + ")" : "KILN";
    if (!brief) { region.innerHTML = '<p class="empty">No gate is open right now.</p>'; renderDelegationRegion(); return; }
    var html = "", known = brief.evidence || {};
    if (known.beganWith) html += '<div class="brief-part"><h3>It began with a spike</h3>' + beganWithHtml(known.beganWith) + "</div>";
    if (known.bench) html += '<div class="brief-part"><h3>From the bench, for this gate</h3>' + forGateHtml(known.bench) + "</div>";
    if (known.fromFeed && known.fromFeed.length) html += '<div class="brief-part"><h3>From the Feed</h3>' + fromFeedHtml(known.fromFeed) + "</div>"; // r54 (FR-012)
    for (var i = 0; i < briefPartLabels.length; i++) {
      var key = briefPartLabels[i][0], label = briefPartLabels[i][1];
      if (key === "options" || key === "otherActions") continue; // rendered as their own forms below, not as raw JSON
      html += '<div class="brief-part"><h3>' + escapeHtml(label) + '</h3>';
      // T016: a visibly distinct marking wherever a gate's own decidedBy names a delegation — never buried
      // inside the raw JSON below it, next to the SAME facts a person would otherwise have to read for it.
      if (key === "provenance" && brief.provenance.priorDeciders && brief.provenance.priorDeciders.length) {
        html += "<p>" + brief.provenance.priorDeciders.map(function (p) { return escapeHtml(p.gateKey) + delegatedBadge(p.decidedBy); }).join(", ") + "</p>";
      }
      if (key === "history" && brief.history.gates && brief.history.gates.length) {
        html += "<p>" + brief.history.gates.filter(function (g) { return g.decidedBy; }).map(function (g) { return escapeHtml(g.gateKey) + delegatedBadge(g.decidedBy); }).join(", ") + "</p>";
      }
      if (key === "evidence" && brief.evidence && brief.evidence.addsToKnowledge) html += knowledgeLinks(brief.evidence.addsToKnowledge.pageLabels || {});
      if (key === "evidence" && known.features) html += "<h4>The planned features, with their evidence</h4>" + roadmapEvidenceHtml(known.features, false);
      html += '<pre>' + escapeHtml(JSON.stringify(brief[key], function (k, v) { return this === brief.evidence && (k === "features" || k === "beganWith" || k === "bench" || k === "fromFeed") ? undefined : v; }, 2)) + "</pre></div>";
    }
    html += '<div class="brief-part"><h3>9. The options</h3>';
    if (brief.options.unavailable && brief.options.unavailable.length) {
      html += '<ul class="unavailable-list">';
      brief.options.unavailable.forEach(function (u) { html += "<li>" + escapeHtml(u.kind) + ": " + escapeHtml(u.reason) + "</li>"; });
      html += "</ul>";
    }
    // r55 (move-bar.md): one button per available move, none pre-selected or pre-focused (FR-021) —
    // replaces the old move dropdown and single "Decide" button; the chosen move is read from
    // `ev.submitter.value` below, the same pattern risky-form's allow/refuse already uses.
    var notesRequiredFor = brief.options.available.filter(function (a) { return a.note === "required"; }).map(function (a) { return a.kind; });
    html += '<form class="move-form" id="move-form">' +
      '<div class="move-bar" role="group" aria-label="Move">' +
      brief.options.available.map(function (a) { return '<button type="submit" name="kind" value="' + escapeHtml(a.kind) + '" class="button button--secondary">' + escapeHtml(a.kind) + "</button>"; }).join("") +
      "</div>" +
      '<label>Note' + (notesRequiredFor.length ? " (required for: " + escapeHtml(notesRequiredFor.join(", ")) + ")" : "") + '<input type="text" name="note"></label>' +
      (moveMessage ? '<span role="status">' + escapeHtml(moveMessage) + "</span>" : "") +
      "</form>";

    html += '<div class="brief-part"><h3>10. Other actions</h3>';
    if (currentGateId) html += '<p><a href="bench#/keep/brief/' + encodeURIComponent(currentGateId) + '">Note this brief</a>: a copy for yourself. It changes nothing here.</p>'; // r35 T042
    var evCost = brief.otherActions && brief.otherActions.requestEvidence;
    html += '<div><h4>Request more evidence</h4>';
    if (evCost && evCost.available) {
      html += '<form class="move-form" id="evidence-form">' +
        '<input type="hidden" name="model" value="' + escapeHtml(evCost.cost.model) + '">' +
        '<label>Workspace<input type="text" name="workspace" placeholder="/path/to/workspace" required></label>' +
        '<button class="button button--primary" type="submit">Request (' + escapeHtml(evCost.cost.model) + ", " + escapeHtml(String(evCost.cost.estimatedUnits)) + " unit)</button>" +
        (evidenceMessage ? '<span role="status">' + escapeHtml(evidenceMessage) + "</span>" : "") +
        "</form>";
    } else {
      html += '<p class="empty">' + escapeHtml((evCost && evCost.why) || "not available for this gate") + "</p>";
    }
    html += "</div>";
    // BRIEF-6: a labelled planner step, kept visually apart from "5. The evidence" above — never a recommended move.
    html += '<div><h4>Ask KILN’s opinion</h4><p class="empty">A separate, labelled note — never a recommended move, never blended into the evidence above.</p>' +
      '<form class="move-form" id="opinion-form">' +
      '<label>Model<input type="text" name="model" placeholder="e.g. gemma4:12b" required></label>' +
      '<label>Workspace<input type="text" name="workspace" placeholder="/path/to/workspace" required></label>' +
      '<button class="button button--primary" type="submit">Ask</button>' +
      (opinionMessage ? '<span role="status">' + escapeHtml(opinionMessage) + "</span>" : "") +
      "</form>";
    if (opinionResult) html += '<div class="brief-part"><h4>KILN’s opinion</h4><pre>' + escapeHtml(opinionResult.text) + "</pre></div>";
    html += "</div></div>";

    region.innerHTML = html;
    document.getElementById("move-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var form = ev.target;
      var kind = ev.submitter && ev.submitter.value;
      var note = form.note.value;
      moveMessage = "deciding…";
      renderGateBrief(brief);
      kiln.raw("/gate/move", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          gateId: brief.headline.gateId, key: "web:" + brief.headline.gateId + ":" + Date.now() + ":" + Math.random().toString(36).slice(2),
          kind: kind, briefRef: brief.briefRef, stateVersion: brief.stateVersion, note: note || undefined,
        }),
      }).then(function (r) { return r.json(); }).then(function (outcome) {
        moveMessage = outcome.status === "committed" ? "committed." : outcome.status === "refused" ? "refused: " + outcome.reason + (outcome.detail ? " — " + outcome.detail : "") : JSON.stringify(outcome);
        // r21 GATE-4 (T016): offered the moment it becomes possible — arming needs an ALREADY-committed
        // approve at Specification (contracts/delegation.md), which this commit, if it succeeded, just was.
        if (outcome.status === "committed" && kind === "approve" && brief.headline.gateKey === "3-spec") {
          armPrompt = { feature: brief.headline.feature, specGateId: brief.headline.gateId };
          armMessage = "";
        }
        fetchBrief();
      }).catch(function () { moveMessage = "could not reach the server."; renderGateBrief(brief); });
    });
    var evidenceForm = document.getElementById("evidence-form");
    if (evidenceForm) evidenceForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var form = ev.target;
      evidenceMessage = "requesting…";
      renderGateBrief(brief);
      kiln.raw("/gate/evidence", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          gateId: brief.headline.gateId, key: "web-evidence:" + brief.headline.gateId + ":" + Date.now() + ":" + Math.random().toString(36).slice(2),
          model: form.model.value, workspace: form.workspace.value,
        }),
      }).then(function (r) { return r.json(); }).then(function (outcome) {
        evidenceMessage = outcome.status === "applied" || outcome.status === "repeat" ? "granted." : outcome.status === "refused" ? "refused: " + outcome.reason + (outcome.detail ? " — " + outcome.detail : "") : JSON.stringify(outcome);
        fetchBrief();
      }).catch(function () { evidenceMessage = "could not reach the server."; renderGateBrief(brief); });
    });
    var opinionForm = document.getElementById("opinion-form");
    if (opinionForm) opinionForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var form = ev.target;
      opinionMessage = "asking…";
      renderGateBrief(brief);
      kiln.raw("/gate/opinion", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          gateId: brief.headline.gateId, key: "web-opinion:" + brief.headline.gateId + ":" + Date.now() + ":" + Math.random().toString(36).slice(2),
          model: form.model.value, workspace: form.workspace.value,
        }),
      }).then(function (r) { return r.json(); }).then(function (outcome) {
        if (outcome.status === "asked") { opinionMessage = ""; opinionResult = outcome.opinion; } else { opinionMessage = "refused: " + outcome.reason + (outcome.detail ? " — " + outcome.detail : ""); }
        renderGateBrief(brief);
      }).catch(function () { opinionMessage = "could not reach the server."; renderGateBrief(brief); });
    });
    renderDelegationRegion();
  }

  // r21 GATE-4 (T016): the arm follow-up (only right after approving Specification) and a general disarm
  // control, scoped to whichever feature is currently in view (the open gate's own, or the just-armed one) —
  // kept OUTSIDE gate-brief-region (see that div's own comment) so a gate auto-advancing past it, or settling
  // entirely, never wipes out a prompt that is still the person's own very next, relevant choice.
  function renderDelegationRegion() {
    var region = document.getElementById("delegation-region");
    var feature = (armPrompt && armPrompt.feature) || (function () {
      var m = currentGateId && /^gate:([^:]+):/.exec(currentGateId);
      return m ? m[1] : null;
    })();
    var html = "";
    if (armPrompt) {
      html += '<div class="brief-part"><h4>Arm the unattended tail?</h4>' +
        '<p class="empty">Work plan through Documentation will auto-cross while clean; any judge\'s objection, or disarming, stops it for good.</p>' +
        '<form class="move-form" id="arm-form">' +
        '<label><input type="checkbox" name="mergeIncluded"> include Merge too</label>' +
        '<button class="button button--primary" type="submit">Arm</button>' +
        '<button class="button button--secondary" type="button" id="arm-dismiss">Not now</button>' +
        (armMessage ? '<span role="status">' + escapeHtml(armMessage) + "</span>" : "") +
        "</form></div>";
    }
    if (feature) {
      html += '<div class="brief-part"><form class="move-form" id="disarm-form">' +
        '<button class="button button--primary" type="submit">Disarm the unattended tail (feature: ' + escapeHtml(feature) + ")</button>" +
        (disarmMessage ? '<span role="status">' + escapeHtml(disarmMessage) + "</span>" : "") +
        "</form></div>";
    }
    region.innerHTML = html;
    var armForm = document.getElementById("arm-form");
    if (armForm) armForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var mergeIncluded = ev.target.mergeIncluded.checked;
      armMessage = "arming…";
      renderDelegationRegion();
      kiln.raw("/gate/delegate/arm", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ feature: armPrompt.feature, specGateId: armPrompt.specGateId, key: "web-arm:" + armPrompt.specGateId + ":" + Date.now(), mergeIncluded: mergeIncluded }),
      }).then(function (r) { return r.json(); }).then(function (outcome) {
        if (outcome.status === "applied" || outcome.status === "repeat") { armPrompt = null; armMessage = ""; }
        else armMessage = "refused: " + (outcome.reason || JSON.stringify(outcome)) + (outcome.detail ? " — " + outcome.detail : "");
        renderDelegationRegion();
      }).catch(function () { armMessage = "could not reach the server."; renderDelegationRegion(); });
    });
    var dismiss = document.getElementById("arm-dismiss");
    if (dismiss) dismiss.addEventListener("click", function () { armPrompt = null; armMessage = ""; renderDelegationRegion(); });
    var disarmForm = document.getElementById("disarm-form");
    if (disarmForm) disarmForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      disarmMessage = "disarming…";
      renderDelegationRegion();
      kiln.raw("/gate/delegate/disarm", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ feature: feature, key: "web-disarm:" + feature + ":" + Date.now() }),
      }).then(function (r) { return r.json(); }).then(function (outcome) {
        disarmMessage = outcome.status === "applied" || outcome.status === "repeat" ? "disarmed." : "refused: " + (outcome.reason || JSON.stringify(outcome)) + (outcome.detail ? " — " + outcome.detail : "");
        renderDelegationRegion();
      }).catch(function () { disarmMessage = "could not reach the server."; renderDelegationRegion(); });
    });
  }

  function fetchBrief() {
    if (!currentGateId) { renderGateBrief(null); return; }
    kiln.raw("/gate?id=" + encodeURIComponent(currentGateId))
      .then(function (r) { return r.json(); })
      .then(function (brief) { moveMessage = ""; renderGateBrief(brief); })
      .catch(function () { renderGateBrief(null); });
  }

  function applyEvent(e) {
    // a direct, honest re-fold mirroring server/src/read-model.ts's own fold() — the browser never guesses
    // at state between pushes; every live frame is itself a real, cataloged event.
    var m = currentMetrics[e.type] || { count: 0, lastAt: null };
    m.count += 1; m.lastAt = e.time;
    currentMetrics[e.type] = m;
    var f = currentFactory, unit = e.data && e.data.unit !== undefined ? String(e.data.unit) : null, without = function (list) { return list.filter(function (u) { return u.unit !== unit; }); }, runs = f.running.find(function (u) { return u.unit === unit; });
    if (e.type === "gate.opened") {
      f.openGates = f.openGates.filter(function (g) { return g.gateId !== e.subject; }).concat({ gateId: e.subject, gateKey: e.data.gateKey });
      // r21 WEB-5 (T037): information only — a LIVE push's own `notifyWorthy` marking (sse.ts), never a
      // decision and never re-derived client-side; a reconnect's plain snapshot never carries it (by design).
      notifyWorthyGateId = e.notifyWorthy ? e.subject : notifyWorthyGateId;
    }
    else if (e.type === "gate.settled" || e.type === "gate.withdrawn") { f.openGates = f.openGates.filter(function (g) { return g.gateId !== e.subject; }); if (notifyWorthyGateId === e.subject) notifyWorthyGateId = null; }
    else if (e.type === "unit.queued") f.upNext.push({ unit: unit, label: e.data.label });
    else if (e.type === "unit.started") { f.running = without(f.running).concat({ unit: unit, label: e.data.label }); f.upNext = without(f.upNext); }
    else if (e.type === "unit.settled" || e.type === "unit.failed" || e.type === "unit.aborted") { f.running = without(f.running); f.upNext = without(f.upNext); }
    else if (e.type === "tool-approval.requested") { if (runs) runs.awaitingApproval = { callId: e.data.callId, tool: e.data.tool }; }
    else if (e.type === "tool-approval.decided") { if (runs) delete runs.awaitingApproval; }
    newest();
    renderWorkshop(currentWorkshop, currentMetrics);
    renderFactory(currentFactory);
    // S6 (FR-024/constitution IX): re-fetch the brief ONLY when a real committed event could have changed it
    // — a different gate is now open, or this same event belongs to the gate currently shown — never a timer.
    // the brief that is read stays, also when another gate opens
    if (!stillOpen()) { currentGateId = currentFactory.liveGate ? currentFactory.liveGate.gateId : null; fetchBrief(); }
    else if (e.subject === currentGateId) fetchBrief();
    // S2 (FR-024): re-fetch Needs you only on an event that could change what it shows — a gate opening,
    // settling or being withdrawn — never a timer, never a reshuffle from idle time alone.
    if (e.type === "gate.opened" || e.type === "gate.settled" || e.type === "gate.withdrawn") fetchNeeds();
  }

  function stillOpen() { return currentFactory.openGates.some(function (g) { return g.gateId === currentGateId; }); }
  /** What waits for a person's word goes first. */
  function newest() { var f = currentFactory; f.liveGate = f.openGates.at(-1) || null; f.runningStep = f.running.find(function (u) { return u.awaitingApproval; }) || f.running.at(-1) || null; currentWorkshop.needsAttention = f.openGates.length > 0; }
  document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("[data-gate]"); if (a && a.getAttribute("data-gate") !== currentGateId) { currentGateId = a.getAttribute("data-gate"); fetchBrief(); } });
  kiln.watch(function (f) { var me = f.factories.find(function (x) { return x.id === kiln.factory; }); if (me) document.getElementById("factory-name").textContent = me.name; });
  kiln.follow("/events", {
    snapshot: function (snap) {
      currentWorkshop = snap.workshop; currentFactory = snap.factory; currentMetrics = snap.metrics; newest();
      renderWorkshop(currentWorkshop, currentMetrics);
      renderFactory(currentFactory);
      if (!stillOpen()) currentGateId = currentFactory.liveGate ? currentFactory.liveGate.gateId : null;
      fetchBrief();
      fetchNeeds();
    },
    message: applyEvent,
    broken: function () { document.getElementById("workshop-status").textContent = "reconnecting…"; },
  });

  document.getElementById("feature-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = document.getElementById("feature-name").value.trim();
    var out = document.getElementById("feature-result");
    if (!name) { out.innerHTML = '<p class="empty">Enter a feature name.</p>'; return; }
    kiln.raw("/feature?name=" + encodeURIComponent(name))
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data.found) { out.innerHTML = '<p class="empty">No history recorded for "' + escapeHtml(name) + '".</p>'; return; }
        var html = "<h3>Gates</h3><ol class=\"gate-rail\">";
        // r55 (gate-rail.md): one dot per gate, shaped and worded by that gate's own decision state —
        // the same statusPill() every other status in the page already uses, never a plain text row.
        data.gates.forEach(function (g) {
          var delegated = typeof g.decidedBy === "string" && g.decidedBy.indexOf("delegation:") === 0;
          var role = delegated ? "delegated" : g.decision === "approve" ? "ok" : g.decision === "reject" ? "danger" : "wait";
          var glyph = delegated ? "🤖" : role === "ok" ? "✓" : role === "danger" ? "✗" : "●";
          var word = g.gateKey + ": " + (g.decision || "open") + (g.decidedBy ? " — " + g.decidedBy : "");
          html += "<li>" + statusPill(role, glyph, word) + "</li>";
        });
        html += "</ol><h3>Steps</h3><ol>";
        data.steps.forEach(function (s) { html += "<li>" + escapeHtml(s.label) + ": " + escapeHtml(s.status) + "</li>"; });
        html += "</ol>";
        out.innerHTML = html;
      })
      .catch(function () { out.innerHTML = '<p class="empty">Could not reach the server.</p>'; });
  });

  // r21 WEB-5 (T037): replaces the person's own preference set wholesale (contracts/notifications.md) —
  // there is no read route for the current set (setNotifyPrefs's own "wholesale, not merged" shape makes one
  // unnecessary for this control), so the field simply starts empty each time, same as a short preference
  // form would on any page with no account-wide settings store.
  document.getElementById("notify-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var form = ev.target;
    var gates = form.gates.value.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    var msg = document.getElementById("notify-message");
    msg.textContent = "saving…";
    kiln.raw("/notify/set-prefs", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ notifyOn: gates }),
    }).then(function (r) { return r.json(); }).then(function (outcome) {
      msg.textContent = outcome.status === "applied" ? "saved." : "refused: " + (outcome.reason || JSON.stringify(outcome));
    }).catch(function () { msg.textContent = "could not reach the server."; });
  });

  // S7 Roadmap (r22). A minimal, functional region — real data through real routes, no design polish (r55).
  function postRoadmap(path, body) {
    return kiln.raw(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(function (r) { return r.json(); });
  }
  function refreshRoadmapBrief() {
    kiln.raw("/roadmap/brief").then(function (r) { return r.json(); }).then(function (brief) {
      var out = document.getElementById("roadmap-brief-region");
      out.innerHTML = "<pre>" + escapeHtml(JSON.stringify(brief, null, 1)) + "</pre>";
    }).catch(function () { document.getElementById("roadmap-brief-region").innerHTML = '<p class="empty">Could not reach the server.</p>'; });
  }
  function refreshRoadmap() {
    kiln.raw("/roadmap").then(function (r) { return r.json(); }).then(function (state) {
      var rows = state.rows || [];
      var rowsOut = document.getElementById("roadmap-rows-region");
      if (rows.length === 0) {
        rowsOut.innerHTML = '<p class="empty">No roadmap rows yet.</p>';
      } else {
        var html = "<table><thead><tr><th>Id</th><th>Short</th><th>Deps</th><th>Origin</th><th>Pinned</th><th></th></tr></thead><tbody>";
        rows.forEach(function (row) {
          html += "<tr><td>" + escapeHtml(row.id) + "</td><td>" + escapeHtml(row.short || "") + "</td><td>" + escapeHtml((row.deps || []).join(", ")) + "</td><td>" + escapeHtml(row.origin || "") + "</td><td>" + (row.pinned ? "yes" : "no") +
            '</td><td><button type="button" class="button button--secondary roadmap-pin-toggle" data-row-id="' + escapeHtml(row.id) + '" data-pinned="' + (row.pinned ? "1" : "0") + '">' + (row.pinned ? "Unpin" : "Pin") + "</button></td></tr>";
        });
        html += "</tbody></table>";
        rowsOut.innerHTML = html;
        rowsOut.querySelectorAll(".roadmap-pin-toggle").forEach(function (btn) {
          btn.addEventListener("click", function () {
            postRoadmap("/roadmap/row", { rowId: btn.getAttribute("data-row-id"), pinned: btn.getAttribute("data-pinned") !== "1" }).then(refreshRoadmap);
          });
        });
      }
      var versions = state.versions || [];
      var versionsOut = document.getElementById("roadmap-versions-region");
      if (versions.length === 0) {
        versionsOut.innerHTML = '<p class="empty">No roadmap versions yet.</p>';
      } else {
        var vHtml = "<table><thead><tr><th>Version</th><th>Result</th><th>Produced by</th><th>Coverage</th></tr></thead><tbody>";
        versions.slice().reverse().forEach(function (v) {
          var uncovered = (v.coverage || []).reduce(function (n, c) { return n + (c.uncovered || []).length; }, 0);
          vHtml += "<tr><td>" + escapeHtml(v.versionId) + "</td><td>" + escapeHtml((v.checked && v.checked.result) || "") + "</td><td>" + escapeHtml((v.producedBy && v.producedBy.kind) || "") + "</td><td>" + uncovered + " step(s) uncovered</td></tr>";
        });
        vHtml += "</tbody></table>";
        versionsOut.innerHTML = vHtml;
      }
    }).catch(function () {
      document.getElementById("roadmap-rows-region").innerHTML = '<p class="empty">Could not reach the server.</p>';
      document.getElementById("roadmap-versions-region").innerHTML = "";
    });
  }
  function sendCorrection(form, body) {
    var msg = form.querySelector("[role=status]"); msg.textContent = "saving…";
    postRoadmap("/roadmap/act", body).then(function (r) { if (r.error) { msg.textContent = r.error; return; } msg.textContent = "saved."; form.reset(); refreshEvidence(); }).catch(function () { msg.textContent = "could not reach the server."; });
  }
  function refreshEvidence() {
    var out = document.getElementById("roadmap-evidence-region");
    kiln.raw("/roadmap/evidence").then(function (r) { return r.json(); }).then(function (e) {
      out.innerHTML = roadmapEvidenceHtml(e, true);
      out.querySelectorAll(".correction-form").forEach(function (form) {
        form.addEventListener("submit", function (ev) { ev.preventDefault(); sendCorrection(form, { command: "settle", id: form.getAttribute("data-id"), because: form.because.value }); });
      });
    }).catch(function () { out.innerHTML = '<p class="empty">Could not reach the server.</p>'; });
  }
  document.getElementById("roadmap-correction-form").addEventListener("submit", function (ev) {
    ev.preventDefault(); var form = ev.target;
    sendCorrection(form, { command: "flag", row: form.row.value.trim(), page: form.page.value.trim(), because: form.because.value });
  });
  refreshRoadmapBrief();
  refreshRoadmap();
  refreshEvidence();

  document.getElementById("roadmap-brief-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var form = ev.target;
    var msg = document.getElementById("roadmap-brief-message");
    msg.textContent = "saving…";
    var body = {
      goals: form.goals.value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean),
      mustNots: form.mustNots.value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean),
    };
    postRoadmap("/roadmap/brief", body).then(function (result) {
      msg.textContent = result.ok ? "saved." : "refused: " + JSON.stringify(result.faults);
      refreshRoadmapBrief();
    }).catch(function () { msg.textContent = "could not reach the server."; });
  });
  document.getElementById("roadmap-row-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var form = ev.target;
    var msg = document.getElementById("roadmap-row-message");
    msg.textContent = "saving…";
    var deps = form.deps.value.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    postRoadmap("/roadmap/row", { rowId: form.rowId.value, short: form.short.value, deps: deps }).then(function (outcome) {
      msg.textContent = outcome.status === "applied" ? "saved." : "refused: " + (outcome.reason || JSON.stringify(outcome));
      refreshRoadmap();
    }).catch(function () { msg.textContent = "could not reach the server."; });
  });
  document.getElementById("roadmap-shape-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var form = ev.target;
    var msg = document.getElementById("roadmap-shape-message");
    msg.textContent = "asking the planner…";
    postRoadmap("/roadmap/shape", { key: "shape-" + Date.now(), model: form.model.value, workspace: form.workspace.value, tier: form.tier.value, sessionId: "web-session" }).then(function (result) {
      msg.textContent = JSON.stringify(result);
      refreshRoadmap();
    }).catch(function () { msg.textContent = "could not reach the server."; });
  });
  document.getElementById("roadmap-ask-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var form = ev.target;
    var msg = document.getElementById("roadmap-ask-message");
    msg.textContent = "asking…";
    postRoadmap("/roadmap/ask", { sessionId: "web-session", question: form.question.value, args: {} }).then(function (result) {
      msg.textContent = JSON.stringify(result);
    }).catch(function () { msg.textContent = "could not reach the server."; });
  });
  document.getElementById("roadmap-proposal-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var form = ev.target;
    var msg = document.getElementById("roadmap-proposal-message");
    var decision = ev.submitter && ev.submitter.value === "rejected" ? "rejected" : "accepted";
    msg.textContent = "deciding…";
    postRoadmap("/roadmap/proposal", { draftId: form.draftId.value, proposalId: form.proposalId.value, key: form.key.value, decision: decision }).then(function (outcome) {
      msg.textContent = outcome.status || JSON.stringify(outcome);
      refreshRoadmap();
    }).catch(function () { msg.textContent = "could not reach the server."; });
  });
})();
