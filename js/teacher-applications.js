document.addEventListener("DOMContentLoaded", () => {
  const storageKey = "adonai_demo_teacher_applications_v1";
  const statuses = ["Pending review", "Under review", "Shortlisted", "Interview", "Offer", "Hired", "Rejected", "Declined"];
  const stageLabels = {
    application: "Application",
    shortlist: "Shortlist",
    interview: "Interview",
    offer: "Offer",
    hired: "Hired",
    rejected: "Rejected"
  };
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
  const isValidApplication = application => application && typeof application === "object" &&
    ["id", "name", "email", "phone", "role", "experience", "qualification", "submittedAt"].every(key => typeof application[key] === "string") &&
    (application.message === undefined || typeof application.message === "string");
  const list = document.getElementById("teacher-application-list");
  const feedback = document.getElementById("teacher-application-review-feedback");
  const invitePanel = document.getElementById("teacher-hire-invite");
  const stageFilter = new URLSearchParams(window.location.search).get("stage") || "";
  const activeStage = Object.hasOwn(stageLabels, stageFilter) ? stageFilter : "";
  const sidebarToggle = document.getElementById("sidebar-toggle");
  const sidebar = document.getElementById("sidebar");

  function readApplications() {
    const applications = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (!Array.isArray(applications) || !applications.every(isValidApplication)) {
      throw new Error("Saved teacher applications have an invalid format.");
    }
    return applications;
  }

  function getCounts(applications) {
    const counts = {application:0, shortlist:0, interview:0, offer:0, hired:0, rejected:0};
    applications.forEach(application => {
      const stage = stageForStatus(application.status);
      if (stage) counts[stage] += 1;
    });
    return counts;
  }

  function renderSummary(applications) {
    const counts = getCounts(applications);
    const totalCount = document.getElementById("teacher-application-total");
    if (totalCount) totalCount.textContent = String(applications.length);
    const applicationsTotal = document.getElementById("applications-count-total");
    if (applicationsTotal) applicationsTotal.textContent = String(applications.length);
    const allCount = document.getElementById("applications-count-all");
    if (allCount) allCount.textContent = String(applications.length);
    Object.entries(counts).forEach(([stage, count]) => {
      const tabCount = document.getElementById(`applications-count-${stage}`);
      if (tabCount) tabCount.textContent = String(count);
    });
    const hiredRate = document.getElementById("applications-hired-rate");
    const rejectedRate = document.getElementById("applications-rejected-rate");
    if (hiredRate) hiredRate.textContent = `${applications.length ? (counts.hired / applications.length * 100).toFixed(1) : "0.0"}%`;
    if (rejectedRate) rejectedRate.textContent = `${applications.length ? (counts.rejected / applications.length * 100).toFixed(1) : "0.0"}%`;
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

  async function provisionTeacherAccess(application) {
    const statusResponse = await fetch("api/status.php", {credentials:"same-origin"});
    let status;
    try {
      status = await statusResponse.json();
    } catch (error) {
      throw new Error("The administrator service returned an unreadable response.");
    }
    if (!statusResponse.ok) throw new Error(status.error || "The administrator service is unavailable.");
    if (!status.authenticated) throw new Error("Sign in as an administrator on the dashboard before hiring a teacher.");
    const response = await fetch("api/teacher-hire-invite.php", {
      method:"POST",
      credentials:"same-origin",
      headers:{"Content-Type":"application/json","X-CSRF-Token":status.csrf},
      body:JSON.stringify({name:application.name,email:application.email})
    });
    let result;
    try {
      result = await response.json();
    } catch (error) {
      throw new Error("The teacher access service returned an unreadable response.");
    }
    if (!response.ok) throw new Error(result.error || "Teacher portal access could not be provisioned.");
    return result;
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

  async function handleHire(applications, application, previousStatus, select) {
    select.disabled = true;
    feedback.textContent = "Preparing teacher access and sending the email…";
    try {
      const result = await provisionTeacherAccess(application);
      application.status = "Hired";
      let saved = true;
      try {
        localStorage.setItem(storageKey, JSON.stringify(applications));
      } catch (error) {
        saved = false;
        console.error("Could not save hired application status.", error);
      }
      if (saved) renderDetails();
      else select.value = "Hired";
      showInviteResult(result);
      feedback.textContent = saved
        ? "The applicant is marked Hired."
        : "Portal access was provisioned, but the hired status could not be saved in this browser.";
    } catch (error) {
      console.error("Could not provision hired teacher access.", error);
      select.value = previousStatus;
      select.disabled = false;
      feedback.textContent = error.message;
    }
  }

  function renderDetails() {
    let applications;
    try {
      applications = readApplications();
    } catch (error) {
      console.error("Could not load teacher applications.", error);
      feedback.textContent = "Teacher applications could not be loaded from this browser.";
      list.replaceChildren();
      return;
    }

    renderSummary(applications);
    invitePanel.hidden = true;
    const visibleApplications = activeStage
      ? applications.filter(application => stageForStatus(application.status) === activeStage)
      : applications;
    feedback.textContent = applications.length
      ? `${activeStage === "application"
        ? `${visibleApplications.length} pending application${visibleApplications.length === 1 ? "" : "s"}`
        : `${visibleApplications.length}${activeStage ? ` ${stageLabels[activeStage].toLowerCase()}` : ""} applicant${visibleApplications.length === 1 ? "" : "s"}`} · ${applications.length} total applications`
      : "No teacher applications have been submitted in this browser.";
    list.innerHTML = visibleApplications.length
      ? visibleApplications.map(applicationCard).join("")
      : `<p class="application-empty-state">${activeStage
        ? activeStage === "application"
          ? "No applications awaiting review are available."
          : `No ${stageLabels[activeStage].toLowerCase()} applicants are available.`
        : "Submitted applications will appear here for review."}</p>`;
  }

  if (sidebarToggle && sidebar) {
    sidebarToggle.addEventListener("click", () => {
      const isOpen = sidebar.classList.toggle("open");
      sidebarToggle.setAttribute("aria-expanded", String(isOpen));
    });
  }

  if (list && feedback) {
    const title = document.getElementById("applications-title");
    const stageDescription = document.getElementById("applications-description");
    const label = activeStage ? stageLabels[activeStage] : "All applications";
    if (title) title.textContent = activeStage
      ? activeStage === "application" ? "Pending applications" : `${label} applicants`
      : label;
    if (stageDescription) {
      stageDescription.textContent = activeStage
        ? activeStage === "application"
          ? "Review applicant details and update the status for applications awaiting review."
          : `Review applicant details and update the status for candidates in ${label.toLowerCase()}.`
        : "Review applicant details and update each candidate's status.";
    }
    document.querySelectorAll("[data-application-stage-filter]").forEach(link => {
      if (link.dataset.applicationStageFilter === activeStage) link.setAttribute("aria-current", "page");
    });
    renderDetails();
    list.addEventListener("change", event => {
      if (!(event.target instanceof Element)) return;
      const select = event.target.closest("[data-application-status]");
      if (!select || !statuses.includes(select.value)) return;
      try {
        const applications = readApplications();
        const application = applications.find(record => record.id === select.dataset.id);
        if (!application) throw new Error("The selected application was not found.");
        const previousStatus = application.status || "Pending review";
        if (select.value === "Hired" && previousStatus !== "Hired") {
          handleHire(applications, application, previousStatus, select);
          return;
        }
        application.status = select.value;
        localStorage.setItem(storageKey, JSON.stringify(applications));
        renderDetails();
      } catch (error) {
        console.error("Could not update teacher application status.", error);
        feedback.textContent = "The review status could not be saved. Check browser storage settings and try again.";
      }
    });
    list.addEventListener("click", async event => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest("[data-teacher-invite]");
      if (!button) return;
      const application = readApplications().find(record => record.id === button.dataset.id);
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
  } else {
    try {
      renderSummary(readApplications());
    } catch (error) {
      console.error("Could not load teacher application summaries.", error);
    }
  }
});
