document.addEventListener("DOMContentLoaded", () => {
  const role = document.body.dataset.portalRole;
  const byId = id => document.getElementById(id);
  const access = byId("account-access");
  const dashboard = byId("portal-dashboard");
  const feedback = byId("portal-feedback");
  let csrfToken = "";
  if (!["parent", "student"].includes(role) || !access || !dashboard) return;

  const showFeedback = (message, isError = false, target = feedback) => {
    target.textContent = message;
    target.classList.toggle("account-feedback-error", isError);
  };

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
      throw new Error("The school portal returned an unreadable response.");
    }
    if (!response.ok) {
      throw new Error(data.error || "The portal request could not be completed.");
    }
    return data;
  }

  function addDetail(list, label, value) {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    term.textContent = label;
    const description = document.createElement("dd");
    description.textContent = value || "Not provided";
    row.append(term, description);
    list.append(row);
  }

  async function loadStudentProfile() {
    const data = await apiRequest("api/student-profile.php");
    const profile = data.profile;
    byId("student-welcome").dataset.greetingName = profile.first_name;
    byId("student-welcome").textContent = window.adonaiGreeting
      ? window.adonaiGreeting(profile.first_name)
      : `Welcome, ${profile.first_name}.`;
    const details = byId("student-school-details");
    details.replaceChildren();
    addDetail(details, "Student ID", profile.student_id);
    addDetail(details, "Name", `${profile.first_name} ${profile.last_name}`);
    addDetail(details, "Class", profile.class_name);
    addDetail(details, "School level", profile.level);
    byId("student-profile-email").value = profile.student_email || "";
    byId("student-profile-phone").value = profile.student_phone || "";
    byId("student-profile-address").value = profile.home_address || "";
  }

  async function loadParentChildren() {
    const data = await apiRequest("api/parent-children.php");
    const children = byId("parent-children");
    if (!data.children.length) {
      const empty = document.createElement("article");
      empty.className = "account-card";
      const message = document.createElement("p");
      message.textContent = "No enrolled students are currently linked to this account. Contact the school office to update the registered parent email.";
      empty.append(message);
      children.replaceChildren(empty);
      return;
    }
    const cards = data.children.map(child => {
      const card = document.createElement("article");
      card.className = "child-card";
      const heading = document.createElement("h3");
      heading.textContent = `${child.first_name} ${child.last_name}`;
      const details = document.createElement("dl");
      details.className = "profile-static";
      addDetail(details, "Student ID", child.student_id);
      addDetail(details, "Class", child.class_name);
      addDetail(details, "School level", child.level);
      addDetail(details, "Status", child.status);
      addDetail(details, "Student email", child.student_email);
      addDetail(details, "Phone", child.student_phone);
      addDetail(details, "Home address", child.home_address);
      card.append(heading, details);
      return card;
    });
    children.replaceChildren(...cards);
    if (!window.adonaiGreeting) {
      byId("parent-welcome").textContent = data.children.length === 1 ? "Your child" : "Your children";
    }
  }

  async function showDashboard() {
    access.hidden = true;
    dashboard.hidden = false;
    try {
      if (role === "student") await loadStudentProfile();
      else await loadParentChildren();
      showFeedback("");
    } catch (error) {
      dashboard.hidden = true;
      access.hidden = false;
      showFeedback(error.message, true);
    }
  }

  async function loadSession() {
    try {
      const session = await apiRequest("api/portal-auth.php");
      csrfToken = session.csrf;
      if (session.authenticated && session.role === role) {
        byId("portal-access-sign-out").hidden = true;
        await showDashboard();
      } else {
        dashboard.hidden = true;
        access.hidden = false;
        if (session.authenticated) {
          byId("portal-access-sign-out").hidden = false;
          showFeedback(`You are signed in as a ${session.role}. Sign out before using the ${role} portal.`, true);
        }
      }
    } catch (error) {
      showFeedback(error.message, true);
    }
  }

  byId("portal-login-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    showFeedback("Signing in…");
    try {
      const result = await apiRequest("api/portal-auth.php", {
        method:"POST",
        body:JSON.stringify({
          action:"login",
          role,
          email:form.elements.email.value.trim(),
          password:form.elements.password.value
        })
      });
      csrfToken = result.csrf;
      form.reset();
      await showDashboard();
    } catch (error) {
      showFeedback(error.message, true);
    } finally {
      submit.disabled = false;
    }
  });

  const activationForm = byId("portal-activate-form");
  if (activationForm) activationForm.addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    showFeedback(role === "student" ? "Setting up account…" : "Activating account…");
    const data = {
      action:"activate",
      role,
      email:form.elements.email.value.trim(),
      password:form.elements.password.value
    };
    if (role === "student") {
      data.student_id = form.elements.student_id.value.trim();
    } else {
      data.invite_code = form.elements.invite_code.value.trim();
    }
    try {
      const result = await apiRequest("api/portal-auth.php", {
        method:"POST",
        body:JSON.stringify(data)
      });
      csrfToken = result.csrf;
      form.reset();
      await showDashboard();
    } catch (error) {
      showFeedback(error.message, true);
    } finally {
      submit.disabled = false;
    }
  });

  byId("portal-sign-out").addEventListener("click", async () => {
    try {
      await apiRequest("api/portal-auth.php", {
        method:"POST",
        body:JSON.stringify({action:"logout"})
      });
      dashboard.hidden = true;
      access.hidden = false;
      csrfToken = "";
      await loadSession();
    } catch (error) {
      showFeedback(error.message, true);
    }
  });

  byId("portal-access-sign-out").addEventListener("click", async () => {
    try {
      await apiRequest("api/portal-auth.php", {
        method:"POST",
        body:JSON.stringify({action:"logout"})
      });
      csrfToken = "";
      byId("portal-access-sign-out").hidden = true;
      showFeedback("Signed out. You can now sign in to this portal.");
      await loadSession();
    } catch (error) {
      showFeedback(error.message, true);
    }
  });

  if (role === "student") {
    byId("student-profile-form").addEventListener("submit", async event => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      const profileFeedback = byId("student-profile-feedback");
      showFeedback("Saving your contact details…", false, profileFeedback);
      try {
        const result = await apiRequest("api/student-profile.php", {
          method:"PUT",
          body:JSON.stringify({
            email:byId("student-profile-email").value.trim(),
            phone:byId("student-profile-phone").value.trim(),
            home_address:byId("student-profile-address").value.trim()
          })
        });
        showFeedback(result.message, false, profileFeedback);
      } catch (error) {
        showFeedback(error.message, true, profileFeedback);
      } finally {
        submit.disabled = false;
      }
    });
  }

  const year = document.getElementById("current-year");
  if (year) year.textContent = new Date().getFullYear();
  loadSession();
});
