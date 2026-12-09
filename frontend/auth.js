"use strict";

(() => {
  const signInPanel = document.querySelector("#sign-in-panel");
  const createPanel = document.querySelector("#create-account-panel");
  const modeButtons = [...document.querySelectorAll("[data-auth-mode]")];
  const signInForm = document.querySelector("#sign-in-form");
  const createForm = document.querySelector("#create-account-form");
  const signInMessage = document.querySelector("#sign-in-message");
  const createMessage = document.querySelector("#create-account-message");
  const createPassword = document.querySelector("#create-password");
  const confirmPassword = document.querySelector("#confirm-password");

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

  function setMode(mode, updateAddress = true) {
    const creating = mode === "create-account";
    signInPanel.hidden = creating;
    createPanel.hidden = !creating;

    document.querySelector("#sign-in-tab").setAttribute("aria-selected", String(!creating));
    document.querySelector("#create-account-tab").setAttribute("aria-selected", String(creating));
    document.querySelector("#sign-in-tab").classList.toggle("is-active", !creating);
    document.querySelector("#create-account-tab").classList.toggle("is-active", creating);
    document.title = creating ? "Create account · CloudCoreDB" : "Sign in · CloudCoreDB";
    clearMessage(signInMessage);
    clearMessage(createMessage);

    if (updateAddress) history.replaceState(null, "", creating ? "#create-account" : "#sign-in");
    const firstInput = creating ? document.querySelector("#create-name") : document.querySelector("#sign-in-email");
    firstInput.focus({ preventScroll: true });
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
    showMessage(signInMessage, "Password reset will be available when authentication is connected.");
  });

  signInForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!signInForm.reportValidity()) return;
    showMessage(signInMessage, "Your sign-in form is ready. Authentication will work after the backend is connected.");
  });

  createForm.addEventListener("input", () => {
    confirmPassword.setCustomValidity("");
    clearMessage(createMessage);
  });

  createForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const passwordsMatch = createPassword.value === confirmPassword.value;
    confirmPassword.setCustomValidity(passwordsMatch ? "" : "Passwords do not match.");
    if (!createForm.reportValidity()) return;
    showMessage(createMessage, "Your account form is ready. Account creation will work after the backend is connected.");
  });

  document.querySelector("[data-action='terms']").addEventListener("click", (event) => {
    event.preventDefault();
    showMessage(createMessage, "The terms page can be added with the account setup flow.");
  });

  const startMode = window.location.hash === "#create-account" ? "create-account" : "sign-in";
  setMode(startMode, false);
})();
