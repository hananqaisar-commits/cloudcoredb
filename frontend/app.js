"use strict";

(() => {
  const routeInfo = {
    overview: { view: "overview", title: "Dashboard", breadcrumb: "Overview", subtitle: "Monitor your cloud infrastructure at a glance." },
    "infra-kar": { view: "region", title: "Karachi infrastructure", breadcrumb: "Karachi", subtitle: "Live capacity and instances in Karachi, Pakistan." },
    "infra-lhr": { view: "region", title: "Lahore infrastructure", breadcrumb: "Lahore", subtitle: "Live capacity and instances in Lahore, Pakistan." },
    "infra-isb": { view: "region", title: "Islamabad infrastructure", breadcrumb: "Islamabad", subtitle: "Live capacity and instances in Islamabad, Pakistan." },
    monitoring: { view: "monitoring", title: "Resource monitoring", breadcrumb: "Monitoring", subtitle: "Track capacity and service health across your regions." },
    alerts: { view: "alerts", title: "Alert system", breadcrumb: "Alerts", subtitle: "Review infrastructure events and resolve issues." },
    activity: { view: "activity", title: "Recent activity", breadcrumb: "Activity log", subtitle: "Changes made across your CloudCoreDB workspace." },
    identity: { view: "identity", title: "Identity & access", breadcrumb: "Identity & access", subtitle: "Manage the people and permissions for your infrastructure." },
    settings: { view: "settings", title: "Workspace settings", breadcrumb: "Settings", subtitle: "Set preferences for your CloudCoreDB workspace." },
    help: { view: "help", title: "Help & support", breadcrumb: "Help & support", subtitle: "Find answers and get help with your infrastructure." }
  };

  const regions = {
    "infra-kar": { name: "Karachi", location: "Karachi, Sindh", code: "PK-KHI-1", vms: "64", storage: "2.1", cpu: 58, memory: 44, storageUse: 71, health: "Healthy", caption: "All services operational" },
    "infra-lhr": { name: "Lahore", location: "Lahore, Punjab", code: "PK-LHR-1", vms: "42", storage: "1.5", cpu: 61, memory: 52, storageUse: 64, health: "Healthy", caption: "All services operational" },
    "infra-isb": { name: "Islamabad", location: "Islamabad, ICT", code: "PK-ISB-1", vms: "22", storage: "1.2", cpu: 83, memory: 67, storageUse: 84, health: "Attention", caption: "2 services need a review" }
  };

  const rangeData = {
    "24h": { cpu: 62, memory: 48, storage: 71 },
    "7d": { cpu: 57, memory: 52, storage: 69 },
    "30d": { cpu: 53, memory: 46, storage: 65 }
  };

  const pageTitle = document.querySelector("#page-title");
  const pageSubtitle = document.querySelector("#page-subtitle");
  const pageHeading = document.querySelector(".page-heading");
  const breadcrumbCurrent = document.querySelector("#breadcrumb-current");
  const regionSelect = document.querySelector("#region-select");
  const appBody = document.querySelector(".app-body");
  const sidebar = document.querySelector("#sidebar");
  const mobileMenu = document.querySelector(".mobile-menu-toggle");
  const globalSearch = document.querySelector("#global-search");
  const searchBox = document.querySelector(".search-box");
  const searchToggle = document.querySelector(".search-toggle");
  const notificationToggle = document.querySelector(".notification-toggle");
  const notificationPopover = document.querySelector(".notification-popover");
  const profileButton = document.querySelector(".profile-button");
  const profilePopover = document.querySelector(".profile-popover");
  const actionDialog = document.querySelector("#action-dialog");
  const actionForm = document.querySelector("#action-form");
  const toastRegion = document.querySelector("#toast-region");
  const actionName = document.querySelector("#action-name");
  const actionNameLabel = document.querySelector("label[for='action-name']");
  const actionRegionLabel = document.querySelector("label[for='action-region']");
  const actionRegion = document.querySelector("#action-region");
  const dialogTitle = document.querySelector("#dialog-title");
  const dialogCopy = document.querySelector("#dialog-copy");
  const dialogSubmit = document.querySelector("#dialog-submit");
  const dialogIconUse = document.querySelector("#dialog-icon use");
  let currentRoute = "overview";
  let toastTimer = 0;
  let revealObserver = null;
  let headingAnimation = null;

  const revealSelector = ".metric-card, .surface, .brand-panel, .simple-hero, .alert-summary, .support-card";

  function prepareReveals(panel, replay = false) {
    if (!panel || !revealObserver) return;

    const staggerCounts = new Map();
    panel.querySelectorAll(revealSelector).forEach((element) => {
      element.classList.add("motion-reveal");
      const parent = element.parentElement;
      const staggerIndex = staggerCounts.get(parent) || 0;
      staggerCounts.set(parent, staggerIndex + 1);
      const staggerDelay = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : Math.min(staggerIndex * 52, 208);
      element.style.setProperty("--motion-delay", `${staggerDelay}ms`);
      if (replay) {
        element.classList.remove("is-revealed");
        revealObserver.unobserve(element);
      }
      revealObserver.observe(element);
    });
  }

  function bindCardTilt(card) {
    card.classList.add("motion-tilt");
    let bounds = null;
    let pointer = null;
    let frame = 0;
    let active = false;

    card.addEventListener("pointerenter", (event) => {
      bounds = card.getBoundingClientRect();
      pointer = [event.clientX, event.clientY];
      active = true;
    }, { passive: true });

    card.addEventListener("pointermove", (event) => {
      if (!bounds) bounds = card.getBoundingClientRect();
      pointer = [event.clientX, event.clientY];
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        if (!active || !bounds || !pointer) return;
        const horizontal = (pointer[0] - bounds.left) / bounds.width;
        const vertical = (pointer[1] - bounds.top) / bounds.height;
        card.style.setProperty("--tilt-x", `${((horizontal - .5) * 2.4).toFixed(2)}deg`);
        card.style.setProperty("--tilt-y", `${((.5 - vertical) * 2.4).toFixed(2)}deg`);
      });
    }, { passive: true });

    card.addEventListener("pointerleave", () => {
      active = false;
      bounds = null;
      pointer = null;
      card.style.setProperty("--tilt-x", "0deg");
      card.style.setProperty("--tilt-y", "0deg");
    }, { passive: true });
  }

  function bindParallax(container, targets) {
    if (!container || !targets.length) return;
    let bounds = null;
    let pointer = null;
    let frame = 0;
    let active = false;

    container.addEventListener("pointerenter", (event) => {
      bounds = container.getBoundingClientRect();
      pointer = [event.clientX, event.clientY];
      active = true;
    }, { passive: true });

    container.addEventListener("pointermove", (event) => {
      if (!bounds) bounds = container.getBoundingClientRect();
      pointer = [event.clientX, event.clientY];
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        if (!active || !bounds || !pointer) return;
        const horizontal = (pointer[0] - bounds.left) / bounds.width - .5;
        const vertical = (pointer[1] - bounds.top) / bounds.height - .5;
        targets.forEach(({ element, depth }) => {
          element.style.translate = `${(horizontal * depth).toFixed(2)}px ${(vertical * depth).toFixed(2)}px`;
        });
      });
    }, { passive: true });

    container.addEventListener("pointerleave", () => {
      active = false;
      bounds = null;
      pointer = null;
      targets.forEach(({ element }) => { element.style.translate = "0px 0px"; });
    }, { passive: true });
  }

  function initializeMotion() {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if ("IntersectionObserver" in window) {
      revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-revealed");
          revealObserver.unobserve(entry.target);
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -28px 0px" });
      document.querySelectorAll(".view-panel").forEach((panel) => prepareReveals(panel));
    }

    if (!reduceMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      document.querySelectorAll(".metric-card, .support-card").forEach(bindCardTilt);
      const brandPanel = document.querySelector(".brand-panel");
      bindParallax(brandPanel, [
        { element: brandPanel?.querySelector(".cloud-art"), depth: 9 },
        { element: brandPanel?.querySelector(".orbit-one"), depth: -5 },
        { element: brandPanel?.querySelector(".orbit-two"), depth: -3 },
        { element: brandPanel?.querySelector(".star-one"), depth: 11 },
        { element: brandPanel?.querySelector(".star-two"), depth: 7 }
      ].filter((target) => target.element));
    }
  }

  function setProgress(fill, value) {
    fill.style.setProperty("--value", `${value}%`);
    fill.style.setProperty("--progress-scale", String(value / 100));
  }

  function syncProgressBars() {
    document.querySelectorAll(".progress-fill").forEach((fill) => {
      const value = Number.parseFloat(getComputedStyle(fill).getPropertyValue("--value"));
      if (Number.isFinite(value)) fill.style.setProperty("--progress-scale", String(value / 100));
    });
  }

  function closePopovers(except) {
    if (except !== notificationPopover) {
      notificationPopover.hidden = true;
      notificationToggle.setAttribute("aria-expanded", "false");
    }
    if (except !== profilePopover) {
      profilePopover.hidden = true;
      profileButton.setAttribute("aria-expanded", "false");
    }
  }

  function closeSearch(clearQuery = false) {
    searchBox.classList.remove("is-open");
    searchToggle.setAttribute("aria-expanded", "false");
    if (clearQuery) {
      globalSearch.value = "";
      applySearch();
    }
  }

  function updateRegion(route) {
    const region = regions[route];
    if (!region) return;

    document.querySelector("#region-vms").textContent = region.vms;
    document.querySelector("#region-storage").firstChild.textContent = `${region.storage} `;
    document.querySelector("#region-util-copy").textContent = `Live capacity for ${region.name}`;
    document.querySelector("#region-location").textContent = region.location;
    document.querySelector("#region-code-value").textContent = region.code;
    document.querySelector("#region-health-caption").textContent = region.caption;
    document.querySelector(".region-health-value").textContent = region.health;
    document.querySelector(".region-health-value").classList.toggle("attention-text", region.health === "Attention");
    document.querySelector("#region-cpu").textContent = `${region.cpu}%`;
    document.querySelector("#region-memory").textContent = `${region.memory}%`;
    document.querySelector("#region-storage-use").textContent = `${region.storageUse}%`;
    setProgress(document.querySelector("#region-cpu-bar"), region.cpu);
    setProgress(document.querySelector("#region-memory-bar"), region.memory);
    setProgress(document.querySelector("#region-storage-bar"), region.storageUse);
  }

  function navigate(route) {
    const knownRoute = Object.hasOwn(routeInfo, route);
    const info = knownRoute ? routeInfo[route] : routeInfo.overview;
    const nextRoute = knownRoute ? route : "overview";
    const routeChanged = nextRoute !== currentRoute;
    currentRoute = nextRoute;
    closeSearch(true);
    pageTitle.textContent = info.title;
    pageSubtitle.textContent = info.subtitle;
    breadcrumbCurrent.textContent = info.breadcrumb;

    document.querySelectorAll("[data-view]").forEach((panel) => {
      panel.hidden = panel.dataset.view !== info.view;
    });

    document.querySelectorAll(".side-link[data-route], .nav-tab[data-route], .region-link[data-route]").forEach((button) => {
      button.classList.remove("is-active");
      button.removeAttribute("aria-current");
    });

    document.querySelectorAll(".side-link[data-route], .nav-tab[data-route], .region-link[data-route]").forEach((button) => {
      if (button.dataset.route === route) {
        button.classList.add("is-active");
        button.setAttribute("aria-current", "page");
      }
    });

    if (route.startsWith("infra-")) {
      document.querySelector(".region-parent").classList.add("is-active");
      document.querySelector(".region-parent").setAttribute("aria-current", "page");
      document.querySelector(".nav-tab[data-route='infra-kar']").classList.add("is-active");
      document.querySelector(".nav-tab[data-route='infra-kar']").setAttribute("aria-current", "page");
      updateRegion(route);
      regionSelect.value = route;
    } else if (route === "overview") {
      regionSelect.value = "all";
    } else {
      regionSelect.value = "all";
    }

    if (route === "activity") {
      document.querySelector(".side-link[data-route='overview']").classList.remove("is-active");
    }

    sidebar.classList.remove("is-open");
    appBody.classList.remove("menu-open");
    mobileMenu.setAttribute("aria-expanded", "false");
    closePopovers();
    if (routeChanged) {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const behavior = reduceMotion ? "auto" : "smooth";
      window.scrollTo({ top: 0, behavior });
      if (revealObserver) prepareReveals(document.querySelector(`.view-panel[data-view="${info.view}"]`), true);
      if (!reduceMotion) {
        headingAnimation?.cancel();
        headingAnimation = pageHeading.animate([
          { opacity: .72, transform: "translate3d(0, 7px, 0)" },
          { opacity: 1, transform: "translate3d(0, 0, 0)" }
        ], { duration: 280, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
      } else {
        headingAnimation?.cancel();
        headingAnimation = pageHeading.animate([
          { opacity: .72 },
          { opacity: 1 }
        ], { duration: 120, easing: "ease-out" });
      }
    }
    if (window.location.hash !== `#${route}`) history.replaceState(null, "", `#${route}`);
  }

  function showToast(message, isError = false) {
    const toast = document.createElement("div");
    const orb = document.createElement("span");
    const copy = document.createElement("span");
    toast.className = `toast${isError ? " is-error" : ""}`;
    orb.className = "status-orb";
    orb.setAttribute("aria-hidden", "true");
    copy.textContent = message;
    toast.append(orb, copy);
    toastRegion.replaceChildren(toast);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.remove(), 3600);
  }

  const dialogActions = {
    "launch-vm": {
      title: "Request a virtual machine", copy: "Choose a name and region. CPU, memory, and billing options can be added later.", label: "Instance name", placeholder: "e.g. web-server-02", submit: "Send request", icon: "cloud", showRegion: true, inputType: "text", success: "VM request added to this preview."
    },
    "create-volume": {
      title: "Create storage volume", copy: "Name the volume and choose where it should be available.", label: "Volume name", placeholder: "e.g. data-volume-02", submit: "Create volume", icon: "storage", showRegion: true, inputType: "text", success: "Volume request added to this preview."
    },
    "add-region": {
      title: "Request a new region", copy: "Add a location to your infrastructure workspace.", label: "Region name", placeholder: "e.g. Faisalabad", submit: "Add region", icon: "pin", showRegion: false, inputType: "text", success: "Region request added to this preview."
    },
    "manage-access": {
      title: "Invite a team member", copy: "Send an invitation to someone who needs workspace access.", label: "Email address", placeholder: "name@example.com", submit: "Send invitation", icon: "shield", showRegion: false, inputType: "email", success: "Invitation added to this preview."
    }
  };

  function openAction(action) {
    const config = dialogActions[action];
    if (!config) return false;
    dialogTitle.textContent = config.title;
    dialogCopy.textContent = config.copy;
    actionNameLabel.textContent = config.label;
    actionName.type = config.inputType;
    actionName.placeholder = config.placeholder;
    dialogSubmit.replaceChildren(document.createTextNode(config.submit));
    const arrow = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    arrow.setAttribute("class", "icon");
    use.setAttribute("href", "#icon-arrow");
    arrow.append(use);
    dialogSubmit.append(arrow);
    dialogIconUse.setAttribute("href", `#icon-${config.icon}`);
    actionRegion.hidden = !config.showRegion;
    actionRegionLabel.hidden = !config.showRegion;
    actionName.value = "";
    actionForm.dataset.action = action;
    closePopovers();
    actionDialog.showModal();
    window.setTimeout(() => actionName.focus(), 30);
    return true;
  }

  function updateAlertCount() {
    const openCount = document.querySelectorAll(".alert-item[data-alert-status='open']").length;
    document.querySelector("#open-alert-count").textContent = String(openCount);
    document.querySelector(".side-count").textContent = String(openCount);
    const topCount = document.querySelector(".nav-count");
    topCount.textContent = String(openCount);
    topCount.hidden = openCount === 0;
    notificationToggle.setAttribute("aria-label", openCount ? `Notifications, ${openCount} unread` : "Notifications, all caught up");
  }

  function applyAlertFilter() {
    const filter = document.querySelector("#alert-filter").value;
    const query = globalSearch.value.trim().toLowerCase();
    const alerts = [...document.querySelectorAll(".alert-item")];
    let visibleCount = 0;
    alerts.forEach((alert) => {
      const statusMatches = filter === "all" || alert.dataset.alertStatus === filter;
      const searchable = (alert.dataset.searchable || alert.textContent).toLowerCase();
      const searchMatches = !query || searchable.includes(query);
      const visible = statusMatches && searchMatches;
      alert.hidden = !visible;
      if (visible) visibleCount += 1;
    });
    document.querySelector(".empty-alerts").hidden = visibleCount > 0;
  }

  function applySearch() {
    const query = globalSearch.value.trim().toLowerCase();
    const activityRows = [...document.querySelectorAll("#activity-rows tr")];
    let visibleRows = 0;
    activityRows.forEach((row) => {
      const searchable = (row.dataset.searchable || row.textContent).toLowerCase();
      const visible = !query || searchable.includes(query);
      row.hidden = !visible;
      if (visible) visibleRows += 1;
    });
    const emptySearch = document.querySelector(".empty-search");
    emptySearch.hidden = !query || visibleRows > 0;

    document.querySelectorAll(".region-link").forEach((link) => {
      link.hidden = Boolean(query) && !link.textContent.toLowerCase().includes(query);
    });
    applyAlertFilter();
  }

  function resolveAlert(alert) {
    if (!alert || alert.dataset.alertStatus === "resolved") return;
    alert.dataset.alertStatus = "resolved";
    alert.classList.add("is-resolved");
    const button = alert.querySelector(".resolve-alert");
    button.textContent = "Resolved";
    button.disabled = true;
    button.setAttribute("aria-label", `${alert.querySelector("h3").textContent} resolved`);
    updateAlertCount();
    applyAlertFilter();
  }

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".search-anchor") && searchBox.classList.contains("is-open")) {
      closeSearch(true);
    }

    const routeTarget = event.target.closest("[data-route]");
    if (routeTarget) {
      event.preventDefault();
      navigate(routeTarget.dataset.route);
      return;
    }

    const actionTarget = event.target.closest("[data-action]");
    if (actionTarget) {
      const action = actionTarget.dataset.action;
      if (openAction(action)) return;
      if (action === "toggle-regions") {
        const expanded = actionTarget.getAttribute("aria-expanded") === "true";
        actionTarget.setAttribute("aria-expanded", String(!expanded));
        document.querySelector(".region-links").hidden = expanded;
      } else if (action === "save-settings") {
        const name = document.querySelector("#workspace-name").value.trim();
        showToast(name ? `Workspace settings saved for ${name}.` : "Enter a workspace name before saving.", !name);
      } else if (action === "contact-support") {
        showToast("Support request started in this preview.");
      } else if (action === "docs") {
        showToast("Documentation link is ready to connect.");
      } else if (action === "open-auth" || action === "sign-out") {
        window.location.href = "./auth.html#sign-in";
      }
      closePopovers();
      return;
    }

    if (event.target.closest(".mobile-menu-toggle")) {
      const expanded = mobileMenu.getAttribute("aria-expanded") === "true";
      mobileMenu.setAttribute("aria-expanded", String(!expanded));
      sidebar.classList.toggle("is-open", !expanded);
      appBody.classList.toggle("menu-open", !expanded);
      return;
    }

    if (event.target.closest(".search-toggle")) {
      const open = searchToggle.getAttribute("aria-expanded") === "true";
      if (open) {
        closeSearch(true);
      } else {
        searchBox.classList.add("is-open");
        searchToggle.setAttribute("aria-expanded", "true");
        window.setTimeout(() => globalSearch.focus(), 30);
      }
      return;
    }

    if (event.target.closest(".search-close")) {
      closeSearch(true);
      searchToggle.focus();
      return;
    }

    if (event.target.closest(".notification-toggle")) {
      const open = !notificationPopover.hidden;
      closePopovers(open ? null : notificationPopover);
      notificationPopover.hidden = open;
      notificationToggle.setAttribute("aria-expanded", String(!open));
      return;
    }

    if (event.target.closest(".profile-button")) {
      const open = !profilePopover.hidden;
      closePopovers(open ? null : profilePopover);
      profilePopover.hidden = open;
      profileButton.setAttribute("aria-expanded", String(!open));
      return;
    }

    if (event.target.closest(".mark-read")) {
      document.querySelector(".notification-dot").hidden = true;
      document.querySelector(".popover-heading strong").textContent = "All caught up";
      showToast("Notifications marked as read.");
      closePopovers();
      return;
    }

    if (event.target.closest(".resolve-alert")) {
      resolveAlert(event.target.closest(".alert-item"));
      return;
    }

    if (event.target.closest(".mark-resolved")) {
      document.querySelectorAll(".alert-item[data-alert-status='open']").forEach(resolveAlert);
      showToast("All open alerts have been resolved.");
      return;
    }

    const toggle = event.target.closest(".toggle-switch");
    if (toggle) {
      const enabled = toggle.getAttribute("aria-checked") !== "true";
      toggle.setAttribute("aria-checked", String(enabled));
      toggle.classList.toggle("is-on", enabled);
      showToast(`${toggle.getAttribute("aria-label").replace("Toggle ", "")} ${enabled ? "enabled" : "disabled"}.`);
      return;
    }

    if (event.target === appBody && appBody.classList.contains("menu-open")) {
      sidebar.classList.remove("is-open");
      appBody.classList.remove("menu-open");
      mobileMenu.setAttribute("aria-expanded", "false");
      return;
    }

    if (!event.target.closest(".popover-anchor")) closePopovers();
  });

  document.querySelector("#region-select").addEventListener("change", (event) => {
    navigate(event.target.value === "all" ? "overview" : event.target.value);
  });

  document.querySelectorAll(".range-select").forEach((select) => {
    select.addEventListener("change", (event) => {
      const values = rangeData[event.target.value] || rangeData["24h"];
      document.querySelectorAll(".range-select").forEach((range) => { range.value = event.target.value; });
      Object.entries(values).forEach(([metric, value]) => {
        document.querySelectorAll(`[data-usage="${metric}"]`).forEach((row) => {
          row.querySelector(".utilization-label strong").textContent = `${value}%`;
          setProgress(row.querySelector(".progress-fill"), value);
        });
      });
      showToast(`Showing ${event.target.options[event.target.selectedIndex].text.toLowerCase()} of usage.`);
    });
  });

  document.querySelector("#alert-filter").addEventListener("change", applyAlertFilter);
  globalSearch.addEventListener("input", applySearch);
  searchBox.addEventListener("submit", (event) => {
    event.preventDefault();
    applySearch();
  });

  document.querySelector(".region-parent").addEventListener("click", (event) => {
    const button = event.currentTarget;
    const expanded = button.getAttribute("aria-expanded") === "true";
    button.setAttribute("aria-expanded", String(!expanded));
    document.querySelector(".region-links").hidden = expanded;
  });

  actionForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!actionForm.reportValidity()) return;
    const config = dialogActions[actionForm.dataset.action];
    const value = actionName.value.trim();
    if (!value) {
      actionName.focus();
      return;
    }
    if (actionName.type === "email" && !actionName.validity.valid) {
      actionName.focus();
      return;
    }
    showToast(`${config.success} (${value})`);
    actionDialog.close();
    actionForm.reset();
  });

  actionDialog.addEventListener("click", (event) => {
    if (event.target === actionDialog) actionDialog.close();
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (searchBox.classList.contains("is-open")) {
        closeSearch(true);
        searchToggle.focus();
      }
      sidebar.classList.remove("is-open");
      appBody.classList.remove("menu-open");
      mobileMenu.setAttribute("aria-expanded", "false");
      closePopovers();
    }
  });

  const startRoute = window.location.hash.slice(1);
  navigate(Object.hasOwn(routeInfo, startRoute) ? startRoute : "overview");
  updateAlertCount();
  syncProgressBars();
  initializeMotion();
})();
