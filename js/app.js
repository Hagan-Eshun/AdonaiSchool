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
    teacherApplicationForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (!teacherApplicationForm.reportValidity()) return;
      const formData = new FormData(teacherApplicationForm);
      const application = {
        name: String(formData.get("name") || "").trim(),
        email: String(formData.get("email") || "").trim(),
        phone: String(formData.get("phone") || "").trim(),
        role: String(formData.get("role") || "").trim(),
        experience: String(formData.get("experience") || "").trim(),
        qualification: String(formData.get("qualification") || "").trim(),
        message: String(formData.get("message") || "").trim(),
        consent: formData.get("consent") === "on"
      };
      const submit = teacherApplicationForm.querySelector('button[type="submit"]');
      submit.disabled = true;
      teacherApplicationFeedback.textContent = "Submitting your application…";
      teacherApplicationFeedback.classList.add("visible");
      try {
        const response = await fetch("api/teacher-applications.php", {
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify(application)
        });
        let result;
        try {
          result = await response.json();
        } catch (error) {
          throw new Error("The application service returned an unreadable response. Open the site through its PHP server and try again.");
        }
        if (!response.ok) throw new Error(result.error || "Your application could not be saved.");
        teacherApplicationFeedback.textContent = `${result.message} Reference: ${result.reference}.`;
        teacherApplicationForm.reset();
      } catch (error) {
        console.error("Could not submit teacher application.", error);
        teacherApplicationFeedback.textContent = error instanceof TypeError
          ? "The application service is unavailable. Please try again later or contact the school office."
          : error.message;
        teacherApplicationFeedback.classList.add("visible");
      } finally {
        submit.disabled = false;
      }
    });
  }

  const workerApplicationForm = document.getElementById("worker-application-form");
  const workerApplicationFeedback = document.getElementById("worker-application-feedback");
  if (workerApplicationForm && workerApplicationFeedback) {
    workerApplicationForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (!workerApplicationForm.reportValidity()) return;
      const formData = new FormData(workerApplicationForm);
      const application = {
        name:String(formData.get("name") || "").trim(),
        email:String(formData.get("email") || "").trim(),
        phone:String(formData.get("phone") || "").trim(),
        role:String(formData.get("role") || "").trim(),
        experience:String(formData.get("experience") || "").trim(),
        qualification:String(formData.get("qualification") || "").trim(),
        message:String(formData.get("message") || "").trim(),
        consent:formData.get("consent") === "on"
      };
      const submit = workerApplicationForm.querySelector('button[type="submit"]');
      submit.disabled = true;
      workerApplicationFeedback.textContent = "Submitting your application…";
      workerApplicationFeedback.classList.add("visible");
      try {
        const response = await fetch("api/worker-applications.php", {
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify(application)
        });
        let result;
        try {
          result = await response.json();
        } catch (error) {
          throw new Error("The application service returned an unreadable response. Open the site through its PHP server and try again.");
        }
        if (!response.ok) throw new Error(result.error || "Your application could not be saved.");
        workerApplicationForm.reset();
        workerApplicationFeedback.textContent = `${result.message} Reference: ${result.reference}.`;
      } catch (error) {
        console.error("Could not submit non-teaching application.", error);
        workerApplicationFeedback.textContent = error instanceof TypeError
          ? "The application service is unavailable. Please try again later or contact the school office."
          : error.message;
      } finally {
        submit.disabled = false;
      }
    });
  }
});

/* ===== Administrator dashboard behavior ===== */
(() => {
  "use strict";
  const LEVELS = ["Early Years", "Primary School", "Junior High School", "Senior High School"];
  const CLASS_MAP = {
    "Early Years": ["Nursery 1", "Nursery 2", "Kindergarten 1", "Kindergarten 2"],
    "Primary School": ["Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6"],
    "Junior High School": ["JHS 1", "JHS 2", "JHS 3"],
    "Senior High School": ["SHS 1", "SHS 2", "SHS 3"]
  };
  const avatarClasses = ["", "avatar-gold", "avatar-green", "avatar-violet"];
  const STUDENT_PREVIEW_LIMIT = 5;
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const byId = (id) => document.getElementById(id);
  let students = [];
  let visibleStudents = [];
  let showAllStudents = false;
  let selectedIds = new Set();
  let toastTimeout;
  let csrfToken = "";

  async function studentRequest(options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body) headers.set("Content-Type", "application/json");
    if (csrfToken && options.method && options.method !== "GET") {
      headers.set("X-CSRF-Token", csrfToken);
    }
    const response = await fetch("api/students.php", {...options, headers, credentials:"same-origin"});
    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error("The student service returned an unreadable response. Open the site through its PHP server and try again.");
    }
    if (!response.ok) throw new Error(data.error || "Student records could not be saved.");
    return data;
  }

  async function loadStudents() {
    const data = await studentRequest();
    if (!Array.isArray(data.students) || !data.students.every(isValidStudent)) {
      throw new Error("The student service returned an invalid student list.");
    }
    students = data.students;
  }

  function isValidStudent(student) {
    return student && typeof student.id === "string" &&
      typeof student.firstName === "string" && typeof student.lastName === "string" &&
      LEVELS.includes(student.level) && typeof student.className === "string";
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
    const scopeSelect = byId("stat-scope-filter");
    const previousScope = scopeSelect.value || "all";
    scopeSelect.replaceChildren(new Option("All levels", "all"));
    LEVELS.forEach((level, levelIndex) => {
      const optionGroup = document.createElement("optgroup");
      optionGroup.label = level;
      const levelOption = new Option(`All ${level}`, `level-${levelIndex}`);
      levelOption.dataset.level = level;
      optionGroup.appendChild(levelOption);
      const classes = [...new Set([
        ...CLASS_MAP[level],
        ...students.filter(student => student.level === level).map(student => student.className)
      ])];
      classes.forEach((className, classIndex) => {
        const classOption = new Option(className, `class-${levelIndex}-${classIndex}`);
        classOption.dataset.level = level;
        classOption.dataset.className = className;
        optionGroup.appendChild(classOption);
      });
      scopeSelect.appendChild(optionGroup);
    });
    scopeSelect.value = Array.from(scopeSelect.options).some(option => option.value === previousScope)
      ? previousScope
      : "all";
    const selectedScope = scopeSelect.selectedOptions[0];
    const scopedStudents = students.filter(student =>
      (!selectedScope.dataset.level || student.level === selectedScope.dataset.level) &&
      (!selectedScope.dataset.className || student.className === selectedScope.dataset.className)
    );
    byId("stat-total").textContent = scopedStudents.length;

    const selectedStatus = byId("stat-status-filter").value;
    byId("stat-status-title").textContent = `${selectedStatus} students`;
    byId("stat-status").textContent = students.filter(student => student.status === selectedStatus).length;
    const statusIcon = byId("stat-status-icon");
    statusIcon.classList.toggle("green", selectedStatus === "Active");
    statusIcon.classList.toggle("rose", selectedStatus === "Inactive");
    statusIcon.textContent = selectedStatus === "Active" ? "✓" : "Ⅱ";
    byId("stat-levels").textContent = new Set(students.map(s => s.level)).size;
    byId("sidebar-student-count").textContent = students.length;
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
    const displayedStudents = showAllStudents
      ? visibleStudents
      : visibleStudents.slice(0, STUDENT_PREVIEW_LIMIT);
    const tbody = byId("student-table-body");
    tbody.replaceChildren();
    selectedIds = new Set([...selectedIds].filter(id => visibleStudents.some(student => student.id === id)));
    displayedStudents.forEach((student, index) => {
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
    byId("record-count").textContent = `Showing ${displayedStudents.length} of ${visibleStudents.length} student${visibleStudents.length === 1 ? "" : "s"}`;
    byId("empty-state").hidden = visibleStudents.length !== 0;
    byId("select-all").checked = displayedStudents.length > 0 && displayedStudents.every(s => selectedIds.has(s.id));
    byId("select-all").indeterminate = displayedStudents.some(s => selectedIds.has(s.id)) && !byId("select-all").checked;
    const viewAllButton = byId("view-all-students");
    viewAllButton.hidden = visibleStudents.length <= STUDENT_PREVIEW_LIMIT;
    viewAllButton.textContent = showAllStudents ? "Show Less" : "View All";
    viewAllButton.setAttribute("aria-expanded", String(showAllStudents));
    byId("selection-summary").textContent = selectedIds.size ? `${selectedIds.size} student${selectedIds.size === 1 ? "" : "s"} selected` : "No students selected";
    byId("delete-selected").disabled = selectedIds.size === 0;
    renderStats();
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

  async function saveStudentFromForm(event) {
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
    const saveButton = byId("save-student");
    const message = byId("modal-feedback");
    saveButton.disabled = true;
    try {
      await studentRequest({method:"POST", body:JSON.stringify({student})});
      await loadStudents();
    } catch (error) {
      message.textContent = error.message;
      message.classList.add("visible");
      saveButton.disabled = false;
      return;
    }
    saveButton.disabled = false;
    selectedIds.delete(student.id);
    closeModal();
    refreshFilters();
    renderTable();
    showToast(oldStudent ? "Student record updated." : `Student registered with ID ${student.id}.`);
  }

  async function deleteStudents(ids) {
    const matches = students.filter(student => ids.includes(student.id));
    if (!matches.length) return;
    const label = matches.length === 1 ? `${matches[0].firstName} ${matches[0].lastName}` : `${matches.length} selected students`;
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
    try {
      await studentRequest({method:"POST", body:JSON.stringify({deleted_ids:ids})});
      await loadStudents();
      ids.forEach(id => selectedIds.delete(id));
      renderTable();
      showToast(`${matches.length} student record${matches.length === 1 ? "" : "s"} deleted.`);
    } catch (error) {
      showToast(error.message);
    }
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
    link.download = "adonai-student-records.csv";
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
    byId("stat-scope-filter").addEventListener("change", renderStats);
    byId("stat-status-filter").addEventListener("change", renderStats);
    ["student-search","level-filter","class-filter","status-filter"].forEach(id => {
      byId(id).addEventListener(id === "student-search" ? "input" : "change", () => {
        if (id === "level-filter") refreshFilters();
        showAllStudents = false;
        renderTable();
      });
    });
    byId("reset-filters").addEventListener("click", resetFilters);
    ["add-student-top","empty-add-student"].forEach(id => byId(id).addEventListener("click", () => openModal()));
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
      const displayedStudents = showAllStudents
        ? visibleStudents
        : visibleStudents.slice(0, STUDENT_PREVIEW_LIMIT);
      displayedStudents.forEach(student => {
        if (event.target.checked) selectedIds.add(student.id); else selectedIds.delete(student.id);
      });
      renderTable();
    });
    byId("view-all-students").addEventListener("click", () => {
      showAllStudents = !showAllStudents;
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
    $$(".side-link[href^='#']").forEach(link => {
      link.addEventListener("click", () => {
        byId("sidebar").classList.remove("open");
        byId("sidebar-toggle").setAttribute("aria-expanded", "false");
      });
    });
  }

  function init() {
    if (!byId("student-table-body")) return;
    byId("current-year").textContent = new Date().getFullYear();
    refreshClassOptions(byId("level-filter"), byId("class-filter"), true);
    refreshClassOptions(byId("student-level"), byId("student-class"));
    bindEvents();
    renderTable();
    window.addEventListener("adonai:admin-session", async event => {
      const session = event.detail || {};
      csrfToken = session.csrf || "";
      if (!session.authenticated || !["academic_admin", "super_admin"].includes(session.role)) {
        students = [];
        renderTable();
        return;
      }
      try {
        await loadStudents();
        refreshFilters();
        renderTable();
      } catch (error) {
        showToast(error.message);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
