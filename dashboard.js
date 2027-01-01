"use strict";

const $ = selector => document.querySelector(selector);
const esc = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const formatDate = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow"
});
const completed = items => items.filter(item => item.status === "done").length;
const percent = (items, digits) => (100 * completed(items) / items.length).toFixed(digits).replace(".", ",");
const dialog = $("dialog");
const tooltip = $("#tooltip");
let current, source, openModal, pinned;

function model(data) {
  const tasks = data.phases.flatMap(phase => phase.tasks);
  const taskMap = new Map(tasks.map(t => [t.id, t]));
  if (!tasks.length || taskMap.size !== tasks.length ||
      tasks.some(t => !Object.hasOwn(data.statuses, t.status) || !data.areas.includes(t.area)) ||
      data.areas.some(name => !tasks.some(t => t.area === name))) throw Error("Проверьте задачи");
  const forms = new Map(data.forms.map(f => [f.id, f]));
  if (forms.size !== data.forms.length) throw Error("Повтор формы");
  for (const form of data.forms) {
    const linked = form.tasks.map(id => taskMap.get(id));
    if (!crests[form.id] || !linked.length || linked.includes(undefined)) throw Error("Проверьте " + form.id);
    form.kind = form.id[0];
    form.recipe = form.parents.length ? form.parents.map(id => forms.get(id).name).join(" + ") : data.unlock[form.kind];
    form.linked = linked;
    form.status = completed(linked) === linked.length ? "done"
      : linked.some(t => t.status === "active") ? "active"
      : linked.some(t => t.status === "review") ? "review"
      : completed(linked) ? "active" : "planned";
  }
  data.events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return { ...data, tasks, forms };
}

function render(data) {
  hideTip();
  const { tasks, forms, statuses } = data;
  const list = [...forms.values()];
  document.title = data.title + " · Дневник разработки";
  $("#brand").textContent = data.title;
  $("#percent").innerHTML = percent(tasks, 2) + " <small>%</small>";
  $("#total").max = tasks.length;
  $("#total").value = completed(tasks);
  $("#remaining").innerHTML = 'Осталось задач <b>' + (tasks.length - completed(tasks)) + '</b>';
  $("#count").textContent = ": сделано " + completed(list) + " из " + list.length;
  $("#areas").innerHTML = data.areas.map((name, i) => {
    const group = tasks.filter(t => t.area === name);
    return `<div class="area" title="${completed(group)} из ${group.length}">
      ${glyph(["code", "swords", "box", "sound"][i])}
      <span>${esc(name)}</span><b>${percent(group, 0)} %</b>
      <progress max="${group.length}" value="${completed(group)}" aria-label="${esc(name)}"></progress></div>`;
  }).join("");

  const indexes = { F: 0, H: 0, U: 0 };
  const slot = (f, isWheel) => {
    const [x, y] = isWheel ? orbit(indexes[f.kind]++, list.filter(a => a.kind === f.kind).length,
      { F: 132, H: 244, U: 0 }[f.kind]) : [0, 0];
    const position = isWheel ? `left:${50 + x / 6}%;top:${50 + y / 6}%` : "";
    return `<button class="form ${f.kind} ${f.status}" data-form="${f.id}" style="${position}"
      aria-label="${esc(f.name)}, ${esc(statuses[f.status])}" ${isWheel ? "" : 'tabindex="-1"'}>
      ${mask(f.id)}</button>`;
  };
  $("#lineup").innerHTML = list.map(f => slot(f, false)).join("");
  $("#wheel").innerHTML = dial() + list.map(f => slot(f, true)).join("");

  for (const status of ["active", "review"]) {
    const group = tasks.filter(t => t.status === status);
    const next = status === "active" && tasks.find(t => t.status === "planned");
    const message = status === "active" ? "Нет активных задач" : "Нет задач на проверке";
    $("#" + status).innerHTML = group.length
      ? group.map(t => `<p><em>${esc(t.id)}</em> ${esc(t.name)}</p>`).join("")
      : `<p class="empty">${message}</p>` + (next ? `<button class="next" data-modal="roadmap" data-phase="${esc(next.id.split(".")[0])}"><em>Далее · ${esc(next.id)} <span>›</span></em>${esc(next.name)}</button>` : "");
  }
  $("#events").innerHTML = data.events.slice(0, 12).map(event =>
    `<li><time>${formatDate.format(new Date(event.at))}${event.task ? " · " + esc(event.task) : ""}</time>${esc(event.text)}</li>`
  ).join("") || '<li>Пока нет событий</li>';
  $("main").hidden = $("footer").hidden = false;
}

function fillModal(kind, phaseId) {
  if (kind === "launcher") {
    $("#modal-title").textContent = "Лаунчер для Windows";
    const url = "https://github.com/" + current.repository.split("/").map(encodeURIComponent).join("/");
    $("#content").innerHTML = `<p>Техническая сборка доступна участникам проекта. Войдите в GitHub с аккаунтом, у которого есть доступ к приватному репозиторию.</p>
      <p><a href="${url}/releases/latest/download/Amalgamborn-launcher.zip" rel="noreferrer">Скачать лаунчер для Windows x64</a></p>
      <p>Распакуйте ZIP и запустите AmalgambornLauncher.exe. Для загрузки игры понадобится вход в GitHub CLI или личный токен в локальном файле config.json.</p>
      <p><a href="${url}/releases" target="_blank" rel="noreferrer">Все сборки</a> · <a href="${url}#readme" target="_blank" rel="noreferrer">Репозиторий и инструкция</a></p>`;
    return;
  }
  const expanded = new Set([...dialog.querySelectorAll("details[open]")].map(d => d.id));
  if (phaseId) expanded.add(phaseId);
  $("#modal-title").textContent = kind === "idea" ? "Замысел" : "Дорожная карта";
  $("#content").innerHTML = kind === "idea" ? current.idea.map(text => "<p>" + esc(text) + "</p>").join("")
    : current.phases.map(p => `<details id="${esc(p.id)}" ${expanded.has(p.id) ? "open" : ""}>
      <summary><em>${esc(p.id)}</em> ${esc(p.name)} <small>${completed(p.tasks)} / ${p.tasks.length}</small></summary>
      ${p.tasks.map(t => `<div class="task"><em>${esc(t.id)}</em> ${esc(t.name)}<span class="${t.status}">${esc(current.statuses[t.status])}</span></div>`).join("")}
    </details>`).join("");
}

function hideTip() {
  pinned = null;
  tooltip.hidden = true;
  document.querySelectorAll(".chosen").forEach(el => el.classList.remove("chosen"));
}
function showTip(button) {
  hideTip();
  const f = current.forms.get(button.dataset.form);
  document.querySelectorAll(`[data-form="${f.id}"]`).forEach(el => el.classList.add("chosen"));
  tooltip.innerHTML = `<em>${esc(current.kinds[f.kind])} · ${f.id}</em>
    <h3>${esc(f.name)}</h3><p>${esc(f.recipe)}</p>
    <div class="tip-details"><b>${esc(current.statuses[f.status])}</b> · Задачи ${completed(f.linked)} / ${f.linked.length}</div>
    ${f.linked.map(t => `<div class="tip-task"><span>${esc(t.id)}</span> ${esc(current.statuses[t.status])}</div>`).join("")}`;
  tooltip.hidden = false;
  const rect = button.getBoundingClientRect();
  const x = rect.left + (rect.width - tooltip.offsetWidth) / 2;
  const y = rect.top > tooltip.offsetHeight + 16 ? rect.top - tooltip.offsetHeight - 10 : rect.bottom + 10;
  tooltip.style.left = Math.max(8, Math.min(x, innerWidth - tooltip.offsetWidth - 8)) + "px";
  tooltip.style.top = Math.max(8, Math.min(y, innerHeight - tooltip.offsetHeight - 8)) + "px";
}
document.addEventListener("pointerover", e => {
  const button = e.target.closest("[data-form]");
  if (button && e.pointerType === "mouse" && !pinned) showTip(button);
});
document.addEventListener("pointerout", e => {
  if (e.pointerType === "mouse" && e.target.closest("[data-form]") && !pinned) hideTip();
});
document.addEventListener("focusin", e => {
  if (e.target.matches("[data-form]:focus-visible")) showTip(e.target);
  else if (!e.target.closest("[data-form]")) hideTip();
});
document.addEventListener("click", e => {
  const button = e.target.closest("[data-form]");
  if (button && button !== pinned) {
    showTip(button);
    pinned = button;
  } else hideTip();
  const action = e.target.closest("[data-modal]");
  if (action) {
    openModal = action.dataset.modal;
    $("#content").innerHTML = "";
    fillModal(openModal, action.dataset.phase);
    dialog.showModal();
    if (action.dataset.phase) document.getElementById(action.dataset.phase)?.scrollIntoView({ block: "nearest" });
  }
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  }
});
window.addEventListener("resize", hideTip);
window.addEventListener("scroll", hideTip);
document.addEventListener("keydown", e => { if (e.key === "Escape") hideTip(); });
$("#close").onclick = () => dialog.close();

async function refresh() {
  const reload = $("#reload");
  if (reload.disabled) return;
  reload.disabled = true;
  try {
    const response = await fetch("progress.json", { cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw Error(response.status);
    const json = await response.text();
    if (json !== source) {
      const data = model(JSON.parse(json));
      render(data);
      current = data;
      source = json;
      if (dialog.open) fillModal(openModal);
    }
    $("#stamp").textContent = "Обновлено " + formatDate.format(new Date(current.updatedAt)) + " мск";
    $("#stamp").classList.remove("error");
  } catch (error) {
    console.error(error);
    $("#stamp").classList.add("error");
    $("#stamp").textContent = current ? "Не удалось обновить данные" :
      location.protocol === "file:" ? "Откройте страницу через HTTP-сервер" : "Не удалось прочитать progress.json";
  } finally {
    reload.disabled = false;
  }
}
document.querySelectorAll("[data-icon]").forEach(node => node.innerHTML = glyph(node.dataset.icon));
$("#reload").onclick = refresh;
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
setInterval(() => { if (!document.hidden) refresh(); }, 60000);
refresh();
