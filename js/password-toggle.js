function initializePasswordToggles(root = document) {
  const namespace = "http://www.w3.org/2000/svg";

  const inputs = [];
  if (root instanceof Element && root.matches('input[type="password"]')) inputs.push(root);
  inputs.push(...root.querySelectorAll('input[type="password"]'));
  inputs.forEach(input => {
    if (input.closest(".password-toggle-wrap")) return;
    const wrapper = document.createElement("span");
    wrapper.className = "password-toggle-wrap";
    input.before(wrapper);
    wrapper.append(input);

    const button = document.createElement("button");
    button.className = "password-toggle";
    button.type = "button";
    button.setAttribute("aria-label", "Show password");
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-controls", input.id);
    button.title = "Show password";

    const icon = document.createElementNS(namespace, "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("width", "20");
    icon.setAttribute("height", "20");
    icon.setAttribute("aria-hidden", "true");
    const eye = document.createElementNS(namespace, "path");
    eye.setAttribute("d", "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z");
    const pupil = document.createElementNS(namespace, "circle");
    pupil.setAttribute("cx", "12");
    pupil.setAttribute("cy", "12");
    pupil.setAttribute("r", "3");
    const slash = document.createElementNS(namespace, "path");
    slash.setAttribute("d", "m4 4 16 16");
    slash.hidden = true;
    icon.append(eye, pupil, slash);
    button.append(icon);
    wrapper.append(button);

    button.addEventListener("click", () => {
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      button.setAttribute("aria-label", visible ? "Hide password" : "Show password");
      button.setAttribute("aria-pressed", String(visible));
      button.title = visible ? "Hide password" : "Show password";
      slash.hidden = !visible;
      input.focus();
    });
  });
}

function hidePassword(input) {
  const button = input.closest(".password-toggle-wrap")?.querySelector(".password-toggle");
  if (!button) return;
  input.type = "password";
  button.setAttribute("aria-label", "Show password");
  button.setAttribute("aria-pressed", "false");
  button.title = "Show password";
  button.querySelector("svg path:last-child").hidden = true;
}

document.addEventListener("DOMContentLoaded", () => {
  initializePasswordToggles();
  new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(node => {
      if (node instanceof Element) initializePasswordToggles(node);
    }));
  }).observe(document.body, {childList:true, subtree:true});
  ["reset", "submit"].forEach(eventName => {
    document.addEventListener(eventName, event => {
      if (!(event.target instanceof HTMLFormElement)) return;
      event.target.querySelectorAll(".password-toggle-wrap > input").forEach(hidePassword);
    }, true);
  });
});
