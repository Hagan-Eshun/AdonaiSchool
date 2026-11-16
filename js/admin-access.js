document.addEventListener("DOMContentLoaded", async () => {
  const page = document.body.dataset.adminPage;
  const feedback = document.getElementById("admin-access-feedback") ||
    document.getElementById("finance-feedback");
  const content = document.getElementById("super-admin-content") ||
    document.getElementById("finance-content");
  const home = {
    academic_admin:"dashboard.html",
    finance_admin:"finance-dashboard.html",
    super_admin:"super-admin-dashboard.html"
  };
  let csrfToken = "";

  try {
    const response = await fetch("api/status.php", {credentials:"same-origin"});
    let status;
    try {
      status = await response.json();
    } catch (error) {
      throw new Error("The administrator service returned an unreadable response. Open the site through its PHP server and try again.");
    }
    if (!response.ok) throw new Error(status.error || "Administrator access could not be checked.");
    csrfToken = status.csrf;
    if (!status.authenticated) {
      window.location.replace("dashboard.html");
      return;
    }
    if (page === "finance" && !["finance_admin", "super_admin"].includes(status.role)) {
      window.location.replace(home[status.role] || "dashboard.html");
      return;
    }
    if (page === "super" && status.role !== "super_admin") {
      window.location.replace(home[status.role] || "dashboard.html");
      return;
    }
    document.body.dataset.adminRole = status.role;
    document.querySelectorAll("[data-super-only]").forEach(link => {
      link.hidden = status.role !== "super_admin";
    });
    if (content) content.hidden = false;
    if (feedback) feedback.textContent = `Signed in as ${status.email}.`;
    window.dispatchEvent(new CustomEvent("adonai:admin-session", {detail:status}));
  } catch (error) {
    if (feedback) feedback.textContent = error instanceof TypeError
      ? "The administrator service could not be reached. Open this site through its configured PHP server (not a file:// preview), and confirm the database and HTTPS setup."
      : error.message;
    if (feedback) feedback.classList.add("role-feedback-error");
    return;
  }

  const logout = document.getElementById("admin-logout");
  if (logout) {
    logout.addEventListener("click", async () => {
      logout.disabled = true;
      try {
        const response = await fetch("api/admin.php", {
          method:"POST",
          headers:{"Content-Type":"application/json", "X-CSRF-Token":csrfToken},
          credentials:"same-origin",
          body:JSON.stringify({action:"logout"})
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Sign out failed.");
        window.location.replace("dashboard.html");
      } catch (error) {
        if (feedback) {
          feedback.textContent = error.message;
          feedback.classList.add("role-feedback-error");
        }
        logout.disabled = false;
      }
    });
  }
});
