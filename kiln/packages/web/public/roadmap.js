// The Roadmap of a factory as it was on the old page of a factory (r22, r35), alone since r61 T028. Part 3 of r61 replaces it. The gate, what runs and the records have their own pages.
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
        (x.evidence.length ? "<h3>Evidence</h3><ul>" + x.evidence.map(evidenceHtml).join("") + "</ul>" : "") +
        (open.length ? "<h3>Unproven assumptions</h3><ul>" + open.map(function (a) { return "<li>" + escapeHtml(a.text) + "</li>"; }).join("") + "</ul>" : "") +
        (x.evidence.some(function (y) { return y.spike; }) ? "<p>The spike’s code is not taken over.</p>" : "") +
        (x.offers ? "<p>" + escapeHtml(x.offers.say) + ' Nothing starts by itself.</p><p class="bench-links" data-ask="' + escapeHtml(x.offers.ask) + '"><a class="button button--secondary" href="bench#/ask">Research this</a> <a class="button button--secondary" href="bench#/start' + (x.offers.candidate ? "/candidate/" + encodeURIComponent(x.offers.candidate) : "") + '">Try it in a spike</a></p>' : "") + "</div></div>";
    });
    html += "<h3>" + (e.learned.since === null ? "Learned so far (this gate was never approved)" : "Learned since your last approval, on " + dayOf(e.learned.since)) + "</h3>" +
      (e.learned.pages.length ? "<ul>" + e.learned.pages.map(function (p) { return "<li>" + pageLink(p.ref, p.title) + " (" + escapeHtml(p.labels) + "), " + dayOf(p.at) + "</li>"; }).join("") + "</ul>" + (e.learned.more ? "<p>and " + e.learned.more + " more</p>" : "") : '<p class="empty">Nothing.</p>');
    if (e.corrections.length) {
      html += "<h3>Speaks against a planned feature</h3>" + e.corrections.map(function (c) {
        return '<div class="card note-card"><p><strong>' + escapeHtml(c.name) + "</strong>: " + escapeHtml(c.why) + "</p><p>" + pageLink(c.ref, c.title) + ". Marked by " + escapeHtml(c.by) + " on " + dayOf(c.at) + ". The roadmap has not changed.</p>" +
          (live ? '<form class="move-form correction-form" data-id="' + escapeHtml(c.id) + '"><label>Why it no longer applies<input type="text" name="because" maxlength="500" required></label><button class="button button--secondary" type="submit">No longer applies</button><span role="status"></span></form>' : "") + "</div>";
      }).join("");
    }
    return html + "<p>" + escapeHtml(e.note) + "</p>";
  }
  // r35 T042: the question goes with a link to the Bench in this tab's own storage, never in an address
  document.addEventListener("click", function (e) { var at = e.target.closest && e.target.closest(".bench-links a"); if (at) try { sessionStorage.setItem("kiln_text:bench-ask", JSON.stringify(at.parentNode.getAttribute("data-ask"))); } catch (x) { /* no storage: it is asked for there */ } });
  kiln.watch(function (f) { var me = f.factories.find(function (x) { return x.id === kiln.factory; }); if (me) document.getElementById("factory-name").textContent = me.name; });
  document.querySelectorAll("[data-page-of]").forEach(function (a) { a.href = kiln.to(a.getAttribute("data-page-of")); });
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
