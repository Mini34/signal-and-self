export function workshopDragIntent(dx, dy, pointerType, threshold) {
  if (dx * dx + dy * dy < threshold * threshold) return null;
  if (pointerType === "touch" && Math.abs(dy) >= Math.abs(dx)) return "scroll";
  return "drag";
}
