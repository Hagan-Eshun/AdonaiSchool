document.addEventListener("DOMContentLoaded", () => {
  const cards = [...document.querySelectorAll(".gallery-card")];
  if (!cards.length) return;

  const dialog = document.querySelector(".gallery-lightbox");
  const image = dialog?.querySelector(".gallery-lightbox-image");
  const caption = dialog?.querySelector(".gallery-lightbox-caption");
  const count = dialog?.querySelector(".gallery-lightbox-count");
  const thumbnails = dialog?.querySelector(".gallery-lightbox-thumbnails");
  const closeButton = dialog?.querySelector(".gallery-lightbox-close");
  const previousButton = dialog?.querySelector("[data-gallery-previous]");
  const nextButton = dialog?.querySelector("[data-gallery-next]");

  if (!dialog || !image || !caption || !count || !thumbnails || !closeButton || !previousButton || !nextButton) {
    console.error("The photo gallery viewer is missing required elements.");
    return;
  }

  const photos = cards.map(card => ({
    source: card.querySelector("img").src,
    alt: card.querySelector("img").alt,
    caption: card.querySelector(".gallery-caption").textContent.trim()
  }));
  let activeIndex = 0;
  const thumbnailButtons = photos.map((photo, index) => {
    const button = document.createElement("button");
    const thumbnailImage = document.createElement("img");
    button.className = "gallery-lightbox-thumbnail";
    button.type = "button";
    button.setAttribute("aria-label", `View photo: ${photo.caption}`);
    button.setAttribute("aria-pressed", "false");
    thumbnailImage.src = photo.source;
    thumbnailImage.alt = "";
    button.append(thumbnailImage);
    button.addEventListener("click", () => showPhoto(index));
    thumbnails.append(button);
    return button;
  });

  function showPhoto(index) {
    activeIndex = (index + photos.length) % photos.length;
    const photo = photos[activeIndex];
    image.src = photo.source;
    image.alt = photo.alt;
    caption.textContent = photo.caption;
    count.textContent = `${activeIndex + 1} of ${photos.length}`;
    thumbnailButtons.forEach((button, thumbnailIndex) => {
      button.setAttribute("aria-pressed", String(thumbnailIndex === activeIndex));
    });
  }

  cards.forEach((card, index) => {
    card.addEventListener("click", () => {
      showPhoto(index);
      dialog.showModal();
    });
  });
  closeButton.addEventListener("click", () => dialog.close());
  previousButton.addEventListener("click", () => showPhoto(activeIndex - 1));
  nextButton.addEventListener("click", () => showPhoto(activeIndex + 1));
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.close();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      showPhoto(activeIndex - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      showPhoto(activeIndex + 1);
    }
  });
});
