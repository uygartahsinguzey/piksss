const STORAGE_KEY = "berna-v7.1-state";

const DEFAULT_TASK_TEMPLATES = [
  { title: "Psikoloji makalesi oku 🧠", minutes: 25 },
  { title: "Staj raporu yaz 📖", minutes: 25 },
  { title: "Almanca kelime çalış ✏️", minutes: 25 },
  { title: "Spor yap 💪", minutes: 25 }
];

function createDefaultTasks() {
  return DEFAULT_TASK_TEMPLATES.map(task => ({
    id: crypto.randomUUID(),
    title: task.title,
    minutes: task.minutes,
    done: false
  }));
}

function getDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function clampMinutes(value) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) return 25;
  return Math.min(180, Math.max(1, number));
}

function cloneTasks(tasks) {
  return tasks.map(task => ({
    id: task.id || crypto.randomUUID(),
    title: String(task.title || "Görev"),
    minutes: clampMinutes(task.minutes || 25),
    done: Boolean(task.done)
  }));
}

const initialState = {
  coins: 125,
  xp: 0,
  level: 1,
  pomodoros: 0,
  focusMinutes: 25,
  activeSessionMinutes: 25,
  remainingSeconds: 25 * 60,
  timerRunning: false,
  soundEnabled: true,
  dayStarted: false,
  currentDate: getDateKey(),
  tasks: createDefaultTasks(),
  ownedItems: [],
  history: {}
};

const shopItems = [
  { id: "wallpaper", name: "Duvar Kağıdı", price: 250, image: "./wallpaper.png" },
  { id: "floor", name: "Zemin", price: 300, image: "./floor.png" },
  { id: "window", name: "Pencere", price: 400, image: "./window.png" },
  { id: "bed", name: "Yatak", price: 550, image: "./bed.png" },
  { id: "rug", name: "Halı", price: 220, image: "./rug.png" },
  { id: "plant", name: "Bitki", price: 180, image: "./plant.png" },
  { id: "shelf", name: "Raf", price: 450, image: "./shelf.png" },
  { id: "lamp", name: "Lamba", price: 300, image: "./lamp.png" },
  { id: "toy", name: "Oyuncak", price: 260, image: "./toy.png" }
];

let state = loadState();
let timerInterval = null;

function ensureHistoryRecord(targetState, dateKey) {
  if (!targetState.history || typeof targetState.history !== "object" || Array.isArray(targetState.history)) {
    targetState.history = {};
  }

  if (!targetState.history[dateKey]) {
    targetState.history[dateKey] = {
      date: dateKey,
      totalMinutes: 0,
      pomodoros: 0,
      tasks: []
    };
  }

  const record = targetState.history[dateKey];
  record.date = dateKey;
  record.totalMinutes = Math.max(0, Number(record.totalMinutes) || 0);
  record.pomodoros = Math.max(0, Number(record.pomodoros) || 0);
  record.tasks = Array.isArray(record.tasks) ? cloneTasks(record.tasks) : [];
  return record;
}

function syncTasksToHistory(targetState = state, dateKey = targetState.currentDate) {
  const record = ensureHistoryRecord(targetState, dateKey);
  record.tasks = cloneTasks(targetState.tasks || []);
}

function loadState() {
  const base = structuredClone(initialState);

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== "object") {
      syncTasksToHistory(base, base.currentDate);
      return base;
    }

    const merged = {
      ...base,
      ...saved,
      tasks: Array.isArray(saved.tasks) && saved.tasks.length ? cloneTasks(saved.tasks) : createDefaultTasks(),
      ownedItems: Array.isArray(saved.ownedItems) ? saved.ownedItems.filter(Boolean) : [],
      history: saved.history && typeof saved.history === "object" && !Array.isArray(saved.history) ? saved.history : {}
    };

    merged.focusMinutes = clampMinutes(merged.focusMinutes);
    merged.activeSessionMinutes = clampMinutes(merged.activeSessionMinutes || merged.focusMinutes);
    merged.remainingSeconds = Math.max(0, Number(merged.remainingSeconds));
    if (!Number.isFinite(merged.remainingSeconds)) merged.remainingSeconds = merged.focusMinutes * 60;
    merged.timerRunning = false;
    merged.level = Math.floor((Number(merged.xp) || 0) / 100) + 1;
    merged.currentDate = typeof merged.currentDate === "string" ? merged.currentDate : getDateKey();

    const today = getDateKey();
    if (merged.currentDate !== today) {
      syncTasksToHistory(merged, merged.currentDate);
      merged.currentDate = today;
      merged.tasks = createDefaultTasks();
      merged.dayStarted = false;
      merged.remainingSeconds = merged.focusMinutes * 60;
      merged.activeSessionMinutes = merged.focusMinutes;
    }

    syncTasksToHistory(merged, today);
    return merged;
  } catch {
    syncTasksToHistory(base, base.currentDate);
    return base;
  }
}

function saveState() {
  syncTasksToHistory(state, state.currentDate);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function renderDate() {
  const formatter = new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    weekday: "long"
  });
  const text = formatter.format(new Date());
  document.getElementById("todayDate").textContent = text.charAt(0).toUpperCase() + text.slice(1);
}

function renderTasks() {
  const list = document.getElementById("taskList");
  list.innerHTML = "";

  state.tasks.forEach(task => {
    const row = document.createElement("label");
    row.className = `task-row${task.done ? " completed" : ""}`;
    row.innerHTML = `
      <input class="task-check" type="checkbox" ${task.done ? "checked" : ""} aria-label="${escapeHtml(task.title)} tamamlandı" />
      <span class="task-title">${escapeHtml(task.title)}</span>
      <span class="task-time">${task.minutes}dk</span>`;

    row.querySelector("input").addEventListener("change", event => {
      task.done = event.target.checked;
      saveState();
      renderTasks();
    });

    list.appendChild(row);
  });

  const completed = state.tasks.filter(task => task.done).length;
  const total = state.tasks.length;
  const percent = total ? Math.round((completed / total) * 100) : 0;
  document.getElementById("taskDone").textContent = completed;
  document.getElementById("taskTotal").textContent = total;
  document.getElementById("taskPercent").textContent = `${percent}%`;
  document.getElementById("taskProgress").style.width = `${percent}%`;
}

function renderTimer() {
  const minutes = Math.floor(state.remainingSeconds / 60).toString().padStart(2, "0");
  const seconds = Math.floor(state.remainingSeconds % 60).toString().padStart(2, "0");
  document.getElementById("timer").textContent = `${minutes}:${seconds}`;
  document.getElementById("timerButtonText").textContent = state.timerRunning
    ? "Duraklat"
    : (state.remainingSeconds === 0 ? "Yeniden" : "Başlat");
  document.getElementById("timerIcon").textContent = state.timerRunning ? "Ⅱ" : "▶";
}

function renderStats() {
  const xpInLevel = state.xp % 100;
  document.getElementById("topCoin").textContent = state.coins;
  document.getElementById("mikiXp").textContent = xpInLevel;
  document.getElementById("mikiLevel").textContent = state.level;
  document.getElementById("mikiProgress").style.width = `${xpInLevel}%`;
  document.getElementById("mikiStage").textContent = state.level >= 5 ? "Yetişkin" : state.level >= 3 ? "Genç" : "Yavru";
  document.getElementById("statLevel").textContent = state.level;
  document.getElementById("statXp").textContent = xpInLevel;
  document.getElementById("statCoin").textContent = state.coins;
  document.getElementById("statPomodoro").textContent = state.pomodoros;
}

function renderShop() {
  const grid = document.getElementById("shopGrid");
  grid.innerHTML = "";

  shopItems.forEach(item => {
    const owned = state.ownedItems.includes(item.id);
    const button = document.createElement("button");
    button.className = `shop-item${owned ? " owned" : ""}`;
    button.innerHTML = `
      <h3>${escapeHtml(item.name)}</h3>
      <img src="${item.image}" alt="${escapeHtml(item.name)}" />
      <span class="level">Seviye 1</span>
      <span class="price">${owned ? "Alındı" : item.price}</span>`;
    button.addEventListener("click", () => buyItem(item));
    grid.appendChild(button);
  });
}

function populateHistoryYears() {
  const select = document.getElementById("historyYear");
  const previous = select.value;
  const years = new Set([new Date().getFullYear()]);

  Object.keys(state.history).forEach(key => {
    const year = Number(key.slice(0, 4));
    if (Number.isInteger(year)) years.add(year);
  });

  select.innerHTML = [...years]
    .sort((a, b) => b - a)
    .map(year => `<option value="${year}">${year}</option>`)
    .join("");

  if ([...years].map(String).includes(previous)) {
    select.value = previous;
  } else {
    select.value = String(new Date().getFullYear());
  }
}

function formatHistoryDate(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const text = new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    weekday: "long"
  }).format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function renderHistory() {
  syncTasksToHistory(state, state.currentDate);
  const selectedYear = Number(document.getElementById("historyYear").value) || new Date().getFullYear();
  const entries = Object.entries(state.history)
    .filter(([dateKey]) => Number(dateKey.slice(0, 4)) === selectedYear)
    .sort(([a], [b]) => b.localeCompare(a));

  const totalMinutes = entries.reduce((sum, [, record]) => sum + (Number(record.totalMinutes) || 0), 0);
  const totalPomodoros = entries.reduce((sum, [, record]) => sum + (Number(record.pomodoros) || 0), 0);
  const activeDays = entries.filter(([, record]) => (Number(record.totalMinutes) || 0) > 0).length;

  document.getElementById("yearTotalMinutes").textContent = `${totalMinutes} dk`;
  document.getElementById("yearPomodoros").textContent = totalPomodoros;
  document.getElementById("yearActiveDays").textContent = activeDays;

  const container = document.getElementById("historyDays");
  if (!entries.length) {
    container.innerHTML = '<div class="history-empty">Bu yıl için henüz çalışma kaydı yok.</div>';
    return;
  }

  container.innerHTML = entries.map(([dateKey, record]) => {
    const tasks = Array.isArray(record.tasks) ? record.tasks : [];
    const done = tasks.filter(task => task.done).length;
    const taskRows = tasks.length
      ? tasks.map(task => `
          <li class="${task.done ? "done" : ""}">
            <span class="history-task-check">${task.done ? "✓" : "○"}</span>
            <span>${escapeHtml(task.title)}</span>
            <small>${task.minutes} dk</small>
          </li>`).join("")
      : '<li class="history-no-task">O gün yapılacak eklenmemiş.</li>';

    return `
      <details class="history-day-card" ${dateKey === state.currentDate ? "open" : ""}>
        <summary>
          <span class="history-day-date">${escapeHtml(formatHistoryDate(dateKey))}</span>
          <span class="history-day-meta">${Number(record.totalMinutes) || 0} dk · ${done}/${tasks.length} görev</span>
        </summary>
        <div class="history-day-content">
          <div class="history-day-session">🍅 ${Number(record.pomodoros) || 0} Pomodoro · ${Number(record.totalMinutes) || 0} dakika çalışma</div>
          <ul>${taskRows}</ul>
        </div>
      </details>`;
  }).join("");
}

function renderAll() {
  renderDate();
  renderTasks();
  renderTimer();
  renderStats();
  renderShop();
  document.getElementById("focusMinutes").value = String(state.focusMinutes);
  document.getElementById("soundEnabled").checked = state.soundEnabled;
  document.getElementById("startDayButton").disabled = state.dayStarted;
  document.getElementById("startDayButton").style.opacity = state.dayStarted ? ".62" : "1";
}

function toggleTimer() {
  if (state.remainingSeconds === 0) {
    state.remainingSeconds = state.focusMinutes * 60;
    state.activeSessionMinutes = state.focusMinutes;
  }

  if (!state.timerRunning && state.remainingSeconds === state.focusMinutes * 60) {
    state.activeSessionMinutes = state.focusMinutes;
  }

  state.timerRunning = !state.timerRunning;
  saveState();
  syncTimerInterval();
  renderTimer();
}

function syncTimerInterval() {
  clearInterval(timerInterval);
  timerInterval = null;
  if (!state.timerRunning) return;

  timerInterval = setInterval(() => {
    state.remainingSeconds -= 1;

    if (state.remainingSeconds <= 0) {
      state.remainingSeconds = 0;
      state.timerRunning = false;
      clearInterval(timerInterval);
      timerInterval = null;
      completePomodoro();
      return;
    }

    saveState();
    renderTimer();
  }, 1000);
}

function completePomodoro() {
  const completedMinutes = clampMinutes(state.activeSessionMinutes || state.focusMinutes);
  const record = ensureHistoryRecord(state, state.currentDate);
  record.totalMinutes += completedMinutes;
  record.pomodoros += 1;
  record.tasks = cloneTasks(state.tasks);

  state.pomodoros += 1;
  state.coins += 10;
  state.xp += 15;
  state.level = Math.floor(state.xp / 100) + 1;
  saveState();
  renderAll();
  showToast(`${completedMinutes} dakika tamamlandı: +15 XP, +10 coin`);
  showRoomStatus("Miki seninle gurur duyuyor ♥");
  if (state.soundEnabled) playCompletionSound();
}

function playCompletionSound() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(740, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + .25);
    gain.gain.setValueAtTime(.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(.16, ctx.currentTime + .03);
    gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + .45);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + .48);
  } catch {}
}

function buyItem(item) {
  if (state.ownedItems.includes(item.id)) {
    showToast(`${item.name} zaten sende`);
    showRoomStatus(`${item.name} odada kullanılıyor`);
    return;
  }

  if (state.coins < item.price) {
    showToast(`${item.name} için ${item.price - state.coins} coin daha gerekli`);
    return;
  }

  state.coins -= item.price;
  state.ownedItems.push(item.id);
  saveState();
  renderStats();
  renderShop();
  showToast(`${item.name} satın alındı`);
  showRoomStatus(`${item.name} odaya eklendi ✨`);
}

function startDay() {
  if (state.dayStarted) {
    showToast("Bugün Miki ile güne zaten başladın");
    return;
  }

  state.dayStarted = true;
  state.coins += 5;
  saveState();
  renderAll();
  showToast("Miki uyandı! Günlük +5 coin");
  showRoomStatus("Miki güne hazır ♥");
}

function saveTask() {
  const input = document.getElementById("newTaskTitle");
  const title = input.value.trim();
  const minutes = clampMinutes(document.getElementById("newTaskMinutes").value);

  if (!title) {
    input.focus();
    showToast("Görev adını yazmalısın");
    return;
  }

  state.tasks.push({ id: crypto.randomUUID(), title, minutes, done: false });
  input.value = "";
  saveState();
  renderTasks();
  closeModal("taskModal");
  showToast("Görev eklendi");
}

function saveSettings() {
  const input = document.getElementById("focusMinutes");
  const rawMinutes = Number(input.value);

  if (!Number.isFinite(rawMinutes) || rawMinutes < 1 || rawMinutes > 180) {
    input.focus();
    showToast("Süre 1 ile 180 dakika arasında olmalı");
    return;
  }

  const minutes = clampMinutes(rawMinutes);
  state.focusMinutes = minutes;
  state.activeSessionMinutes = minutes;
  state.remainingSeconds = minutes * 60;
  state.timerRunning = false;
  state.soundEnabled = document.getElementById("soundEnabled").checked;
  saveState();
  syncTimerInterval();
  renderTimer();
  closeModal("settingsModal");
  showToast(`Pomodoro süresi ${minutes} dakika olarak ayarlandı`);
}

function openHistory() {
  saveState();
  populateHistoryYears();
  renderHistory();
  openModal("historyModal");
}

function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
  document.body.classList.add("modal-open");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
  if (![...document.querySelectorAll(".modal-backdrop")].some(modal => !modal.classList.contains("hidden"))) {
    document.body.classList.remove("modal-open");
  }
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => toast.classList.remove("show"), 2200);
}

function showRoomStatus(message) {
  const status = document.getElementById("roomStatus");
  status.textContent = message;
  status.classList.add("show");
  clearTimeout(showRoomStatus.timeout);
  showRoomStatus.timeout = setTimeout(() => status.classList.remove("show"), 2600);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    '"': "&quot;"
  }[char]));
}

function setupNavigation() {
  document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".nav-item").forEach(item => item.classList.remove("active"));
      button.classList.add("active");

      if (button.dataset.action === "history") {
        openHistory();
        return;
      }

      const target = document.getElementById(button.dataset.target);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
}

renderAll();
saveState();
syncTimerInterval();
setupNavigation();
registerServiceWorker();

document.getElementById("timerButton").addEventListener("click", toggleTimer);
document.getElementById("settingsButton").addEventListener("click", () => openModal("settingsModal"));
document.getElementById("historyButton").addEventListener("click", openHistory);
document.getElementById("historyYear").addEventListener("change", renderHistory);
document.getElementById("addTaskButton").addEventListener("click", () => openModal("taskModal"));
document.getElementById("saveTaskButton").addEventListener("click", saveTask);
document.getElementById("saveSettingsButton").addEventListener("click", saveSettings);
document.getElementById("startDayButton").addEventListener("click", startDay);
document.getElementById("goStoreButton").addEventListener("click", () => document.getElementById("storeSection").scrollIntoView({ behavior: "smooth" }));
document.getElementById("coinPill").addEventListener("click", () => {
  document.getElementById("storeSection").scrollIntoView({ behavior: "smooth" });
  showToast("Coinlerini mağazada kullanabilirsin");
});
document.getElementById("brandButton").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

document.querySelectorAll("[data-minutes]").forEach(button => {
  button.addEventListener("click", () => {
    document.getElementById("focusMinutes").value = button.dataset.minutes;
  });
});

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => closeModal(button.dataset.close));
});

document.querySelectorAll(".modal-backdrop").forEach(backdrop => {
  backdrop.addEventListener("click", event => {
    if (event.target === backdrop) closeModal(backdrop.id);
  });
});

document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  const openModalElement = [...document.querySelectorAll(".modal-backdrop")].find(modal => !modal.classList.contains("hidden"));
  if (openModalElement) closeModal(openModalElement.id);
});

document.getElementById("newTaskTitle").addEventListener("keydown", event => {
  if (event.key === "Enter") saveTask();
});
