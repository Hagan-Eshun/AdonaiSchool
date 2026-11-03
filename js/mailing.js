document.addEventListener("DOMContentLoaded", () => {
  const categories = {
    student: "Students",
    parent: "Parents / guardians",
    teacher: "Teachers",
    non_teaching: "Non-teaching staff"
  };
  const byId = id => document.getElementById(id);
  const section = byId("mailing-section");
  if (!section) return;
  const pendingStudentChangesKey = "adonai_pending_mailing_student_changes_v1";

  let csrfToken = "";
  let contacts = [];
  let syncingStudents = false;
  let studentSyncPromise = Promise.resolve(true);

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
      throw new Error("The mailing service returned an unreadable response.");
    }
    if (!response.ok) {
      const failure = new Error(data.error || data.message || "The mailing request failed.");
      failure.responseData = data;
      throw failure;
    }
    return data;
  }

  function setStatus(message, isError = false) {
    const status = byId("mailing-status");
    status.textContent = message;
    status.classList.toggle("mailing-error", isError);
  }

  function setFeedback(id, message, isError = false) {
    const feedback = byId(id);
    feedback.textContent = message;
    feedback.classList.toggle("mailing-error", isError);
  }

  function updateCounts() {
    const totals = Object.fromEntries(Object.keys(categories).map(category => [category, 0]));
    contacts.forEach(contact => {
      if (Number(contact.consent) === 1) totals[contact.category]++;
    });
    Object.entries(totals).forEach(([category, total]) => {
      const count = document.querySelector(`[data-audience-count="${category}"]`);
      if (count) count.textContent = String(total);
    });
    byId("mailing-recipient-counts").textContent = Object.entries(categories)
      .map(([category, label]) => `${label}: ${totals[category]}`)
      .join(" · ");
    const hasRecipients = Array.from(
      document.querySelectorAll("#mailing-compose-form [name='audiences']:checked")
    ).some(input => totals[input.value] > 0);
    byId("mailing-send").disabled = !hasRecipients;
  }

  function renderContacts() {
    const list = byId("mailing-contact-list");
    const rows = contacts.map(contact => {
      const item = document.createElement("article");
      item.className = "mailing-contact";
      const details = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = contact.name;
      const email = document.createElement("span");
      email.textContent = contact.email;
      const group = document.createElement("small");
      group.textContent = `${categories[contact.category] || "Unknown group"}${contact.source_student_id ? " · Managed from student record" : ""}`;
      details.append(name, email, group);
      const actions = document.createElement("div");
      actions.className = "mailing-contact-actions";
      if (!contact.source_student_id) {
        for (const [action, label] of [["edit", "Edit"], ["delete", "Remove"]]) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "mailing-small-action";
          button.dataset.contactAction = action;
          button.dataset.id = String(contact.id);
          button.textContent = label;
          button.setAttribute("aria-label", `${label} ${contact.name}`);
          actions.append(button);
        }
      }
      item.append(details, actions);
      return item;
    });
    if (!rows.length) {
      const empty = document.createElement("p");
      empty.className = "mailing-empty";
      empty.textContent = "No recipients have been added yet.";
      rows.push(empty);
    }
    list.replaceChildren(...rows);
    updateCounts();
  }

  async function loadContacts() {
    try {
      const data = await apiRequest("api/contacts.php");
      contacts = data.contacts;
      renderContacts();
    } catch (error) {
      setFeedback("mailing-contact-feedback", error.message, true);
    }
  }

  function readPendingStudentChanges() {
    const saved = localStorage.getItem(pendingStudentChangesKey);
    if (saved === null) return {updatedIds:[], deletedIds:[]};
    const pending = JSON.parse(saved);
    if (!pending || !Array.isArray(pending.updatedIds) || !Array.isArray(pending.deletedIds)) {
      throw new Error("Pending student email changes have an invalid format.");
    }
    return pending;
  }

  function queueStudentChanges(updatedIds = [], deletedIds = []) {
    try {
      const pending = readPendingStudentChanges();
      const deleted = new Set([...pending.deletedIds, ...deletedIds]);
      const updated = new Set([...pending.updatedIds, ...updatedIds]);
      deleted.forEach(id => updated.delete(id));
      updatedIds.forEach(id => deleted.delete(id));
      localStorage.setItem(pendingStudentChangesKey, JSON.stringify({
        updatedIds:Array.from(updated),
        deletedIds:Array.from(deleted)
      }));
      if (!byId("mailing-workspace").hidden) {
        studentSyncPromise = flushStudentContacts();
        studentSyncPromise.then(loadContacts);
      }
    } catch (error) {
      console.error("Could not queue student email changes.", error);
      setFeedback("mailing-contact-feedback", `Student and parent email changes could not be queued: ${error.message}`, true);
    }
  }

  async function flushStudentContacts() {
    if (syncingStudents) return studentSyncPromise;
    syncingStudents = true;
    try {
      const pending = readPendingStudentChanges();
      if (!pending.updatedIds.length && !pending.deletedIds.length) return true;
      const saved = localStorage.getItem("adonai_demo_students_v1");
      const students = saved === null ? [] : JSON.parse(saved);
      if (!Array.isArray(students)) throw new Error("The saved student list has an invalid format.");
      const studentById = new Map(students.map(student => [student.id, student]));
      const missingIds = pending.updatedIds.filter(id => !studentById.has(id));
      const deletedIds = [...pending.deletedIds, ...missingIds];
      if (deletedIds.length) {
        await apiRequest("api/students.php", {
          method:"POST",
          body:JSON.stringify({deleted_ids:deletedIds})
        });
      }
      const updatedIds = [];
      for (const id of pending.updatedIds) {
        const student = studentById.get(id);
        if (!student) continue;
        await apiRequest("api/students.php", {
          method:"POST",
          body:JSON.stringify({student})
        });
        updatedIds.push(id);
      }
      const remaining = readPendingStudentChanges();
      const deletedSet = new Set(deletedIds);
      const updatedSet = new Set(updatedIds);
      const next = {
        updatedIds:remaining.updatedIds.filter(id => !updatedSet.has(id) && !deletedSet.has(id)),
        deletedIds:remaining.deletedIds.filter(id => !deletedSet.has(id))
      };
      localStorage.setItem(pendingStudentChangesKey, JSON.stringify(next));
      return true;
    } catch (error) {
      console.error("Could not sync student and parent email contacts.", error);
      setFeedback("mailing-contact-feedback", `Student and parent emails were not synced: ${error.message}`, true);
      return false;
    } finally {
      syncingStudents = false;
    }
  }

  async function createPortalInvite(event) {
    const button = event.target.closest("[data-portal-invite]");
    if (!button) return;
    const studentId = document.getElementById("student-record-key").value;
    if (!studentId) {
      setFeedback("mailing-contact-feedback", "Save the student record before issuing portal access.", true);
      return;
    }
    const studentSynced = await studentSyncPromise;
    if (!studentSynced) {
      setFeedback("mailing-contact-feedback", "The student record did not sync to the school database. Resolve the sync error before issuing access.", true);
      return;
    }

    button.disabled = true;
    const result = document.getElementById("portal-invite-result");
    result.hidden = true;
    try {
      const invite = await apiRequest("api/portal-invites.php", {
        method:"POST",
        body:JSON.stringify({student_id:studentId, role:button.dataset.portalInvite})
      });
      result.replaceChildren();
      const detail = document.createElement("span");
      detail.textContent = `Share this ${invite.role} activation code with ${invite.email} privately. It expires in ${invite.expires_in_hours} hours. `;
      const code = document.createElement("code");
      code.textContent = invite.invite_code;
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "button button-outline button-small";
      copy.textContent = "Copy code";
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(invite.invite_code);
          copy.textContent = "Copied";
        } catch (error) {
          console.error("Could not copy portal activation code.", error);
          setFeedback("mailing-contact-feedback", "Clipboard access was denied. Select and copy the code manually.", true);
        }
      });
      result.append(detail, code, copy);
      result.hidden = false;
    } catch (error) {
      setFeedback("mailing-contact-feedback", error.message, true);
    } finally {
      button.disabled = false;
    }
  }

  function resetContactForm() {
    byId("mailing-contact-form").reset();
    byId("mailing-contact-id").value = "";
    byId("mailing-contact-save").textContent = "Add recipient";
    byId("mailing-contact-cancel").hidden = true;
  }

  async function loadStatus() {
    try {
      const status = await apiRequest("api/status.php");
      csrfToken = status.csrf;
      window.dispatchEvent(new CustomEvent("adonai:admin-session", {detail:status}));
      byId("mailing-setup-form").hidden = !status.needs_setup || status.authenticated;
      byId("mailing-login-form").hidden = status.needs_setup || status.authenticated;
      byId("mailing-workspace").hidden = !status.authenticated;
      if (status.authenticated) {
        setStatus("Secure mailing workspace ready.");
        studentSyncPromise = flushStudentContacts();
        await studentSyncPromise;
        await loadContacts();
      } else if (status.needs_setup) {
        setStatus("Create the first administrator account to configure email messaging.");
      } else {
        setStatus("Sign in to manage recipients and send school messages.");
      }
    } catch (error) {
      setStatus(error.message, true);
    }
  }

  async function submitAccessForm(event, action) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = {
      action,
      email: form.elements.email.value.trim(),
      password: form.elements.password.value
    };
    if (action === "setup") data.setup_token = form.elements.setupToken.value;
    try {
      const result = await apiRequest("api/admin.php", {
        method:"POST",
        body:JSON.stringify(data)
      });
      csrfToken = result.csrf;
      window.dispatchEvent(new CustomEvent("adonai:admin-session", {
        detail:{authenticated:true, csrf:result.csrf}
      }));
      form.reset();
      await loadStatus();
    } catch (error) {
      setStatus(error.message, true);
    }
  }

  async function saveContact(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const id = byId("mailing-contact-id").value;
    const contact = {
      name: byId("mailing-contact-name").value.trim(),
      email: byId("mailing-contact-email").value.trim(),
      category: byId("mailing-contact-category").value,
      consent: byId("mailing-contact-consent").checked
    };
    if (id) contact.id = Number(id);
    try {
      await apiRequest("api/contacts.php", {
        method: id ? "PUT" : "POST",
        body:JSON.stringify(contact)
      });
      resetContactForm();
      setFeedback("mailing-contact-feedback", id ? "Recipient updated." : "Recipient added.");
      await loadContacts();
    } catch (error) {
      setFeedback("mailing-contact-feedback", error.message, true);
    }
  }

  async function handleContactAction(event) {
    const button = event.target.closest("[data-contact-action]");
    if (!button) return;
    const contact = contacts.find(item => String(item.id) === button.dataset.id);
    if (!contact) {
      await loadContacts();
      setFeedback("mailing-contact-feedback", "That recipient could not be found. The list was refreshed.", true);
      return;
    }
    if (button.dataset.contactAction === "edit") {
      byId("mailing-contact-id").value = String(contact.id);
      byId("mailing-contact-name").value = contact.name;
      byId("mailing-contact-email").value = contact.email;
      byId("mailing-contact-category").value = contact.category;
      byId("mailing-contact-consent").checked = Boolean(contact.consent);
      byId("mailing-contact-save").textContent = "Save recipient";
      byId("mailing-contact-cancel").hidden = false;
      byId("mailing-contact-name").focus();
      return;
    }
    if (button.dataset.contactAction !== "delete" ||
        !window.confirm(`Remove ${contact.name} from the mailing list?`)) return;
    try {
      await apiRequest(`api/contacts.php?id=${encodeURIComponent(contact.id)}`, {method:"DELETE"});
      setFeedback("mailing-contact-feedback", "Recipient removed.");
      await loadContacts();
    } catch (error) {
      setFeedback("mailing-contact-feedback", error.message, true);
    }
  }

  async function sendMessage(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const audiences = Array.from(
      form.querySelectorAll("[name='audiences']:checked"),
      input => input.value
    );
    const recipients = contacts.filter(contact =>
      audiences.includes(contact.category) && Number(contact.consent) === 1
    );
    const uniqueCount = new Set(recipients.map(contact => contact.email.toLowerCase())).size;
    if (!audiences.length || uniqueCount === 0) {
      setFeedback("mailing-send-feedback", "Select at least one group with opted-in email addresses.", true);
      return;
    }
    const subject = byId("mailing-subject").value.trim();
    if (!window.confirm(`Send “${subject}” to ${uniqueCount} recipient(s)? Each person will receive an individual email.`)) return;

    const button = byId("mailing-send");
    button.disabled = true;
    button.textContent = "Sending…";
    setFeedback("mailing-send-feedback", "Sending message. Keep this page open until delivery finishes.");
    try {
      const result = await apiRequest("api/send.php", {
        method:"POST",
        body:JSON.stringify({
          subject,
          message:byId("mailing-message").value.trim(),
          audiences
        })
      });
      setFeedback("mailing-send-feedback", result.message, !result.ok);
      if (result.ok) form.reset();
    } catch (error) {
      setFeedback("mailing-send-feedback", error.message, true);
    } finally {
      button.innerHTML = "Send to selected groups <span>→</span>";
      updateCounts();
    }
  }

  byId("mailing-setup-form").addEventListener("submit", event => submitAccessForm(event, "setup"));
  byId("mailing-login-form").addEventListener("submit", event => submitAccessForm(event, "login"));
  byId("mailing-contact-form").addEventListener("submit", saveContact);
  byId("mailing-contact-list").addEventListener("click", handleContactAction);
  byId("mailing-contact-cancel").addEventListener("click", () => {
    resetContactForm();
    setFeedback("mailing-contact-feedback", "Edit cancelled.");
  });
  byId("student-modal").addEventListener("click", createPortalInvite);
  byId("mailing-compose-form").addEventListener("change", updateCounts);
  byId("mailing-compose-form").addEventListener("submit", sendMessage);
  window.addEventListener("adonai:student-record-updated", event => {
    const id = event.detail && event.detail.student && event.detail.student.id;
    if (typeof id === "string") {
      queueStudentChanges([id]);
      if (!byId("mailing-workspace").hidden) studentSyncPromise = flushStudentContacts();
    }
  });
  window.addEventListener("adonai:student-records-deleted", event => {
    if (event.detail && Array.isArray(event.detail.ids)) {
      queueStudentChanges([], event.detail.ids);
      if (!byId("mailing-workspace").hidden) studentSyncPromise = flushStudentContacts();
    }
  });
  byId("mailing-logout").addEventListener("click", async () => {
    try {
      await apiRequest("api/admin.php", {
        method:"POST",
        body:JSON.stringify({action:"logout"})
      });
      csrfToken = "";
      contacts = [];
      await loadStatus();
    } catch (error) {
      setStatus(error.message, true);
    }
  });
  loadStatus();
});
