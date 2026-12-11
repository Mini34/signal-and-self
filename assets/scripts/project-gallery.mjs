const gallery = document.querySelector("[data-featured-gallery]");
const choices = gallery?.querySelector("[data-featured-choices]");
const panels = new Map([...(gallery?.querySelectorAll("[data-featured-panel]") ?? [])].map(panel => [panel.id, panel]));
const tabs = [...(choices?.querySelectorAll("[data-featured-choice]") ?? [])].map(tab => ({
  tab,
  panel: panels.get(tab.hash.slice(1)),
}));

if (tabs.length > 1 && tabs.every(item => item.panel)) {
  let selected = tabs[0];
  choices.setAttribute("role", "tablist");
  choices.setAttribute("aria-label", "Featured projects");

  for (const { tab, panel } of tabs) {
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panel.id);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
  }

  function select(item) {
    const focusWasInside = selected.panel !== item.panel && selected.panel.contains(document.activeElement);
    selected = item;
    for (const entry of tabs) {
      const active = entry === selected;
      entry.tab.setAttribute("aria-selected", String(active));
      entry.tab.tabIndex = active ? 0 : -1;
      entry.panel.hidden = !active;
    }
    if (focusWasInside) item.tab.focus({ preventScroll: true });
  }

  function activate(item) {
    if (location.hash !== item.tab.hash) history.pushState(history.state, "", item.tab.hash);
    select(item);
  }

  function syncLocation(align = false) {
    const link = tabs.find(item => item.tab.hash === location.hash);
    select(link ?? tabs[0]);
    if (link && align) gallery.scrollIntoView({ block: "start", behavior: "instant" });
  }

  for (const [index, item] of tabs.entries()) {
    item.tab.addEventListener("click", event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      activate(item);
    });

    item.tab.addEventListener("keydown", event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === " ") {
        event.preventDefault();
        activate(item);
        return;
      }

      let next;
      if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
      if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = tabs.length - 1;
      if (next === undefined) return;

      event.preventDefault();
      item.tab.tabIndex = -1;
      tabs[next].tab.tabIndex = 0;
      tabs[next].tab.focus({ preventScroll: true });
    });
  }

  choices.addEventListener("focusout", event => {
    if (choices.contains(event.relatedTarget)) return;
    for (const item of tabs) item.tab.tabIndex = item === selected ? 0 : -1;
  });

  syncLocation();
  gallery.dataset.featuredReady = "true";
  if (tabs.some(item => item.tab.hash === location.hash)) requestAnimationFrame(() => syncLocation(true));
  window.addEventListener("popstate", () => syncLocation());
  window.addEventListener("hashchange", () => syncLocation(true));
}
