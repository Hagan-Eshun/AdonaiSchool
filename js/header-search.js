/**
 * Expandable Header Search
 * Expands upon mouse hover / pointer interaction, focuses for immediate typing,
 * and executes search to display all results when Enter is pressed.
 */
(function() {
  function initHeaderSearch() {
    const searchForms = document.querySelectorAll(".header-search");
    if (!searchForms.length) return;

    searchForms.forEach(form => {
      const input = form.querySelector(".header-search-input");
      const button = form.querySelector(".site-search-button");
      if (!input || !button) return;

      let hoverTimer = null;

      function expand() {
        form.classList.add("is-expanded");
      }

      function collapseIfEligible() {
        if (document.activeElement !== input && !input.value.trim() && !form.matches(":hover")) {
          form.classList.remove("is-expanded");
        }
      }

      // Expand upon mouse being pointed at it & enable typing immediately
      form.addEventListener("mouseenter", () => {
        expand();
        if (hoverTimer) clearTimeout(hoverTimer);
        const active = document.activeElement;
        const isTypingElsewhere = active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA") && active !== input;
        if (!isTypingElsewhere) {
          hoverTimer = setTimeout(() => {
            input.focus();
          }, 40);
        }
      });

      form.addEventListener("mouseleave", () => {
        if (hoverTimer) {
          clearTimeout(hoverTimer);
          hoverTimer = null;
        }
        collapseIfEligible();
      });

      // Keep expanded while focused or containing text
      input.addEventListener("focus", () => {
        expand();
      });

      input.addEventListener("blur", () => {
        setTimeout(collapseIfEligible, 120);
      });

      // Allow clearing and collapsing with Escape key
      input.addEventListener("keydown", event => {
        if (event.key === "Escape") {
          input.value = "";
          input.blur();
          form.classList.remove("is-expanded");
        }
      });

      // Button interaction (touch / mouse click)
      button.addEventListener("click", event => {
        const isExpanded = form.classList.contains("is-expanded");
        const query = input.value.trim();
        if (!isExpanded || !query) {
          // If not open or no query yet, expand and focus instead of submitting
          event.preventDefault();
          expand();
          input.focus();
        }
      });

      // Submit on Enter or button click: show all results for the search
      form.addEventListener("submit", event => {
        const query = input.value.trim();
        if (!query) {
          event.preventDefault();
          input.focus();
          return;
        }

        // Check if currently on the search page
        const pathname = window.location.pathname.toLowerCase();
        const isSearchPage = pathname.endsWith("search.html") || pathname.endsWith("/search");

        if (isSearchPage && typeof window.performSearch === "function") {
          event.preventDefault();
          const mainInput = document.getElementById("site-search-input");
          if (mainInput) mainInput.value = query;
          const url = new URL(window.location.href);
          url.searchParams.set("q", query);
          window.history.replaceState(null, "", url);
          window.performSearch(query);
        }
        // If on any other page, native GET submission automatically navigates
        // to search.html?q=... where all results are displayed.
      });

      // Collapse if clicked outside and empty
      document.addEventListener("pointerdown", event => {
        if (!form.contains(event.target)) {
          if (!input.value.trim()) {
            form.classList.remove("is-expanded");
          }
        }
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHeaderSearch);
  } else {
    initHeaderSearch();
  }
})();
