document.addEventListener("DOMContentLoaded", () => {
  const yearElement = document.getElementById("current-year");
  if (yearElement) yearElement.textContent = new Date().getFullYear();

  const menuToggle = document.querySelector(".menu-toggle");
  const navigation = document.querySelector(".main-nav");
  if (menuToggle && navigation) {
    menuToggle.addEventListener("click", () => {
      const isOpen = navigation.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
      menuToggle.textContent = isOpen ? "✕" : "☰";
    });
    navigation.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        navigation.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.textContent = "☰";
      });
    });
  }

  const enquiryForm = document.getElementById("admission-enquiry-form");
  const feedback = document.getElementById("form-feedback");
  if (enquiryForm && feedback) {
    enquiryForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (!enquiryForm.reportValidity()) return;
      const formData = new FormData(enquiryForm);
      const submit = enquiryForm.querySelector('button[type="submit"]');
      submit.disabled = true;
      feedback.classList.add("visible");
      feedback.textContent = "Sending your enquiry…";
      try {
        const response = await fetch("api/admissions.php", {
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            guardian_name:String(formData.get("guardianName") || "").trim(),
            guardian_email:String(formData.get("email") || "").trim(),
            guardian_phone:String(formData.get("phone") || "").trim(),
            learner_name:String(formData.get("learnerName") || "").trim(),
            learner_email:String(formData.get("learnerEmail") || "").trim(),
            level:String(formData.get("level") || ""),
            message:String(formData.get("message") || "").trim(),
            consent:formData.get("consent") === "true",
            guardian_email_consent:formData.get("guardianEmailConsent") === "on",
            learner_email_consent:formData.get("learnerEmailConsent") === "on"
          })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Your enquiry could not be saved.");
        feedback.textContent = `${result.message} Reference: ${result.reference}.`;
        enquiryForm.reset();
      } catch (error) {
        console.error("Could not submit admissions enquiry.", error);
        feedback.textContent = error instanceof TypeError
          ? "The admissions service is unavailable. Please try again later or contact the school office."
          : error.message;
      } finally {
        submit.disabled = false;
      }
    });
  }

  const teacherApplicationForm = document.getElementById("teacher-application-form");
  const teacherApplicationFeedback = document.getElementById("teacher-application-feedback");
  if (teacherApplicationForm && teacherApplicationFeedback) {
    teacherApplicationForm.addEventListener("submit", event => {
      event.preventDefault();
      if (!teacherApplicationForm.reportValidity()) return;
      const formData = new FormData(teacherApplicationForm);
      const application = {
        id: `JOB-${Date.now()}`,
        name: String(formData.get("name") || "").trim(),
        email: String(formData.get("email") || "").trim(),
        phone: String(formData.get("phone") || "").trim(),
        role: String(formData.get("role") || "").trim(),
        experience: String(formData.get("experience") || "").trim(),
        qualification: String(formData.get("qualification") || "").trim(),
        message: String(formData.get("message") || "").trim(),
        status: "Pending review",
        submittedAt: new Date().toISOString()
      };
      try {
        const key = "adonai_demo_teacher_applications_v1";
        const records = JSON.parse(localStorage.getItem(key) || "[]");
        if (!Array.isArray(records)) throw new Error("Saved teacher applications are not a list.");
        records.push(application);
        localStorage.setItem(key, JSON.stringify(records));
        teacherApplicationFeedback.textContent = `Application saved in this browser. Reference: ${application.id}. It has not been sent to the school.`;
        teacherApplicationFeedback.classList.add("visible");
        teacherApplicationForm.reset();
      } catch (error) {
        console.error("Could not save teacher application.", error);
        teacherApplicationFeedback.textContent = "The browser could not save this application. Check browser storage settings and try again.";
        teacherApplicationFeedback.classList.add("visible");
      }
    });
  }

  const portalFeedback = document.getElementById("portal-feedback");
  document.querySelectorAll("[data-role]").forEach(button => {
    button.addEventListener("click", () => {
      if (button.dataset.role === "Administrator") {
        window.location.href = "dashboard.html";
        return;
      }
      if (button.dataset.role === "Student / Parent") {
        window.location.href = "student/portal.html";
        return;
      }
      if (!portalFeedback) return;
      portalFeedback.replaceChildren();
      const heading = document.createElement("strong");
      heading.textContent = `${button.dataset.role} portal`;
      const message = document.createElement("span");
      message.textContent = "The teacher portal is planned for a later stage. No user has been authenticated.";
      portalFeedback.append(heading, message);
    });
  });
});

/* ===== Demo teacher application review ===== */
(() => {
  "use strict";
  const STORAGE_KEY = "adonai_demo_teacher_applications_v1";
  const STATUSES = ["Pending review", "Under review", "Shortlisted", "Interview", "Offer", "Hired", "Rejected", "Declined"];
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, character => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]));
  const STAGE_LABELS = {application:"Applications", shortlist:"Shortlisted", interview:"Interviews", offer:"Offers", hired:"Hired", rejected:"Rejected"};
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
  let activeStageFilter = "";

  function readApplications() {
    const applications = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(applications) || !applications.every(isValidApplication)) {
      throw new Error("Saved teacher applications have an invalid format.");
    }
    return applications;
  }

  function renderApplications(container, feedback) {
    let applications;
    try {
      applications = readApplications();
    } catch (error) {
      console.error("Could not load teacher applications.", error);
      feedback.textContent = "Teacher applications could not be loaded from this browser.";
      container.replaceChildren();
      return;
    }

    feedback.textContent = applications.length
      ? `${applications.length} application${applications.length === 1 ? "" : "s"} saved in this browser.`
      : "No teacher applications have been submitted in this browser.";
    const counts = {application:0, shortlist:0, interview:0, offer:0, hired:0, rejected:0};
    applications.forEach(application => {
      const status = application.status;
      if (status === "Pending review") counts.application++;
      else if (status === "Under review" || status === "Shortlisted") counts.shortlist++;
      else if (status === "Interview") counts.interview++;
      else if (status === "Offer") counts.offer++;
      else if (status === "Hired") counts.hired++;
      else if (status === "Rejected" || status === "Declined") counts.rejected++;
    });
    Object.entries(counts).forEach(([stage, count]) => {
      const target = document.getElementById(`stage-${stage}-count`);
      if (target) target.textContent = count;
    });
    const total = applications.length;
    const hiredRate = document.getElementById("hired-rate");
    const rejectedRate = document.getElementById("rejected-rate");
    if (hiredRate) hiredRate.textContent = `${total ? (counts.hired / total * 100).toFixed(1) : "0.0"}%`;
    if (rejectedRate) rejectedRate.textContent = `${total ? (counts.rejected / total * 100).toFixed(1) : "0.0"}%`;
    const visibleApplications = activeStageFilter
      ? applications.filter(application => stageForStatus(application.status) === activeStageFilter)
      : applications;
    const resultsLabel = document.getElementById("application-results-label");
    const showAllButton = document.getElementById("show-all-applications");
    if (resultsLabel) {
      resultsLabel.textContent = activeStageFilter
        ? `${STAGE_LABELS[activeStageFilter]} · ${visibleApplications.length} applicant${visibleApplications.length === 1 ? "" : "s"}`
        : `Showing all ${applications.length} application${applications.length === 1 ? "" : "s"}`;
    }
    if (showAllButton) showAllButton.hidden = !activeStageFilter;
    document.querySelectorAll("[data-application-stage]").forEach(button => {
      const selected = button.dataset.applicationStage === activeStageFilter;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-expanded", String(selected));
    });
    container.innerHTML = visibleApplications.length ? visibleApplications.map(application => {
      const status = STATUSES.includes(application.status) ? application.status : "Pending review";
      const submittedAt = application.submittedAt ? new Date(application.submittedAt).toLocaleString() : "Date unavailable";
      return `<article class="application-review-card">
        <div class="application-review-heading"><div><h3>${escapeHtml(application.name)}</h3><p>${escapeHtml(application.role)} · Submitted ${escapeHtml(submittedAt)}</p></div>
          <label class="application-status">Review status<select data-application-status data-id="${escapeHtml(application.id)}">${STATUSES.map(option => `<option${option === status ? " selected" : ""}>${option}</option>`).join("")}</select></label>
        </div>
        <dl class="application-details">
          <div><dt>Email</dt><dd>${escapeHtml(application.email)}</dd></div>
          <div><dt>Phone</dt><dd>${escapeHtml(application.phone)}</dd></div>
          <div><dt>Qualifications</dt><dd>${escapeHtml(application.qualification)}</dd></div>
          <div><dt>Teaching experience</dt><dd>${escapeHtml(application.experience)}</dd></div>
          ${application.message ? `<div class="application-additional"><dt>Additional information</dt><dd>${escapeHtml(application.message)}</dd></div>` : ""}
          <div><dt>Reference</dt><dd>${escapeHtml(application.id)}</dd></div>
        </dl>
      </article>`;
    }).join("") : activeStageFilter
      ? `<p class="application-empty-state">No ${STAGE_LABELS[activeStageFilter].toLowerCase()} applicants are available.</p>`
      : '<p class="application-empty-state">Submitted applications will appear here for review.</p>';
  }

  document.addEventListener("DOMContentLoaded", () => {
    const container = document.getElementById("teacher-application-list");
    const feedback = document.getElementById("teacher-application-review-feedback");
    if (!container || !feedback) return;
    renderApplications(container, feedback);
    document.querySelectorAll("[data-application-stage]").forEach(button => {
      button.addEventListener("click", () => {
        activeStageFilter = button.dataset.applicationStage;
        renderApplications(container, feedback);
        document.getElementById("teacher-applications").scrollIntoView({behavior:"smooth", block:"start"});
      });
    });
    document.getElementById("show-all-applications").addEventListener("click", () => {
      activeStageFilter = "";
      renderApplications(container, feedback);
    });
    container.addEventListener("change", event => {
      if (!(event.target instanceof Element)) return;
      const select = event.target.closest("[data-application-status]");
      if (!select || !STATUSES.includes(select.value)) return;
      try {
        const applications = readApplications();
        const application = applications.find(record => record.id === select.dataset.id);
        if (!application) throw new Error("The selected application was not found.");
        application.status = select.value;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(applications));
        renderApplications(container, feedback);
      } catch (error) {
        console.error("Could not update teacher application status.", error);
        feedback.textContent = "The review status could not be saved. Check browser storage settings and try again.";
      }
    });
  });
})();

/* ===== Demo public announcements ===== */
(() => {
  "use strict";
  const STORAGE_KEY = "adonai_demo_announcements_v1";
  const CATEGORIES = ["School update", "Admissions", "Events", "Important notice"];
  const $ = id => document.getElementById(id);
  const publicDefaults = new WeakMap();

  function isValidAnnouncement(item) {
    return item && typeof item === "object" &&
      ["id", "title", "category", "body", "createdAt", "updatedAt"].every(key => typeof item[key] === "string") &&
      CATEGORIES.includes(item.category) &&
      Number.isFinite(Date.parse(item.createdAt)) &&
      Number.isFinite(Date.parse(item.updatedAt));
  }

  function readAnnouncements() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) return [];
    const announcements = JSON.parse(saved);
    if (!Array.isArray(announcements) || !announcements.every(isValidAnnouncement)) {
      throw new Error("Saved announcements have an invalid format.");
    }
    return announcements;
  }

  function formatDate(value) {
    return new Date(value).toLocaleDateString(undefined, {year:"numeric", month:"short", day:"numeric"});
  }

  function createPublicCard(announcement, index) {
    const card = document.createElement("article");
    card.className = `notice-card${index % 2 ? " notice-card-muted" : ""}`;
    const top = document.createElement("div");
    top.className = "notice-card-top";
    const tag = document.createElement("span");
    tag.className = `notice-tag${index % 2 ? " notice-tag-dark" : ""}`;
    tag.textContent = announcement.category.toUpperCase();
    const date = document.createElement("span");
    date.className = "notice-date";
    date.textContent = `Updated ${formatDate(announcement.updatedAt)}`;
    top.append(tag, date);
    const title = document.createElement("h3");
    title.textContent = announcement.title;
    const body = document.createElement("p");
    body.textContent = announcement.body;
    card.append(top, title, body);
    return card;
  }

  function renderPublicAnnouncements(container) {
    try {
      const announcements = readAnnouncements().sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      if (!publicDefaults.has(container)) {
        publicDefaults.set(container, Array.from(container.children, child => child.cloneNode(true)));
      }
      if (!announcements.length) {
        container.replaceChildren(...publicDefaults.get(container).map(child => child.cloneNode(true)));
        return;
      }
      container.replaceChildren(...announcements.map(createPublicCard));
    } catch (error) {
      console.error("Could not load public announcements.", error);
      const message = document.createElement("p");
      message.className = "announcement-empty";
      message.textContent = "Announcements could not be loaded from this browser.";
      container.replaceChildren(message);
    }
  }

  function setFeedback(message, isError = false) {
    const feedback = $("announcement-feedback");
    if (!feedback) return;
    feedback.textContent = message;
    feedback.classList.toggle("announcement-feedback-error", isError);
  }

  function renderAdminAnnouncements() {
    const list = $("announcement-list");
    const count = $("announcement-count");
    if (!list || !count) return;
    let announcements;
    try {
      announcements = readAnnouncements().sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    } catch (error) {
      console.error("Could not load administrator announcements.", error);
      count.textContent = "Unavailable";
      const message = document.createElement("p");
      message.className = "announcement-empty";
      message.textContent = "Saved announcements could not be loaded. Check browser storage or contact the site administrator.";
      list.replaceChildren(message);
      setFeedback("Announcements could not be loaded from this browser.", true);
      return;
    }

    count.textContent = `${announcements.length} announcement${announcements.length === 1 ? "" : "s"}`;
    if (!announcements.length) {
      const message = document.createElement("p");
      message.className = "announcement-empty";
      message.textContent = "No announcements have been published yet.";
      list.replaceChildren(message);
      return;
    }

    const entries = announcements.map(announcement => {
      const item = document.createElement("article");
      item.className = "announcement-item";
      const content = document.createElement("div");
      content.className = "announcement-item-content";
      const meta = document.createElement("div");
      meta.className = "announcement-item-meta";
      const category = document.createElement("strong");
      category.textContent = announcement.category;
      const date = document.createElement("span");
      date.textContent = `Updated ${formatDate(announcement.updatedAt)}`;
      meta.append(category, date);
      const title = document.createElement("h4");
      title.textContent = announcement.title;
      const body = document.createElement("p");
      body.textContent = announcement.body;
      content.append(meta, title, body);

      const actions = document.createElement("div");
      actions.className = "announcement-item-actions";
      const edit = document.createElement("button");
      edit.className = "button button-outline";
      edit.type = "button";
      edit.dataset.announcementAction = "edit";
      edit.dataset.id = announcement.id;
      edit.setAttribute("aria-label", `Edit ${announcement.title}`);
      edit.textContent = "Edit";
      const remove = document.createElement("button");
      remove.className = "button button-outline";
      remove.type = "button";
      remove.dataset.announcementAction = "delete";
      remove.dataset.id = announcement.id;
      remove.setAttribute("aria-label", `Delete ${announcement.title}`);
      remove.textContent = "Delete";
      actions.append(edit, remove);
      item.append(content, actions);
      return item;
    });
    list.replaceChildren(...entries);
  }

  function resetAnnouncementForm() {
    const form = $("announcement-form");
    if (!form) return;
    form.reset();
    $("announcement-id").value = "";
    $("save-announcement").innerHTML = "Publish announcement <span>→</span>";
    $("cancel-announcement-edit").hidden = true;
  }

  function saveAnnouncement(event) {
    event.preventDefault();
    const form = $("announcement-form");
    if (!form.reportValidity()) return;

    let announcements;
    try {
      announcements = readAnnouncements();
    } catch (error) {
      console.error("Could not save announcement.", error);
      setFeedback("Saved announcements could not be read, so this change was not saved.", true);
      return;
    }

    const id = $("announcement-id").value;
    const now = new Date().toISOString();
    const announcement = {
      id: id || (window.crypto && typeof window.crypto.randomUUID === "function" ? window.crypto.randomUUID() : `announcement-${Date.now()}-${Math.random().toString(36).slice(2)}`),
      title: $("announcement-title").value.trim(),
      category: $("announcement-category").value,
      body: $("announcement-body").value.trim(),
      createdAt: now,
      updatedAt: now
    };

    if (id) {
      const existing = announcements.find(item => item.id === id);
      if (!existing) {
        setFeedback("This announcement no longer exists. Reload the list and try again.", true);
        renderAdminAnnouncements();
        return;
      }
      announcement.createdAt = existing.createdAt;
      announcements = announcements.map(item => item.id === id ? announcement : item);
    } else {
      announcements.push(announcement);
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(announcements));
    } catch (error) {
      console.error("Could not save announcement to browser storage.", error);
      setFeedback("The browser could not save this announcement. Check storage settings and try again.", true);
      return;
    }

    resetAnnouncementForm();
    renderAdminAnnouncements();
    setFeedback(id ? "Announcement updated and published in this browser." : "Announcement published in this browser.");
  }

  function handleAdminAnnouncementAction(event) {
    const button = event.target.closest("[data-announcement-action]");
    if (!button) return;
    let announcements;
    try {
      announcements = readAnnouncements();
    } catch (error) {
      console.error("Could not update administrator announcements.", error);
      setFeedback("Saved announcements could not be loaded from this browser.", true);
      return;
    }
    const announcement = announcements.find(item => item.id === button.dataset.id);
    if (!announcement) {
      setFeedback("This announcement could not be found. Refresh the list and try again.", true);
      renderAdminAnnouncements();
      return;
    }

    if (button.dataset.announcementAction === "edit") {
      $("announcement-id").value = announcement.id;
      $("announcement-title").value = announcement.title;
      $("announcement-category").value = announcement.category;
      $("announcement-body").value = announcement.body;
      $("save-announcement").innerHTML = "Save changes <span>→</span>";
      $("cancel-announcement-edit").hidden = false;
      $("announcement-title").focus();
      setFeedback(`Editing “${announcement.title}”.`);
      return;
    }

    if (button.dataset.announcementAction === "delete" && window.confirm(`Delete “${announcement.title}”?`)) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(announcements.filter(item => item.id !== announcement.id)));
        if ($("announcement-id").value === announcement.id) resetAnnouncementForm();
        renderAdminAnnouncements();
        setFeedback("Announcement deleted from this browser.");
      } catch (error) {
        console.error("Could not delete announcement from browser storage.", error);
        setFeedback("The browser could not delete this announcement. Check storage settings and try again.", true);
      }
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const publicAnnouncements = $("public-announcements");
    if (publicAnnouncements) renderPublicAnnouncements(publicAnnouncements);

    const form = $("announcement-form");
    const list = $("announcement-list");
    if (!form || !list) return;
    renderAdminAnnouncements();
    form.addEventListener("submit", saveAnnouncement);
    list.addEventListener("click", handleAdminAnnouncementAction);
    $("cancel-announcement-edit").addEventListener("click", () => {
      resetAnnouncementForm();
      setFeedback("Edit cancelled.");
    });
  });

  window.addEventListener("storage", event => {
    if (event.key !== STORAGE_KEY) return;
    const publicAnnouncements = $("public-announcements");
    if (publicAnnouncements) renderPublicAnnouncements(publicAnnouncements);
    if ($("announcement-list")) renderAdminAnnouncements();
  });
})();

// Fictional term results shared by the student portal and administrator progress views.
const DEMO_ACADEMICS = {
  "AD-2026-001": {average:84, term:"Term 1", subjects:[["English Language",86],["Mathematics",89],["Science",82],["Computing",91],["Social Studies",78],["Creative Arts",80]], comment:"Ama has shown good effort and a positive attitude toward learning. Continue practising problem-solving and reading regularly."},
  "AD-2026-002": {average:77, term:"Term 1", subjects:[["English Language",79],["Mathematics",74],["Integrated Science",81],["Computing",85],["Social Studies",72],["French",71]], comment:"Kojo participates well in class. More consistent revision and completion of assignments will support further progress."},
  "AD-2026-003": {average:88, term:"Term 1", subjects:[["Language and Literacy",90],["Numeracy",86],["Our World",88],["Creative Activities",89]], comment:"Efua is developing confidence and curiosity in classroom activities. Keep encouraging reading, counting and creative play."},
  "AD-2026-004": {average:69, term:"Term 1", subjects:[["English Language",71],["Core Mathematics",64],["Integrated Science",70],["Social Studies",73],["Computing",67],["Elective Mathematics",69]], comment:"Kofi should maintain a steady study timetable and seek support in topics that need further practice."},
  "AD-2026-005": {average:81, term:"Term 1", subjects:[["English Language",83],["Mathematics",85],["Science",79],["Computing",82],["Our World",76]], comment:"Abena is making steady progress. Regular reading and careful checking of written work are encouraged."},
  "AD-2026-006": {average:74, term:"Term 1", subjects:[["English Language",76],["Mathematics",71],["Integrated Science",75],["Computing",80],["Social Studies",68]], comment:"Yaw is progressing well in practical activities. Focused revision of class notes will help strengthen results."}
};

const DEMO_TEACHER_ASSIGNMENTS = [
  {teacher:"Akua Mensah", level:"Early Years", className:"Kindergarten 2", subject:"Language and Literacy"},
  {teacher:"Daniel Ofori", level:"Primary School", className:"Primary 4", subject:"Science"},
  {teacher:"Nana Owusu", level:"Primary School", className:"Primary 5", subject:"Mathematics"},
  {teacher:"Kwame Asante", level:"Junior High School", className:"JHS 1", subject:"Computing"},
  {teacher:"Esi Boateng", level:"Junior High School", className:"JHS 2", subject:"Integrated Science"},
  {teacher:"Yaw Addo", level:"Senior High School", className:"SHS 1", subject:"Core Mathematics"}
];

/* ===== Administrator dashboard behavior ===== */
(() => {
  "use strict";
  const STORAGE_KEY = "adonai_demo_students_v1";
  const LEVELS = ["Early Years", "Primary School", "Junior High School", "Senior High School"];
  const CLASS_MAP = {
    "Early Years": ["Nursery 1", "Nursery 2", "Kindergarten 1", "Kindergarten 2"],
    "Primary School": ["Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6"],
    "Junior High School": ["JHS 1", "JHS 2", "JHS 3"],
    "Senior High School": ["SHS 1", "SHS 2", "SHS 3"]
  };
  const avatarClasses = ["", "avatar-gold", "avatar-green", "avatar-violet"];
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const byId = (id) => document.getElementById(id);
  let students = [];
  let visibleStudents = [];
  let selectedIds = new Set();
  let toastTimeout;

  function makeDemoStudents() {
    return [
      {id:"AD-2026-001",firstName:"Ama",lastName:"Mensah",dob:"2015-04-18",gender:"Female",level:"Primary School",className:"Primary 5",guardian:"Kwame Mensah",phone:"0240000001",email:"ama.parent@example.com",status:"Active",createdAt:"2026-09-03T09:00:00.000Z"},
      {id:"AD-2026-002",firstName:"Kojo",lastName:"Owusu",dob:"2012-11-02",gender:"Male",level:"Junior High School",className:"JHS 2",guardian:"Abena Owusu",phone:"0240000002",email:"kojo.parent@example.com",status:"Active",createdAt:"2026-09-05T10:30:00.000Z"},
      {id:"AD-2026-003",firstName:"Efua",lastName:"Boateng",dob:"2018-07-12",gender:"Female",level:"Early Years",className:"Kindergarten 2",guardian:"Yaw Boateng",phone:"0240000003",email:"efua.parent@example.com",status:"Active",createdAt:"2026-09-06T12:00:00.000Z"},
      {id:"AD-2026-004",firstName:"Kofi",lastName:"Addo",dob:"2009-02-21",gender:"Male",level:"Senior High School",className:"SHS 1",guardian:"Akosua Addo",phone:"0240000004",email:"",status:"Inactive",createdAt:"2026-09-08T08:15:00.000Z"},
      {id:"AD-2026-005",firstName:"Abena",lastName:"Asare",dob:"2016-08-30",gender:"Female",level:"Primary School",className:"Primary 4",guardian:"Nana Asare",phone:"0240000005",email:"abena.parent@example.com",status:"Active",createdAt:"2026-09-09T14:20:00.000Z"},
      {id:"AD-2026-006",firstName:"Yaw",lastName:"Appiah",dob:"2013-01-14",gender:"Male",level:"Junior High School",className:"JHS 1",guardian:"Esi Appiah",phone:"0240000006",email:"yaw.parent@example.com",status:"Active",createdAt:"2026-09-10T11:45:00.000Z"}
    ];
  }

  function loadStudents() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === null) {
        students = makeDemoStudents();
        saveStudents();
        return;
      }
      const parsed = JSON.parse(stored);
      students = Array.isArray(parsed) ? parsed.filter(isValidStudent) : makeDemoStudents();
    } catch (error) {
      students = makeDemoStudents();
      showToast("Browser storage could not be read. Loaded temporary demo records.");
    }
  }

  function isValidStudent(student) {
    return student && typeof student.id === "string" &&
      typeof student.firstName === "string" && typeof student.lastName === "string" &&
      LEVELS.includes(student.level) && typeof student.className === "string";
  }

  function saveStudents() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(students));
      return true;
    } catch (error) {
      showToast("Could not save to browser storage. Your changes may not persist.");
      return false;
    }
  }

  function safeText(value) {
    return String(value ?? "");
  }

  function initials(student) {
    return `${student.firstName.trim().charAt(0)}${student.lastName.trim().charAt(0)}`.toUpperCase();
  }

  function escapeHtml(value) {
    return safeText(value).replace(/[&<>"']/g, char => ({
      "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    }[char]));
  }

  function refreshClassOptions(levelSelect, classSelect, includeAll = false, selected = "") {
    const level = levelSelect.value;
    const options = level ? (CLASS_MAP[level] || []) : Object.values(CLASS_MAP).flat();
    const firstText = includeAll ? "All classes" : "Select class";
    classSelect.replaceChildren(new Option(firstText, ""));
    [...new Set(options)].forEach(name => classSelect.add(new Option(name, name)));
    if (selected && options.includes(selected)) classSelect.value = selected;
  }

  function renderStats() {
    byId("stat-total").textContent = students.length;
    byId("stat-active").textContent = students.filter(s => s.status === "Active").length;
    byId("stat-inactive").textContent = students.filter(s => s.status === "Inactive").length;
    byId("stat-levels").textContent = new Set(students.map(s => s.level)).size;
    byId("sidebar-student-count").textContent = students.length;
  }

  function renderProgressChart(containerId, entries, emptyMessage) {
    const chart = byId(containerId);
    const sortedEntries = [...entries].sort((a, b) => {
      if (a.value === null) return b.value === null ? a.label.localeCompare(b.label) : 1;
      if (b.value === null) return -1;
      return a.value - b.value || a.label.localeCompare(b.label);
    });
    const axis = `<div class="progress-chart-axis" aria-hidden="true"><span></span><div class="progress-chart-axis-track"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div><span></span></div>`;
    const rows = sortedEntries.map(entry => {
      const value = entry.value === null ? null : Math.max(0, Math.min(100, entry.value));
      const detail = entry.detail ? `<small>${escapeHtml(entry.detail)}</small>` : "";
      return `<div class="progress-chart-row${value === null ? " progress-chart-row-unavailable" : ""}">
        <div class="progress-chart-label"><strong>${escapeHtml(entry.label)}</strong>${detail}</div>
        <div class="progress-chart-track" role="img" aria-label="${escapeHtml(entry.label)}: ${value === null ? "no results recorded" : `${value}%`}" title="${value === null ? "No results recorded" : `${value}%`}">
          ${value === null ? "" : `<span style="width:${value}%"></span>`}
        </div>
        <strong class="progress-chart-value">${value === null ? "—" : `${value}%`}</strong>
      </div>`;
    }).join("");
    chart.innerHTML = sortedEntries.length
      ? `${axis}<div class="progress-chart-rows">${rows}</div>`
      : `<p class="progress-chart-empty">${escapeHtml(emptyMessage)}</p>`;
  }

  function renderProgressLineChart(containerId, entries, emptyMessage) {
    const chart = byId(containerId);
    const points = entries.filter(entry => Number.isFinite(entry.value))
      .map(entry => ({...entry, value: Math.max(0, Math.min(100, entry.value))}));
    if (!points.length) {
      chart.innerHTML = `<p class="progress-chart-empty">${escapeHtml(emptyMessage)}</p>`;
      return;
    }
    const width = 760, height = 300, left = 54, right = 18, top = 18, bottom = 42;
    const plotWidth = width - left - right, plotHeight = height - top - bottom;
    const x = index => points.length === 1 ? left + plotWidth / 2 : left + index * plotWidth / (points.length - 1);
    const y = value => top + (100 - value) * plotHeight / 100;
    const coords = points.map((point, index) => ({x:x(index), y:y(point.value), ...point}));
    const path = coords.slice(0, -1).map((point, index) => {
      const next = coords[index + 1], mid = (point.x + next.x) / 2;
      return `${index ? "" : `M ${point.x} ${point.y} `}C ${mid} ${point.y}, ${mid} ${next.y}, ${next.x} ${next.y}`;
    }).join(" ");
    const grid = [0, 20, 40, 60, 80, 100].map(value => {
      const yy = y(value);
      return `<g><line x1="${left}" y1="${yy}" x2="${width-right}" y2="${yy}" class="chart-gridline"/><text x="${left-10}" y="${yy+4}" text-anchor="end" class="chart-axis-label">${value}%</text></g>`;
    }).join("");
    const tickIndexes = points.length <= 7 ? points.map((_, index) => index) : [0, Math.round((points.length-1)/4), Math.round((points.length-1)/2), Math.round((points.length-1)*3/4), points.length-1].filter((index, i, all) => all.indexOf(index) === i);
    const ticks = tickIndexes.map(index => `<text x="${x(index)}" y="${height-13}" text-anchor="middle" class="chart-axis-label">${index+1}</text>`).join("");
    const marks = coords.map(point => `<circle cx="${point.x}" cy="${point.y}" r="4.5" class="chart-point"><title>${escapeHtml(point.label)} — ${point.value}%${point.detail ? ` · ${escapeHtml(point.detail)}` : ""}</title></circle>`).join("");
    const isStudent = containerId === "student-progress-chart";
    const seriesLabel = isStudent ? "Term 1 student average" : "Teacher class average";
    chart.innerHTML = `<div class="progress-chart-legend"><span class="chart-legend-dot"></span>${seriesLabel}</div>
      <div class="progress-line-chart-wrap"><svg class="progress-line-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(seriesLabel)} by record, from 0 to 100 percent">
        ${grid}<line x1="${left}" y1="${top+plotHeight}" x2="${width-right}" y2="${top+plotHeight}" class="chart-baseline"/>
        ${path ? `<path d="${path}" class="chart-series-line"/>` : ""}${marks}${ticks}
        <text x="${left + plotWidth/2}" y="${height-1}" text-anchor="middle" class="chart-axis-title">${isStudent ? "Student" : "Teacher assignment"} number</text>
      </svg></div>`;
  }

  function renderProgress() {
    const studentsWithResults = students.filter(student => {
      const results = DEMO_ACADEMICS[student.id];
      return student.status === "Active" && results && Number.isFinite(results.average);
    });
    const schoolAverage = studentsWithResults.length
      ? Math.round(studentsWithResults.reduce((total, student) => total + DEMO_ACADEMICS[student.id].average, 0) / studentsWithResults.length)
      : null;
    byId("progress-student-count").textContent = `${studentsWithResults.length} / ${students.filter(student => student.status === "Active").length}`;
    byId("progress-school-average").textContent = schoolAverage === null ? "—" : `${schoolAverage}%`;
    byId("progress-teacher-count").textContent = DEMO_TEACHER_ASSIGNMENTS.length;

    renderProgressLineChart("student-progress-chart", students.filter(student => student.status === "Active").map(student => {
      const result = DEMO_ACADEMICS[student.id];
      return {
        label: `${student.firstName} ${student.lastName}`,
        detail: `${student.level} · ${student.className} · ${student.status}`,
        value: result && Number.isFinite(result.average) ? result.average : null
      };
    }), "No student records are available to chart.");

    const studentList = byId("student-progress-list");
    const progressClassFilter = byId("progress-class-filter");
    const selectedProgressClass = progressClassFilter.value;
    const activeStudents = students.filter(student => student.status === "Active");
    const classGroups = new Map();
    activeStudents.forEach(student => {
      const key = JSON.stringify([student.level, student.className]);
      if (!classGroups.has(key)) classGroups.set(key, {level:student.level, className:student.className});
    });
    const orderedClasses = [...classGroups.entries()].sort((a, b) => {
      const levelOrder = LEVELS.indexOf(a[1].level) - LEVELS.indexOf(b[1].level);
      if (levelOrder) return levelOrder;
      return (CLASS_MAP[a[1].level] || []).indexOf(a[1].className) -
        (CLASS_MAP[b[1].level] || []).indexOf(b[1].className);
    });
    progressClassFilter.replaceChildren(new Option("All classes", ""));
    orderedClasses.forEach(([key, group]) => {
      progressClassFilter.add(new Option(`${group.className} · ${group.level}`, key));
    });
    if (classGroups.has(selectedProgressClass)) progressClassFilter.value = selectedProgressClass;
    const filteredStudents = activeStudents.filter(student =>
      !progressClassFilter.value || JSON.stringify([student.level, student.className]) === progressClassFilter.value
    ).sort((a, b) => {
      const levelOrder = LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level);
      if (levelOrder) return levelOrder;
      const classOrder = (CLASS_MAP[a.level] || []).indexOf(a.className) -
        (CLASS_MAP[b.level] || []).indexOf(b.className);
      return classOrder || `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`);
    });
    let previousClassKey = "";
    studentList.innerHTML = filteredStudents.map(student => {
      const classKey = JSON.stringify([student.level, student.className]);
      const classHeading = classKey !== previousClassKey
        ? `<tr class="progress-results-group"><th colspan="6">${escapeHtml(student.level)} · ${escapeHtml(student.className)}</th></tr>`
        : "";
      previousClassKey = classKey;
      const result = DEMO_ACADEMICS[student.id];
      const hasResult = result && Number.isFinite(result.average);
      const subjects = hasResult
        ? `<details class="progress-subject-details"><summary>View ${result.subjects.length} subject results</summary><ul>${result.subjects.map(([subject, score]) =>
          `<li><span>${escapeHtml(subject)}</span><strong>${escapeHtml(score)}%</strong></li>`
        ).join("")}</ul><p>${escapeHtml(result.comment)}</p></details>`
        : '<span class="progress-results-unavailable">No results recorded</span>';
      return `${classHeading}<tr>
        <td><strong>${escapeHtml(student.firstName)} ${escapeHtml(student.lastName)}</strong></td>
        <td>${escapeHtml(student.id)}</td>
        <td>${escapeHtml(student.className)}</td>
        <td>${hasResult ? escapeHtml(result.term) : "—"}</td>
        <td>${subjects}</td>
        <td>${hasResult ? `<strong class="progress-results-average">${escapeHtml(result.average)}%</strong>` : "—"}</td>
      </tr>`;
    }).join("");
    byId("progress-results-count").textContent = `${filteredStudents.length} active student${filteredStudents.length === 1 ? "" : "s"}`;
    byId("progress-results-empty").hidden = filteredStudents.length > 0;
    studentList.closest(".progress-results-table-wrap").hidden = filteredStudents.length === 0;

    const teacherList = byId("teacher-progress-list");
    const teacherProgress = DEMO_TEACHER_ASSIGNMENTS.map(assignment => {
      const classStudents = students.filter(student =>
        student.status === "Active" && student.level === assignment.level && student.className === assignment.className
      );
      const results = classStudents.map(student => {
        const result = DEMO_ACADEMICS[student.id];
        const subjectResult = result && result.subjects.find(([subject]) => subject === assignment.subject);
        return subjectResult ? subjectResult[1] : null;
      }).filter(Number.isFinite);
      const completion = classStudents.length ? Math.round(results.length / classStudents.length * 100) : 0;
      const average = results.length ? Math.round(results.reduce((total, score) => total + score, 0) / results.length) : null;
      const summary = classStudents.length
        ? `${results.length} of ${classStudents.length} active student${classStudents.length === 1 ? "" : "s"} assessed`
        : "No active students in this class";
      return {
        teacher: assignment.teacher,
        subject: assignment.subject,
        className: assignment.className,
        studentCount: classStudents.length,
        completion,
        average,
        summary
      };
    });
    renderProgressLineChart("teacher-progress-chart", teacherProgress.map(progress => ({
      label: progress.teacher,
      detail: `${progress.subject} · ${progress.className}`,
      value: progress.studentCount ? progress.average : null
    })), "No teacher assignments are available to chart.");
    teacherList.innerHTML = teacherProgress.map(progress => {
      return `<article class="progress-card teacher-progress-card">
        <div class="progress-card-heading"><div><h4>${escapeHtml(progress.teacher)}</h4><p>${escapeHtml(progress.subject)} · ${escapeHtml(progress.className)}</p></div><span class="progress-state">${progress.average === null ? "Awaiting results" : `${progress.average}% class average`}</span></div>
        <div class="progress-bar" role="img" aria-label="Gradebook ${progress.completion} percent complete"><span style="width:${progress.completion}%"></span></div>
        <div class="progress-meta"><span>${escapeHtml(progress.summary)}</span><span>${progress.completion}% gradebook coverage</span></div>
      </article>`;
    }).join("");
  }

  function getFilteredStudents() {
    const query = byId("student-search").value.trim().toLowerCase();
    const level = byId("level-filter").value;
    const className = byId("class-filter").value;
    const status = byId("status-filter").value;
    return students.filter(student => {
      const searchable = [student.id, student.firstName, student.lastName, student.guardian, student.phone, student.email]
        .map(safeText).join(" ").toLowerCase();
      return (!query || searchable.includes(query)) &&
        (!level || student.level === level) &&
        (!className || student.className === className) &&
        (!status || student.status === status);
    }).sort((a,b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`));
  }

  function renderTable() {
    visibleStudents = getFilteredStudents();
    const tbody = byId("student-table-body");
    tbody.replaceChildren();
    selectedIds = new Set([...selectedIds].filter(id => visibleStudents.some(student => student.id === id)));
    visibleStudents.forEach((student, index) => {
      const row = document.createElement("tr");
      const avatarClass = avatarClasses[index % avatarClasses.length];
      const statusClass = student.status === "Active" ? "status-active" : "status-inactive";
      const emailSummary = `<div class="student-email">Student: ${escapeHtml(student.studentEmail || "—")}</div><div class="student-email">Parent: ${escapeHtml(student.email || "—")}</div>`;
      row.innerHTML = `
        <td><input type="checkbox" class="row-select" data-id="${escapeHtml(student.id)}" aria-label="Select ${escapeHtml(student.firstName)} ${escapeHtml(student.lastName)}" ${selectedIds.has(student.id) ? "checked" : ""}></td>
        <td><div class="student-cell"><div class="student-avatar ${avatarClass}">${escapeHtml(initials(student))}</div><div><div class="student-name">${escapeHtml(student.firstName)} ${escapeHtml(student.lastName)}</div>${emailSummary}</div></div></td>
        <td><span class="id-cell">${escapeHtml(student.id)}</span></td>
        <td><div class="level-cell"><strong>${escapeHtml(student.level)}</strong><small>${escapeHtml(student.className)}</small></div></td>
        <td><div class="level-cell"><strong>${escapeHtml(student.guardian)}</strong><small>${escapeHtml(student.phone)}</small></div></td>
        <td><span class="status-badge ${statusClass}">${escapeHtml(student.status)}</span></td>
        <td><div class="action-group"><button type="button" class="row-action edit-student" data-id="${escapeHtml(student.id)}" aria-label="Edit ${escapeHtml(student.firstName)} ${escapeHtml(student.lastName)}" title="Edit">✎</button><button type="button" class="row-action delete delete-student" data-id="${escapeHtml(student.id)}" aria-label="Delete ${escapeHtml(student.firstName)} ${escapeHtml(student.lastName)}" title="Delete">⌫</button></div></td>`;
      tbody.appendChild(row);
    });
    byId("record-count").textContent = `Showing ${visibleStudents.length} of ${students.length} student${students.length === 1 ? "" : "s"}`;
    byId("empty-state").hidden = visibleStudents.length !== 0;
    byId("select-all").checked = visibleStudents.length > 0 && visibleStudents.every(s => selectedIds.has(s.id));
    byId("select-all").indeterminate = visibleStudents.some(s => selectedIds.has(s.id)) && !byId("select-all").checked;
    byId("selection-summary").textContent = selectedIds.size ? `${selectedIds.size} student${selectedIds.size === 1 ? "" : "s"} selected` : "No students selected";
    byId("delete-selected").disabled = selectedIds.size === 0;
    renderStats();
    renderProgress();
  }

  function refreshFilters() {
    const levelSelect = byId("level-filter");
    const classSelect = byId("class-filter");
    const oldClass = classSelect.value;
    refreshClassOptions(levelSelect, classSelect, true, oldClass);
    if (oldClass && !Array.from(classSelect.options).some(option => option.value === oldClass)) classSelect.value = "";
  }

  function nextStudentId() {
    const year = new Date().getFullYear();
    const prefix = `AD-${year}-`;
    const highest = students.reduce((max, student) => {
      if (!student.id.startsWith(prefix)) return max;
      const number = Number(student.id.slice(prefix.length));
      return Number.isFinite(number) ? Math.max(max, number) : max;
    }, 0);
    return `${prefix}${String(highest + 1).padStart(3, "0")}`;
  }

  function openModal(student = null) {
    const form = byId("student-form");
    form.reset();
    byId("modal-feedback").classList.remove("visible");
    byId("modal-feedback").textContent = "";
    byId("student-record-key").value = student ? student.id : "";
    byId("modal-title").textContent = student ? "Edit student record" : "Register a student";
    byId("save-student").innerHTML = student ? "Save changes <span>→</span>" : "Save student record <span>→</span>";
    const level = byId("student-level");
    const classSelect = byId("student-class");
    if (student) {
      byId("student-first-name").value = student.firstName;
      byId("student-last-name").value = student.lastName;
      byId("student-dob").value = student.dob || "";
      byId("student-gender").value = student.gender || "";
      level.value = student.level;
      refreshClassOptions(level, classSelect, false, student.className);
      byId("student-guardian").value = student.guardian;
      byId("student-phone").value = student.phone;
      byId("student-email").value = student.studentEmail || "";
      byId("student-guardian-email").value = student.email || "";
      byId("student-contact-phone").value = student.studentPhone || "";
      byId("student-home-address").value = student.homeAddress || "";
      byId("student-email-consent").checked = student.studentEmailConsent === true;
      byId("parent-email-consent").checked = student.parentEmailConsent === true;
      byId("student-status").value = student.status;
    } else {
      refreshClassOptions(level, classSelect);
      byId("student-status").value = "Active";
    }
    byId("portal-invite-controls").hidden = !student;
    byId("portal-invite-result").hidden = true;
    byId("portal-invite-result").textContent = "";
    byId("student-modal").hidden = false;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => byId("student-first-name").focus(), 40);
  }

  function closeModal() {
    byId("student-modal").hidden = true;
    document.body.style.overflow = "";
  }

  function showToast(message) {
    const toast = byId("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => toast.classList.remove("show"), 3500);
  }

  function saveStudentFromForm(event) {
    event.preventDefault();
    const form = byId("student-form");
    if (!form.reportValidity()) return;
    const recordKey = byId("student-record-key").value;
    const oldStudent = recordKey ? students.find(s => s.id === recordKey) : null;
    const student = {
      id: oldStudent ? oldStudent.id : nextStudentId(),
      firstName: byId("student-first-name").value.trim(),
      lastName: byId("student-last-name").value.trim(),
      dob: byId("student-dob").value,
      gender: byId("student-gender").value,
      level: byId("student-level").value,
      className: byId("student-class").value,
      guardian: byId("student-guardian").value.trim(),
      phone: byId("student-phone").value.trim(),
      studentEmail: byId("student-email").value.trim(),
      studentEmailConsent: byId("student-email-consent").checked,
      email: byId("student-guardian-email").value.trim(),
      studentPhone: byId("student-contact-phone").value.trim(),
      homeAddress: byId("student-home-address").value.trim(),
      parentEmailConsent: byId("parent-email-consent").checked,
      status: byId("student-status").value,
      createdAt: oldStudent ? oldStudent.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    if (!LEVELS.includes(student.level) || !(CLASS_MAP[student.level] || []).includes(student.className)) {
      const message = byId("modal-feedback");
      message.textContent = "Choose a class that belongs to the selected school level.";
      message.classList.add("visible");
      return;
    }
    if (oldStudent) {
      students = students.map(s => s.id === recordKey ? student : s);
    } else {
      students.push(student);
    }
    if (!saveStudents()) return;
    window.dispatchEvent(new CustomEvent("adonai:student-record-updated", {detail:{student}}));
    selectedIds.delete(student.id);
    closeModal();
    refreshFilters();
    renderTable();
    showToast(oldStudent ? "Student record updated." : `Student registered with ID ${student.id}.`);
  }

  function deleteStudents(ids) {
    const matches = students.filter(student => ids.includes(student.id));
    if (!matches.length) return;
    const label = matches.length === 1 ? `${matches[0].firstName} ${matches[0].lastName}` : `${matches.length} selected students`;
    if (!window.confirm(`Delete ${label}? This cannot be undone in this browser.`)) return;
    students = students.filter(student => !ids.includes(student.id));
    ids.forEach(id => selectedIds.delete(id));
    if (!saveStudents()) return;
    window.dispatchEvent(new CustomEvent("adonai:student-records-deleted", {detail:{ids}}));
    renderTable();
    showToast(`${matches.length} student record${matches.length === 1 ? "" : "s"} deleted.`);
  }

  function csvCell(value) {
    const text = safeText(value);
    return `"${text.replace(/"/g, '""')}"`;
  }

  function exportCsv(records = visibleStudents) {
    if (!records.length) {
      showToast("There are no student records to export.");
      return;
    }
    const columns = [
      ["Student ID","id"],["First name","firstName"],["Last name","lastName"],["Date of birth","dob"],
      ["Gender","gender"],["School level","level"],["Class","className"],["Parent / guardian","guardian"],
      ["Guardian phone","phone"],["Student email","studentEmail"],["Guardian email","email"],["Status","status"]
    ];
    const csv = [columns.map(col => csvCell(col[0])).join(","), ...records.map(student => columns.map(col => csvCell(student[col[1]])).join(","))].join("\r\n");
    const blob = new Blob(["\uFEFF", csv], {type:"text/csv;charset=utf-8;"});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "adonai-student-records-demo.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${records.length} student record${records.length === 1 ? "" : "s"}.`);
  }

  function resetFilters() {
    byId("student-search").value = "";
    byId("level-filter").value = "";
    byId("status-filter").value = "";
    refreshFilters();
    byId("class-filter").value = "";
    selectedIds.clear();
    renderTable();
  }

  function bindEvents() {
    ["student-search","level-filter","class-filter","status-filter"].forEach(id => {
      byId(id).addEventListener(id === "student-search" ? "input" : "change", () => {
        if (id === "level-filter") refreshFilters();
        renderTable();
      });
    });
    byId("progress-class-filter").addEventListener("change", renderProgress);
    byId("reset-filters").addEventListener("click", resetFilters);
    ["add-student-top","add-student-panel","empty-add-student"].forEach(id => byId(id).addEventListener("click", () => openModal()));
    byId("close-modal").addEventListener("click", closeModal);
    byId("cancel-modal").addEventListener("click", closeModal);
    byId("student-modal").addEventListener("click", event => {
      if (event.target === byId("student-modal")) closeModal();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !byId("student-modal").hidden) closeModal();
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        byId("student-search").focus();
      }
    });
    byId("student-level").addEventListener("change", () => refreshClassOptions(byId("student-level"), byId("student-class")));
    byId("student-form").addEventListener("submit", saveStudentFromForm);
    byId("student-table-body").addEventListener("click", event => {
      const edit = event.target.closest(".edit-student");
      const remove = event.target.closest(".delete-student");
      if (edit) {
        const student = students.find(s => s.id === edit.dataset.id);
        if (student) openModal(student);
      } else if (remove) {
        deleteStudents([remove.dataset.id]);
      }
    });
    byId("student-table-body").addEventListener("change", event => {
      if (!event.target.matches(".row-select")) return;
      const id = event.target.dataset.id;
      if (event.target.checked) selectedIds.add(id); else selectedIds.delete(id);
      renderTable();
    });
    byId("select-all").addEventListener("change", event => {
      visibleStudents.forEach(student => {
        if (event.target.checked) selectedIds.add(student.id); else selectedIds.delete(student.id);
      });
      renderTable();
    });
    byId("delete-selected").addEventListener("click", () => deleteStudents([...selectedIds]));
    byId("export-csv").addEventListener("click", () => exportCsv());
    byId("export-visible").addEventListener("click", () => exportCsv(visibleStudents));
    byId("sidebar-toggle").addEventListener("click", () => {
      const sidebar = byId("sidebar");
      const open = sidebar.classList.toggle("open");
      byId("sidebar-toggle").setAttribute("aria-expanded", String(open));
    });
    $$(".side-link[data-not-ready], [data-not-ready]").forEach(button => {
      button.addEventListener("click", event => {
        if (button.tagName === "A") event.preventDefault();
        showToast(`${button.dataset.notReady} management will be added in a later stage.`);
        byId("sidebar").classList.remove("open");
        byId("sidebar-toggle").setAttribute("aria-expanded", "false");
      });
    });
    $$(".side-link[href^='#']").forEach(link => {
      if (!link.dataset.notReady) {
        link.addEventListener("click", () => {
          byId("sidebar").classList.remove("open");
          byId("sidebar-toggle").setAttribute("aria-expanded", "false");
        });
      }
    });
  }

  function init() {
    if (!byId("student-table-body")) return;
    byId("current-year").textContent = new Date().getFullYear();
    loadStudents();
    refreshClassOptions(byId("level-filter"), byId("class-filter"), true);
    refreshClassOptions(byId("student-level"), byId("student-class"));
    bindEvents();
    renderTable();
  }

  document.addEventListener("DOMContentLoaded", init);
})();


/* ===== Student portal behavior ===== */
(() => {
  "use strict";
  const STUDENTS_KEY = "adonai_demo_students_v1";
  const $ = (id) => document.getElementById(id);
  let currentStudent = null;
  let toastTimer;

  // Fictional demonstration data only. Replace with protected server data in production.
  const DEMO_FEES = {
    "AD-2026-001": {total:3200,paid:2400,items:[["Tuition",2200,1800,"2026-09-05"],["Learning materials",450,450,"2026-09-05"],["Activities and ICT",550,150,"2026-09-10"]]},
    "AD-2026-002": {total:3600,paid:3000,items:[["Tuition",2500,2200,"2026-09-05"],["Learning materials",500,500,"2026-09-05"],["Activities and ICT",600,300,"2026-09-11"]]},
    "AD-2026-003": {total:2800,paid:2800,items:[["Tuition",1900,1900,"2026-09-04"],["Learning materials",400,400,"2026-09-04"],["Activities and ICT",500,500,"2026-09-04"]]},
    "AD-2026-004": {total:4500,paid:2500,items:[["Tuition",3100,1600,"2026-09-06"],["Learning materials",600,400,"2026-09-06"],["Activities and ICT",800,500,"2026-09-12"]]},
    "AD-2026-005": {total:3200,paid:2000,items:[["Tuition",2200,1400,"2026-09-07"],["Learning materials",450,300,"2026-09-07"],["Activities and ICT",550,300,"2026-09-13"]]},
    "AD-2026-006": {total:3500,paid:2700,items:[["Tuition",2400,2000,"2026-09-07"],["Learning materials",500,400,"2026-09-07"],["Activities and ICT",600,300,"2026-09-13"]]}
  };
  const money = amount => `GH₵ ${Number(amount || 0).toLocaleString("en-GH", {minimumFractionDigits:2, maximumFractionDigits:2})}`;
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const gradeFor = score => score >= 80 ? "A" : score >= 70 ? "B" : score >= 60 ? "C" : score >= 50 ? "D" : "E";
  const studentsFromStorage = () => {
    // Seed the same fictional starter records if the administrator dashboard has not been opened yet.
    const starterRecords = [
      {id:"AD-2026-001",firstName:"Ama",lastName:"Mensah",dob:"2015-04-18",level:"Primary School",className:"Primary 5",status:"Active"},
      {id:"AD-2026-002",firstName:"Kojo",lastName:"Owusu",dob:"2012-11-02",level:"Junior High School",className:"JHS 2",status:"Active"},
      {id:"AD-2026-003",firstName:"Efua",lastName:"Boateng",dob:"2018-07-12",level:"Early Years",className:"Kindergarten 2",status:"Active"},
      {id:"AD-2026-004",firstName:"Kofi",lastName:"Addo",dob:"2009-02-21",level:"Senior High School",className:"SHS 1",status:"Inactive"},
      {id:"AD-2026-005",firstName:"Abena",lastName:"Asare",dob:"2016-08-30",level:"Primary School",className:"Primary 4",status:"Active"},
      {id:"AD-2026-006",firstName:"Yaw",lastName:"Appiah",dob:"2013-01-14",level:"Junior High School",className:"JHS 1",status:"Active"}
    ];
    try {
      const stored = localStorage.getItem(STUDENTS_KEY);
      if (stored === null) { localStorage.setItem(STUDENTS_KEY, JSON.stringify(starterRecords)); return starterRecords; }
      const data = JSON.parse(stored);
      return Array.isArray(data) ? data : [];
    } catch { return starterRecords; }
  };
  function showToast(message) { const toast = $("toast"); toast.textContent = message; toast.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove("show"), 2600); }
  function signIn(event) {
    event.preventDefault();
    const id = $("student-id").value.trim().toUpperCase();
    const dob = $("student-dob").value;
    const student = studentsFromStorage().find(s => String(s.id || "").toUpperCase() === id && s.dob === dob && s.status !== "Inactive");
    if (!student) { $("login-error").textContent = "We could not verify those details. Check the student ID and date of birth, or contact the school office."; return; }
    currentStudent = student;
    $("login-error").textContent = "";
    $("login-wrap").classList.add("hidden"); $("student-app").classList.remove("hidden"); $("detail-view").classList.add("hidden"); $("sign-out").classList.remove("hidden");
    renderDashboard(); showToast("Signed in to the demo student portal.");
  }
  function resultData() { return DEMO_ACADEMICS[currentStudent.id] || {average:null,term:"No results published",subjects:[],comment:"No report comment is available yet."}; }
  function feeData() { return DEMO_FEES[currentStudent.id] || {total:0,paid:0,items:[]}; }
  function reportCount() { return resultData().subjects.length ? 1 : 0; }
  function renderDashboard() {
    const academic = resultData(), fees = feeData(), balance = Math.max(0, fees.total - fees.paid), pct = fees.total ? Math.min(100, Math.round(fees.paid / fees.total * 100)) : 0;
    $("student-first-name").textContent = currentStudent.firstName;
    $("student-full-name").textContent = `${currentStudent.firstName} ${currentStudent.lastName}`;
    $("student-meta").textContent = `${currentStudent.id} · ${currentStudent.className}`;
    $("student-initials").textContent = `${currentStudent.firstName[0] || "S"}${currentStudent.lastName[0] || "T"}`.toUpperCase();
    $("stat-average").textContent = academic.average == null ? "—" : `${academic.average}%`;
    $("stat-average-note").textContent = academic.average == null ? "No published results" : `Latest available · ${academic.term}`;
    $("stat-total-fees").textContent = money(fees.total); $("stat-paid").textContent = money(fees.paid); $("stat-fees-note").textContent = `${pct}% of current term fees recorded`;
    $("stat-reports").textContent = reportCount(); $("fee-balance").textContent = money(balance); $("fee-progress").style.width = `${pct}%`;
    $("fee-paid-percent").textContent = `${pct}% paid`; $("fee-remaining-label").textContent = `Remaining: ${money(balance)}`;
    $("recent-results").innerHTML = academic.subjects.length ? academic.subjects.slice(0,4).map(([subject,score]) => `<tr><td>${escapeHtml(subject)}</td><td>${score}%</td><td><span class="grade-pill">${gradeFor(score)}</span></td></tr>`).join("") : `<tr><td colspan="3">No results have been published yet.</td></tr>`;
    $("report-preview").innerHTML = reportCount() ? reportItem(`${academic.term} Academic Report`, `${currentStudent.className} · Academic year 2026/2027`, "open-report") : `<p class="muted">Your report card will appear here when results are published.</p>`;
    document.querySelectorAll("[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === "overview"));
    $("page-heading").textContent = "Student overview"; $("crumb-current").textContent = "Overview";
  }
  function reportItem(title, subtitle, action) { return `<div class="report-item"><div class="report-icon">▧</div><div class="report-info"><strong>${escapeHtml(title)}</strong><small>${escapeHtml(subtitle)}</small></div><button class="outline-btn" data-action="${action}">View report</button></div>`; }
  function setDetail(title, crumb, html, view) {
    $("student-app").classList.add("hidden"); $("detail-view").classList.remove("hidden"); $("detail-view").innerHTML = html;
    $("page-heading").textContent = title; $("crumb-current").textContent = crumb;
    document.querySelectorAll("[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === view));
    window.scrollTo({top:0,behavior:"smooth"});
  }
  function renderResults() {
    const data = resultData();
    const rows = data.subjects.map(([subject,score]) => `<tr><td>${escapeHtml(subject)}</td><td>${score}</td><td>${gradeFor(score)}</td><td><span class="grade-pill">Published</span></td></tr>`).join("");
    setDetail("Academic results","Academic results",`<div class="detail-header"><div><div class="eyebrow">ACADEMIC RECORD</div><h2>${escapeHtml(data.term)} results</h2><p>Student: ${escapeHtml(currentStudent.firstName + " " + currentStudent.lastName)} · ${escapeHtml(currentStudent.className)}</p></div><div class="detail-actions"><button class="outline-btn" data-action="overview">← Overview</button><button class="report-print" data-action="print-results">Print results</button></div></div><div class="fee-ledger"><div class="ledger-box"><span>Overall average</span><strong>${data.average == null ? "—" : data.average + "%"}</strong></div><div class="ledger-box"><span>Subjects published</span><strong>${data.subjects.length}</strong></div><div class="ledger-box"><span>Term</span><strong>${escapeHtml(data.term)}</strong></div></div><article class="detail-card"><h3>Subject performance</h3><div class="table-scroll"><table><thead><tr><th>Subject</th><th>Score (%)</th><th>Grade</th><th>Status</th></tr></thead><tbody>${rows || `<tr><td colspan="4">No results published yet.</td></tr>`}</tbody></table></div></article><div class="mini-note">Grades and scores displayed here are fictional sample data for interface testing. Official results must come from the school’s approved records.</div>`,"results");
  }
  function renderFees() {
    const fees = feeData(), balance = Math.max(0,fees.total-fees.paid);
    const rows = fees.items.map(([name,total,paid,date]) => `<tr><td>${escapeHtml(name)}</td><td>${money(total)}</td><td>${money(paid)}</td><td>${money(Math.max(0,total-paid))}</td><td>${paid >= total ? '<span class="status-paid">Paid</span>' : '<span class="status-due">Part-paid</span>'}</td><td>${escapeHtml(date)}</td></tr>`).join("");
    setDetail("School fees","School fees",`<div class="detail-header"><div><div class="eyebrow">ACCOUNTS SUMMARY</div><h2>School fees</h2><p>Review fee charges and payments recorded for the current term.</p></div><button class="outline-btn" data-action="overview">← Overview</button></div><div class="fee-ledger"><div class="ledger-box"><span>Total fees</span><strong>${money(fees.total)}</strong></div><div class="ledger-box"><span>Amount paid</span><strong>${money(fees.paid)}</strong></div><div class="ledger-box"><span>Outstanding balance</span><strong>${money(balance)}</strong></div></div><article class="detail-card"><h3>Fee breakdown and payment record</h3><div class="table-scroll"><table><thead><tr><th>Fee item</th><th>Charged</th><th>Paid</th><th>Balance</th><th>Status</th><th>Last record date</th></tr></thead><tbody>${rows || '<tr><td colspan="6">No fee records are available.</td></tr>'}</tbody></table></div></article><div class="notice-banner"><span class="notice-icon">i</span><div><strong>Payments are not made through this demo portal</strong><p>This page displays sample account records only. For payment instructions, receipts or corrections, contact the school accounts office.</p></div></div>`,"fees");
  }
  function reportMarkup() {
    const academic = resultData();
    return `<div class="report-sheet"><div class="report-school"><div class="brand-mark">A<span>+</span></div><h2>ADONAI INTERNATIONAL SCHOOL</h2><p>STUDENT ACADEMIC REPORT · 2026/2027</p></div><div class="report-meta"><div><span>Student name:</span><br><strong>${escapeHtml(currentStudent.firstName + " " + currentStudent.lastName)}</strong></div><div><span>Student ID:</span><br><strong>${escapeHtml(currentStudent.id)}</strong></div><div><span>Class:</span><br><strong>${escapeHtml(currentStudent.className)}</strong></div><div><span>Reporting period:</span><br><strong>${escapeHtml(academic.term)}</strong></div></div><table><thead><tr><th>Subject</th><th>Score (%)</th><th>Grade</th><th>Teacher's note</th></tr></thead><tbody>${academic.subjects.map(([subject,score])=>`<tr><td>${escapeHtml(subject)}</td><td>${score}</td><td>${gradeFor(score)}</td><td>${score>=80?"Very good":score>=70?"Good progress":"Keep practising"}</td></tr>`).join("") || '<tr><td colspan="4">No results published.</td></tr>'}</tbody></table><div class="report-meta"><div><span>Overall average:</span><br><strong>${academic.average == null ? "—" : academic.average + "%"}</strong></div><div><span>Academic status:</span><br><strong>${academic.average == null ? "Pending" : academic.average >= 50 ? "Satisfactory" : "Needs support"}</strong></div></div><div class="report-comment"><strong>Class teacher's comment</strong>${escapeHtml(academic.comment)}</div><p style="font-size:10px;color:#8995a7;margin-top:22px">This is a sample report generated by a frontend prototype and is not an official school document.</p></div>`;
  }
  function renderReports() {
    const academic = resultData();
    setDetail("Report cards","Report cards",`<div class="detail-header"><div><div class="eyebrow">REPORT FILES</div><h2>My report cards</h2><p>View a sample report card and print it for testing.</p></div><button class="outline-btn" data-action="overview">← Overview</button></div><div class="detail-card"><div class="panel-heading"><div><h3>Available reports</h3><p>Published reports for this demo account</p></div></div>${reportCount() ? reportItem(`${academic.term} Academic Report`,`${currentStudent.className} · Academic year 2026/2027`,"open-report") : '<p class="muted">No report cards are available yet.</p>'}</div><div id="report-document"></div><div class="mini-note">“Report filing” is represented here as access to report cards. Uploading or filing official school reports should be handled through a secure administrator/teacher workflow in the backend version.</div>`,"reports");
  }
  function openReport() {
    const holder = $("report-document");
    if (holder) { holder.innerHTML = `<div class="detail-card"><div class="detail-header"><div><h2>Academic report preview</h2><p>Use print to save a PDF from your browser.</p></div><button class="report-print" data-action="print-report">Print / Save PDF</button></div>${reportMarkup()}</div>`; holder.scrollIntoView({behavior:"smooth",block:"start"}); }
    else { renderReports(); setTimeout(openReport,0); }
  }
  function go(view) { if (!currentStudent) return; if (view === "overview") { $("detail-view").classList.add("hidden"); $("student-app").classList.remove("hidden"); renderDashboard(); } else if (view === "results") renderResults(); else if (view === "fees") renderFees(); else if (view === "reports") renderReports(); }
  function signOut() { currentStudent = null; $("student-app").classList.add("hidden"); $("detail-view").classList.add("hidden"); $("login-wrap").classList.remove("hidden"); $("sign-out").classList.add("hidden"); $("login-form").reset(); $("login-error").textContent = ""; $("page-heading").textContent = "Student overview"; $("crumb-current").textContent = "Overview"; document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view==="overview")); }
  document.addEventListener("DOMContentLoaded", () => {
    if (!$("login-form")) return;
    $("current-year").textContent = new Date().getFullYear();
    $("login-form").addEventListener("submit", signIn); $("sign-out").addEventListener("click", signOut);
    document.querySelectorAll("[data-view]").forEach(button=>button.addEventListener("click",()=>go(button.dataset.view)));
    document.addEventListener("click", event => {
      const goButton = event.target.closest("[data-go]"); if (goButton) { go(goButton.dataset.go); return; }
      const actionButton = event.target.closest("[data-action]"); if (actionButton) {
        const action = actionButton.dataset.action;
        if (action === "overview") go("overview"); else if (action === "open-report") openReport(); else if (action === "print-report") window.print(); else if (action === "print-results") window.print();
      }
    });
    $("mobile-menu").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
    document.querySelectorAll("[data-view]").forEach(button=>button.addEventListener("click",()=>$("sidebar").classList.remove("open")));
  });
})();
