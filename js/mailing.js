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
  const loginRoles = ["academic_admin", "finance_admin", "super_admin"];
  const loginTabs = Array.from(document.querySelectorAll("[data-login-role]"));
  const loginForms = Array.from(document.querySelectorAll(".mailing-login-form"));
  const roleSlider = byId("admin-role-slider");
  const loginOptions = byId("mailing-login-options");
  const roleToggle = byId("admin-role-toggle");

  function selectLoginRole(role, updateHistory = false) {
    const roleIndex = loginRoles.indexOf(role);
    if (roleIndex < 0) role = loginRoles[0];
    const selectedIndex = loginRoles.indexOf(role);
    loginTabs.forEach(tab => {
      const selected = tab.dataset.loginRole === role;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    loginForms.forEach(form => {
      form.hidden = form.dataset.adminRole !== role;
    });
    roleSlider.style.transform = `translateY(${selectedIndex * 100}%)`;
    if (updateHistory) {
      const params = new URLSearchParams(window.location.search);
      params.set("login", role);
      window.history.pushState({loginRole:role}, "", `${window.location.pathname}?${params}`);
    }
  }

  roleToggle.addEventListener("click", () => {
    const collapsed = loginOptions.classList.toggle("is-collapsed");
    roleToggle.setAttribute("aria-expanded", String(!collapsed));
    roleToggle.setAttribute("aria-label", collapsed ? "Expand role bar" : "Collapse role bar");
    roleToggle.textContent = collapsed ? "›" : "‹";
  });

  selectLoginRole(new URLSearchParams(window.location.search).get("login"));
  loginTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectLoginRole(tab.dataset.loginRole, true));
    tab.addEventListener("keydown", event => {
      let nextIndex = index;
      if (event.key === "ArrowDown") nextIndex = (index + 1) % loginTabs.length;
      else if (event.key === "ArrowUp") nextIndex = (index - 1 + loginTabs.length) % loginTabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = loginTabs.length - 1;
      else return;
      event.preventDefault();
      const nextTab = loginTabs[nextIndex];
      selectLoginRole(nextTab.dataset.loginRole, true);
      nextTab.focus();
    });
  });
  window.addEventListener("popstate", () => {
    selectLoginRole(new URLSearchParams(window.location.search).get("login"));
  });

  let csrfToken = "";
  let contacts = [];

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
      throw new Error("The mailing service returned an unreadable response. Open this site through its configured PHP server, not a file:// preview.");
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
      const roleNames = {
        academic_admin:"Academic Administrator",
        finance_admin:"Finance Administrator",
        super_admin:"Super Administrator"
      };
      if (status.authenticated) {
        document.querySelectorAll("[data-super-only]").forEach(link => {
          link.hidden = status.role !== "super_admin";
        });
        const account = document.querySelector(".sidebar-user");
        account.querySelector("strong").textContent = status.email;
        account.querySelector("small").textContent = roleNames[status.role] || "Administrator";
      }
      const shell = document.querySelector(".admin-shell");
      const accessPanel = byId("admin-access-panel");
      const storageStatus = byId("admin-storage-status");
      const authStatus = byId("admin-auth-status");
      const databaseStatus = byId("admin-database-status");
      const systemNote = byId("admin-system-note");
      byId("mailing-setup-form").hidden = !status.needs_setup || status.authenticated;
      byId("mailing-login-options").hidden = status.needs_setup || status.authenticated;
      byId("mailing-workspace").hidden = !status.authenticated;
      if (status.authenticated) {
        if (storageStatus) storageStatus.textContent = "School database";
        if (authStatus) authStatus.textContent = "Signed in";
        if (databaseStatus) databaseStatus.textContent = "Connected";
        if (systemNote) systemNote.textContent = "Your role controls access to the school records and administrator tools.";
        const page = new URLSearchParams(window.location.search).get("view");
        const destination = status.role === "finance_admin"
          ? "finance-dashboard.html"
          : status.role === "super_admin" && page !== "academic"
            ? "super-admin-dashboard.html"
            : "";
        if (destination) {
          window.location.replace(destination);
          return;
        }
        shell.hidden = false;
        accessPanel.hidden = true;
        setStatus("Secure mailing workspace ready.");
        await loadContacts();
      } else if (status.needs_setup) {
        shell.hidden = true;
        accessPanel.hidden = false;
        setStatus("Create the first administrator account to configure email messaging.");
      } else {
        shell.hidden = true;
        accessPanel.hidden = false;
        setStatus("Sign in to manage recipients and send school messages.");
      }
    } catch (error) {
      setStatus("The administrator service could not be reached. Open this site through its configured PHP server (not a file:// preview), and confirm the database and HTTPS setup.", true);
    }
  }

  async function submitAccessForm(event, action, role = "") {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const submit = form.querySelector('button[type="submit"]');
    const originalLabel = submit.textContent;
    submit.disabled = true;
    submit.textContent = action === "setup" ? "Creating account…" : "Signing in…";
    const data = {
      action,
      email: form.elements.email.value.trim(),
      password: form.elements.password.value
    };
    if (role) data.role = role;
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
    } finally {
      submit.disabled = false;
      submit.textContent = originalLabel;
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
  document.querySelectorAll(".mailing-login-form").forEach(form => {
    form.addEventListener("submit", event => submitAccessForm(event, "login", form.dataset.adminRole));
  });
  byId("mailing-contact-form").addEventListener("submit", saveContact);
  byId("mailing-contact-list").addEventListener("click", handleContactAction);
  byId("mailing-contact-cancel").addEventListener("click", () => {
    resetContactForm();
    setFeedback("mailing-contact-feedback", "Edit cancelled.");
  });
  byId("mailing-compose-form").addEventListener("change", updateCounts);
  byId("mailing-compose-form").addEventListener("submit", sendMessage);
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
