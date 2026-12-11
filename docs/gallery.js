const viewer = document.querySelector("#screenshot-viewer");
const screenshots = [...document.querySelectorAll(".shot-link")];

if (typeof viewer.showModal === "function" && screenshots.length > 0) {
  const stage = viewer.querySelector(".viewer-stage");
  const image = viewer.querySelector("#viewer-image");
  const title = viewer.querySelector("#viewer-title");
  const caption = viewer.querySelector("#viewer-caption");
  const position = viewer.querySelector("#viewer-position");
  const original = viewer.querySelector("#viewer-original");
  const zoom = viewer.querySelector("[data-zoom]");
  let active = 0;
  let opener;
  let touchStart;

  function setZoom(enabled) {
    stage.classList.toggle("zoomed", enabled);
    stage.scrollTo(0, 0);
    zoom.setAttribute("aria-pressed", String(enabled));
    zoom.textContent = enabled ? "Fit to window" : "Full-size zoom";
  }

  function showScreenshot(index) {
    active = (index + screenshots.length) % screenshots.length;
    const link = screenshots[active];
    const thumbnail = link.querySelector("img");
    const description = link.nextElementSibling;
    setZoom(false);
    image.src = link.href;
    image.alt = thumbnail.alt;
    title.textContent = description.querySelector("h3").textContent;
    caption.textContent = description.querySelector("p").textContent;
    position.textContent = (active + 1) + " of " + screenshots.length;
    original.href = link.href;
  }

  screenshots.forEach((link, index) => {
    link.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      showScreenshot(index);
      viewer.showModal();
    });
  });

  viewer.querySelector("[data-close]").addEventListener("click", () => viewer.close());
  viewer.querySelector("[data-previous]").addEventListener("click", () => showScreenshot(active - 1));
  viewer.querySelector("[data-next]").addEventListener("click", () => showScreenshot(active + 1));
  zoom.addEventListener("click", () => setZoom(!stage.classList.contains("zoomed")));
  viewer.addEventListener("close", () => opener?.focus({ preventScroll: true }));
  viewer.addEventListener("click", (event) => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener("keydown", (event) => {
    if (stage.classList.contains("zoomed") && event.target === stage) return;
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    showScreenshot(active + step);
  });

  stage.addEventListener("touchstart", (event) => {
    touchStart = event.touches.length === 1 ? event.touches[0] : undefined;
  }, { passive: true });
  stage.addEventListener("touchcancel", () => { touchStart = undefined; }, { passive: true });
  stage.addEventListener("touchend", (event) => {
    const start = touchStart;
    touchStart = undefined;
    if (!start || stage.classList.contains("zoomed")) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      showScreenshot(active + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });
}
