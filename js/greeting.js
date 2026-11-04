(() => {
  function greetingFor(name = "", date = new Date()) {
    const hour = date.getHours();
    const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    return name ? `${greeting}, ${name}.` : `${greeting}.`;
  }

  window.adonaiGreeting = greetingFor;

  function updateGreetings() {
    document.querySelectorAll("[data-time-greeting]").forEach(element => {
      element.textContent = greetingFor(element.dataset.greetingName || "");
    });
  }

  document.addEventListener("DOMContentLoaded", updateGreetings);
  window.addEventListener("focus", updateGreetings);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateGreetings();
  });
  window.setInterval(updateGreetings, 60_000);
})();
