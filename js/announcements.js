document.addEventListener("DOMContentLoaded", () => {
  const byId = id => document.getElementById(id);
  const publicContainer = byId("public-announcements");
  const imageViewer = document.querySelector(".news-image-viewer");
  const imageViewerImage = imageViewer?.querySelector(".news-image-viewer-image");
  const imageViewerClose = imageViewer?.querySelector(".news-image-viewer-close");
  const form = byId("announcement-form");
  const list = byId("announcement-list");
  const mediaInput = byId("announcement-media");
  const existingMediaContainer = byId("announcement-existing-media");
  let csrfToken = "";
  let announcements = [];
  let retainedMedia = [];
  const maxMediaCount = 4;
  const maxMediaFileSize = 25 * 1024 * 1024;
  const maxMediaTotalSize = 100 * 1024 * 1024;

  function formatDate(value) {
    return new Date(value).toLocaleDateString(undefined, {year:"numeric", month:"short", day:"numeric"});
  }

  async function apiRequest(url, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body && !(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
    if (csrfToken && options.method && options.method !== "GET") {
      headers.set("X-CSRF-Token", csrfToken);
    }
    const response = await fetch(url, {...options, headers, credentials:"same-origin"});
    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error("The news and notices service returned an unreadable response.");
    }
    if (!response.ok) throw new Error(data.error || "The news and notices request failed.");
    return data;
  }

  function createMediaElement(media, title) {
    const element = media.kind === "video" ? document.createElement("video") : document.createElement("img");
    element.src = media.url;
    if (media.kind === "video") {
      element.controls = true;
      element.preload = "metadata";
      element.playsInline = true;
    } else {
      element.alt = `Photo for ${title}`;
      element.loading = "lazy";
    }
    return element;
  }

  function createMediaPreview(media, title, removable = false, onRemove = null) {
    const preview = document.createElement("div");
    preview.className = "announcement-media-preview";
    preview.append(createMediaElement(media, title));
    const description = document.createElement("p");
    description.textContent = media.kind === "video" ? "Video attachment" : "Photo attachment";
    preview.append(description);
    if (removable && onRemove) {
      const removeButton = document.createElement("button");
      removeButton.className = "announcement-media-remove";
      removeButton.type = "button";
      removeButton.textContent = "Remove";
      removeButton.setAttribute("aria-label", `Remove ${description.textContent.toLowerCase()}`);
      removeButton.addEventListener("click", onRemove);
      preview.append(removeButton);
    }
    return preview;
  }

  function renderExistingMedia(title) {
    if (!existingMediaContainer) return;
    existingMediaContainer.replaceChildren(...retainedMedia.map((media, index) =>
      createMediaPreview(media, title, true, () => {
        retainedMedia.splice(index, 1);
        renderExistingMedia(byId("announcement-title").value.trim() || "announcement");
        validateSelectedMedia();
      })
    ));
  }

  function createPublicCard(announcement) {
    const card = document.createElement("article");
    card.className = "notice-card";
    const top = document.createElement("div");
    top.className = "notice-card-top";
    const tag = document.createElement("span");
    tag.className = "notice-tag";
    tag.textContent = announcement.category.toUpperCase();
    const date = document.createElement("span");
    date.className = "notice-date";
    date.textContent = `Posted ${formatDate(announcement.createdAt)}`;
    top.append(tag, date);
    const title = document.createElement("h3");
    title.textContent = announcement.title;
    const body = document.createElement("p");
    body.textContent = announcement.body;
    card.append(top, title);
    if (announcement.media && announcement.media.length) {
      const mediaContainer = document.createElement("div");
      mediaContainer.className = "news-announcement-media";
      for (const media of announcement.media) {
        const element = createMediaElement(media, announcement.title);
        if (media.kind === "image" && imageViewer && imageViewerImage) {
          const button = document.createElement("button");
          button.className = "news-announcement-image-button";
          button.type = "button";
          button.setAttribute("aria-label", `View full-size image: ${announcement.title}`);
          button.addEventListener("click", () => {
            imageViewerImage.src = media.url;
            imageViewerImage.alt = element.alt;
            imageViewer.showModal();
          });
          button.append(element);
          mediaContainer.append(button);
        } else {
          mediaContainer.append(element);
        }
      }
      card.append(mediaContainer);
    }
    card.append(body);
    return card;
  }

  function renderPublicAnnouncements() {
    if (!publicContainer) return;
    if (!announcements.length) {
      const empty = document.createElement("p");
      empty.className = "announcement-empty";
      empty.textContent = "There are no news or notices to share right now. Please check back soon.";
      publicContainer.replaceChildren(empty);
      return;
    }
    publicContainer.replaceChildren(...announcements.map(createPublicCard));
  }

  function renderAdminAnnouncements() {
    if (!list) return;
    const count = byId("announcement-count");
    count.textContent = `${announcements.length} post${announcements.length === 1 ? "" : "s"}`;
    if (!announcements.length) {
      const empty = document.createElement("p");
      empty.className = "announcement-empty";
      empty.textContent = "No announcements or events have been published yet.";
      list.replaceChildren(empty);
      return;
    }

    list.replaceChildren(...announcements.map(announcement => {
      const item = document.createElement("article");
      item.className = "announcement-item";
      const content = document.createElement("div");
      content.className = "announcement-item-content";
      const meta = document.createElement("div");
      meta.className = "announcement-item-meta";
      const category = document.createElement("strong");
      category.textContent = announcement.category;
      const date = document.createElement("span");
      date.textContent = `Posted ${formatDate(announcement.createdAt)}`;
      meta.append(category, date);
      const title = document.createElement("h4");
      title.textContent = announcement.title;
      const body = document.createElement("p");
      body.textContent = announcement.body;
      content.append(meta, title, body);
      if (announcement.media && announcement.media.length) {
        const mediaContainer = document.createElement("div");
        mediaContainer.className = "announcement-item-media";
        for (const media of announcement.media) {
          mediaContainer.append(createMediaPreview(media, announcement.title));
        }
        content.append(mediaContainer);
      }

      const actions = document.createElement("div");
      actions.className = "announcement-item-actions";
      for (const [action, label] of [["edit", "Edit"], ["delete", "Delete"]]) {
        const button = document.createElement("button");
        button.className = "button button-outline";
        button.type = "button";
        button.dataset.announcementAction = action;
        button.dataset.id = announcement.id;
        button.setAttribute("aria-label", `${label} ${announcement.title}`);
        button.textContent = label;
        actions.append(button);
      }
      item.append(content, actions);
      return item;
    }));
  }

  async function loadAnnouncements() {
    const data = await apiRequest("api/announcements.php");
    announcements = data.announcements;
    renderPublicAnnouncements();
    renderAdminAnnouncements();
  }

  function setFeedback(message, isError = false) {
    const feedback = byId("announcement-feedback");
    if (!feedback) return;
    feedback.textContent = message;
    feedback.classList.toggle("announcement-feedback-error", isError);
  }

  function resetForm() {
    form.reset();
    byId("announcement-id").value = "";
    retainedMedia = [];
    renderExistingMedia("");
    byId("save-announcement").innerHTML = "Publish announcement <span>→</span>";
    byId("cancel-announcement-edit").hidden = true;
  }

  function validateSelectedMedia() {
    if (!mediaInput) return true;
    const files = Array.from(mediaInput.files || []);
    const count = retainedMedia.length + files.length;
    const totalSize = files.reduce((total, file) => total + file.size, 0);
    const oversized = files.some(file => file.size > maxMediaFileSize);
    const message = oversized
      ? "Each photo or video must be no larger than 25 MB."
      : count > maxMediaCount
        ? "A post can include up to four photos or videos. Remove an existing file or choose fewer uploads."
        : totalSize > maxMediaTotalSize
          ? "The combined size of new uploads must be no larger than 100 MB."
          : "";
    if (message) {
      mediaInput.value = "";
      setFeedback(message, true);
      return false;
    }
    return true;
  }

  async function saveAnnouncement(event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    if (!validateSelectedMedia()) return;
    const id = byId("announcement-id").value;
    const announcement = new FormData();
    announcement.append("title", byId("announcement-title").value.trim());
    announcement.append("category", byId("announcement-category").value);
    announcement.append("body", byId("announcement-body").value.trim());
    announcement.append("keepMedia", JSON.stringify(retainedMedia.map(media => media.url)));
    if (id) {
      announcement.append("_method", "PUT");
      announcement.append("id", id);
    }
    for (const file of mediaInput.files) announcement.append("media[]", file, file.name);
    try {
      await apiRequest("api/announcements.php", {
        method:"POST",
        body:announcement
      });
      resetForm();
      await loadAnnouncements();
      setFeedback(id ? "Post updated and published on the News & notices page." : "Post published on the News & notices page.");
    } catch (error) {
      console.error("Could not save public announcement.", error);
      setFeedback(error.message, true);
    }
  }

  async function handleAdminAction(event) {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("[data-announcement-action]");
    if (!button) return;
    const announcement = announcements.find(item => item.id === button.dataset.id);
    if (!announcement) {
      setFeedback("This post could not be found. Refresh the list and try again.", true);
      try {
        await loadAnnouncements();
      } catch (error) {
        console.error("Could not refresh public announcements.", error);
      }
      return;
    }

    if (button.dataset.announcementAction === "edit") {
      byId("announcement-id").value = announcement.id;
      byId("announcement-title").value = announcement.title;
      byId("announcement-category").value = announcement.category;
      byId("announcement-body").value = announcement.body;
      retainedMedia = [...(announcement.media || [])];
      renderExistingMedia(announcement.title);
      byId("save-announcement").innerHTML = "Save changes <span>→</span>";
      byId("cancel-announcement-edit").hidden = false;
      byId("announcement-title").focus();
      setFeedback(`Editing "${announcement.title}".`);
      return;
    }

    if (!window.confirm(`Delete "${announcement.title}" from the News & notices page?`)) return;
    try {
      await apiRequest(`api/announcements.php?id=${encodeURIComponent(announcement.id)}`, {method:"DELETE"});
      if (byId("announcement-id").value === announcement.id) resetForm();
      await loadAnnouncements();
      setFeedback("Post deleted from the News & notices page.");
    } catch (error) {
      console.error("Could not delete public announcement.", error);
      setFeedback(error.message, true);
    }
  }

  if (publicContainer) {
    if (!imageViewer || !imageViewerImage || !imageViewerClose) {
      console.error("The full-size announcement image viewer is missing required elements.");
    } else {
      imageViewerClose.addEventListener("click", () => imageViewer.close());
      imageViewer.addEventListener("click", event => {
        if (event.target === imageViewer) imageViewer.close();
      });
    }

    loadAnnouncements().catch(error => {
      console.error("Could not load public announcements.", error);
      const message = document.createElement("p");
      message.className = "announcement-empty";
      message.textContent = "News and notices are temporarily unavailable. All news posted will appear here for you...";
      publicContainer.replaceChildren(message);
    });
  }

  if (!form || !list) return;
  const manager = document.querySelector(".announcement-manager");
  const accessNote = byId("announcement-access-note");
  window.addEventListener("adonai:admin-session", async event => {
    const status = event.detail;
    csrfToken = status.csrf || "";
    manager.hidden = !status.authenticated;
    accessNote.hidden = status.authenticated;
    if (!status.authenticated) return;
    try {
      await loadAnnouncements();
    } catch (error) {
      console.error("Could not load administrator announcements.", error);
      byId("announcement-count").textContent = "Unavailable";
      list.replaceChildren(Object.assign(document.createElement("p"), {
        className:"announcement-empty",
        textContent:error.message
      }));
      setFeedback(error.message, true);
    }
  });
  form.addEventListener("submit", saveAnnouncement);
  if (mediaInput) mediaInput.addEventListener("change", validateSelectedMedia);
  list.addEventListener("click", handleAdminAction);
  byId("cancel-announcement-edit").addEventListener("click", () => {
    resetForm();
    setFeedback("Edit cancelled.");
  });
});
