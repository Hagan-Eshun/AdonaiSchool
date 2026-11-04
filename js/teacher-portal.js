document.addEventListener("DOMContentLoaded", () => {
  const byId = id => document.getElementById(id);
  const access = byId("teacher-access");
  const dashboard = byId("teacher-dashboard");
  const feedback = byId("teacher-feedback");
  const loginForm = byId("teacher-login-form");
  const setupForm = byId("teacher-setup-form");
  const workspaceFeedback = byId("workspace-feedback");
  let csrfToken = "";
  const setupCode = new URLSearchParams(window.location.hash.slice(1)).get("setup") || "";
  if (setupCode) {
    loginForm.hidden = true;
    setupForm.hidden = false;
  }
  let classes = [];
  let currentClass = null;
  let currentTerm = "";
  let classData = {students:[], subjects:[], terms:[], results:[]};

  function showMessage(target, message, isError = false) {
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
      throw new Error("The teacher service returned an unreadable response.");
    }
    if (!response.ok) throw new Error(data.error || "The teacher request could not be completed.");
    return data;
  }

  function selectedClassPayload() {
    if (!currentClass) throw new Error("Choose one of your assigned classes first.");
    return {level:currentClass.level, class_name:currentClass.class_name};
  }

  function currentClassUrl(termId = "") {
    const params = new URLSearchParams(selectedClassPayload());
    if (termId) params.set("term_id", termId);
    return `api/teacher-workspace.php?${params}`;
  }

  function renderClasses() {
    const select = byId("teacher-class-select");
    select.replaceChildren(new Option("Select assigned class", ""));
    classes.forEach((item, index) => {
      const option = new Option(`${item.class_name} · ${item.level}`, String(index));
      select.add(option);
    });
  }

  function renderTerms() {
    const select = byId("teacher-term-select");
    const previous = currentTerm;
    select.replaceChildren(new Option("Select term", ""));
    classData.terms.forEach(term => select.add(new Option(
      `${term.term_name} · ${term.academic_year}`,
      String(term.id)
    )));
    currentTerm = classData.terms.some(term => String(term.id) === previous)
      ? previous
      : classData.terms.length ? String(classData.terms[0].id) : "";
    select.value = currentTerm;
  }

  function renderResults() {
    const head = byId("teacher-results-head");
    const body = byId("teacher-results-body");
    const saveButton = byId("teacher-save-results");
    byId("teacher-results-meta").replaceChildren();
    const metaValues = [
      currentClass ? `${currentClass.class_name} · ${currentClass.level}` : "",
      currentTerm ? classData.terms.find(term => String(term.id) === currentTerm)?.term_name : "",
      currentTerm ? classData.terms.find(term => String(term.id) === currentTerm)?.academic_year : "",
      `${classData.students.length} students`,
      `${classData.subjects.length} subjects`,
    ].filter(Boolean);
    metaValues.forEach(value => {
      const chip = document.createElement("span");
      chip.textContent = value;
      byId("teacher-results-meta").append(chip);
    });

    head.replaceChildren();
    body.replaceChildren();
    const headerRow = document.createElement("tr");
    const studentHeading = document.createElement("th");
    studentHeading.scope = "col";
    studentHeading.textContent = "Student";
    headerRow.append(studentHeading);
    classData.subjects.forEach(subject => {
      const heading = document.createElement("th");
      heading.scope = "col";
      heading.textContent = subject.subject_name;
      headerRow.append(heading);
    });
    head.append(headerRow);

    if (!currentClass || !currentTerm) {
      appendEmptyRow("Select an assigned class and reporting term to view class records.", body, classData.subjects.length + 1);
      saveButton.disabled = true;
      byId("teacher-record-count").textContent = "Choose a class and term to view records.";
      return;
    }
    if (!classData.students.length) {
      appendEmptyRow("No students are registered in this class yet. Ask the school administrator to register students for this class.", body, classData.subjects.length + 1);
    } else if (!classData.subjects.length) {
      appendEmptyRow("Add at least one subject for this class before entering results.", body, 1);
    } else {
      const resultMap = new Map(classData.results.map(result => [
        `${result.student_id}:${result.subject_id}`,
        result.score,
      ]));
      classData.students.forEach(student => {
        const row = document.createElement("tr");
        const studentCell = document.createElement("td");
        const name = document.createElement("strong");
        name.textContent = `${student.first_name} ${student.last_name}`;
        const id = document.createElement("small");
        id.textContent = `${student.student_id}${student.status === "Inactive" ? " · Inactive" : ""}`;
        studentCell.append(name, id);
        row.append(studentCell);
        classData.subjects.forEach(subject => {
          const cell = document.createElement("td");
          const input = document.createElement("input");
          input.type = "number";
          input.min = "0";
          input.max = "100";
          input.step = "0.01";
          input.inputMode = "decimal";
          input.dataset.studentId = student.student_id;
          input.dataset.subjectId = String(subject.id);
          input.setAttribute("aria-label", `${student.first_name} ${student.last_name}, ${subject.subject_name} score`);
          input.value = resultMap.has(`${student.student_id}:${subject.id}`)
            ? String(resultMap.get(`${student.student_id}:${subject.id}`))
            : "";
          cell.append(input);
          row.append(cell);
        });
        body.append(row);
      });
    }
    const count = classData.results.length;
    byId("teacher-record-count").textContent =
      `${classData.students.length} student${classData.students.length === 1 ? "" : "s"} · ${count} saved result${count === 1 ? "" : "s"} for this term`;
    saveButton.disabled = !classData.students.length || !classData.subjects.length;
  }

  function appendEmptyRow(message, body, columns) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.className = "teacher-results-empty";
    cell.colSpan = Math.max(1, columns);
    cell.textContent = message;
    row.append(cell);
    body.append(row);
  }

  async function loadClass(termId = "") {
    classData = {students:[], subjects:[], terms:[], results:[]};
    renderResults();
    if (!currentClass) return;
    try {
      const data = await apiRequest(currentClassUrl(termId));
      classData = data;
      renderTerms();
      if (currentTerm && currentTerm !== termId) {
        const updated = await apiRequest(currentClassUrl(currentTerm));
        classData = updated;
      }
      renderResults();
      showMessage(workspaceFeedback, "");
    } catch (error) {
      showMessage(workspaceFeedback, error.message, true);
    }
  }

  async function loadWorkspace() {
    const data = await apiRequest("api/teacher-workspace.php");
    classes = data.classes;
    const welcome = byId("teacher-welcome");
    welcome.dataset.greetingName = data.teacher.name;
    welcome.textContent = window.adonaiGreeting
      ? window.adonaiGreeting(data.teacher.name)
      : `Welcome, ${data.teacher.name}.`;
    showMessage(feedback, "");
    dashboard.hidden = false;
    access.hidden = true;
    renderClasses();
    if (!classes.length) {
      showMessage(workspaceFeedback, "No classes are assigned to your account yet. Contact the school administrator.", true);
      return;
    }
    showMessage(workspaceFeedback, "");
    byId("teacher-class-select").selectedIndex = 0;
  }

  async function signIn(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    showMessage(feedback, "Signing in…");
    try {
      const result = await apiRequest("api/portal-auth.php", {
        method:"POST",
        body:JSON.stringify({
          action:"login",
          role:"teacher",
          email:form.elements.email.value.trim(),
          password:form.elements.password.value
        })
      });
      csrfToken = result.csrf;
      form.reset();
      await loadWorkspace();
    } catch (error) {
      showMessage(feedback, error.message, true);
    } finally {
      submit.disabled = false;
    }
  }

  async function activateAccount(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    if (form.elements.password.value !== form.elements.password_confirm.value) {
      showMessage(feedback, "The passwords do not match.", true);
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    showMessage(feedback, "Setting up your account…");
    try {
      const result = await apiRequest("api/portal-auth.php", {
        method:"POST",
        body:JSON.stringify({
          action:"activate",
          role:"teacher",
          email:form.elements.email.value.trim(),
          password:form.elements.password.value,
          invite_code:setupCode
        })
      });
      csrfToken = result.csrf;
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      form.reset();
      await loadWorkspace();
    } catch (error) {
      showMessage(feedback, error.message, true);
    } finally {
      submit.disabled = false;
    }
  }

  async function loadSession() {
    try {
      const session = await apiRequest("api/portal-auth.php");
      csrfToken = session.csrf;
      if (session.authenticated && session.role === "teacher") {
        await loadWorkspace();
      } else {
        access.hidden = false;
        dashboard.hidden = true;
        if (setupCode) {
          loginForm.hidden = true;
          setupForm.hidden = false;
          showMessage(feedback, "");
        } else if (session.authenticated) {
          showMessage(feedback, `You are signed in as a ${session.role}. Sign out of that portal before using the teacher portal.`, true);
        }
      }
    } catch (error) {
      showMessage(feedback, error.message, true);
    }
  }

  async function submitClassAction(form, action, fieldName) {
    if (!form.reportValidity()) return;
    try {
      await apiRequest("api/teacher-workspace.php", {
        method:"POST",
        body:JSON.stringify({...selectedClassPayload(), action, [fieldName]:form.elements[fieldName].value.trim()})
      });
      form.reset();
      await loadClass(currentTerm);
      showMessage(
        workspaceFeedback,
        action === "add_subject" ? "Subject added to this class." : "Reporting term added to this class."
      );
    } catch (error) {
      showMessage(workspaceFeedback, error.message, true);
    }
  }

  byId("teacher-class-select").addEventListener("change", async event => {
    currentClass = event.currentTarget.value === "" ? null : classes[Number(event.currentTarget.value)];
    currentTerm = "";
    byId("teacher-term-select").replaceChildren(new Option("Select term", ""));
    await loadClass();
  });
  byId("teacher-term-select").addEventListener("change", async event => {
    currentTerm = event.currentTarget.value;
    await loadClass(currentTerm);
  });
  byId("teacher-subject-form").addEventListener("submit", event => {
    event.preventDefault();
    submitClassAction(event.currentTarget, "add_subject", "subject_name");
  });
  byId("teacher-term-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    try {
      await apiRequest("api/teacher-workspace.php", {
        method:"POST",
        body:JSON.stringify({
          ...selectedClassPayload(),
          action:"add_term",
          academic_year:form.elements.academic_year.value.trim(),
          term_name:form.elements.term_name.value.trim(),
        })
      });
      form.reset();
      await loadClass(currentTerm);
      showMessage(workspaceFeedback, "Reporting term added to this class.");
    } catch (error) {
      showMessage(workspaceFeedback, error.message, true);
    }
  });
  byId("teacher-results-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const inputs = Array.from(form.querySelectorAll("input[data-student-id]"));
    if (!inputs.every(input => input.value === "" || input.checkValidity())) {
      form.reportValidity();
      return;
    }
    const submit = byId("teacher-save-results");
    submit.disabled = true;
    showMessage(workspaceFeedback, "Saving class results…");
    try {
      const records = inputs.map(input => ({
        student_id:input.dataset.studentId,
        subject_id:Number(input.dataset.subjectId),
        score:input.value === "" ? null : Number(input.value)
      }));
      const result = await apiRequest("api/teacher-workspace.php", {
        method:"POST",
        body:JSON.stringify({...selectedClassPayload(), action:"save_results", term_id:Number(currentTerm), records})
      });
      await loadClass(currentTerm);
      const saved = `${result.saved} result${result.saved === 1 ? "" : "s"} saved`;
      const removed = result.removed ? `; ${result.removed} blank result${result.removed === 1 ? "" : "s"} removed` : "";
      showMessage(workspaceFeedback, `${saved}${removed}.`);
    } catch (error) {
      showMessage(workspaceFeedback, error.message, true);
    } finally {
      submit.disabled = false;
    }
  });
  loginForm.addEventListener("submit", signIn);
  setupForm.addEventListener("submit", activateAccount);
  byId("teacher-sign-out").addEventListener("click", async () => {
    try {
      await apiRequest("api/portal-auth.php", {method:"POST", body:JSON.stringify({action:"logout"})});
      csrfToken = "";
      currentClass = null;
      dashboard.hidden = true;
      access.hidden = false;
      showMessage(feedback, "You have signed out.");
    } catch (error) {
      showMessage(workspaceFeedback, error.message, true);
    }
  });
  const year = byId("current-year");
  if (year) year.textContent = new Date().getFullYear();
  loadSession();
});
