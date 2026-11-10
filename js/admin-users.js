document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("admin-create-form");
  const feedback = document.getElementById("admin-access-feedback");
  const list = document.getElementById("admin-users");
  const roleNames = {
    academic_admin:"Academic Administrator",
    finance_admin:"Finance Administrator",
    super_admin:"Super Administrator"
  };
  let csrfToken = "";

  async function request(url, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body) headers.set("Content-Type", "application/json");
    if (csrfToken && options.method && options.method !== "GET") headers.set("X-CSRF-Token", csrfToken);
    const response = await fetch(url, {...options, headers, credentials:"same-origin"});
    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error("The administrator service returned an unreadable response. Open the site through its PHP server and try again.");
    }
    if (!response.ok) throw new Error(data.error || "Administrator accounts could not be loaded.");
    return data;
  }

  function renderAdmins(admins) {
    list.replaceChildren(...admins.map(admin => {
      const row = document.createElement("tr");
      for (const value of [admin.email, roleNames[admin.role] || admin.role, admin.created_at]) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      }
      return row;
    }));
  }

  async function loadAdmins() {
    const data = await request("api/admins.php");
    renderAdmins(data.admins);
  }

  window.addEventListener("adonai:admin-session", event => {
    csrfToken = event.detail.csrf;
    loadAdmins().catch(error => {
      feedback.textContent = error.message;
      feedback.classList.add("role-feedback-error");
    });
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await request("api/admins.php", {
        method:"POST",
        body:JSON.stringify({
          email:form.elements.email.value.trim(),
          password:form.elements.password.value,
          role:form.elements.role.value
        })
      });
      form.reset();
      feedback.textContent = "Administrator account created. Share the initial password securely.";
      feedback.classList.remove("role-feedback-error");
      await loadAdmins();
    } catch (error) {
      feedback.textContent = error.message;
      feedback.classList.add("role-feedback-error");
    } finally {
      button.disabled = false;
    }
  });
});
