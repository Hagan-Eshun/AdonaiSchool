document.addEventListener("DOMContentLoaded", () => {
  const headers = document.querySelectorAll(
    ".role-header, .topbar, .admin-access-panel, .teacher-workspace-page .site-header .nav-wrap"
  );

  headers.forEach((header) => {
    const backButton = document.createElement("button");
    backButton.className = "admin-back-button";
    backButton.type = "button";
    backButton.setAttribute("aria-label", "Go back");
    backButton.title = "Go back";
    backButton.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m7 7-7-7 7-7"></path></svg>';
    backButton.addEventListener("click", () => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.href = "index.html";
      }
    });

    header.insertBefore(backButton, header.firstChild);
  });
});
