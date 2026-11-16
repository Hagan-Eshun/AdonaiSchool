document.addEventListener("DOMContentLoaded", () => {
  const config = document.body.dataset.reviewType === "workers"
    ? {
      endpoint:"api/worker-applications.php",
      collection:"applications",
      prefix:"WRK",
      statuses:["Pending review", "Under review", "Shortlisted", "Interview", "Offer", "Hired", "Rejected", "Declined"],
      fields:[
        ["Role of interest", "role"],
        ["Email", "email"],
        ["Phone", "phone"],
        ["Qualifications and training", "qualification"],
        ["Relevant experience", "experience"],
        ["Additional information", "message"]
      ],
      empty:"No other worker applications have been submitted."
    }
    : {
      endpoint:"api/admissions.php",
      collection:"enquiries",
      prefix:"ENQ",
      statuses:["New", "Contacted", "Application in progress", "Follow-up complete", "Closed"],
      fields:[
        ["Parent / guardian", "guardian_name"],
        ["Parent / guardian email", "guardian_email"],
        ["Parent / guardian phone", "guardian_phone"],
        ["Learner", "learner_name"],
        ["Learner email", "learner_email"],
        ["Level of interest", "level"],
        ["Message", "message"]
      ],
      empty:"No admissions enquiries have been submitted."
    };
  const feedback = document.getElementById("review-feedback");
  const content = document.getElementById("review-content");
  const list = document.getElementById("review-list");
  const refreshButton = document.getElementById("review-refresh");
  let csrfToken = "";
  let records = [];
  let loading = false;

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, character => (
    {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]
  ));

  async function apiRequest(url, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body) headers.set("Content-Type", "application/json");
    if (csrfToken && options.method && options.method !== "GET") headers.set("X-CSRF-Token", csrfToken);
    const response = await fetch(url, {...options, headers, credentials:"same-origin", cache:"no-store"});
    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error("The application service returned an unreadable response. Open the site through its PHP server and try again.");
    }
    if (!response.ok) throw new Error(data.error || "The application request failed.");
    return data;
  }

  function render() {
    if (!records.length) {
      list.innerHTML = `<p class="application-empty-state">${config.empty}</p>`;
      return;
    }
    list.innerHTML = records.map(record => {
      const currentStatus = config.statuses.includes(record.status) ? record.status : config.statuses[0];
      const submittedAt = record.submittedAt ? new Date(record.submittedAt).toLocaleString() : "Date unavailable";
      const details = config.fields
        .filter(([, key]) => record[key] !== null && record[key] !== undefined && String(record[key]).trim() !== "")
        .map(([label, key]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(record[key])}</dd></div>`)
        .join("");
      return `<article class="application-review-card">
        <div class="application-review-heading"><div><h3>${escapeHtml(record.name || record.learner_name)}</h3><p>${escapeHtml(record.id)} · Submitted ${escapeHtml(submittedAt)}</p></div>
          <label class="application-status">Review status<select data-review-status data-id="${escapeHtml(record.id)}">${config.statuses.map(status => `<option value="${escapeHtml(status)}"${status === currentStatus ? " selected" : ""}>${escapeHtml(status)}</option>`).join("")}</select></label>
        </div>
        <dl class="application-details">${details}</dl>
      </article>`;
    }).join("");
  }

  async function loadRecords() {
    if (loading || document.hidden) return;
    loading = true;
    if (refreshButton) refreshButton.disabled = true;
    try {
      const result = await apiRequest(config.endpoint);
      if (!Array.isArray(result[config.collection])) throw new Error("The application service returned an invalid list.");
      records = result[config.collection];
      render();
      const recordType = document.body.dataset.reviewType === "workers"
        ? `worker application${records.length === 1 ? "" : "s"}`
        : `admissions ${records.length === 1 ? "enquiry" : "enquiries"}`;
      feedback.classList.remove("role-feedback-error");
      feedback.textContent = `Showing ${records.length} ${recordType}.`;
    } catch (error) {
      console.error("Could not load review records.", error);
      feedback.textContent = error.message;
      feedback.classList.add("role-feedback-error");
    } finally {
      loading = false;
      if (refreshButton) refreshButton.disabled = false;
    }
  }

  async function initialize() {
    try {
      const session = await apiRequest("api/status.php");
      csrfToken = session.csrf;
      if (!session.authenticated) {
        window.location.replace("dashboard.html");
        return;
      }
      if (!["academic_admin", "super_admin"].includes(session.role)) {
        window.location.replace("finance-dashboard.html");
        return;
      }
      content.hidden = false;
      feedback.textContent = `Signed in as ${session.email}.`;
      await loadRecords();
    } catch (error) {
      console.error("Could not initialize application review.", error);
      feedback.textContent = error.message;
      feedback.classList.add("role-feedback-error");
    }
  }

  if (refreshButton) refreshButton.addEventListener("click", loadRecords);
  list.addEventListener("change", async event => {
    if (!(event.target instanceof Element)) return;
    const select = event.target.closest("[data-review-status]");
    if (!select) return;
    const record = records.find(item => item.id === select.dataset.id);
    if (!record || !config.statuses.includes(select.value)) return;
    const previousStatus = record.status;
    const nextStatus = select.value;
    select.disabled = true;
    try {
      await apiRequest(config.endpoint, {
        method:"PATCH",
        body:JSON.stringify({id:record.id, status:nextStatus})
      });
      record.status = nextStatus;
      feedback.textContent = "Review status updated.";
    } catch (error) {
      console.error("Could not update review status.", error);
      select.value = previousStatus;
      feedback.textContent = error.message;
      feedback.classList.add("role-feedback-error");
    } finally {
      select.disabled = false;
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) loadRecords();
  });
  window.setInterval(loadRecords, 30000);
  initialize();
});
