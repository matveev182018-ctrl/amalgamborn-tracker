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

const moscowDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit"
});

function milestones(data) {
  const seen = new Set();
  const done = new Set(data.tasks.filter(t => t.status === "done").map(t => t.id));
  return data.events.filter(event => {
    if (!done.has(event.task) || seen.has(event.task) || event.status !== "done") return false;
    seen.add(event.task);
    return true;
  }).reverse();
}

function drawHistory(data) {
  const items = milestones(data);
  const today = moscowDay.format(new Date());
  const gain = items.filter(e => moscowDay.format(new Date(e.at)) === today).length;
  $("#daily").innerHTML = 'Завершено сегодня <b>+' + gain + '</b>';
  const trend = $("#trend");
  trend.hidden = !items.length;
  if (!items.length) return;
  const first = Date.parse(items[0].at);
  const span = Math.max(1, Date.parse(items.at(-1).at) - first);
  const path = items.map((event, index) => {
    const x = span === 1 ? 292 : 8 + 284 * (Date.parse(event.at) - first) / span;
    return "H" + x.toFixed(1) + "V" + (54 - 46 * (index + 1) / items.length).toFixed(1);
  }).join("");
  trend.innerHTML = `<svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="coal" x2="0" y2="1"><stop stop-color="#ffa834" stop-opacity=".42"/><stop offset="1" stop-color="#f9a63a" stop-opacity="0"/></linearGradient></defs>
    <path d="M0 12H300 M0 33H300 M0 54H300" stroke="#aabdce30" stroke-dasharray="3 5"/>
    <path d="M1 54${path}V60H1Z" fill="url(#coal)"/>
    <path d="M1 54${path}" stroke="#ffc073" stroke-width="2" fill="none"/>
    <circle cx="292" cy="8" r="4" fill="#ffe5aa"/></svg>
    <span>История работы</span><b>${items.length} из ${data.tasks.length}  ›</b>`;
}

function drawStages(data) {
  const node = $("#stages");
  node.innerHTML = data.phases.map(p => {
    const count = completed(p.tasks);
    const active = p.tasks.some(t => t.status === "active" || t.status === "review");
    const state = count === p.tasks.length ? "finished" : active ? "working" : "";
    const label = esc(p.id + " · " + p.name + " · " + count + " из " + p.tasks.length);
    return `<button data-modal="roadmap" data-phase="${esc(p.id)}" class="${state}" aria-label="${label}" title="${label}">
      <b>${esc(p.id)}</b><span>${count}/${p.tasks.length}</span>
      <i style="--value:${100 * count / p.tasks.length}%"></i></button>`;
  }).join("");
  node.hidden = false;
  const delivery = $("#delivery");
  delivery.hidden = !data.build;
  if (data.build) delivery.innerHTML = `<button data-modal="launcher"><em>В лаунчере</em><b>${esc(data.build.version)}  ›</b></button><p>${esc(data.build.title)}</p>`;
}

let range = "all", shot = 0;

function when(iso) {
  const minutes = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (minutes < 0 || minutes >= 1440) return formatDate.format(new Date(iso));
  return minutes === 0 ? "только что" : minutes < 60 ? minutes + " мин назад" : Math.floor(minutes / 60) + " ч назад";
}

function drawWork(data) {
  const done = milestones(data);
  const day = offset => moscowDay.format(new Date(Date.now() - offset * 86400000));
  const today = done.filter(e => moscowDay.format(new Date(e.at)) === day(0)).reverse();
  $("#today").innerHTML = today.length
    ? `<p>${esc(today[0].text)}</p><button class="more" data-modal="today">Все за день · ${today.length}　›</button>`
    : '<p class="empty">Пока нет завершённых задач</p>';
  const selected = new Set(done.filter(e => range === "all" || moscowDay.format(new Date(e.at)) === day(Number(range))).map(e => e.task));
  document.querySelectorAll("[data-range]").forEach(b => b.setAttribute("aria-pressed", b.dataset.range === range));
  $("#areas").innerHTML = data.areas.map((name,i) => {
    const group = data.tasks.filter(t => t.area === name);
    const n = group.filter(t => selected.has(t.id)).length;
    const value = range === "all" ? Math.round(100*n/group.length) : Math.round(100*n/(selected.size || 1));
    return `<div class="area">${glyph(["code","swords","box","sound"][i])}
      <span>${esc(name)} <small>${n}${range === "all" ? " / " + group.length : ""}</small></span>
      <b>${value}%</b><div class="segments" style="--fill:${value}%;--steps:${range === "all" ? group.length : (selected.size||1)}"></div></div>`;
  }).join("") + `<small class="legend">${range === "all" ? "Выполнено от плана по каждому направлению" : "Доля выполненных задач за день · всего " + selected.size}</small>`;
  $("#queue").innerHTML = ["active","review","planned"].map(key => esc(key === "planned" ? "Впереди" : data.statuses[key]) +
    " <b>" + data.tasks.filter(t => t.status === key).length + "</b>").join(" · ");
  $("#gallery").innerHTML = data.gallery.slice(0,3).map((photo,i) =>
    `<button data-modal="gallery" data-photo="${i}" aria-label="${esc(photo.title)}"><img src="${esc(photo.image)}" alt=""></button>`).join("");
}

function showPhoto() {
  const all = current.gallery;
  shot = (shot + all.length) % all.length;
  const photo = all[shot];
  $("#modal-title").textContent = photo.title;
  $("#content").innerHTML = `<img class="capture" src="${esc(photo.image)}" alt="${esc(photo.title)}"><p>${esc(photo.caption)}</p>
    <div class="gallery-controls"><button data-move="-1">‹ Назад</button><span>${shot+1} / ${all.length}</span><button data-move="1">Далее ›</button></div>`;
}

function drawHighlights(data) {
  $("#headlines").innerHTML = '<h2><button data-modal="highlights">Крупные изменения　›</button></h2>' +
    data.highlights.slice(0,3).map((item,i) =>
      `<button class="headline" data-modal="highlights" data-post="${i}"><img src="${esc(item.image)}" alt=""><span><em>${esc(item.version)}</em>${esc(item.title)}</span></button>`).join("");
}

function render(data) {
  hideTip();
  drawStages(data);
  drawHighlights(data);
  drawHistory(data);
  const { tasks, forms, statuses } = data;
  const list = [...forms.values()];
  document.title = data.title + " · Дневник разработки";
  $("#brand").textContent = data.title;
  $("#percent").innerHTML = percent(tasks, 2) + " <small>%</small>";
  $("#total").max = tasks.length;
  $("#total").value = completed(tasks);
  $("#remaining").innerHTML = 'Осталось задач <b>' + (tasks.length - completed(tasks)) + '</b>';
  $("#count").textContent = ": сделано " + completed(list) + " из " + list.length;
  drawWork(data);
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
      ? group.map(t => `<button class="work" data-modal="roadmap" data-phase="${esc(t.id.split(".")[0])}"><em>${esc(t.id)}</em> ${esc(t.name)}</button>`).join("")
      : `<p class="empty">${message}</p>` + (next ? `<button class="next" data-modal="roadmap" data-phase="${esc(next.id.split(".")[0])}"><em>Далее · ${esc(next.id)} <span>›</span></em>${esc(next.name)}</button>` : "");
  }
  $("#events").innerHTML = data.events.slice(0, 5).map(event =>
    `<li><time>${when(event.at)}${event.task ? " · " + esc(event.task) : ""}</time>${esc(event.text)}</li>`
  ).join("") || '<li>Пока нет событий</li>';
  $("main").hidden = $("footer").hidden = false;
}

function fillModal(kind, phaseId) {
  dialog.classList.toggle("photos",kind === "gallery" || kind === "highlights");
  if (kind === "highlights") {
    $("#modal-title").textContent = "Крупные изменения";
    $("#content").innerHTML = current.highlights.map((item,i) =>
      `<article class="release" id="post-${i}">
        <img src="${esc(item.image)}" alt="${esc(item.title)}">
        <div><em>${esc(item.version)}</em><h3>${esc(item.title)}</h3>
        <p>${esc(item.summary)}</p><strong>Что проверить</strong><p>${esc(item.try)}</p></div>
      </article>`).join("");
    return;
  }
  if (kind === "gallery") { showPhoto(); return; }
  if (kind === "journal" || kind === "today") {
    $("#modal-title").textContent = kind === "today" ? "Сегодня в игре" : "Все события";
    const entries = kind === "today" ? milestones(current).filter(e => moscowDay.format(new Date(e.at)) === moscowDay.format(new Date())).reverse() : current.events;
    $("#content").innerHTML = entries.map(e => `<article class="milestone"><time>${formatDate.format(new Date(e.at))} · ${esc(e.task || "Выпуск")}</time><p>${esc(e.text)}</p></article>`).join("");
    return;
  }
  if (kind === "history") {
    $("#modal-title").textContent = "История работы";
    const items = milestones(current);
    $("#content").innerHTML = items.map((e, i) => `<article class="milestone"><time>${formatDate.format(new Date(e.at))} · ${esc(e.task)}</time>
      <strong>${i+1} / ${current.tasks.length}</strong><p>${esc(e.text)}</p></article>`).reverse().join("");
    return;
  }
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
  const period = e.target.closest("[data-range]");
  if (period && current) { range = period.dataset.range; drawWork(current); return; }
  const move = e.target.closest("[data-move]");
  if (move) {
    shot += Number(move.dataset.move);
    showPhoto();
    $("#content button[data-move='" + move.dataset.move + "']").focus();
    return;
  }
  const action = e.target.closest("[data-modal]");
  if (action) {
    openModal = action.dataset.modal;
    shot = Number(action.dataset.photo || 0);
    $("#content").innerHTML = "";
    fillModal(openModal, action.dataset.phase);
    dialog.showModal();
    if (action.dataset.post) {
      const post = document.getElementById("post-" + action.dataset.post);
      if (post) dialog.scrollTop = post.offsetTop - $(".dialog-head").offsetHeight;
    }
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
    drawHistory(current);
    drawWork(current);
    $("#stamp").textContent = "Обновлено · " + when(current.updatedAt);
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
