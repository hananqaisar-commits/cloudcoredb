"use strict";

(() => {
  const API_BASE_URL = "http://127.0.0.1:8000/api/v1";
  const ACCOUNT_STORAGE_KEY = "cloudcoredb.user";

  function authHeaders() {
    const raw = localStorage.getItem(ACCOUNT_STORAGE_KEY) || sessionStorage.getItem(ACCOUNT_STORAGE_KEY);
    try {
      const account = raw ? JSON.parse(raw) : null;
      return account?.access_token ? { Authorization: `Bearer ${account.access_token}` } : {};
    } catch { return {}; }
  }
  const signInPanel = document.querySelector("#sign-in-panel");
  const createPanel = document.querySelector("#create-account-panel");
  const resetPanel = document.querySelector("#reset-password-panel");
  const modeButtons = [...document.querySelectorAll("[data-auth-mode]")];
  const signInForm = document.querySelector("#sign-in-form");
  const createForm = document.querySelector("#create-account-form");
  const resetForm = document.querySelector("#reset-password-form");
  const signInMessage = document.querySelector("#sign-in-message");
  const createMessage = document.querySelector("#create-account-message");
  const resetMessage = document.querySelector("#reset-password-message");
  const createPassword = document.querySelector("#create-password");
  const confirmPassword = document.querySelector("#confirm-password");
  const createName = document.querySelector("#create-name");
  const createUsername = document.querySelector("#create-username");
  const authVisual = document.querySelector(".auth-visual");

  function enterPanel(panel) {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const items = [panel.querySelector(".auth-heading"), ...panel.querySelectorAll(".auth-form > *")].filter(Boolean);
    items.forEach((item, index) => {
      const delay = reduceMotion ? Math.min(index * 12, 72) : Math.min(index * 30, 180);
      item.style.setProperty("--auth-stagger", `${delay}ms`);
    });
    panel.classList.remove("is-entering");
    window.requestAnimationFrame(() => panel.classList.add("is-entering"));
  }

  function bindAuthParallax() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    const targets = [
      { element: authVisual.querySelector(".auth-cloud-illustration"), depth: 10 },
      { element: authVisual.querySelector(".ring-one"), depth: -6 },
      { element: authVisual.querySelector(".ring-two"), depth: -4 }
    ];
    let bounds = null;
    let pointer = null;
    let frame = 0;
    let active = false;

    authVisual.addEventListener("pointerenter", (event) => {
      bounds = authVisual.getBoundingClientRect();
      pointer = [event.clientX, event.clientY];
      active = true;
    }, { passive: true });

    authVisual.addEventListener("pointermove", (event) => {
      if (!bounds) bounds = authVisual.getBoundingClientRect();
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

    authVisual.addEventListener("pointerleave", () => {
      active = false;
      bounds = null;
      pointer = null;
      targets.forEach(({ element }) => { element.style.translate = "0px 0px"; });
    }, { passive: true });
  }

  function showMessage(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle("is-error", isError);
    element.hidden = false;
  }

  function clearMessage(element) {
    element.textContent = "";
    element.classList.remove("is-error");
    element.hidden = true;
  }

  function getApiError(result, fallback) {
    if (typeof result?.detail === "string") return result.detail;
    if (Array.isArray(result?.detail)) {
      return result.detail.map((item) => item.msg).filter(Boolean).join(" ") || fallback;
    }
    return fallback;
  }

  function setMode(mode, updateAddress = true) {
    const creating = mode === "create-account";
    signInPanel.hidden = creating;
    createPanel.hidden = !creating;
    resetPanel.hidden = true;
    enterPanel(creating ? createPanel : signInPanel);

    document.querySelector("#sign-in-tab").setAttribute("aria-selected", String(!creating));
    document.querySelector("#create-account-tab").setAttribute("aria-selected", String(creating));
    document.querySelector("#sign-in-tab").classList.toggle("is-active", !creating);
    document.querySelector("#create-account-tab").classList.toggle("is-active", creating);
    document.title = creating ? "Create account · CloudCoreDB" : "Sign in · CloudCoreDB";
    clearMessage(signInMessage);
    clearMessage(createMessage);
    clearMessage(resetMessage);

    if (updateAddress) history.replaceState(null, "", creating ? "#create-account" : "#sign-in");
    const firstInput = creating ? document.querySelector("#create-name") : document.querySelector("#sign-in-email");
    firstInput.focus({ preventScroll: true });
  }

  function showPasswordReset() {
    signInPanel.hidden = true;
    createPanel.hidden = true;
    resetPanel.hidden = false;
    document.querySelectorAll(".auth-mode").forEach((button) => {
      button.classList.remove("is-active");
      button.setAttribute("aria-selected", "false");
    });
    document.title = "Reset password · CloudCoreDB";
    history.replaceState(null, "", "#reset-password");
    clearMessage(resetMessage);
    const signInEmail = document.querySelector("#sign-in-email").value.trim();
    document.querySelector("#reset-email").value = signInEmail;
    enterPanel(resetPanel);
    document.querySelector("#reset-email").focus({ preventScroll: true });
  }

  modeButtons.forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      setMode(button.dataset.authMode);
    });
  });

  document.querySelectorAll("[data-password-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.passwordToggle);
      const revealing = input.type === "password";
      input.type = revealing ? "text" : "password";
      button.textContent = revealing ? "Hide" : "Show";
      button.setAttribute("aria-label", `${revealing ? "Hide" : "Show"} password`);
      button.setAttribute("aria-pressed", String(revealing));
      input.focus({ preventScroll: true });
    });
  });

  document.querySelector("[data-action='forgot-password']").addEventListener("click", () => {
    showPasswordReset();
  });

  document.querySelector("[data-action='back-to-sign-in']").addEventListener("click", () => setMode("sign-in"));

  resetForm.addEventListener("input", () => {
    document.querySelector("#reset-confirm-password").setCustomValidity("");
    clearMessage(resetMessage);
  });

  resetForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const newPassword = document.querySelector("#reset-password").value;
    const confirmPasswordInput = document.querySelector("#reset-confirm-password");
    confirmPasswordInput.setCustomValidity(
      newPassword === confirmPasswordInput.value ? "" : "Passwords do not match."
    );
    if (!resetForm.reportValidity()) return;

    const submitButton = resetForm.querySelector("button[type='submit']");
    submitButton.disabled = true;
    showMessage(resetMessage, "Updating password…");
    try {
      const response = await fetch(`${API_BASE_URL}/iam/password/email`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          email: resetForm.elements.email.value.trim(),
          new_password: newPassword
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        showMessage(resetMessage, getApiError(result, "Password could not be updated. Check the account email."), true);
        return;
      }
      document.querySelector("#sign-in-email").value = resetForm.elements.email.value.trim();
      resetForm.reset();
      showMessage(resetMessage, "Password updated. You can now sign in.");
      window.setTimeout(() => setMode("sign-in"), 1100);
    } catch (error) {
      console.error("Password reset request failed:", error);
      showMessage(resetMessage, "Could not reach the API. Make sure the backend is running on port 8000.", true);
    } finally {
      submitButton.disabled = false;
    }
  });

  signInForm.addEventListener("input", () => clearMessage(signInMessage));

  signInForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!signInForm.reportValidity()) return;

    const submitButton = signInForm.querySelector("button[type='submit']");
    submitButton.disabled = true;
    showMessage(signInMessage, "Signing in…");

    try {
      const response = await fetch(`${API_BASE_URL}/iam/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          email: signInForm.elements.email.value.trim(),
          password: signInForm.elements.password.value
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        showMessage(signInMessage, getApiError(result, "Sign-in failed. Check your email and password."), true);
        return;
      }

      const roles = Array.isArray(result.roles) ? result.roles : [];
      const normalizedRoles = roles.map((role) => String(role).trim().toLowerCase());
      const hasAdminRole = normalizedRoles.some((role) => ["admin", "administrator"].includes(role));
      const hasUserRole = normalizedRoles.some((role) => ["user", "standard user"].includes(role));
      if (!hasUserRole && !hasAdminRole) {
        showMessage(signInMessage, "No active workspace role was found for this account.", true);
        return;
      }
      // A stale selection cannot block User access or grant Admin privileges.
      const requestedMode = signInForm.elements.login_role.value;
      const loginMode = hasAdminRole && (!hasUserRole || requestedMode === "admin") ? "admin" : "user";
      signInForm.elements.login_role.value = loginMode;
      const account = { user_id: result.user_id, user_name: result.user_name, roles, login_mode: loginMode, access_token: result.access_token };
      localStorage.removeItem(ACCOUNT_STORAGE_KEY);
      sessionStorage.removeItem(ACCOUNT_STORAGE_KEY);
      const storage = signInForm.elements.remember.checked ? localStorage : sessionStorage;
      storage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(account));
      showMessage(signInMessage, "Signed in. Opening your workspace…");
      window.setTimeout(() => { window.location.href = "./dashboard.html#overview"; }, 300);
    } catch (error) {
      console.error("Sign-in request failed:", error);
      showMessage(signInMessage, "Could not reach the CloudCoreDB API. Make sure the backend is running on port 8000.", true);
    } finally {
      submitButton.disabled = false;
    }
  });

  createForm.addEventListener("input", () => {
    confirmPassword.setCustomValidity("");
    createName.setCustomValidity("");
    createUsername.setCustomValidity("");
    clearMessage(createMessage);
  });

  createForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const passwordsMatch = createPassword.value === confirmPassword.value;
    confirmPassword.setCustomValidity(passwordsMatch ? "" : "Passwords do not match.");
    const nameParts = createName.value.trim().split(/\s+/);
    const firstName = nameParts.shift() || "";
    const lastName = nameParts.join(" ");
    createName.setCustomValidity(
      !lastName ? "Enter both your first and last name." :
      firstName.length > 26 || lastName.length > 26 ? "First and last names must each be 26 characters or fewer." : ""
    );
    createUsername.setCustomValidity(createUsername.value.trim() ? "" : "Enter a username.");
    if (!createForm.reportValidity()) return;

    const submitButton = createForm.querySelector("button[type='submit']");
    submitButton.disabled = true;
    showMessage(createMessage, "Creating your account…");

    try {
      const response = await fetch(`${API_BASE_URL}/iam/createUser`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: firstName,
          middle_name: null,
          last_name: lastName,
          user_name: createUsername.value.trim(),
          password: createPassword.value,
          age: Number(createForm.elements.age.value),
          email: createForm.elements.email.value.trim()
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        showMessage(createMessage, getApiError(result, "Account creation failed. Please try again."), true);
        return;
      }

      const email = createForm.elements.email.value.trim();
      createForm.reset();
      // A new account starts as User, even after a previous Admin sign-in attempt.
      signInForm.reset();
      signInForm.elements.login_role.value = "user";
      if (signInForm.elements.password.type === "text") {
        signInForm.querySelector("[data-password-toggle]").click();
      }
      signInForm.elements.email.value = email;
      setMode("sign-in");
      showMessage(signInMessage, "Account created. Sign in with your new credentials.");
    } catch (error) {
      console.error("Account creation request failed:", error);
      const apiIsHealthy = await fetch("http://127.0.0.1:8000/openapi.json", { cache: "no-store" })
        .then((healthResponse) => healthResponse.ok)
        .catch(() => false);
      if (apiIsHealthy) {
        showMessage(createMessage, "The API is running, but account creation failed. Check the backend or database response.", true);
        return;
      }
      showMessage(createMessage, "Could not reach the API. Make sure the backend is running on port 8000.", true);
    } finally {
      submitButton.disabled = false;
    }
  });

  document.querySelector("[data-action='terms']").addEventListener("click", (event) => {
    event.preventDefault();
    showMessage(createMessage, "The terms page can be added with the account setup flow.");
  });

  const startMode = window.location.hash === "#create-account" ? "create-account" : "sign-in";
  setMode(startMode, false);
  bindAuthParallax();
})();
