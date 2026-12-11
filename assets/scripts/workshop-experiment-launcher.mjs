// Reveal the progressive controls without downloading the experiment engine.
const root = document.querySelector("[data-lab]");
const controlsSelector = "[data-lab-open], [data-lab-start], [data-lab-sound], [data-lab-motion]";
const selector = `${controlsSelector}, [data-lab-tour-open]`;

if (root) {
  const controls = [...root.querySelectorAll(controlsSelector)];
  const progress = root.querySelector("[data-lab-progress]");
  const status = document.createElement("p");
  status.className = "lab-load-status";
  status.setAttribute("role", "status");
  status.hidden = true;
  const experimentCount = root.querySelectorAll("[data-lab-open]").length;
  if (progress) progress.textContent = `Experiments visited: 0 of ${experimentCount}. Completed: 0 of ${experimentCount}.`;
  controls.forEach(control => { control.hidden = false; });

  let loading;
  let pending;
  let attempt = 0;
  const cancelPending = () => {
    pending = null;
    status.hidden = true;
  };
  const usable = trigger => trigger.isConnected && !trigger.disabled &&
    !trigger.closest("[hidden], [inert], [aria-hidden='true']") &&
    trigger.getClientRects().length > 0 && document.visibilityState === "visible";

  function onClick(event) {
    const trigger = event.target.closest?.(selector);
    if (!trigger || !root.contains(trigger)) {
      cancelPending();
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    pending = trigger;
    (trigger.closest(".room-brief-actions, .room-index-actions") ?? trigger.parentElement).append(status);
    status.hidden = false;
    status.textContent = "Loading the experiments…";
    if (loading) return;

    const url = new URL("./employer-lab.mjs", import.meta.url);
    url.search = new URL(import.meta.url).search;
    // Module-fetch failures can be cached; a retry needs a fresh module URL.
    if (attempt++) url.searchParams.set("lab-retry", String(attempt));
    loading = import(url.href).then(() => {
      if (root.dataset.labInitialized !== "true") throw new Error("Experiment controls did not initialize");
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("focusin", onFocus, true);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", cancelPending);
      status.remove();
      const triggerToRun = pending;
      pending = null;
      if (triggerToRun && usable(triggerToRun)) triggerToRun.click();
    }).catch(() => {
      loading = null;
      status.textContent = "The experiments could not load. Select the control again to retry.";
      if (!pending || !usable(pending)) status.hidden = true;
      pending = null;
    });
  }
  function onFocus(event) {
    if (pending && event.target !== pending && !pending.contains(event.target)) cancelPending();
  }
  function onVisibility() {
    if (document.visibilityState !== "visible") cancelPending();
  }
  document.addEventListener("click", onClick, true);
  document.addEventListener("focusin", onFocus, true);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("blur", cancelPending);
}
