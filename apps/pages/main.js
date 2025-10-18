const statusBanner = document.querySelector("#status-banner");
const eventForm = document.querySelector("#event-form");
const eventNameInput = document.querySelector("#event-name");
const eventStartInput = document.querySelector("#event-start");
const eventEndInput = document.querySelector("#event-end");
const eventRoleTagInput = document.querySelector("#event-role-tag");
const eventRoleSkillsInput = document.querySelector("#event-role-skills");
const eventRoleBudgetMinInput = document.querySelector("#event-role-budget-min");
const eventRoleBudgetMaxInput = document.querySelector("#event-role-budget-max");
const talentForm = document.querySelector("#talent-form");
const talentNameInput = document.querySelector("#talent-name");
const talentRolesInput = document.querySelector("#talent-roles");
const talentSkillsInput = document.querySelector("#talent-skills");
const talentMinRateInput = document.querySelector("#talent-min-rate");
const talentMaxRateInput = document.querySelector("#talent-max-rate");
const matchForm = document.querySelector("#match-form");
const agentReplyForm = document.querySelector("#agent-reply-form");
const eventsPreview = document.querySelector("#events-preview");
const talentPreview = document.querySelector("#talent-preview");
const roleSelect = document.querySelector("#role-select");
const seedDemoButton = document.querySelector("#seed-demo-button");
const agentStateContainer = document.querySelector("#agent-state");
const replyTalentIdInput = document.querySelector("#reply-talent-id");
const replyAvailableInput = document.querySelector("#reply-available");
const replyCounterInput = document.querySelector("#reply-counter");
const replyNotesInput = document.querySelector("#reply-notes");
const demoActionsContainer = document.querySelector("#demo-actions");
const tabButtons = Array.from(document.querySelectorAll(".tab-button"));
const tabPanels = Array.from(document.querySelectorAll(".tab-panel"));

let cachedEvents = [];
let cachedTalent = [];
let activeRoleId = null;
let activeTab = "gigs";
let demoSeeded = false;
let demoAutoStarted = false;

initializeDateDefaults();
setStatus("Ready to seed your dataset.");
wireTabs();
bootstrapDemo();
seedDemoButton?.addEventListener("click", resetDemoData);

eventForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = buildEventPayload();
  if (!payload) {
    return;
  }

  try {
    setStatus("Creating event…");
    await fetchJSON("/api/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    setStatus("Event created successfully.", "success");
    eventForm.reset();
    initializeDateDefaults();
    await refreshEvents();
  } catch (error) {
    handleError(error, "Failed to create event.");
  }
});

talentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = buildTalentPayload();
  if (!payload) {
    return;
  }

  try {
    setStatus("Adding talent…");
    await fetchJSON("/api/talent/bulk", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ talent: [payload] }),
    });
    setStatus("Talent added.", "success");
    talentForm.reset();
    await refreshTalent();
  } catch (error) {
    handleError(error, "Failed to add talent.");
  }
});

matchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const selectedRoleId = roleSelect.value;
  if (!selectedRoleId) {
    setStatus("Please select a role before starting the agent.", "error");
    return;
  }

  try {
    setStatus(`Starting agent for role ${selectedRoleId}…`);
    const response = await fetchJSON(`/api/match/${selectedRoleId}/start`, {
      method: "POST",
    });

    activeRoleId = selectedRoleId;
    agentReplyForm.classList.remove("hidden");
    populateReplyTalent({ candidates: response.candidates ?? [] });
    await loadAgentState(selectedRoleId);
    setStatus("Agent started.", "success");
    activateTab("agent");
  } catch (error) {
    handleError(error, "Failed to start agent.");
  }
});

roleSelect.addEventListener("change", async () => {
  if (!roleSelect.value) {
    activeRoleId = null;
    agentReplyForm.classList.add("hidden");
    agentStateContainer.innerHTML = "<p>No agent selected.</p>";
    toggleDemoActions(false);
    return;
  }

  activeRoleId = roleSelect.value;
  agentReplyForm.classList.remove("hidden");
  toggleDemoActions(true);
  await loadAgentState(activeRoleId);
});

agentReplyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeRoleId) {
    setStatus("Select a role before simulating replies.", "error");
    return;
  }

  const selectedTalentId = replyTalentIdInput.value;
  if (!selectedTalentId) {
    setStatus("Select a candidate before sending a reply.", "error");
    return;
  }

  const payload = {
    talentId: selectedTalentId,
    available: replyAvailableInput.value === "true",
    counterRate: replyCounterInput.value ? Number(replyCounterInput.value) : null,
    notes: replyNotesInput.value.trim() || undefined,
  };

  try {
    setStatus("Sending reply…");
    await fetchJSON(`/api/agent/${activeRoleId}/reply`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    await loadAgentState(activeRoleId);
    setStatus("Reply processed.", "success");
  } catch (error) {
    handleError(error, "Failed to process reply.");
  }
});

async function refreshData() {
  await Promise.all([refreshEvents(), refreshTalent()]);
}

function wireTabs() {
  tabButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const target = button.dataset.target;
      if (!target) return;
      activateTab(target);
    });
  });

  activateTab(activeTab);
}

function activateTab(tabName) {
  activeTab = tabName;

  tabButtons.forEach((button) => {
    const isActive = button.dataset.target === tabName;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });

  tabPanels.forEach((panel) => {
    const isActive = panel.dataset.panel === tabName;
    panel.classList.toggle("active", isActive);
    panel.toggleAttribute("hidden", !isActive);
  });
}

async function refreshEvents() {
  try {
    const data = await fetchJSON("/api/events");
    cachedEvents = data.events ?? [];
    eventsPreview.textContent = JSON.stringify(cachedEvents, null, 2);
    populateRoleSelect(cachedEvents);
  } catch (error) {
    handleError(error, "Unable to refresh events.");
  }
}

async function refreshTalent() {
  try {
    const data = await fetchJSON("/api/talent");
    cachedTalent = data.talent ?? [];
    talentPreview.textContent = JSON.stringify(cachedTalent, null, 2);
  } catch (error) {
    handleError(error, "Unable to refresh talent.");
  }
}

async function loadAgentState(roleId) {
  try {
    const data = await fetchJSON(`/api/agent/${roleId}`);
    renderAgentState(data);
    populateReplyTalent(data);
  } catch (error) {
    agentStateContainer.innerHTML = `<p class="error">No agent data: ${error.message}</p>`;
  }
}

function populateRoleSelect(events) {
  const previousSelection = roleSelect.value;
  roleSelect.innerHTML = '<option value="">Select a role</option>';
  for (const event of events) {
    for (const role of event.roles ?? []) {
      const option = document.createElement("option");
      option.value = role.id;
      option.textContent = `${event.name} — ${role.roleTag}`;
      roleSelect.appendChild(option);
    }
  }

  if (events.some((event) => event.roles?.some((role) => role.id === previousSelection))) {
    roleSelect.value = previousSelection;
  } else {
    activeRoleId = null;
    agentReplyForm.classList.add("hidden");
    agentStateContainer.innerHTML = "<p>No agent selected.</p>";
    toggleDemoActions(false);
  }
}

function populateReplyTalent(source) {
  if (!source) return;
  const state = Array.isArray(source) ? { candidates: source } : source;
  const select = replyTalentIdInput;
  if (!select) return;

  const candidateMap = new Map();
  (state.candidates ?? []).forEach((candidate) => {
    candidateMap.set(candidate.id, candidate.name);
  });
  (state.outreachDrafts ?? []).forEach((draft) => {
    if (!candidateMap.has(draft.talentId)) {
      candidateMap.set(draft.talentId, draft.talentId);
    }
  });

  const previousValue = select.value;
  select.innerHTML = '<option value="">Select candidate</option>';
  candidateMap.forEach((name, id) => {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = name;
    select.appendChild(option);
  });

  const outreachDrafts = state.outreachDrafts ?? [];
  if (outreachDrafts.length) {
    select.value = outreachDrafts[0].talentId;
  } else {
    const candidates = state.candidates ?? [];
    if (previousValue && candidateMap.has(previousValue)) {
      select.value = previousValue;
    } else if (candidates.length) {
      select.value = candidates[0].id;
    } else {
      select.value = "";
    }
  }
  toggleDemoActions(Boolean(activeRoleId));
}

function renderAgentState(state) {
  if (!state || state.roleId === "unassigned") {
    agentStateContainer.innerHTML = "<p>Agent not initialized yet.</p>";
    return;
  }

  const candidateLookup = new Map(
    (state.candidates ?? []).map((candidate) => [candidate.id, candidate.name]),
  );

  const candidatesList =
    state.candidates?.map((candidate) => `<li>${candidate.name} (${candidate.id})</li>`).join("") ??
    "";

  const outreachList =
    state.outreachDrafts
      ?.map((draft) => {
        const label = candidateLookup.get(draft.talentId) ?? draft.talentId;
        return `<li><strong>${label}</strong> — ${draft.subject}</li>`;
      })
      .join("") ?? "";

  const logList =
    state.log?.map((entry) => `<li><strong>${entry.timestampISO}</strong> — ${entry.message}</li>`).join("") ??
    "";

  const summaryBlock = state.summary
    ? `<p><strong>Summary:</strong> ${state.summary}</p>`
    : "";

  const lastInterpretationBlock = state.lastInterpretation
    ? `<p><strong>Last Reply:</strong> ${
        state.lastInterpretation.available ? "available" : "unavailable"
      } (source: ${state.lastInterpretation.source} @ ${state.lastInterpretation.processedAtISO})${
        state.lastInterpretation.notes ? ` — ${state.lastInterpretation.notes}` : ""
      }</p>`
    : "<p><strong>Last Reply:</strong> none.</p>";

  const followUpBlock = state.followUp
    ? `<p><strong>Follow-up:</strong> ${state.followUp.status} · ${state.followUp.scheduledAtISO}${
        state.followUp.workflowRunId ? ` (run ${state.followUp.workflowRunId})` : ""
      }</p>`
    : "<p><strong>Follow-up:</strong> none scheduled.</p>";

  agentStateContainer.innerHTML = `
    <div class="agent-overview">
      <p><strong>Status:</strong> ${state.status}</p>
      <p><strong>Role:</strong> ${state.role?.roleTag ?? "n/a"}</p>
      <p><strong>Last Message:</strong> ${state.lastMessage ?? "n/a"}</p>
      <p><strong>Updated:</strong> ${state.updatedAtISO}</p>
      <p><strong>Assigned Talent:</strong> ${state.assignedTalentId ?? "pending"}</p>
      ${summaryBlock}
      ${lastInterpretationBlock}
      ${followUpBlock}
    </div>
    <div class="agent-candidates">
      <h4>Candidates</h4>
      <ul>${candidatesList || "<li>None</li>"}</ul>
    </div>
    <div class="agent-outreach">
      <h4>Outreach Drafts</h4>
      <ul>${outreachList || "<li>Pending generation.</li>"}</ul>
    </div>
    <div class="agent-log">
      <h4>Activity Log</h4>
      <ul>${logList || "<li>No activity yet.</li>"}</ul>
    </div>
    <details>
      <summary>Raw snapshot</summary>
      <pre>${JSON.stringify(state, null, 2)}</pre>
    </details>
  `;
}

function buildEventPayload() {
  const name = eventNameInput.value.trim();
  const start = eventStartInput.value;
  const end = eventEndInput.value;
  const roleTag = eventRoleTagInput.value.trim();
  const skills = eventRoleSkillsInput.value;
  const budgetMin = eventRoleBudgetMinInput.value ? Number(eventRoleBudgetMinInput.value) : undefined;
  const budgetMax = eventRoleBudgetMaxInput.value ? Number(eventRoleBudgetMaxInput.value) : undefined;

  if (!name || !start || !end || !roleTag) {
    setStatus("Please complete all required event fields.", "error");
    return null;
  }

  return {
    name,
    startISO: toISOString(start),
    endISO: toISOString(end),
    roles: [
      {
        roleTag,
        mustHaveSkills: parseList(skills),
        budgetMin,
        budgetMax,
      },
    ],
  };
}

function buildTalentPayload() {
  const name = talentNameInput.value.trim();
  const roles = talentRolesInput.value;
  const skills = talentSkillsInput.value;
  const minRate = talentMinRateInput.value ? Number(talentMinRateInput.value) : undefined;
  const maxRate = talentMaxRateInput.value ? Number(talentMaxRateInput.value) : undefined;

  if (!name || !roles) {
    setStatus("Provide a name and at least one role tag.", "error");
    return null;
  }

  return {
    name,
    roleTags: parseList(roles),
    skills: parseList(skills),
    minRate,
    maxRate,
    availability: [],
  };
}

async function fetchJSON(path, init) {
  const response = await fetch(path, init);
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    const message = data?.error || response.statusText || "Request failed";
    throw new Error(message);
  }

  return data;
}

function handleError(error, prefix) {
  console.error(prefix, error);
  setStatus(`${prefix} ${error.message ?? error}`, "error");
}

function parseList(value) {
  if (!value) return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function toISOString(localDateTime) {
  const date = new Date(localDateTime);
  return date.toISOString();
}

function initializeDateDefaults() {
  const now = new Date();
  const later = new Date(now.getTime() + 4 * 60 * 60 * 1000);
  eventStartInput.value = formatForInput(now);
  eventEndInput.value = formatForInput(later);
}

function formatForInput(date) {
  const pad = (value) => String(value).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function setStatus(message, variant = "info") {
  if (!statusBanner) return;
  statusBanner.textContent = message;
  statusBanner.dataset.variant = variant;
}

async function resetDemoData() {
  try {
    setStatus("Resetting demo data…");
    await fetchJSON("/api/demo/seed", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ force: true }),
    });
    demoSeeded = true;
    demoAutoStarted = false;
    activeRoleId = null;
    roleSelect.value = "";
    agentReplyForm.classList.add("hidden");
    agentStateContainer.innerHTML = "<p>No agent selected.</p>";
    toggleDemoActions(false);
    await refreshData();
    await bootstrapDemo();
    setStatus("Demo data refreshed.", "success");
  } catch (error) {
    handleError(error, "Unable to reset demo data.");
  }
}

async function bootstrapDemo() {
  try {
    const seedResult = await fetchJSON("/api/demo/seed", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ force: true }),
    });
    demoSeeded = true;
    if (seedResult.seeded) {
      setStatus("Loaded demo roster with sample gigs and profiles.", "success");
    }
  } catch (error) {
    console.warn("Demo seed failed", error);
  }

  await refreshData();

  if (!demoAutoStarted) {
    try {
      const autoStart = await fetchJSON("/api/demo/autostart", { method: "POST" });
      if (autoStart.roleId) {
        activeRoleId = autoStart.roleId;
        roleSelect.value = autoStart.roleId;
        agentReplyForm.classList.remove("hidden");
        demoActionsContainer?.classList.remove("hidden");
        await loadAgentState(autoStart.roleId);
        demoAutoStarted = true;
        setStatus("Demo agent launched with initial outreach drafts.", "success");
        activateTab("agent");
      }
    } catch (error) {
      console.warn("Demo auto-start failed", error);
    }
  }
}

function toggleDemoActions(show) {
  if (!demoActionsContainer) return;
  demoActionsContainer.classList.toggle("hidden", !show);
}

demoActionsContainer?.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-demo]");
  if (!button || !activeRoleId) return;
  const talentId = replyTalentIdInput.value;
  if (!talentId) {
    setStatus("No talent selected to simulate reply.", "error");
    return;
  }

  let payload;
  switch (button.dataset.demo) {
    case "accept":
      payload = {
        talentId,
        available: true,
        counterRate: null,
        notes: "Locked in! Load-in at 9am works great.",
      };
      break;
    case "counter":
      payload = {
        talentId,
        available: false,
        counterRate: 750,
        notes: "Could take the slot at $750 to cover travel.",
      };
      break;
    case "decline":
      payload = {
        talentId,
        available: false,
        counterRate: null,
        notes: "Booked on another stage that day, sorry!",
      };
      break;
    default:
      return;
  }

  try {
    setStatus("Sending demo reply…");
    await fetchJSON(`/api/agent/${activeRoleId}/reply`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    await loadAgentState(activeRoleId);
    setStatus("Demo reply processed.", "success");
  } catch (error) {
    handleError(error, "Demo reply failed.");
  }
});
