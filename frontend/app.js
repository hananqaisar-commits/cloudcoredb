"use strict";

(() => {
  const API_BASE_URL = "http://127.0.0.1:8000/api/v1";
  const ACCOUNT_STORAGE_KEY = "cloudcoredb.user";
  const routeInfo = {
    overview: { view: "overview", title: "Dashboard", breadcrumb: "Overview", subtitle: "Monitor your cloud infrastructure at a glance." },
    vms: { view: "vms", title: "Virtual machines", breadcrumb: "Virtual machines", subtitle: "View and manage your virtual machines." },
    activity: { view: "activity", title: "Recent activity", breadcrumb: "Activity log", subtitle: "Changes made across your CloudCoreDB workspace.", adminOnly: true },
    identity: { view: "identity", title: "Identity & access", breadcrumb: "Identity & access", subtitle: "Manage the people and permissions for your infrastructure.", adminOnly: true },
    billing: { view: "billing", title: "Billing", breadcrumb: "Billing", subtitle: "Review usage, invoices, and payment details." },
    settings: { view: "settings", title: "Settings", breadcrumb: "Settings", subtitle: "Update your profile and workspace preferences." },
    help: { view: "help", title: "Help & support", breadcrumb: "Help & support", subtitle: "Find answers and get help with your infrastructure." }
  };

  let liveRegionData = null;
  let liveInfrastructure = null;
  let billingData = null;
  let resourceVms = [];
  let vmPrices = [];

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
  const profileButton = document.querySelector(".profile-button");
  const profilePopover = document.querySelector(".profile-popover");
  const actionDialog = document.querySelector("#action-dialog");
  const actionForm = document.querySelector("#action-form");
  const userEditDialog = document.querySelector("#user-edit-dialog");
  const userEditForm = document.querySelector("#user-edit-form");
  const toastRegion = document.querySelector("#toast-region");
  const actionName = document.querySelector("#action-name");
  const actionNameLabel = document.querySelector("label[for='action-name']");
  const actionRegionLabel = document.querySelector("label[for='action-region']");
  const actionRegion = document.querySelector("#action-region");
  const vmOptions = document.querySelector("#vm-options");
  const dialogTitle = document.querySelector("#dialog-title");
  const dialogCopy = document.querySelector("#dialog-copy");
  const dialogSubmit = document.querySelector("#dialog-submit");
  const dialogIconUse = document.querySelector("#dialog-icon use");
  let currentRoute = "overview";
  let isAdmin = false;
  let iamUsers = [];
  let iamRoles = [];
  let toastTimer = 0;
  let revealObserver = null;
  let headingAnimation = null;

  function getSignedInAccount() {
    try {
      const stored = localStorage.getItem(ACCOUNT_STORAGE_KEY) || sessionStorage.getItem(ACCOUNT_STORAGE_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  }

  function authHeaders() {
    const token = getSignedInAccount()?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  async function getApiData(path) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { Accept: "application/json", ...authHeaders() },
      cache: "no-store"
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = typeof result?.detail === "string" ? result.detail : "The infrastructure request failed.";
      throw new Error(detail);
    }
    return result;
  }

  async function sendApiData(path, method, data) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Accept: "application/json", ...authHeaders() },
      body: data ? JSON.stringify(data) : undefined
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = typeof result?.detail === "string" ? result.detail : "The account request failed.";
      throw new Error(detail);
    }
    return result;
  }

  function getRegionRoute(region) {
    return `infra-${region.id}`;
  }

  function sumField(rows, field) {
    return rows.reduce((total, row) => total + (Number(row[field]) || 0), 0);
  }

  function getPercentage(used, total) {
    return total > 0 ? Number(((used / total) * 100).toFixed(2)) : 0;
  }

  function getServerState(status) {
    const normalized = String(status || "unknown").toLowerCase();
    if (normalized === "active") return { label: "Active", className: "running" };
    if (normalized === "maintenance") return { label: "Maintenance", className: "warning" };
    if (normalized === "offline") return { label: "Offline", className: "stopped" };
    return { label: normalized, className: "" };
  }

  function renderRegionServers(region) {
    const tbody = document.querySelector("#region-server-rows");
    if (!tbody || !Array.isArray(region.servers)) return;
    if (!region.servers.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 5;
      cell.textContent = "No compute servers are registered in this region yet.";
      row.append(cell);
      tbody.replaceChildren(row);
      return;
    }

    const rows = region.servers.map((server) => {
      const row = document.createElement("tr");
      const hostname = document.createElement("td");
      const hostnameText = document.createElement("strong");
      hostnameText.textContent = server.hostname || `Server ${server.id}`;
      hostname.append(hostnameText);
      const capacity = document.createElement("td");
      capacity.textContent = `${server.total_cpu} CPU · ${server.total_ram_gb} GB RAM · ${server.total_disk_gb} GB disk`;
      const zone = document.createElement("td");
      zone.textContent = region.zoneByRack.get(Number(server.fk_rack_id)) || "Unassigned";
      const cpu = document.createElement("td");
      cpu.textContent = `${getPercentage(Number(server.used_cpu), Number(server.total_cpu))}%`;
      const statusCell = document.createElement("td");
      const status = getServerState(server.status);
      const badge = document.createElement("span");
      badge.className = `table-status ${status.className}`.trim();
      badge.textContent = status.label;
      statusCell.append(badge);
      row.append(hostname, capacity, zone, cpu, statusCell);
      return row;
    });
    tbody.replaceChildren(...rows);
  }

  async function loadLiveInfrastructure() {
    if (!isAdmin) return;
    try {
      const [apiRegions, servers, serverCount, regionCapacity, volumes] = await Promise.all([
        getApiData("/infra/regions"),
        getApiData("/infra/servers"),
        getApiData("/infra/servers/count"),
        getApiData("/infra/region-capacity"),
        getApiData("/resources/volumes")
      ]);

      const capacityByRegion = new Map(regionCapacity.map((row) => [Number(row.region_id), row]));
      const volumeList = document.querySelector("#volume-summary-list");
      const volumeEmpty = document.querySelector("#volume-summary-empty");
      volumeList.replaceChildren(...volumes.map((volume) => {
        const row = document.createElement("div");
        row.className = "region-summary-row";
        const code = document.createElement("span");
        code.className = "region-code";
        code.textContent = "VOL";
        const detail = document.createElement("span");
        detail.className = "region-summary-name";
        const name = document.createElement("strong");
        name.textContent = volume.volume_name;
        const project = document.createElement("small");
        project.textContent = `${volume.project_name} · ${Number(volume.size_gb) / 1024} TB · ${volume.volume_type}`;
        detail.append(name, project);
        const status = document.createElement("span");
        status.className = "region-state";
        status.textContent = volume.status;
        row.append(code, detail, status);
        return row;
      }));
      volumeEmpty.hidden = volumes.length > 0;
      document.querySelector("#volume-summary-caption").textContent = `${volumes.length} volume${volumes.length === 1 ? "" : "s"} · project storage`;

      const detailRows = await Promise.all(apiRegions.map(async (region) => {
        const zones = await getApiData(`/infra/regions/${region.id}/zones`);
        const zoneRows = await Promise.all(zones.map(async (zone) => ({
          zone,
          racks: await getApiData(`/infra/zones/${zone.id}/racks`)
        })));
        const zoneByRack = new Map();
        zoneRows.forEach(({ zone, racks }) => {
          racks.forEach((rack) => zoneByRack.set(Number(rack.id), zone.name));
        });
        const rackIds = new Set([...zoneByRack.keys()]);
        const regionServers = servers.filter((server) => rackIds.has(Number(server.fk_rack_id)));
        const capacity = capacityByRegion.get(Number(region.id)) || {};
        const cpu = getPercentage(sumField(regionServers, "used_cpu"), sumField(regionServers, "total_cpu"));
        const memory = getPercentage(sumField(regionServers, "used_ram_gb"), sumField(regionServers, "total_ram_gb"));
        const storageUse = getPercentage(sumField(regionServers, "used_disk_gb"), sumField(regionServers, "total_disk_gb"));
        const offline = regionServers.some((server) => String(server.status).toLowerCase() === "offline");
        const maintenance = regionServers.some((server) => String(server.status).toLowerCase() === "maintenance");
        const allActive = regionServers.length > 0 && regionServers.every((server) => String(server.status).toLowerCase() === "active");
        const health = !regionServers.length ? "No servers" : offline ? "Attention" : maintenance ? "Maintenance" : allActive ? "Healthy" : "Unknown";

        return {
          route: getRegionRoute(region),
          id: Number(region.id),
          name: region.name,
          location: [region.name, region.country].filter(Boolean).join(", "),
          code: `REG-${region.id}`,
          serverCount: String(regionServers.length),
          storage: (sumField(regionServers, "used_disk_gb") / 1024).toFixed(1),
          cpu,
          memory,
          storageUse,
          reservedCpu: Number(capacity.reserved_cpu) || 0,
          totalCpu: Number(capacity.total_cpu) || 0,
          reservedRam: Number(capacity.reserved_ram_gb) || 0,
          reservedDisk: Number(capacity.reserved_disk_gb) || 0,
          totalDisk: Number(capacity.total_disk_gb) || 0,
          totalRam: Number(capacity.total_ram_gb) || 0,
          health,
          caption: regionServers.length
            ? `${regionServers.length} compute server${regionServers.length === 1 ? "" : "s"} registered`
            : "No compute servers are registered yet",
          zoneCount: zones.length,
          servers: regionServers,
          zoneByRack
        };
      }));

      liveInfrastructure = { regions: detailRows, servers, totalServers: Number(serverCount.total_servers) || 0 };
      liveRegionData = Object.fromEntries(detailRows.filter((region) => region.route).map((region) => [region.route, region]));
      detailRows.forEach((region) => {
        routeInfo[region.route] = {
          view: "region",
          title: `${region.name} infrastructure`,
          breadcrumb: region.name,
          subtitle: `Live server capacity in ${region.location}.`,
          adminOnly: true
        };
      });
      renderRegionNavigation(detailRows);
      const activeRegions = apiRegions.filter((region) => String(region.status).toLowerCase() === "active").length;
      const usedDiskTB = (sumField(servers, "used_disk_gb") / 1024).toFixed(1);
      document.querySelector("#overview-server-count").textContent = String(liveInfrastructure.totalServers);
      document.querySelector("#overview-region-count").textContent = String(activeRegions);
      document.querySelector("#overview-region-total").textContent = String(apiRegions.length);
      document.querySelector("#overview-storage-used").textContent = usedDiskTB;
      const liveStatus = document.querySelector("#infra-live-status");
      liveStatus.classList.remove("is-neutral");
      liveStatus.innerHTML = '<span class="status-dot good"></span>Live infrastructure data';
      const totals = {
        cpuUsed: sumField(servers, "used_cpu"),
        cpuTotal: sumField(servers, "total_cpu"),
        memoryUsed: sumField(servers, "used_ram_gb"),
        memoryTotal: sumField(servers, "total_ram_gb"),
        diskUsed: sumField(servers, "used_disk_gb"),
        diskTotal: sumField(servers, "total_disk_gb")
      };
      const utilization = {
        cpu: getPercentage(totals.cpuUsed, totals.cpuTotal),
        memory: getPercentage(totals.memoryUsed, totals.memoryTotal),
        storage: getPercentage(totals.diskUsed, totals.diskTotal)
      };
      Object.entries(utilization).forEach(([key, value]) => {
        document.querySelector(`#overview-${key}-value`).textContent = `${value}%`;
        setProgress(document.querySelector(`#overview-${key}-bar`), value);
      });
      document.querySelector("#overview-cpu-total").textContent = `${totals.cpuUsed} of ${totals.cpuTotal} vCPU`;
      document.querySelector("#overview-memory-total").textContent = `${totals.memoryUsed} of ${totals.memoryTotal} GB`;
      document.querySelector("#overview-storage-total").textContent = `${(totals.diskUsed / 1024).toFixed(1)} of ${(totals.diskTotal / 1024).toFixed(1)} TB`;
      renderRegionSummary(detailRows);
      const zoneCount = detailRows.reduce((total, region) => total + region.zoneCount, 0);
      document.querySelector("#region-summary-caption").textContent = `${apiRegions.length} regions · ${zoneCount} availability zones`;
      if (currentRoute.startsWith("infra-")) updateRegion(currentRoute);
    } catch (error) {
      console.error("Could not load live infrastructure:", error);
      const liveStatus = document.querySelector("#infra-live-status");
      liveStatus.classList.add("is-neutral");
      liveStatus.innerHTML = '<span class="status-dot neutral"></span>Infrastructure data unavailable';
      showToast("Could not load live infrastructure. Check the backend connection.", true);
    }
  }

  function setVmOptions(select, placeholder, options) {
    const nextOptions = [new Option(placeholder, ""), ...options];
    // Leave a dropdown alone when a refresh returns the same choices.
    if (select.options.length === nextOptions.length &&
        nextOptions.every((option, index) => option.isEqualNode(select.options[index]))) return;
    const selected = select.value;
    select.replaceChildren(...nextOptions);
    if (nextOptions.some((option) => option.value === selected)) select.value = selected;
  }

  async function loadVmResources() {
    const account = getSignedInAccount();
    if (!account?.user_id) return;
    try {
      const [regions, resourceOptions, vms] = await Promise.all([
        getApiData("/infra/regions"),
        getApiData("/resources/options"),
        getApiData("/resources/vms")
      ]);
      const regionOptions = regions.map((region) => new Option(
        [region.name, region.country].filter(Boolean).join(", "),
        String(region.id)
      ));
      setVmOptions(actionRegion, "Select a region", regionOptions);

      const flavorSelect = document.querySelector("#vm-flavor");
      const flavorOptions = resourceOptions.flavors.map((flavor) => {
        const option = new Option(
          `${flavor.name} · ${flavor.cpu} CPU · ${flavor.ram_gb} GB RAM · ${flavor.disk_gb} GB disk`,
          String(flavor.id)
        );
        option.dataset.cpu = String(flavor.cpu);
        option.dataset.ram = String(flavor.ram_gb);
        option.dataset.disk = String(flavor.disk_gb);
        return option;
      });
      setVmOptions(flavorSelect, "Select a compute size", flavorOptions);
      vmPrices = resourceOptions.prices || [];
      updateVmCapacityFields();

      const imageSelect = document.querySelector("#vm-image");
      const imageOptions = resourceOptions.images.map((image) => new Option(
        [image.name, image.os_family, image.os_version].filter(Boolean).join(" · "),
        String(image.id)
      ));
      setVmOptions(imageSelect, "Select an OS image", imageOptions);

      const projectSelect = document.querySelector("#vm-project");
      const projectOptions = resourceOptions.projects.map((project) => new Option(project.name, String(project.id)));
      setVmOptions(projectSelect, "Select a project", projectOptions);
      [flavorSelect, imageSelect, projectSelect].forEach((select) => {
        select.disabled = select.options.length < 2;
      });
      document.querySelector("#vm-resource-empty").hidden =
        resourceOptions.flavors.length > 0 && resourceOptions.images.length > 0 && resourceOptions.projects.length > 0;
      resourceVms = vms;
      renderVirtualMachines();
      if (!isAdmin) {
        document.querySelector("#overview-server-count").textContent = String(resourceVms.length);
        document.querySelector("#project-count").textContent = String(resourceOptions.projects.length);
        document.querySelector("#vm-disk-total").textContent = String(sumField(vms, "disk_gb"));
        document.querySelector("#overview-compute-caption").textContent = "Your active virtual machines";
      }
    } catch (error) {
      console.error("Could not load VM resources:", error);
      document.querySelector("#vm-list-caption").textContent = "Could not load virtual machine data.";
      showToast(error.message || "Could not load VM resources. Check the Resource SPs.", true);
    }
  }

  document.querySelector("#create-project-button").addEventListener("click", async () => {
    const name = window.prompt("Name your project");
    if (!name?.trim()) return;
    try {
      await sendApiData("/resources/projects", "POST", { name: name.trim() });
      await loadVmResources();
      showToast("Project created. You can now request a VM.");
    } catch (error) {
      showToast(error.message || "Could not create the project.", true);
    }
  });

  function renderVirtualMachines() {
    const tbody = document.querySelector("#vm-rows");
    const caption = document.querySelector("#vm-list-caption");
    tbody.replaceChildren();
    caption.textContent = `${resourceVms.length} virtual machine${resourceVms.length === 1 ? "" : "s"} · loaded from sp_get_all_vms`;
    if (!resourceVms.length) {
      const row = tbody.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 6;
      cell.textContent = "No virtual machines are allocated yet.";
      return;
    }

    resourceVms.forEach((vm) => {
      const row = tbody.insertRow();
      const nameCell = row.insertCell();
      const name = document.createElement("strong");
      name.textContent = vm.name;
      nameCell.append(name);
      row.insertCell().textContent = `${vm.flavor_name} · ${vm.cpu} CPU · ${vm.ram_gb} GB RAM · ${vm.disk_gb} GB disk`;
      row.insertCell().textContent = [vm.image_name, vm.os_version].filter(Boolean).join(" · ");
      row.insertCell().textContent = vm.region_name || "—";
      const statusCell = row.insertCell();
      const status = document.createElement("span");
      const normalized = String(vm.status || "unknown").toLowerCase();
      status.className = `table-status ${normalized === "running" ? "running" : normalized === "terminated" || normalized === "evicted" ? "stopped" : normalized === "suspended" ? "warning" : ""}`.trim();
      status.textContent = normalized;
      statusCell.append(status);
      const actions = row.insertCell();
      if (["terminated", "evicted"].includes(normalized)) {
        actions.textContent = "—";
        return;
      }
      const edit = document.createElement("button");
      edit.className = "secondary-button small-secondary";
      edit.type = "button";
      edit.dataset.editVmId = String(vm.id);
      edit.textContent = "Edit";
      const remove = document.createElement("button");
      remove.className = "secondary-button small-secondary";
      remove.type = "button";
      remove.dataset.deleteVmId = String(vm.id);
      remove.textContent = "Delete";
      actions.append(edit, remove);
    });
  }

  function updateVmCapacityFields() {
    const option = document.querySelector("#vm-flavor").selectedOptions[0];
    document.querySelector("#vm-cores").value = option?.dataset.cpu || "—";
    document.querySelector("#vm-ram").value = option?.dataset.ram || "—";
    document.querySelector("#vm-disk").value = option?.dataset.disk || "—";
    const price = vmPrices.find((entry) =>
      Number(entry.region_id) === Number(actionRegion.value) &&
      Number(entry.flavor_id) === Number(option?.value));
    document.querySelector("#vm-hourly-price").textContent = price
      ? `${Number(price.price_per_hour).toFixed(4)} / hour before tax and discounts. The first hour is billed on creation.`
      : actionRegion.value && option?.value
        ? "No active price for this region and compute size."
        : "Select a region and compute size to see the rate.";
  }

  function openVmEditor(vmId) {
    const vm = resourceVms.find((item) => Number(item.id) === Number(vmId));
    if (!vm) return;
    if (!openAction("edit-vm")) return;
    actionForm.dataset.vmId = String(vm.id);
    actionName.value = vm.name;
    document.querySelector("#vm-flavor").value = String(vm.flavor_id);
    document.querySelector("#vm-image").value = String(vm.image_id);
    document.querySelector("#vm-project").value = String(vm.project_id);
    actionRegion.value = String(vm.region_id);
    updateVmCapacityFields();
  }

  async function deleteVirtualMachine(vmId, button) {
    const account = getSignedInAccount();
    if (!window.confirm("Delete this VM and release its reserved CPU, RAM, and disk capacity?")) return;
    button.disabled = true;
    try {
      await sendApiData(`/resources/vms/${encodeURIComponent(vmId)}`, "DELETE");
      showToast("VM deleted and server capacity released.");
      await loadVmResources();
      if (isAdmin) await Promise.all([loadLiveInfrastructure(), loadRecentActivity()]);
    } catch (error) {
      showToast(error.message || "Could not delete this VM.", true);
      button.disabled = false;
    }
  }

  function renderActivity(table, events, message) {
    table.replaceChildren();
    if (!events.length) {
      const row = table.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 4;
      cell.textContent = message;
      return;
    }
    for (const event of events) {
      const row = table.insertRow();
      const date = new Date(event.created_at);
      row.insertCell().textContent = date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
      row.insertCell().textContent = `${event.vm_name} · ${event.event_type}`;
      row.insertCell().textContent = event.region;
      const status = document.createElement("span");
      status.className = event.new_status === "running" ? "table-status running" : "table-status";
      status.textContent = event.new_status;
      row.insertCell().append(status);
    }
  }

  async function loadRecentActivity() {
    if (!isAdmin) return;
    let events = [];
    let message = "No VM events recorded yet.";
    try {
      events = await getApiData("/resources/activity");
    } catch (error) {
      message = `Could not load activity. ${error.message}`;
    }
    renderActivity(document.querySelector("#activity-rows"), events.slice(0, 3), message);
    renderActivity(document.querySelector("#all-activity-rows"), events, message);
    applySearch();
  }

  function renderIAMUsers() {
    const tbody = document.querySelector("#user-rows");
    const assignmentCount = iamUsers.reduce((total, user) => total + user.roles.length, 0);
    document.querySelector("#identity-user-count").textContent = String(iamUsers.length);
    document.querySelector("#identity-role-count").textContent = String(assignmentCount);
    tbody.replaceChildren();
    if (!iamUsers.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 4;
      cell.textContent = "No user accounts are registered.";
      row.append(cell);
      tbody.append(row);
      return;
    }

    iamUsers.forEach((user) => {
      const row = document.createElement("tr");
      const userCell = document.createElement("td");
      const name = document.createElement("strong");
      name.textContent = [user.first_name, user.middle_name, user.last_name].filter(Boolean).join(" ") || user.user_name;
      const username = document.createElement("small");
      username.textContent = user.user_name;
      userCell.append(name, document.createElement("br"), username);

      const emailCell = document.createElement("td");
      emailCell.textContent = user.email;
      const roleCell = document.createElement("td");
      roleCell.textContent = user.roles.length ? user.roles.map((role) => role.role_name).join(", ") : "No role assigned";

      const actionCell = document.createElement("td");
      const actions = document.createElement("div");
      actions.className = "iam-user-actions";
      const editButton = document.createElement("button");
      editButton.className = "secondary-button small-secondary";
      editButton.type = "button";
      editButton.textContent = "Edit";
      editButton.dataset.editUserId = String(user.user_id);

      const roleSelect = document.createElement("select");
      roleSelect.className = "control-select iam-role-select";
      roleSelect.setAttribute("aria-label", `Choose role for ${name.textContent}`);
      roleSelect.append(new Option("Choose role", ""));
      iamRoles.forEach((role) => {
        roleSelect.append(new Option(role.role_name, String(role.role_id)));
      });
      if (user.roles.length) roleSelect.value = String(user.roles[0].role_id);

      const assignButton = document.createElement("button");
      assignButton.className = "secondary-button small-secondary";
      assignButton.type = "button";
      assignButton.textContent = "Assign";
      assignButton.dataset.iamAction = "assign-role";
      assignButton.dataset.userId = String(user.user_id);

      const removeButton = document.createElement("button");
      removeButton.className = "secondary-button small-secondary";
      removeButton.type = "button";
      removeButton.textContent = "Remove";
      removeButton.dataset.iamAction = "remove-role";
      removeButton.dataset.userId = String(user.user_id);

      const deleteButton = document.createElement("button");
      deleteButton.className = "secondary-button small-secondary";
      deleteButton.type = "button";
      deleteButton.textContent = "Delete";
      deleteButton.dataset.deleteUserId = String(user.user_id);

      actions.append(editButton, roleSelect, assignButton, removeButton, deleteButton);
      actionCell.append(actions);
      row.append(userCell, emailCell, roleCell, actionCell);
      tbody.append(row);
    });
  }

  async function loadIAMUsersAndRoles() {
    if (!isAdmin) return;
    try {
      const [users, roles] = await Promise.all([
        getApiData("/iam/users"),
        getApiData("/iam/roles")
      ]);
      iamUsers = users;
      iamRoles = roles;
      renderIAMUsers();
      const account = getSignedInAccount();
      const currentUser = iamUsers.find((user) => Number(user.user_id) === Number(account?.user_id));
      if (account && currentUser) {
        account.roles = currentUser.roles.map((role) => role.role_name);
        account.display_name = [currentUser.first_name, currentUser.middle_name, currentUser.last_name].filter(Boolean).join(" ");
        const storage = localStorage.getItem(ACCOUNT_STORAGE_KEY) ? localStorage : sessionStorage;
        storage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(account));
        applyAccountProfile();
        if (!isAdmin && routeInfo[currentRoute]?.adminOnly) navigate("overview");
      }
    } catch (error) {
      console.error("Could not load users and roles:", error);
      const tbody = document.querySelector("#user-rows");
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 4;
      cell.textContent = `Could not load users and roles: ${error.message || "IAM request failed."}`;
      row.append(cell);
      tbody.replaceChildren(row);
      showToast("Could not load IAM users and roles.", true);
    }
  }

  function formatBillingAmount(value) {
    return new Intl.NumberFormat("en-PK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(Number(value) || 0);
  }

  function billingCell(row, value, strong = false) {
    const cell = document.createElement("td");
    if (strong) {
      const label = document.createElement("strong");
      label.textContent = value;
      cell.append(label);
    } else {
      cell.textContent = value;
    }
    row.append(cell);
    return cell;
  }

  function fillBillingSelect(select, rows, labelForRow) {
    select.replaceChildren(new Option("Select an option", ""));
    rows.forEach((row) => select.append(new Option(labelForRow(row), String(row.id))));
  }

  function renderBillingDashboard(data) {
    billingData = data;
    const account = getSignedInAccount();
    const ownProjects = data.projects.filter((project) => Number(project.user_id) === Number(account?.user_id));
    const ownInvoices = data.invoices.filter((invoice) => Number(invoice.user_id) === Number(account?.user_id));
    const outstanding = data.invoices
      .filter((invoice) => ["unpaid", "overdue"].includes(String(invoice.status).toLowerCase()))
      .reduce((total, invoice) => total + (Number(invoice.total_amount) || 0), 0);
    const paid = data.invoices
      .filter((invoice) => String(invoice.status).toLowerCase() === "paid")
      .reduce((total, invoice) => total + (Number(invoice.total_amount) || 0), 0);

    document.querySelector("#billing-invoice-count").textContent = String(data.invoices.length);
    document.querySelector("#billing-outstanding").textContent = formatBillingAmount(outstanding);
    document.querySelector("#billing-paid-total").textContent = formatBillingAmount(paid);

    fillBillingSelect(document.querySelector("#billing-flavor"), data.flavors, (flavor) => flavor.name);
    fillBillingSelect(document.querySelector("#billing-region"), data.regions, (region) => region.name);
    fillBillingSelect(document.querySelector("#billing-project"), data.projects, (project) => `${project.name} · #${project.id}`);
    fillBillingSelect(document.querySelector("#billing-coupon-project"), ownProjects, (project) => project.name);

    const invoiceRows = document.querySelector("#billing-invoice-rows");
    invoiceRows.replaceChildren();
    if (!data.invoices.length) {
      const row = invoiceRows.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 5;
      cell.textContent = "No invoices have been generated yet.";
    }
    data.invoices.forEach((invoice) => {
      const row = invoiceRows.insertRow();
      billingCell(row, `#${invoice.id}`, true);
      billingCell(row, invoice.project_name || `Project ${invoice.project_id}`);
      billingCell(row, invoice.period_start_date
        ? `${invoice.period_start_date} – ${invoice.period_end_date}`
        : `VM first hour · ${invoice.period_end_date}`);
      billingCell(row, Number(invoice.discount_amount) > 0
        ? `${formatBillingAmount(invoice.total_amount)} · ${formatBillingAmount(invoice.discount_amount)} off`
        : formatBillingAmount(invoice.total_amount));
      const statusCell = billingCell(row, "");
      const status = document.createElement("span");
      const normalizedStatus = String(invoice.status || "unknown").toLowerCase();
      status.className = `table-status ${normalizedStatus === "paid" ? "running" : normalizedStatus === "overdue" ? "warning" : ""}`.trim();
      status.textContent = normalizedStatus;
      statusCell.append(status);
    });

    const priceRows = document.querySelector("#billing-pricing-rows");
    priceRows.replaceChildren();
    if (!data.pricing.length) {
      const row = priceRows.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 5;
      cell.textContent = "There are no active prices yet.";
    }
    data.pricing.forEach((price) => {
      const row = priceRows.insertRow();
      billingCell(row, `${price.resource_name} ${price.item_type === "volume" ? "volume" : "VM"}`);
      billingCell(row, price.region_name);
      billingCell(row, price.purchase_type || "—");
      billingCell(row, `${formatBillingAmount(price.price_per_hour)} / hr`);
      billingCell(row, String(price.valid_from_date).slice(0, 10));
    });

    const couponRows = document.querySelector("#billing-coupon-rows");
    couponRows.replaceChildren();
    if (!data.coupons.length) {
      const row = couponRows.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 4;
      cell.textContent = "No coupons have been created.";
    }
    data.coupons.forEach((coupon) => {
      const row = couponRows.insertRow();
      billingCell(row, coupon.code, true);
      billingCell(row, `${coupon.discount_percent}%`);
      billingCell(row, String(coupon.expires_date).slice(0, 10));
      billingCell(row, `${coupon.max_uses} max${coupon.is_active ? "" : " · inactive"}`);
    });

    const methodRows = document.querySelector("#billing-method-rows");
    methodRows.replaceChildren();
    if (!data.payment_methods.length) {
      const row = methodRows.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 4;
      cell.textContent = "No payment methods saved to your account.";
    }
    data.payment_methods.forEach((method) => {
      const row = methodRows.insertRow();
      billingCell(row, method.method_type.replaceAll("_", " "));
      billingCell(row, `•••• ${method.last_four}`);
      billingCell(row, method.is_default ? "Default" : "—");
      const actionCell = document.createElement("td");
      if (!method.is_default) {
        const button = document.createElement("button");
        button.className = "secondary-button small-secondary";
        button.type = "button";
        button.dataset.billingDefaultMethod = String(method.id);
        button.textContent = "Make default";
        actionCell.append(button);
      } else {
        actionCell.textContent = "—";
      }
      row.append(actionCell);
    });

    const invoiceSelect = document.querySelector("#billing-pay-invoice");
    invoiceSelect.replaceChildren(new Option("Select an unpaid invoice", ""));
    ownInvoices.filter((invoice) => ["unpaid", "overdue"].includes(String(invoice.status).toLowerCase()))
      .forEach((invoice) => invoiceSelect.append(new Option(
        `#${invoice.id} · ${invoice.project_name} · ${formatBillingAmount(invoice.total_amount)}`,
        String(invoice.id)
      )));

    const methodSelect = document.querySelector("#billing-pay-method");
    methodSelect.replaceChildren(new Option("Select a payment method", ""));
    data.payment_methods.forEach((method) => methodSelect.append(new Option(
      `${method.method_type.replaceAll("_", " ")} ···· ${method.last_four}${method.is_default ? " · default" : ""}`,
      String(method.id)
    )));
  }

  async function loadBillingData() {
    const account = getSignedInAccount();
    if (!account?.user_id) return;
    try {
      const data = await getApiData("/billing/dashboard");
      renderBillingDashboard(data);
    } catch (error) {
      console.error("Could not load billing data:", error);
      showToast(error.message || "Could not load billing data. Check the billing API and tables.", true);
    }
  }

  async function loadUserProfile() {
    const account = getSignedInAccount();
    if (!account?.user_id) return;
    try {
      const profile = await getApiData(`/iam/user/${encodeURIComponent(account.user_id)}/profile`);
      document.querySelector("#profile-first-name").value = profile.first_name || "";
      document.querySelector("#profile-middle-name").value = profile.middle_name || "";
      document.querySelector("#profile-last-name").value = profile.last_name || "";
      account.display_name = [profile.first_name, profile.middle_name, profile.last_name].filter(Boolean).join(" ");
      const storage = localStorage.getItem(ACCOUNT_STORAGE_KEY) ? localStorage : sessionStorage;
      storage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(account));
      applyAccountProfile();
    } catch (error) {
      console.error("Could not load profile settings:", error);
      showToast(error.message || "Could not load your profile.", true);
    }
  }

  async function setDefaultBillingMethod(button) {
    try {
      await sendApiData(`/billing/payment-methods/${button.dataset.billingDefaultMethod}/default`, "PUT", {});
      showToast("Default payment method updated.");
      await loadBillingData();
    } catch (error) {
      showToast(error.message || "Could not update the default payment method.", true);
    }
  }

  async function updateUserRole(button) {
    const select = button.closest(".iam-user-actions").querySelector(".iam-role-select");
    const userId = button.dataset.userId;
    const roleId = select.value;
    if (!roleId) {
      showToast("Choose a role first.", true);
      return;
    }
    const path = `/iam/user/${userId}/roles${button.dataset.iamAction === "remove-role" ? `/${roleId}` : ""}`;
    const method = button.dataset.iamAction === "remove-role" ? "DELETE" : "POST";
    try {
      await sendApiData(path, method, method === "POST" ? { role_id: Number(roleId) } : null);
      showToast(method === "POST" ? "Role assigned." : "Role removed.");
      await loadIAMUsersAndRoles();
    } catch (error) {
      showToast(error.message || "Could not update this user's role.", true);
    }
  }

  function openUserEditor(userId) {
    const user = iamUsers.find((item) => Number(item.user_id) === Number(userId));
    if (!user) return;
    document.querySelector("#edit-user-id").value = String(user.user_id);
    document.querySelector("#edit-first-name").value = user.first_name || "";
    document.querySelector("#edit-middle-name").value = user.middle_name || "";
    document.querySelector("#edit-last-name").value = user.last_name || "";
    document.querySelector("#edit-user-password").value = "";
    userEditDialog.showModal();
  }

  function applyAccountProfile() {
    const account = getSignedInAccount();
    const roles = Array.isArray(account?.roles) ? account.roles : [];
    const hasAdminRole = roles.some((role) => ["admin", "administrator"].includes(String(role).trim().toLowerCase()));
    isAdmin = account?.login_mode
      ? account.login_mode === "admin" && hasAdminRole
      : hasAdminRole;
    document.body.classList.toggle("is-guest", !account);
    document.querySelectorAll("[data-user-only]").forEach(element => { element.hidden = isAdmin || !account; });
    document.querySelectorAll("[data-admin-only]").forEach((element) => element.classList.toggle("role-hidden", !isAdmin));
    const computeLabel = document.querySelector("#overview-compute-label");
    const computeCaption = document.querySelector("#overview-compute-caption");
    if (!isAdmin) {
      computeLabel.textContent = "Virtual machines";
      computeCaption.textContent = account ? "Loading your virtual machines" : "Sign in to view your machines";
    } else {
      computeLabel.textContent = "Compute servers";
      computeCaption.textContent = "Waiting for infrastructure data";
    }
    if (!account) return;
    const name = String(account.display_name || account.user_name || "CloudCoreDB user");
    const initials = name.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "CC";
    document.querySelector(".profile-label").textContent = name;
    document.querySelector(".profile-button .avatar").textContent = initials;
    document.querySelector(".profile-summary strong").textContent = name;
    document.querySelector(".profile-summary .avatar").textContent = initials;
    document.querySelector(".profile-summary small").textContent = isAdmin ? "Administrator" : "User";
    const accountAction = document.querySelector("#account-action");
    accountAction.dataset.action = "sign-out";
    accountAction.textContent = "Sign out";
  }

  function renderRegionSummary(rows) {
    const list = document.querySelector("#region-summary-list");
    const empty = document.querySelector("#region-summary-empty");
    list.replaceChildren();
    empty.hidden = rows.length > 0;
    rows.forEach((region) => {
      const button = document.createElement("button");
      button.className = "region-summary-row";
      button.type = "button";
      if (region.route) button.dataset.route = region.route;
      const code = document.createElement("span");
      code.className = "region-code";
      code.textContent = `REG-${region.code.replace("REG-", "")}`;
      const detail = document.createElement("span");
      detail.className = "region-summary-name";
      const name = document.createElement("strong");
      name.textContent = region.name;
      const count = document.createElement("small");
      count.textContent = `${region.serverCount} servers · ${region.reservedCpu}/${region.totalCpu} CPU · ${region.reservedRam}/${region.totalRam} GB RAM`;
      detail.append(name, count);
      const state = document.createElement("span");
      state.className = `region-state${region.health === "Attention" ? " attention" : ""}`;
      const dot = document.createElement("i");
      state.append(dot, document.createTextNode(region.health));
      button.append(code, detail, state);
      list.append(button);
    });
  }

  function renderRegionNavigation(rows) {
    const links = document.querySelector(".region-links");
    const firstRegion = rows[0];
    links.replaceChildren();
    rows.forEach((region) => {
      const button = document.createElement("button");
      button.className = "region-link";
      button.type = "button";
      button.dataset.route = region.route;
      const code = document.createElement("span");
      code.className = "region-code";
      code.textContent = `REG-${region.id}`;
      const name = document.createElement("span");
      name.textContent = region.name;
      const health = document.createElement("span");
      health.className = `region-health${region.health === "Attention" ? " warning" : ""}`;
      button.append(code, name, health);
      links.append(button);
    });

    const infraTab = document.querySelector("[data-infra-nav]");
    const overviewRegionLink = document.querySelector("#view-regions-link");
    const regionSelectButton = document.querySelector("#view-all-regions");
    if (firstRegion) {
      infraTab.dataset.route = firstRegion.route;
      if (overviewRegionLink) overviewRegionLink.dataset.route = firstRegion.route;
      if (regionSelectButton) regionSelectButton.dataset.route = firstRegion.route;
    } else {
      infraTab.dataset.route = "overview";
    }

    const routeOptions = rows.map((region) => {
      const option = document.createElement("option");
      option.value = region.route;
      option.textContent = region.location;
      return option;
    });
    regionSelect.replaceChildren(new Option("All regions", "all"), ...routeOptions);
    [actionRegion, document.querySelector("#default-region")].forEach((select) => {
      if (!select) return;
      select.replaceChildren(new Option("Select a region", ""), ...rows.map((region) => {
        const option = document.createElement("option");
        option.value = String(region.id);
        option.textContent = region.location;
        return option;
      }));
    });
  }

  const revealSelector = ".metric-card, .surface, .brand-panel, .simple-hero, .support-card";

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
      }, { threshold: 0.01, rootMargin: "0px 0px -28px 0px" });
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
    const region = liveRegionData?.[route];
    const networkStatus = document.querySelector(".region-info-card .table-status");
    if (!region) {
      document.querySelector("#region-vms").textContent = "—";
      document.querySelector("#region-zone-count").textContent = "—";
      document.querySelector("#region-zone-details").textContent = "—";
      document.querySelector("#region-storage").firstChild.textContent = "— ";
      document.querySelector("#region-storage-caption").textContent = "No server capacity data available";
      document.querySelector("#region-util-copy").textContent = "Infrastructure data is not available";
      document.querySelector("#region-location").textContent = "—";
      document.querySelector("#region-code-value").textContent = "—";
      document.querySelector("#region-health-caption").textContent = "No infrastructure data available";
      document.querySelector(".region-health-value").textContent = "No data";
      document.querySelector(".region-health-value").classList.remove("attention-text");
      ["#region-cpu", "#region-memory", "#region-storage-use"].forEach((selector) => {
        document.querySelector(selector).textContent = "—";
      });
      ["#region-cpu-bar", "#region-memory-bar", "#region-storage-bar"].forEach((selector) => setProgress(document.querySelector(selector), 0));
      networkStatus.textContent = "—";
      networkStatus.className = "table-status";
      renderRegionServers({ servers: [] });
      return;
    }

    document.querySelector("#region-vms").textContent = region.serverCount;
    document.querySelector("#region-zone-count").textContent = String(region.zoneCount);
    document.querySelector("#region-zone-details").textContent = `${region.zoneCount} availability zone${region.zoneCount === 1 ? "" : "s"}`;
    document.querySelector("#region-storage").firstChild.textContent = `${region.storage} `;
    document.querySelector("#region-storage-caption").textContent = `${region.storageUse}% of regional capacity`;
    document.querySelector("#region-util-copy").textContent = `Live capacity for ${region.name}`;
    document.querySelector("#region-location").textContent = region.location;
    document.querySelector("#region-code-value").textContent = region.code;
    document.querySelector("#region-health-caption").textContent = region.caption;
    document.querySelector(".region-health-value").textContent = region.health;
    document.querySelector(".region-health-value").classList.toggle("attention-text", region.health === "Attention");
    document.querySelector("#region-cpu").textContent = `${region.reservedCpu} / ${region.totalCpu} vCPU`;
    document.querySelector("#region-memory").textContent = `${region.reservedRam} / ${region.totalRam} GB`;
    document.querySelector("#region-storage-use").textContent = `${region.reservedDisk} / ${region.totalDisk} GB`;
    setProgress(document.querySelector("#region-cpu-bar"), region.cpu);
    setProgress(document.querySelector("#region-memory-bar"), region.memory);
    setProgress(document.querySelector("#region-storage-bar"), region.storageUse);
    networkStatus.textContent = region.health;
    networkStatus.className = `table-status${region.health === "Healthy" ? " running" : region.health === "Attention" ? " warning" : ""}`;
    if (Array.isArray(region.servers)) renderRegionServers(region);
  }

  function navigate(route) {
    if (routeInfo[route]?.adminOnly && !isAdmin) route = "overview";
    const knownRoute = Object.hasOwn(routeInfo, route);
    const info = knownRoute ? routeInfo[route] : routeInfo.overview;
    const nextRoute = knownRoute ? route : "overview";
    const routeChanged = nextRoute !== currentRoute;
    currentRoute = nextRoute;
    closeSearch(true);
    pageTitle.textContent = info.title;
    pageSubtitle.textContent = info.subtitle;
    breadcrumbCurrent.textContent = info.breadcrumb;
    document.querySelector(".heading-tools").hidden = !isAdmin || !["overview", "region"].includes(info.view);

    document.querySelectorAll("[data-view]").forEach((panel) => {
      panel.hidden = panel.dataset.view !== info.view;
    });

    document.querySelectorAll(".side-link, .nav-tab[data-route], .region-link[data-route]").forEach((button) => {
      button.classList.remove("is-active");
      button.removeAttribute("aria-current");
    });

    document.querySelectorAll(".side-link, .nav-tab[data-route], .region-link[data-route]").forEach((button) => {
      if (button.dataset.route === route && !(button.hasAttribute("data-infra-nav") && route === "overview")) {
        button.classList.add("is-active");
        button.setAttribute("aria-current", "page");
      }
    });

    if (route.startsWith("infra-")) {
      document.querySelector(".region-parent").classList.add("is-active");
      document.querySelector(".region-parent").setAttribute("aria-expanded", "true");
      document.querySelector(".region-links").hidden = false;
      document.querySelector(".region-parent").setAttribute("aria-current", "page");
      const infraTab = document.querySelector("[data-infra-nav]");
      infraTab.classList.add("is-active");
      infraTab.setAttribute("aria-current", "page");
      updateRegion(route);
      regionSelect.value = route;
    } else {
      regionSelect.value = "all";
    }

    if (route === "identity") loadIAMUsersAndRoles();
    if (route === "activity" || route === "overview") loadRecentActivity();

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
    if (routeChanged && route === "billing") loadBillingData();
    if (routeChanged && route === "settings") loadUserProfile();
    if (routeChanged && route === "vms") loadVmResources();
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
      title: "Request a virtual machine", copy: "Choose a name, project, compute size, and operating system.", label: "Instance name", placeholder: "Enter a VM name", submit: "Create VM", icon: "cloud", showRegion: true, inputType: "text",
    },
    "edit-vm": {
      title: "Update virtual machine", copy: "Change its name, compute size, operating system, or region.", label: "Instance name", placeholder: "Enter a VM name", submit: "Save VM", icon: "cloud", showRegion: true, inputType: "text",
    },
    "create-volume": {
      title: "Create storage volume", copy: "Name the volume and choose where it should be available.", label: "Volume name", placeholder: "Enter a volume name", submit: "Create volume", icon: "storage", showRegion: true, inputType: "text",
    },
    "add-region": {
      title: "Request a new region", copy: "Add a location to your infrastructure workspace.", label: "Region name", placeholder: "Enter a region name", submit: "Add region", icon: "pin", showRegion: false, inputType: "text",
    },
  };

  function openAction(action, trigger) {
    const config = dialogActions[action];
    if (!config) return false;
    if (actionDialog.open) return true;
    if (action === "launch-vm" && !getSignedInAccount()) {
      window.location.href = "./auth.html#sign-in";
      return true;
    }
    dialogTitle.textContent = config.title;
    dialogCopy.textContent = action === "launch-vm"
      ? "Enter an instance name, then choose a project, region, compute flavor, and operating system image."
      : config.copy;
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
    actionRegion.required = config.showRegion;
    // Keep an unfinished VM name if the dialog is reopened after a validation or API error.
    if (action !== "launch-vm" || !actionName.value) actionName.value = "";
    actionRegion.value = "";
    ["#vm-cores", "#vm-ram", "#vm-disk"].forEach((selector) => { document.querySelector(selector).value = "—"; });
    vmOptions.hidden = !["launch-vm", "edit-vm"].includes(action);
    document.querySelector("#vm-checkout").hidden = action !== "launch-vm";
    if (action === "launch-vm") updateVmCapacityFields();
    document.querySelector("#vm-project").required = action === "launch-vm";
    document.querySelector("#vm-project-field").hidden = action !== "launch-vm";
    if (action !== "edit-vm") delete actionForm.dataset.vmId;
    actionForm.dataset.action = action;
    closePopovers();
    actionDialog.showModal();
    if (trigger?.matches(".quick-action")) {
      trigger.setAttribute("aria-expanded", "true");
      actionDialog.addEventListener("close", () => trigger.setAttribute("aria-expanded", "false"), { once: true });
    }
    return true;
  }

  function applySearch() {
    const query = globalSearch.value.trim().toLowerCase();
    document.querySelectorAll("#activity-rows, #all-activity-rows").forEach((table) => {
      let found = false;
      for (const row of table.rows) {
        row.hidden = !!query && !row.textContent.toLowerCase().includes(query);
        if (!row.hidden) found = true;
      }
      table.closest(".activity-table-wrap").querySelector(".empty-search").hidden = !query || found;
    });

    document.querySelectorAll(".region-link").forEach((link) => {
      link.hidden = Boolean(query) && !link.textContent.toLowerCase().includes(query);
    });
  }

  document.addEventListener("click", async (event) => {
    if (!event.target.closest(".search-anchor") && searchBox.classList.contains("is-open")) {
      closeSearch(true);
    }

    const iamActionButton = event.target.closest("[data-iam-action]");
    if (iamActionButton) {
      updateUserRole(iamActionButton);
      return;
    }

    const editUserButton = event.target.closest("[data-edit-user-id]");
    if (editUserButton) {
      openUserEditor(editUserButton.dataset.editUserId);
      return;
    }

    const deleteUserButton = event.target.closest("[data-delete-user-id]");
    if (deleteUserButton) {
      const userId = deleteUserButton.dataset.deleteUserId;
      if (!window.confirm("Delete this user? Users with projects cannot be deleted.")) return;
      try {
        await sendApiData(`/iam/user/${encodeURIComponent(userId)}`, "DELETE");
        showToast("User deleted.");
        await loadIAMUsersAndRoles();
      } catch (error) {
        showToast(error.message || "Could not delete this user.", true);
      }
      return;
    }

    const billingDefaultButton = event.target.closest("[data-billing-default-method]");
    if (billingDefaultButton) {
      setDefaultBillingMethod(billingDefaultButton);
      return;
    }

    const editVmButton = event.target.closest("[data-edit-vm-id]");
    if (editVmButton) {
      openVmEditor(editVmButton.dataset.editVmId);
      return;
    }

    const deleteVmButton = event.target.closest("[data-delete-vm-id]");
    if (deleteVmButton) {
      deleteVirtualMachine(deleteVmButton.dataset.deleteVmId, deleteVmButton);
      return;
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
      if (openAction(action, actionTarget)) return;
      if (action === "refresh-activity") {
        await loadRecentActivity();
        return;
      }
      if (action === "billing-refresh") {
        loadBillingData();
        return;
      }
      if (action === "save-settings") {
        const name = document.querySelector("#workspace-name").value.trim();
        showToast("Workspace settings are waiting for a backend API.", true);
      } else if (action === "contact-support") {
        showToast("Support requests are not connected yet.", true);
      } else if (action === "docs") {
        showToast("Documentation is not connected yet.", true);
      } else if (action === "sign-out") {
        await fetch(`${API_BASE_URL}/iam/session`, { method: "DELETE", headers: authHeaders() }).catch(() => {});
        localStorage.removeItem(ACCOUNT_STORAGE_KEY);
        sessionStorage.removeItem(ACCOUNT_STORAGE_KEY);
        window.location.href = "./auth.html#sign-in";
      } else if (action === "open-auth") {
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

    if (event.target.closest(".profile-button")) {
      const open = !profilePopover.hidden;
      closePopovers(open ? null : profilePopover);
      profilePopover.hidden = open;
      profileButton.setAttribute("aria-expanded", String(!open));
      return;
    }

    const toggle = event.target.closest(".toggle-switch");
    if (toggle) {
      showToast("Security preferences are waiting for a backend API.", true);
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

  document.querySelector("#usage-unit").addEventListener("change", (event) => {
    document.querySelector(".overview-primary").classList.toggle("show-totals", event.target.value === "amount");
  });

  globalSearch.addEventListener("input", applySearch);
  searchBox.addEventListener("submit", (event) => {
    event.preventDefault();
    applySearch();
  });

  function setBillingItemType() {
    const isVolume = document.querySelector("#billing-item-type").value === "volume";
    document.querySelector("#billing-vm-fields").hidden = isVolume;
    document.querySelector("#billing-volume-fields").hidden = !isVolume;
    document.querySelector("#billing-flavor").required = !isVolume;
    document.querySelector("#billing-volume-type").required = isVolume;
  }

  async function submitBillingForm(form, request, successMessage) {
    if (!form.reportValidity()) return;
    const submitButton = form.querySelector("button[type='submit']");
    if (submitButton) submitButton.disabled = true;
    try {
      await request();
      showToast(successMessage);
      await loadBillingData();
    } catch (error) {
      showToast(error.message || "Billing request failed. Check the Billing stored procedure.", true);
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  }

  document.querySelector("#billing-item-type").addEventListener("change", setBillingItemType);
  setBillingItemType();

  const billingToday = new Date();
  const billingDateValue = `${billingToday.getFullYear()}-${String(billingToday.getMonth() + 1).padStart(2, "0")}-${String(billingToday.getDate()).padStart(2, "0")}`;
  document.querySelector("#billing-period").value = `${billingDateValue.slice(0, 7)}-01`;
  document.querySelector("#billing-coupon-expires").min = billingDateValue;

  const billingPriceForm = document.querySelector("#billing-price-form");
  billingPriceForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const account = getSignedInAccount();
    const itemType = document.querySelector("#billing-item-type").value;
    submitBillingForm(billingPriceForm, () => sendApiData("/billing/pricing", "POST", {
      item_type: itemType,
      flavor_id: itemType === "vm" ? Number(document.querySelector("#billing-flavor").value) : null,
      volume_type: itemType === "volume" ? document.querySelector("#billing-volume-type").value : null,
      region_id: Number(document.querySelector("#billing-region").value),
      purchase_type: itemType === "vm" ? document.querySelector("#billing-purchase-type").value : null,
      price: Number(document.querySelector("#billing-price").value)
    }), "Price updated.");
  });

  const billingCouponForm = document.querySelector("#billing-coupon-form");
  billingCouponForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const account = getSignedInAccount();
    submitBillingForm(billingCouponForm, () => sendApiData("/billing/coupons", "POST", {
      code: document.querySelector("#billing-coupon-code").value.trim(),
      percent: Number(document.querySelector("#billing-coupon-percent").value),
      expires_date: document.querySelector("#billing-coupon-expires").value,
      max_uses: Number(document.querySelector("#billing-coupon-uses").value)
    }), "Coupon created.");
  });

  const billingInvoiceForm = document.querySelector("#billing-invoice-form");
  billingInvoiceForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitBillingForm(billingInvoiceForm, () => sendApiData("/billing/invoices", "POST", {
      project_id: Number(document.querySelector("#billing-project").value),
      period_start: document.querySelector("#billing-period").value
    }), "Invoice generated.");
  });

  document.querySelector("#billing-monthly-button").addEventListener("click", async () => {
    const period = document.querySelector("#billing-period");
    if (!period.reportValidity()) return;
    try {
      await sendApiData("/billing/invoices/monthly", "POST", { period_start: period.value });
      showToast("Monthly invoices generated.");
      await loadBillingData();
    } catch (error) {
      showToast(error.message || "Monthly invoices could not be generated.", true);
    }
  });

  const billingApplyCouponForm = document.querySelector("#billing-apply-coupon-form");
  billingApplyCouponForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const account = getSignedInAccount();
    const projectId = document.querySelector("#billing-coupon-project").value;
    submitBillingForm(billingApplyCouponForm, () => sendApiData(`/billing/projects/${projectId}/coupons`, "POST", {
      code: document.querySelector("#billing-apply-code").value.trim()
    }), "Coupon applied to your project.");
  });

  const billingPaymentMethodForm = document.querySelector("#billing-payment-method-form");
  billingPaymentMethodForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const account = getSignedInAccount();
    submitBillingForm(billingPaymentMethodForm, () => sendApiData("/billing/payment-methods", "POST", {
      method_type: document.querySelector("#billing-method-type").value,
      last_four: document.querySelector("#billing-last-four").value,
      make_default: document.querySelector("#billing-make-default").checked
    }), "Payment method saved.");
  });

  const billingPayInvoiceForm = document.querySelector("#billing-pay-invoice-form");
  billingPayInvoiceForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const invoiceId = document.querySelector("#billing-pay-invoice").value;
    submitBillingForm(billingPayInvoiceForm, () => sendApiData(`/billing/invoices/${invoiceId}/pay`, "POST", {
      method_id: Number(document.querySelector("#billing-pay-method").value)
    }), "Invoice payment completed.");
  });

  document.querySelector(".region-parent").addEventListener("click", (event) => {
    const button = event.currentTarget;
    const expanded = button.getAttribute("aria-expanded") === "true";
    button.setAttribute("aria-expanded", String(!expanded));
    document.querySelector(".region-links").hidden = expanded;
  });

  document.querySelector("#profile-settings-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const account = getSignedInAccount();
    const firstName = document.querySelector("#profile-first-name").value.trim();
    const middleName = document.querySelector("#profile-middle-name").value.trim();
    const lastName = document.querySelector("#profile-last-name").value.trim();
    if (!firstName && !middleName && !lastName) {
      showToast("Enter at least one name field before saving.", true);
      return;
    }
    try {
      await sendApiData(`/iam/user/${account.user_id}`, "PUT", {
        first_name: firstName || null,
        middle_name: middleName || null,
        last_name: lastName || null
      });
      showToast("Your profile name was updated.");
      await loadUserProfile();
    } catch (error) {
      showToast(error.message || "Could not update your profile name.", true);
    }
  });

  document.querySelector("#password-settings-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const account = getSignedInAccount();
    const currentPassword = document.querySelector("#current-password");
    const newPassword = document.querySelector("#new-password");
    if (!currentPassword.value || !newPassword.value) return;
    try {
      await sendApiData(`/iam/user/${encodeURIComponent(account.user_id)}/password`, "PUT", {
        current_password: currentPassword.value,
        new_password: newPassword.value
      });
      currentPassword.value = "";
      newPassword.value = "";
      showToast("Password updated successfully.");
    } catch (error) {
      showToast(error.message || "Could not update your password.", true);
    }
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
    if (["launch-vm", "edit-vm"].includes(actionForm.dataset.action)) {
      const vmFlavor = document.querySelector("#vm-flavor");
      const vmImage = document.querySelector("#vm-image");
      const vmProject = document.querySelector("#vm-project");
      if (vmFlavor.disabled || vmImage.disabled || (actionForm.dataset.action === "launch-vm" && vmProject.disabled)) {
        showToast("VM request was not sent: no active project, compute size, or OS image is available.", true);
        return;
      }
      const account = getSignedInAccount();
      const data = {
        name: value,
        flavor_id: Number(vmFlavor.value),
        image_id: Number(vmImage.value),
        region_id: Number(actionRegion.value)
      };
      const isEditing = actionForm.dataset.action === "edit-vm";
      if (!isEditing) {
        data.project_id = Number(vmProject.value);
        data.coupon_code = document.querySelector("#vm-coupon-code").value.trim() || null;
      }
      if (dialogSubmit.disabled) return;
      dialogSubmit.disabled = true;
      const request = isEditing
        ? sendApiData(`/resources/vms/${encodeURIComponent(actionForm.dataset.vmId)}`, "PUT", data)
        : sendApiData("/resources/vms", "POST", data);
      request.then(async (result) => {
        actionDialog.close();
        if (!isEditing) {
          actionName.value = "";
          document.querySelector("#vm-coupon-code").value = "";
          if (currentRoute === "billing") await loadBillingData();
        }
        showToast(isEditing ? "VM updated and capacity adjusted."
          : `VM “${value}” created. Invoice #${result.invoice_id} · ${formatBillingAmount(result.total_amount)} due.`);
        await loadVmResources();
        if (isAdmin) await Promise.all([loadLiveInfrastructure(), loadRecentActivity()]);
      }).catch((error) => {
        showToast(error.message || "VM request failed. Check the Resource stored procedures.", true);
      }).finally(() => { dialogSubmit.disabled = false; });
      return;
    }
    showToast(`${config.title} is not available until its backend API and stored procedure are connected.`, true);
  });

  userEditForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!userEditForm.reportValidity()) return;
    const userId = document.querySelector("#edit-user-id").value;
    const middleName = document.querySelector("#edit-middle-name").value.trim();
    const newPassword = document.querySelector("#edit-user-password").value;
    try {
      await sendApiData(`/iam/user/${userId}`, "PUT", {
        first_name: document.querySelector("#edit-first-name").value.trim(),
        middle_name: middleName || null,
        last_name: document.querySelector("#edit-last-name").value.trim()
      });
      if (newPassword) {
        await sendApiData(`/iam/user/${userId}/admin-password`, "PUT", { new_password: newPassword });
      }
      document.querySelector("#edit-user-password").value = "";
      userEditDialog.close();
      showToast("User profile updated.");
      await loadIAMUsersAndRoles();
    } catch (error) {
      showToast(error.message || "Could not update user profile.", true);
    }
  });

  document.querySelector("#iam-create-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = {
      first_name: document.querySelector("#iam-create-first").value.trim(),
      middle_name: null,
      last_name: document.querySelector("#iam-create-last").value.trim(),
      user_name: document.querySelector("#iam-create-username").value.trim(),
      email: document.querySelector("#iam-create-email").value.trim(),
      age: Number(document.querySelector("#iam-create-age").value),
      password: document.querySelector("#iam-create-password").value
    };
    try {
      await sendApiData("/iam/users", "POST", values);
      form.reset();
      showToast("User created with the User role.");
      await loadIAMUsersAndRoles();
    } catch (error) {
      showToast(error.message || "Could not create this user.", true);
    }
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

  document.querySelector("#vm-flavor").addEventListener("change", updateVmCapacityFields);
  actionRegion.addEventListener("change", updateVmCapacityFields);

  const startRoute = window.location.hash.slice(1);
  applyAccountProfile();
  navigate(Object.hasOwn(routeInfo, startRoute) ? startRoute : "overview");
  syncProgressBars();
  initializeMotion();
  if (isAdmin) {
    loadLiveInfrastructure();
    if (currentRoute !== "identity") loadIAMUsersAndRoles();
  }
  loadVmResources();
})();
