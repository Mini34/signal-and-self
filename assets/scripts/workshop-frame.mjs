export function frameMobileWorkshop(root) {
  if (window.innerWidth > 760 || root.dataset.roomWalk !== "true") return;
  const scene = root.querySelector("[data-walk-canvas]");
  const header = document.querySelector(".site-header-wrap");
  const station = root.dataset.roomActive;
  if (!scene || !header || !station) return;

  const align = () => {
    if (root.dataset.roomWalk !== "true" || root.dataset.roomActive !== station) return;
    const offset = scene.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
    if (Math.abs(offset) > 0.75) window.scrollBy({ top: offset, behavior: "instant" });
  };

  align();
  // The browser may scroll the focused panel control after the click handler.
  requestAnimationFrame(align);
}
