const STORAGE_KEY = "nist-csf-gap-assessment-v1";

const state = {
  framework: null,
  responses: {},
  evidence: {},
  engagement: {},
  activeFunction: 0
};

const $ = (selector) => document.querySelector(selector);

async function loadFramework() {
  try {
    const response = await fetch("assessment-framework.json");
    if (!response.ok) throw new Error("Framework could not be loaded.");
    state.framework = await response.json();
    hydrateState(JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"));
    initialize();
  } catch (error) {
    $("#question-list").innerHTML = `<p class="empty-state">${error.message} Run this folder through a local web server (see README).</p>`;
  }
}

function initialize() {
  hydrateEngagementFields();
  renderNavigation();
  renderFunction();
  updateProgress();
  bindStaticEvents();
}

function bindStaticEvents() {
  $("#previous-button").addEventListener("click", () => changeFunction(-1));
  $("#next-button").addEventListener("click", () => {
    if (state.activeFunction < state.framework.functions.length - 1) changeFunction(1);
    else showReport();
  });
  $("#report-button").addEventListener("click", showReport);
  $("#back-button").addEventListener("click", showAssessment);
  $("#print-button").addEventListener("click", () => window.print());
  $("#export-button").addEventListener("click", exportAssessment);
  $("#import-button").addEventListener("click", () => $("#import-input").click());
  $("#import-input").addEventListener("change", importAssessment);
  $("#reset-button").addEventListener("click", () => $("#reset-dialog").showModal());
  document.querySelectorAll(".engagement-fields input").forEach((input) => {
    input.addEventListener("input", () => {
      state.engagement[input.id] = input.value.trim();
      saveState();
    });
  });
  $("#reset-dialog").addEventListener("close", (event) => {
    if (event.target.returnValue === "confirm") {
      state.responses = {};
      state.evidence = {};
      state.engagement = { "assessment-date": todayISO() };
      localStorage.removeItem(STORAGE_KEY);
      hydrateEngagementFields();
      renderNavigation();
      renderFunction();
      updateProgress();
    }
  });
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function hydrateState(saved) {
  // Migrate the Phase 1 response-only storage shape.
  if (saved && !saved.responses && Object.values(saved).every((value) => Number.isInteger(value))) {
    state.responses = saved;
    state.evidence = {};
    state.engagement = { "assessment-date": todayISO() };
    return;
  }
  state.responses = saved.responses || {};
  state.evidence = saved.evidence || {};
  state.engagement = saved.engagement || { "assessment-date": todayISO() };
}

function hydrateEngagementFields() {
  ["organization", "assessor", "assessment-date", "scope"].forEach((id) => {
    $(`#${id}`).value = state.engagement[id] || "";
  });
}

function saveState() {
  const payload = {
    schemaVersion: 2,
    savedAt: new Date().toISOString(),
    frameworkVersion: state.framework.version,
    engagement: state.engagement,
    responses: state.responses,
    evidence: state.evidence
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  $("#save-state").textContent = "Saved just now";
}

function allQuestions() {
  return state.framework.functions.flatMap((fn) =>
    fn.questions.map((question) => ({ ...question, functionId: fn.id, functionName: fn.name }))
  );
}

function renderNavigation() {
  $("#function-nav").innerHTML = state.framework.functions.map((fn, index) => {
    const complete = fn.questions.every((question) => state.responses[question.id] !== undefined);
    return `<button class="nav-item ${index === state.activeFunction ? "active" : ""}" type="button" data-index="${index}">
      <span class="nav-number">0${index + 1}</span>
      <span class="nav-name">${fn.name}</span>
      <span class="nav-status ${complete ? "complete" : ""}" aria-label="${complete ? "Complete" : "Incomplete"}"></span>
    </button>`;
  }).join("");
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.addEventListener("click", () => {
      state.activeFunction = Number(button.dataset.index);
      renderNavigation();
      renderFunction();
    });
  });
}

function renderFunction() {
  const fn = state.framework.functions[state.activeFunction];
  $("#function-number").textContent = `Function ${String(state.activeFunction + 1).padStart(2, "0")}`;
  $("#function-title").textContent = fn.name;
  $("#function-purpose").textContent = fn.purpose;
  $("#step-copy").textContent = `Function ${state.activeFunction + 1} of ${state.framework.functions.length}`;
  $("#previous-button").disabled = state.activeFunction === 0;
  $("#next-button").textContent = state.activeFunction === state.framework.functions.length - 1
    ? "Generate report →"
    : "Next function →";

  $("#question-list").innerHTML = fn.questions.map((question) => `
    <section class="question-card">
      <div class="question-meta"><span>${question.domain}</span><span class="control-id">${question.id}</span></div>
      <h3>${question.question}</h3>
      <div class="scale" role="radiogroup" aria-label="${question.id} maturity level">
        ${state.framework.responseScale.map((option) => `
          <label title="${option.definition}">
            <input type="radio" name="${question.id}" value="${option.value}" ${state.responses[question.id] === option.value ? "checked" : ""}>
            <span>${option.label}</span>
          </label>
        `).join("")}
      </div>
      <p class="evidence-hint"><b>Suggested evidence:</b> ${question.evidence}</p>
      <div class="evidence-capture">
        <textarea data-notes-for="${question.id}" aria-label="${question.id} evidence notes" placeholder="Evidence reviewed, observations, owner, or follow-up…">${escapeHtml(state.evidence[question.id]?.notes || "")}</textarea>
        <label class="evidence-check"><input data-verified-for="${question.id}" type="checkbox" ${state.evidence[question.id]?.verified ? "checked" : ""}> Evidence verified</label>
      </div>
    </section>
  `).join("");

  document.querySelectorAll("#question-list input").forEach((input) => {
    input.addEventListener("change", () => {
      state.responses[input.name] = Number(input.value);
      saveState();
      renderNavigation();
      updateProgress();
      updateLiveScore();
    });
  });
  document.querySelectorAll("[data-notes-for]").forEach((field) => {
    field.addEventListener("change", () => {
      const id = field.dataset.notesFor;
      state.evidence[id] = { ...(state.evidence[id] || {}), notes: field.value.trim() };
      saveState();
    });
  });
  document.querySelectorAll("[data-verified-for]").forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      const id = checkbox.dataset.verifiedFor;
      state.evidence[id] = { ...(state.evidence[id] || {}), verified: checkbox.checked };
      saveState();
    });
  });
  updateLiveScore();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function updateProgress() {
  const total = allQuestions().length;
  const answered = allQuestions().filter((question) => state.responses[question.id] !== undefined).length;
  const percent = Math.round((answered / total) * 100);
  $("#progress-percent").textContent = `${percent}%`;
  $("#progress-bar").style.width = `${percent}%`;
  $("#progress-copy").textContent = `${answered} of ${total} questions answered`;
}

function functionScore(fn) {
  const answered = fn.questions.filter((question) => state.responses[question.id] !== undefined);
  if (!answered.length) return null;
  const earned = fn.questions.reduce((sum, question) => sum + (state.responses[question.id] ?? 0) * question.weight, 0);
  const possible = fn.questions.reduce((sum, question) => sum + 4 * question.weight, 0);
  return Math.round((earned / possible) * 100);
}

function overallScore() {
  const weighted = state.framework.functions.reduce((sum, fn) => {
    const score = functionScore(fn) ?? 0;
    return sum + score * fn.weight;
  }, 0);
  const totalWeight = state.framework.functions.reduce((sum, fn) => sum + fn.weight, 0);
  return Math.round(weighted / totalWeight);
}

function updateLiveScore() {
  const score = functionScore(state.framework.functions[state.activeFunction]);
  $("#live-score").textContent = score === null ? "—" : `${score}%`;
}

function changeFunction(direction) {
  state.activeFunction = Math.max(0, Math.min(state.framework.functions.length - 1, state.activeFunction + direction));
  renderNavigation();
  renderFunction();
  window.scrollTo({ top: $(".workspace").offsetTop - 88, behavior: "smooth" });
}

function maturityBand(score) {
  return state.framework.maturityBands.find((band) => score >= band.min && score <= band.max);
}

function priorityFor(value) {
  if (value === 0) return "Critical";
  if (value === 1) return "High";
  return "Moderate";
}

function showReport() {
  renderReport();
  $("#assessment-view").hidden = true;
  $(".hero").hidden = true;
  $(".engagement-card").hidden = true;
  $("#report-view").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showAssessment() {
  $("#report-view").hidden = true;
  $(".hero").hidden = false;
  $(".engagement-card").hidden = false;
  $("#assessment-view").hidden = false;
  window.scrollTo({ top: $(".workspace").offsetTop - 88, behavior: "smooth" });
}

function renderReport() {
  const questions = allQuestions();
  const answered = questions.filter((question) => state.responses[question.id] !== undefined).length;
  const score = overallScore();
  const band = maturityBand(score);
  const gaps = questions
    .filter((question) => (state.responses[question.id] ?? 0) <= 2)
    .sort((a, b) => (state.responses[a.id] ?? 0) - (state.responses[b.id] ?? 0) || b.weight - a.weight);

  const displayDate = (value) => value
    ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`))
    : "Not specified";
  $("#report-identity").textContent = `${state.engagement.organization || "Organization not specified"} · Generated ${new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(new Date())}`;
  $("#report-organization").textContent = state.engagement.organization || "Not specified";
  $("#report-assessment-date").textContent = displayDate(state.engagement["assessment-date"]);
  $("#report-assessor").textContent = state.engagement.assessor || "Not specified";
  $("#report-scope").textContent = state.engagement.scope || "Not specified";
  $("#overall-score").textContent = `${score}%`;
  $("#maturity-label").textContent = band.label;
  $("#score-ring").style.background = `conic-gradient(var(--accent) ${score}%, var(--soft) ${score}%)`;
  $("#posture-heading").textContent = `${band.label} cybersecurity maturity.`;
  $("#posture-copy").textContent = band.description;
  $("#completion-warning").textContent = answered < questions.length
    ? `${questions.length - answered} unanswered question${questions.length - answered === 1 ? "" : "s"} scored as zero.`
    : "";

  $("#function-results").innerHTML = state.framework.functions.map((fn) => {
    const fnScore = functionScore(fn) ?? 0;
    return `<div class="result-row">
      <span>${fn.name}</span>
      <div class="result-bar"><div style="width:${fnScore}%"></div></div>
      <strong>${fnScore}%</strong>
    </div>`;
  }).join("");

  $("#gap-count").textContent = `${gaps.length} control${gaps.length === 1 ? "" : "s"} below target`;
  $("#gap-list").innerHTML = gaps.length ? gaps.slice(0, 8).map((gap, index) => {
    const value = state.responses[gap.id] ?? 0;
    return `<div class="gap-item">
      <span class="gap-rank">${String(index + 1).padStart(2, "0")}</span>
      <div><h4>${gap.question}</h4><p>${gap.functionName} · ${gap.domain} · Current level: ${state.framework.responseScale[value].label}</p></div>
      <span class="priority">${priorityFor(value)}</span>
    </div>`;
  }).join("") : `<p class="empty-state">No material gaps identified. Validate responses against evidence and continue monitoring.</p>`;

  $("#recommendation-list").innerHTML = gaps.length ? gaps.slice(0, 8).map((gap, index) => `
    <div class="recommendation">
      <span class="recommendation-number">${index + 1}</span>
      <div><h4>${gap.id} · ${gap.domain}</h4><p>${gap.recommendation}</p></div>
    </div>
  `).join("") : `<p class="empty-state">Maintain control effectiveness through testing, metrics, and continual improvement.</p>`;

  const roadmapGroups = [
    { timing: "0–30 days", title: "Stabilize", items: gaps.filter((gap) => (state.responses[gap.id] ?? 0) === 0).slice(0, 4) },
    { timing: "31–90 days", title: "Strengthen", items: gaps.filter((gap) => (state.responses[gap.id] ?? 0) === 1).slice(0, 4) },
    { timing: "91–180 days", title: "Mature", items: gaps.filter((gap) => (state.responses[gap.id] ?? 0) === 2).slice(0, 4) }
  ];
  $("#roadmap").innerHTML = roadmapGroups.map((group) => `
    <div class="roadmap-column">
      <span>${group.timing}</span>
      <h4>${group.title}</h4>
      ${group.items.length
        ? `<ul>${group.items.map((item) => `<li>${item.recommendation}</li>`).join("")}</ul>`
        : `<p class="empty-state">No actions assigned.</p>`}
    </div>
  `).join("");
}

function exportAssessment() {
  const exportData = {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    framework: { title: state.framework.title, version: state.framework.version },
    engagement: state.engagement,
    responses: state.responses,
    evidence: state.evidence,
    results: {
      overallScore: overallScore(),
      maturity: maturityBand(overallScore()).label,
      completion: `${Object.keys(state.responses).length}/${allQuestions().length}`,
      functions: Object.fromEntries(state.framework.functions.map((fn) => [fn.name, functionScore(fn) ?? 0]))
    }
  };
  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  const safeName = (state.engagement.organization || "organization").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  link.href = URL.createObjectURL(blob);
  link.download = `${safeName || "organization"}-nist-csf-assessment.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

async function importAssessment(event) {
  const [file] = event.target.files;
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (!imported.responses || typeof imported.responses !== "object") throw new Error("Missing assessment responses.");
    const validIds = new Set(allQuestions().map((question) => question.id));
    const responses = Object.fromEntries(Object.entries(imported.responses)
      .filter(([id, value]) => validIds.has(id) && Number.isInteger(value) && value >= 0 && value <= 4));
    state.responses = responses;
    state.evidence = imported.evidence && typeof imported.evidence === "object" ? imported.evidence : {};
    state.engagement = imported.engagement && typeof imported.engagement === "object"
      ? imported.engagement
      : { "assessment-date": todayISO() };
    saveState();
    hydrateEngagementFields();
    renderNavigation();
    renderFunction();
    updateProgress();
    $("#save-state").textContent = "Import complete";
  } catch (error) {
    window.alert(`Import failed: ${error.message}`);
  } finally {
    event.target.value = "";
  }
}

loadFramework();
