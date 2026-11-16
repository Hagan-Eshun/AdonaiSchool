document.addEventListener("DOMContentLoaded", () => {
  const statuses = ["Pending review", "Under review", "Shortlisted", "Interview", "Offer", "Hired", "Rejected", "Declined"];
  const stageLabels = {
    application: "Application",
    shortlist: "Shortlist",
    interview: "Interview",
    offer: "Offer",
    hired: "Hired",
    rejected: "Rejected"
  };
  const roleNames = {academic_admin:"Academic Administrator", super_admin:"Super Administrator"};
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, character => (
    {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]
  ));
  const stageForStatus = status => {
    if (status === "Pending review") return "application";
    if (status === "Under review" || status === "Shortlisted") return "shortlist";
    if (status === "Interview") return "interview";
    if (status === "Offer") return "offer";
    if (status === "Hired") return "hired";
    if (status === "Rejected" || status === "Declined") return "rejected";
    return "";
  };
  const list = document.getElementById("teacher-application-list");
  const feedback = document.getElementById("teacher-application-review-feedback");
  const invitePanel = document.getElementById("teacher-hire-invite");
  const activeStage = new URLSearchParams(window.location.search).get("stage") || "";
  const stageFilter = Object.hasOwn(stageLabels, activeStage) ? activeStage : "";
  const refreshButton = document.getElementById("teacher-applications-refresh");
  let csrfToken = "";
  let applications = [];
  let loadingApplications = false;

  async function apiRequest(url, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body) headers.set("Content-Type", "application/json");
    if (csrfToken && options.method && options.method !== "GET") {
      headers.set("X-CSRF-Token", csrfToken);
    }
    const response = await fetch(url, {...options, headers, credentials:"same-origin"});
    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error("The teacher application service returned an unreadable response. Open the site through its PHP server and try again.");
    }
    if (!response.ok) throw new Error(data.error || "The teacher application request failed.");
    return data;
  }

  function getCounts(records) {
    const counts = {application:0, shortlist:0, interview:0, offer:0, hired:0, rejected:0};
    records.forEach(application => {
      const stage = stageForStatus(application.status);
      if (stage) counts[stage] += 1;
    });
    return counts;
  }

  function renderSummary(records) {
    const counts = getCounts(records);
    const totalCount = document.getElementById("teacher-application-total");
    if (totalCount) totalCount.textContent = String(records.length);
    const applicationsTotal = document.getElementById("applications-count-total");
    if (applicationsTotal) applicationsTotal.textContent = String(records.length);
    const allCount = document.getElementById("applications-count-all");
    if (allCount) allCount.textContent = String(records.length);
    Object.entries(counts).forEach(([stage, count]) => {
      const tabCount = document.getElementById(`applications-count-${stage}`);
      if (tabCount) tabCount.textContent = String(count);
    });
    const hiredRate = document.getElementById("applications-hired-rate");
    const rejectedRate = document.getElementById("applications-rejected-rate");
    if (hiredRate) hiredRate.textContent = `${records.length ? (counts.hired / records.length * 100).toFixed(1) : "0.0"}%`;
    if (rejectedRate) rejectedRate.textContent = `${records.length ? (counts.rejected / records.length * 100).toFixed(1) : "0.0"}%`;
  }

  function applicationCard(application) {
    const status = statuses.includes(application.status) ? application.status : "Pending review";
    const submittedAt = application.submittedAt ? new Date(application.submittedAt).toLocaleString() : "Date unavailable";
    return `<article class="application-review-card">
      <div class="application-review-heading"><div><h3>${escapeHtml(application.name)}</h3><p>${escapeHtml(application.role)} · Submitted ${escapeHtml(submittedAt)}</p></div>
        <label class="application-status">Review status<select data-application-status data-id="${escapeHtml(application.id)}">${statuses.map(option => `<option value="${option}"${option === status ? " selected" : ""}>${option === "Hired" ? "Hire" : option}</option>`).join("")}</select></label>
      </div>
      <dl class="application-details">
        <div><dt>Email</dt><dd>${escapeHtml(application.email)}</dd></div>
        <div><dt>Phone</dt><dd>${escapeHtml(application.phone)}</dd></div>
        <div><dt>Qualifications</dt><dd>${escapeHtml(application.qualification)}</dd></div>
        <div><dt>Teaching experience</dt><dd>${escapeHtml(application.experience)}</dd></div>
        ${application.message ? `<div class="application-additional"><dt>Additional information</dt><dd>${escapeHtml(application.message)}</dd></div>` : ""}
        <div><dt>Reference</dt><dd>${escapeHtml(application.id)}</dd></div>
      </dl>
      ${status === "Hired" ? `<button class="button button-outline application-invite-button" type="button" data-teacher-invite data-id="${escapeHtml(application.id)}">Resend teacher portal email</button>` : ""}
    </article>`;
  }

  function renderDetails() {
    renderSummary(applications);
    if (!list) return;
    invitePanel.hidden = true;
    const visibleApplications = stageFilter
      ? applications.filter(application => stageForStatus(application.status) === stageFilter)
      : applications;
    feedback.textContent = applications.length
      ? `${stageFilter === "application"
        ? `${visibleApplications.length} pending application${visibleApplications.length === 1 ? "" : "s"}`
        : `${visibleApplications.length}${stageFilter ? ` ${stageLabels[stageFilter].toLowerCase()}` : ""} applicant${visibleApplications.length === 1 ? "" : "s"}`} · ${applications.length} total applications`
      : "No teacher applications have been submitted.";
    list.innerHTML = visibleApplications.length
      ? visibleApplications.map(applicationCard).join("")
      : `<p class="application-empty-state">${stageFilter
        ? stageFilter === "application"
          ? "No applications awaiting review are available."
          : `No ${stageLabels[stageFilter].toLowerCase()} applicants are available.`
        : "Submitted applications will appear here for review."}</p>`;
  }

  async function loadApplications() {
    if (loadingApplications || document.hidden) return;
    loadingApplications = true;
    if (refreshButton) refreshButton.disabled = true;
    try {
      const data = await apiRequest("api/teacher-applications.php");
      if (!Array.isArray(data.applications)) throw new Error("The teacher application service returned an invalid list.");
      applications = data.applications;
      renderDetails();
    } finally {
      loadingApplications = false;
      if (refreshButton) refreshButton.disabled = false;
    }
  }

  async function provisionTeacherAccess(application) {
    const result = await apiRequest("api/teacher-hire-invite.php", {
      method:"POST",
      body:JSON.stringify({application_id:application.id})
    });
    return result;
  }

  async function saveStatus(application, status) {
    await apiRequest("api/teacher-applications.php", {
      method:"PATCH",
      body:JSON.stringify({id:application.id, status})
    });
    application.status = status;
    renderDetails();
  }

  function showInviteResult(result) {
    const message = document.getElementById("teacher-hire-invite-message");
    if (result.account_exists) {
      message.textContent = `Teacher portal sign-in instructions were emailed to ${result.email}. They can use their existing password.`;
    } else {
      message.textContent = `A one-time password setup email was sent to ${result.email}. The link expires in 48 hours.`;
    }
    invitePanel.hidden = false;
    invitePanel.scrollIntoView({behavior:"smooth", block:"nearest"});
  }

  async function handleStatusChange(select) {
    const application = applications.find(record => record.id === select.dataset.id);
    if (!application) {
      feedback.textContent = "This application could not be found. Refresh and try again.";
      return;
    }
    const previousStatus = application.status || "Pending review";
    const nextStatus = select.value;
    select.disabled = true;
    try {
      let inviteResult = null;
      if (nextStatus === "Hired" && previousStatus !== "Hired") {
        feedback.textContent = "Preparing teacher access and sending the email…";
        inviteResult = await provisionTeacherAccess(application);
      }
      await saveStatus(application, nextStatus);
      if (inviteResult) showInviteResult(inviteResult);
      feedback.textContent = nextStatus === "Hired"
        ? "The applicant is marked Hired."
        : "Application status updated.";
    } catch (error) {
      console.error("Could not update teacher application status.", error);
      select.value = previousStatus;
      feedback.textContent = error.message;
    } finally {
      select.disabled = false;
    }
  }

  async function initialize() {
    try {
      const session = await apiRequest("api/status.php");
      csrfToken = session.csrf;
      if (!session.authenticated) {
        if (list) window.location.replace("dashboard.html");
        return;
      }
      if (!["academic_admin", "super_admin"].includes(session.role)) {
        if (list) window.location.replace("finance-dashboard.html");
        return;
      }
      if (feedback) {
        feedback.textContent = `Signed in as ${session.email} · ${roleNames[session.role]}.`;
      }
      await loadApplications();
    } catch (error) {
      console.error("Could not load teacher applications.", error);
      if (feedback) feedback.textContent = error.message;
    }
  }

  if (!list) {
    window.addEventListener("adonai:admin-session", event => {
      const session = event.detail;
      if (!session || !session.authenticated || !["academic_admin", "super_admin"].includes(session.role)) return;
      csrfToken = session.csrf;
      loadApplications().catch(error => {
        console.error("Could not load teacher application summary.", error);
      });
    });
  }

  if (list && feedback) {
    const title = document.getElementById("applications-title");
    const stageDescription = document.getElementById("applications-description");
    const label = stageFilter ? stageLabels[stageFilter] : "All applications";
    if (title) title.textContent = stageFilter
      ? stageFilter === "application" ? "Pending applications" : `${label} applicants`
      : label;
    if (stageDescription) {
      stageDescription.textContent = stageFilter
        ? stageFilter === "application"
          ? "Review applicant details and update the status for applications awaiting review."
          : `Review applicant details and update the status for candidates in ${label.toLowerCase()}.`
        : "Review applicant details and update each candidate's status.";
    }
    document.querySelectorAll("[data-application-stage-filter]").forEach(link => {
      if (link.dataset.applicationStageFilter === stageFilter) link.setAttribute("aria-current", "page");
    });
    list.addEventListener("change", event => {
      if (!(event.target instanceof Element)) return;
      const select = event.target.closest("[data-application-status]");
      if (select && statuses.includes(select.value)) handleStatusChange(select);
    });
    list.addEventListener("click", async event => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest("[data-teacher-invite]");
      if (!button) return;
      const application = applications.find(record => record.id === button.dataset.id);
      if (!application || application.status !== "Hired") return;
      button.disabled = true;
      try {
        showInviteResult(await provisionTeacherAccess(application));
      } catch (error) {
        console.error("Could not issue teacher password setup link.", error);
        feedback.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });
    if (refreshButton) refreshButton.addEventListener("click", () => {
      loadApplications().catch(error => {
        console.error("Could not refresh teacher applications.", error);
        feedback.textContent = error.message;
      });
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        loadApplications().catch(error => {
          console.error("Could not refresh teacher applications.", error);
          feedback.textContent = error.message;
        });
      }
    });
    window.setInterval(() => {
      loadApplications().catch(error => {
        console.error("Could not refresh teacher applications.", error);
        feedback.textContent = error.message;
      });
    }, 30000);
  }

  if (!list) {
    window.setInterval(() => {
      if (!csrfToken) return;
      loadApplications().catch(error => {
        console.error("Could not refresh teacher application summary.", error);
      });
    }, 30000);
  }

  initialize();
});
