import { nextPage } from "./common.js";

const form = document.getElementById("signup");
const submit = form.querySelector("button[type=submit]");
const formError = document.getElementById("form-error");
const { email, password, passwordConfirm, displayName, agree } = form.elements;

// 서버(uxa-web-worker/src/index.js)도 같은 규칙으로 다시 확인한다.
const rules = {
  length: (v) => [...v].length >= 8,
  letter: (v) => /[a-z]/i.test(v),
  digit: (v) => /[0-9]/.test(v),
};

function setError(input, message) {
  document.getElementById(input.id + "-error").textContent = message;
  if (message) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
  return !message;
}

const checks = {
  email: () => setError(email, !email.value.trim() ? "이메일을 입력해 주세요." : email.validity.typeMismatch || !/\.[^.]+$/.test(email.value.trim()) ? "이메일 형식을 확인해 주세요." : ""),
  password: () => setError(password, !password.value ? "비밀번호를 입력해 주세요."
    : !Object.values(rules).every((ok) => ok(password.value)) ? "위 규칙을 모두 맞춰 주세요."
    : [...password.value].length > 128 ? "비밀번호는 128자까지 쓸 수 있어요." : ""),
  passwordConfirm: () => setError(passwordConfirm, !passwordConfirm.value ? "비밀번호를 한 번 더 입력해 주세요." : password.value !== passwordConfirm.value ? "두 비밀번호가 서로 달라요." : ""),
  displayName: () => {
    const name = displayName.value.trim();
    return setError(displayName, !name ? "표시 이름을 입력해 주세요." : [...name].length > 30 ? "표시 이름은 30자까지 쓸 수 있어요." : "");
  },
  agree: () => setError(agree, agree.checked ? "" : "안내를 확인하고 동의해 주세요."),
};

function showRules() {
  for (const item of document.querySelectorAll("[data-rule]")) {
    const met = rules[item.dataset.rule](password.value);
    item.classList.toggle("met", met);
    item.querySelector(".sr-only").textContent = met ? " 충족" : " 미충족";
  }
}

password.addEventListener("input", () => {
  showRules();
  if (password.hasAttribute("aria-invalid")) checks.password();
  if (passwordConfirm.value) checks.passwordConfirm();
});
passwordConfirm.addEventListener("input", () => (passwordConfirm.value ? checks.passwordConfirm() : setError(passwordConfirm, "")));
// 나머지는 입력을 마쳤을 때 확인하고, 오류가 떠 있으면 고치는 동안 바로 갱신한다.
for (const name of ["email", "password", "displayName"]) {
  const input = form.elements[name];
  input.addEventListener("blur", () => input.value && checks[name]());
  if (name !== "password") input.addEventListener("input", () => input.hasAttribute("aria-invalid") && checks[name]());
}
agree.addEventListener("change", () => agree.checked && checks.agree());

function showFormError(message, withLogin) {
  formError.textContent = message;
  if (withLogin) {
    const link = document.createElement("a");
    link.href = "login.html" + location.search;
    link.textContent = "로그인하기";
    formError.append(" ", link);
  }
  formError.hidden = !message;
}

let blocked = false;
function setBusy(busy) {
  submit.disabled = busy || blocked;
  submit.textContent = busy ? "가입하는 중…" : "가입하기";
}

// 시도가 막힌 동안 남은 시간을 보여주고, 끝나면 버튼을 다시 연다.
function blockFor(seconds) {
  const until = Date.now() + seconds * 1000;
  blocked = true;
  setBusy(false);
  showFormError("가입 시도가 너무 많아요. 잠시 후 다시 시도해 주세요.");
  const timer = setInterval(() => {
    const left = Math.ceil((until - Date.now()) / 1000);
    if (left > 0) {
      submit.textContent = left >= 60 ? `${Math.ceil(left / 60)}분 뒤 다시 시도` : `${left}초 뒤 다시 시도`;
      return;
    }
    clearInterval(timer);
    blocked = false;
    setBusy(false);
    showFormError("");
  }, 500);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  showFormError("");
  const failed = Object.keys(checks).filter((name) => !checks[name]());
  if (failed.length) return form.elements[failed[0]].focus();

  setBusy(true);
  try {
    const response = await fetch("/api/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.value, password: password.value, passwordConfirm: passwordConfirm.value,
        displayName: displayName.value, agree: agree.checked,
      }),
    });
    if (response.ok) {
      form.reset();
      location.replace(nextPage());
      return;
    }
    const { error } = await response.json();
    setBusy(false);
    if (error.code === "TOO_MANY") return blockFor(error.retryAfter);
    if (error.fields) {
      for (const [name, message] of Object.entries(error.fields)) setError(form.elements[name], message);
      return form.elements[Object.keys(error.fields)[0]].focus();
    }
    showFormError(error.message, error.code === "EMAIL_TAKEN");
    if (error.code === "EMAIL_TAKEN") email.focus();
  } catch {
    setBusy(false);
    showFormError("서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.");
  }
});

document.getElementById("to-login").href = "login.html" + location.search;
showRules();
