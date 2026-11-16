document.addEventListener("DOMContentLoaded", () => {
  const byId = id => document.getElementById(id);
  const access = byId("teacher-admin-access");
  const workspace = byId("teacher-admin-workspace");
  const status = byId("teacher-admin-status");
  const workspaceStatus = byId("teacher-admin-workspace-status");
  let csrfToken = "";
  let levels = {};

  function showStatus(message, isError = false) {
    const target = workspace.hidden ? status : workspaceStatus;
    target.textContent = message;
    target.classList.toggle("is-error", isError);
  }

  async function apiRequest(url, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body) headers.set("Content-Type", "application/json");
    if (csrfToken && options.method && options.method !== "GET") headers.set("X-CSRF-Token", csrfToken);
    const response = await fetch(url, {...options, headers, credentials:"same-origin"});
    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error("The teacher management service returned an unreadable response. Open this site through its configured PHP server, not a file:// preview.");
    }
    if (!response.ok) throw new Error(data.error || "Teacher management could not be completed.");
    return data;
  }

  function buildAssignments(container, prefix, selected = []) {
    container.replaceChildren();
    Object.entries(levels).forEach(([level, classNames]) => {
      const group = document.createElement("fieldset");
      group.className = "teacher-assignment-group";
      const legend = document.createElement("legend");
      legend.textContent = level;
      group.append(legend);
      classNames.forEach(className => {
        const label = document.createElement("label");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.name = `${prefix}-classes`;
        checkbox.value = JSON.stringify({level, class_name:className});
        checkbox.checked = selected.some(item => item.level === level && item.class_name === className);
        const caption = document.createElement("span");
        caption.textContent = className;
        label.append(checkbox, caption);
        group.append(label);
      });
      container.append(group);
    });
  }

  function checkedAssignments(form, name) {
    return Array.from(form.querySelectorAll(`input[name="${name}-classes"]:checked`))
      .map(input => JSON.parse(input.value));
  }

  async function saveTeacher(data) {
    await apiRequest("api/teacher-admin.php", {
      method:"POST",
      body:JSON.stringify({action:"save_teacher", ...data})
    });
    await loadTeachers();
  }

  function renderTeachers(teachers) {
    const list = byId("teacher-admin-list");
    list.replaceChildren();
    if (!teachers.length) {
      const empty = document.createElement("p");
      empty.className = "teacher-admin-empty";
      empty.textContent = "No teacher accounts have been created.";
      list.append(empty);
      return;
    }
    teachers.forEach(teacher => {
      const form = document.createElement("form");
      form.className = "teacher-admin-card";
      form.dataset.teacherId = String(teacher.id);
      const header = document.createElement("div");
      header.className = "teacher-admin-card-heading";
      const heading = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = teacher.name;
      const email = document.createElement("span");
      email.textContent = teacher.email;
      heading.append(name, email);
      const activeLabel = document.createElement("label");
      activeLabel.className = "teacher-active-control";
      const active = document.createElement("input");
      active.type = "checkbox";
      active.name = "active";
      active.checked = teacher.status === "Active";
      const activeText = document.createElement("span");
      activeText.textContent = "Active account";
      activeLabel.append(active, activeText);
      header.append(heading, activeLabel);

      const fields = document.createElement("div");
      fields.className = "teacher-admin-fields";
      fields.append(
        labeledInput("Name", "name", teacher.name, 120),
        labeledInput("Email", "email", teacher.email, 254, "email"),
        labeledInput("New password (leave blank to keep current)", "password", "", 200, "password")
      );
      const assignmentFieldset = document.createElement("fieldset");
      assignmentFieldset.className = "teacher-assignment-fieldset";
      const legend = document.createElement("legend");
      legend.textContent = "Assigned classes";
      const assignments = document.createElement("div");
      assignments.className = "teacher-assignment-grid";
      assignmentFieldset.append(legend, assignments);
      form.append(header, fields, assignmentFieldset);
      buildAssignments(assignments, `teacher-${teacher.id}`, teacher.assignments);
      const save = document.createElement("button");
      save.type = "submit";
      save.className = "button button-small";
      save.textContent = "Save account and assignments";
      form.append(save);
      list.append(form);
    });
  }

  function labeledInput(labelText, name, value, maxLength, type = "text") {
    const wrapper = document.createElement("div");
    const label = document.createElement("label");
    const id = `teacher-${name}-${Math.random().toString(36).slice(2)}`;
    label.htmlFor = id;
    label.textContent = labelText;
    const input = document.createElement("input");
    input.id = id;
    input.name = name;
    input.type = type;
    input.maxLength = maxLength;
    input.value = value;
    input.required = name !== "password";
    if (type === "email") input.autocomplete = "email";
    if (type === "password") {
      input.minLength = 12;
      input.autocomplete = "new-password";
    }
    wrapper.append(label, input);
    return wrapper;
  }

  async function loadTeachers() {
    const data = await apiRequest("api/teacher-admin.php");
    levels = data.levels;
    renderTeachers(data.teachers);
  }

  byId("teacher-create-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await saveTeacher({
        name:form.elements.name.value.trim(),
        email:form.elements.email.value.trim(),
        password:form.elements.password.value,
        status:"Active",
        assignments:checkedAssignments(form, "new-teacher"),
      });
      form.reset();
      buildAssignments(byId("new-teacher-assignments"), "new-teacher");
      showStatus("Teacher account created and assigned classes saved.");
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      submit.disabled = false;
    }
  });

  byId("teacher-admin-list").addEventListener("submit", async event => {
    const form = event.target.closest("form[data-teacher-id]");
    if (!form) return;
    event.preventDefault();
    if (!form.reportValidity()) return;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await saveTeacher({
        id:Number(form.dataset.teacherId),
        name:form.elements.name.value.trim(),
        email:form.elements.email.value.trim(),
        password:form.elements.password.value,
        status:form.elements.active.checked ? "Active" : "Inactive",
        assignments:checkedAssignments(form, `teacher-${form.dataset.teacherId}`),
      });
      showStatus("Teacher account and class assignments updated.");
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      submit.disabled = false;
    }
  });

  async function initialize() {
    try {
      const session = await apiRequest("api/status.php");
      csrfToken = session.csrf;
      if (!session.authenticated) {
        byId("teacher-admin-login-link").hidden = false;
        showStatus(session.needs_setup
          ? "Create the first administrator account on the dashboard before adding teachers."
          : "Administrator sign-in is required to manage teacher accounts.", true);
        return;
      }
      const data = await apiRequest("api/teacher-admin.php");
      levels = data.levels;
      renderTeachers(data.teachers);
      buildAssignments(byId("new-teacher-assignments"), "new-teacher");
      access.hidden = true;
      workspace.hidden = false;
    } catch (error) {
      showStatus(error.message, true);
    }
  }

  const year = byId("current-year");
  if (year) year.textContent = new Date().getFullYear();
  initialize();
});
