const STORAGE_KEY = "focusflow-planner-v1";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const statusOptions = [
  { value: "planned", label: "Planned" },
  { value: "in-progress", label: "In Progress" },
  { value: "done", label: "Done" },
];

const presetModes = {
  focus: { focusMinutes: 25, breakMinutes: 5, label: "Focus session" },
  deep: { focusMinutes: 50, breakMinutes: 10, label: "Deep work" },
};

const defaultTasks = [
  {
    id: crypto.randomUUID(),
    name: "Morning revision",
    day: "Mon",
    start: "09:00",
    end: "10:00",
    status: "planned",
    notes: "Physics formulas",
    done: false,
  },
  {
    id: crypto.randomUUID(),
    name: "Project build sprint",
    day: "Tue",
    start: "14:00",
    end: "15:30",
    status: "in-progress",
    notes: "UI polishing",
    done: false,
  },
];

let state = loadState();
let timerInterval = null;

const taskForm = document.getElementById("taskForm");
const taskTableBody = document.getElementById("taskTableBody");
const filterDay = document.getElementById("filterDay");
const filterStatus = document.getElementById("filterStatus");
const daySelect = document.getElementById("daySelect");
const clearCompletedBtn = document.getElementById("clearCompletedBtn");
const batteryFill = document.getElementById("batteryFill");
const batteryPercent = document.getElementById("batteryPercent");
const batteryMessage = document.getElementById("batteryMessage");
const batteryRatio = document.getElementById("batteryRatio");
const timerDisplay = document.getElementById("timerDisplay");
const timerModeLabel = document.getElementById("timerModeLabel");
const activeTaskLabel = document.getElementById("activeTaskLabel");
const startTimerBtn = document.getElementById("startTimerBtn");
const pauseTimerBtn = document.getElementById("pauseTimerBtn");
const resetTimerBtn = document.getElementById("resetTimerBtn");
const presetButtons = document.querySelectorAll(".preset-button");
const customTimerFields = document.getElementById("customTimerFields");
const customFocus = document.getElementById("customFocus");
const customBreak = document.getElementById("customBreak");
const totalTasksStat = document.getElementById("totalTasksStat");
const completedTasksStat = document.getElementById("completedTasksStat");
const focusRoundsStat = document.getElementById("focusRoundsStat");
const todayLabel = document.getElementById("todayLabel");

init();

function init() {
  populateDayOptions();
  seedFormDefaults();
  updateTodayLabel();
  attachEvents();
  state.timer.isRunning = false;
  syncTimerWithMode();
  render();
}

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);

  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      return {
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaultTasks,
        filters: {
          day: parsed.filters?.day ?? "all",
          status: parsed.filters?.status ?? "all",
        },
        timer: {
          selectedTaskId: parsed.timer?.selectedTaskId ?? null,
          mode: parsed.timer?.mode ?? "focus",
          phase: parsed.timer?.phase ?? "focus",
          remainingSeconds: parsed.timer?.remainingSeconds ?? 25 * 60,
          isRunning: false,
          focusRounds: parsed.timer?.focusRounds ?? 0,
          customFocus: parsed.timer?.customFocus ?? 30,
          customBreak: parsed.timer?.customBreak ?? 8,
        },
      };
    } catch (_error) {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  return {
    tasks: defaultTasks,
    filters: {
      day: "all",
      status: "all",
    },
    timer: {
      selectedTaskId: null,
      mode: "focus",
      phase: "focus",
      remainingSeconds: 25 * 60,
      isRunning: false,
      focusRounds: 0,
      customFocus: 30,
      customBreak: 8,
    },
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function populateDayOptions() {
  const dayMarkup = days
    .map((day) => `<option value="${day}">${day}</option>`)
    .join("");

  daySelect.innerHTML = dayMarkup;
  filterDay.innerHTML = `<option value="all">All days</option>${dayMarkup}`;
  filterDay.value = state.filters.day;
  filterStatus.value = state.filters.status;
}

function seedFormDefaults() {
  const now = new Date();
  const dayIndex = now.getDay();
  const mappedIndex = dayIndex === 0 ? 6 : dayIndex - 1;
  const nextHour = String((now.getHours() + 1) % 24).padStart(2, "0");
  const followingHour = String((now.getHours() + 2) % 24).padStart(2, "0");

  daySelect.value = days[mappedIndex];
  document.getElementById("startTime").value = `${nextHour}:00`;
  document.getElementById("endTime").value = `${followingHour}:00`;
}

function updateTodayLabel() {
  todayLabel.textContent = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(new Date());
}

function attachEvents() {
  taskForm.addEventListener("submit", onAddTask);
  filterDay.addEventListener("change", (event) => {
    state.filters.day = event.target.value;
    saveState();
    renderTasks();
  });
  filterStatus.addEventListener("change", (event) => {
    state.filters.status = event.target.value;
    saveState();
    renderTasks();
  });
  clearCompletedBtn.addEventListener("click", clearCompletedTasks);
  startTimerBtn.addEventListener("click", startTimer);
  pauseTimerBtn.addEventListener("click", pauseTimer);
  resetTimerBtn.addEventListener("click", resetTimer);

  presetButtons.forEach((button) => {
    button.addEventListener("click", () => setTimerMode(button.dataset.mode));
  });

  customFocus.addEventListener("input", onCustomTimerChange);
  customBreak.addEventListener("input", onCustomTimerChange);
}

function onAddTask(event) {
  event.preventDefault();

  const formData = new FormData(taskForm);
  const start = formData.get("startTime");
  const end = formData.get("endTime");

  if (start >= end) {
    window.alert("End time should be after start time.");
    return;
  }

  state.tasks.unshift({
    id: crypto.randomUUID(),
    name: String(formData.get("taskName")).trim(),
    day: String(formData.get("daySelect")),
    start: String(start),
    end: String(end),
    status: "planned",
    notes: String(formData.get("taskNotes")).trim(),
    done: false,
  });

  taskForm.reset();
  seedFormDefaults();
  saveState();
  render();
}

function render() {
  renderTasks();
  renderBattery();
  renderTimer();
  renderStats();
}

function renderTasks() {
  const filteredTasks = state.tasks.filter((task) => {
    const dayMatch = state.filters.day === "all" || task.day === state.filters.day;
    const statusMatch =
      state.filters.status === "all" || task.status === state.filters.status;

    return dayMatch && statusMatch;
  });

  if (!filteredTasks.length) {
    taskTableBody.innerHTML = `
      <tr>
        <td colspan="9" class="empty-state">
          No tasks match this filter yet. Add one above to get started.
        </td>
      </tr>
    `;
    return;
  }

  taskTableBody.innerHTML = filteredTasks
    .map((task) => {
      const selected = state.timer.selectedTaskId === task.id;
      return `
        <tr data-task-id="${task.id}">
          <td class="checkbox-cell">
            <input type="checkbox" ${task.done ? "checked" : ""} data-action="toggle-done" />
          </td>
          <td class="task-name">${escapeHtml(task.name)}</td>
          <td>
            <select class="day-select" data-action="day">
              ${days
                .map(
                  (day) =>
                    `<option value="${day}" ${day === task.day ? "selected" : ""}>${day}</option>`
                )
                .join("")}
            </select>
          </td>
          <td>
            <input class="time-input" type="time" value="${task.start}" data-action="start" />
          </td>
          <td>
            <input class="time-input" type="time" value="${task.end}" data-action="end" />
          </td>
          <td>
            <select class="status-select status-pill status-${task.status}" data-action="status">
              ${statusOptions
                .map(
                  (option) =>
                    `<option value="${option.value}" ${
                      option.value === task.status ? "selected" : ""
                    }>${option.label}</option>`
                )
                .join("")}
            </select>
          </td>
          <td>
            <input
              class="notes-input"
              type="text"
              value="${escapeHtml(task.notes)}"
              placeholder="Add notes..."
              data-action="notes"
            />
          </td>
          <td>
            <button class="ghost-button table-action" type="button" data-action="focus">
              ${selected ? "Selected" : "Focus"}
            </button>
          </td>
          <td>
            <button class="icon-button" type="button" data-action="delete">X</button>
          </td>
        </tr>
      `;
    })
    .join("");

  taskTableBody.querySelectorAll("tr").forEach((row) => {
    row.addEventListener("change", onTaskRowChange);
    row.addEventListener("click", onTaskRowClick);
  });
}

function onTaskRowChange(event) {
  const row = event.currentTarget;
  const taskId = row.dataset.taskId;
  const action = event.target.dataset.action;

  if (!action) {
    return;
  }

  const task = state.tasks.find((item) => item.id === taskId);
  if (!task) {
    return;
  }

  if (action === "toggle-done") {
    task.done = event.target.checked;
    task.status = task.done ? "done" : "planned";
  }

  if (action === "day") {
    task.day = event.target.value;
  }

  if (action === "start") {
    if (event.target.value >= task.end) {
      event.target.value = task.start;
      window.alert("Start time should be before end time.");
      return;
    }

    task.start = event.target.value;
  }

  if (action === "end") {
    if (event.target.value <= task.start) {
      event.target.value = task.end;
      window.alert("End time should be after start time.");
      return;
    }

    task.end = event.target.value;
  }

  if (action === "status") {
    task.status = event.target.value;
    task.done = task.status === "done";
  }

  if (action === "notes") {
    task.notes = event.target.value;
  }

  saveState();
  render();
}

function onTaskRowClick(event) {
  const row = event.currentTarget;
  const taskId = row.dataset.taskId;
  const action = event.target.dataset.action;

  if (action === "focus") {
    state.timer.selectedTaskId = taskId;
    saveState();
    renderTimer();
    renderTasks();
  }

  if (action === "delete") {
    if (state.timer.selectedTaskId === taskId) {
      state.timer.selectedTaskId = null;
    }

    state.tasks = state.tasks.filter((task) => task.id !== taskId);
    saveState();
    render();
  }
}

function clearCompletedTasks() {
  state.tasks = state.tasks.filter((task) => !task.done);
  if (!state.tasks.some((task) => task.id === state.timer.selectedTaskId)) {
    state.timer.selectedTaskId = null;
  }
  saveState();
  render();
}

function setTimerMode(mode) {
  state.timer.mode = mode;
  state.timer.phase = "focus";

  presetButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });

  customTimerFields.classList.toggle("hidden", mode !== "custom");
  syncTimerWithMode();
  saveState();
  renderTimer();
}

function onCustomTimerChange() {
  state.timer.customFocus = clampNumber(Number(customFocus.value), 1, 120, 30);
  state.timer.customBreak = clampNumber(Number(customBreak.value), 1, 60, 8);

  if (state.timer.mode === "custom") {
    syncTimerWithMode();
    saveState();
    renderTimer();
  }
}

function syncTimerWithMode() {
  pauseTimer();

  customFocus.value = state.timer.customFocus;
  customBreak.value = state.timer.customBreak;

  const focusMinutes = getFocusMinutes();
  state.timer.remainingSeconds = focusMinutes * 60;
  timerModeLabel.textContent = getModeLabel();
}

function getFocusMinutes() {
  if (state.timer.mode === "custom") {
    return state.timer.customFocus;
  }

  return presetModes[state.timer.mode].focusMinutes;
}

function getBreakMinutes() {
  if (state.timer.mode === "custom") {
    return state.timer.customBreak;
  }

  return presetModes[state.timer.mode].breakMinutes;
}

function getModeLabel() {
  if (state.timer.phase === "break") {
    return "Break time";
  }

  if (state.timer.mode === "custom") {
    return "Custom session";
  }

  return presetModes[state.timer.mode].label;
}

function startTimer() {
  if (timerInterval) {
    return;
  }

  state.timer.isRunning = true;
  timerInterval = window.setInterval(() => {
    state.timer.remainingSeconds -= 1;

    if (state.timer.remainingSeconds <= 0) {
      advanceTimerPhase();
    }

    saveState();
    renderTimer();
  }, 1000);
}

function pauseTimer() {
  state.timer.isRunning = false;
  if (timerInterval) {
    window.clearInterval(timerInterval);
    timerInterval = null;
  }
}

function resetTimer() {
  pauseTimer();
  state.timer.phase = "focus";
  state.timer.remainingSeconds = getFocusMinutes() * 60;
  saveState();
  renderTimer();
}

function advanceTimerPhase() {
  if (state.timer.phase === "focus") {
    state.timer.phase = "break";
    state.timer.remainingSeconds = getBreakMinutes() * 60;
    state.timer.focusRounds += 1;
  } else {
    state.timer.phase = "focus";
    state.timer.remainingSeconds = getFocusMinutes() * 60;
  }
}

function renderTimer() {
  const minutes = Math.floor(state.timer.remainingSeconds / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (state.timer.remainingSeconds % 60).toString().padStart(2, "0");

  timerDisplay.textContent = `${minutes}:${seconds}`;
  timerModeLabel.textContent = getModeLabel();

  const activeTask = state.tasks.find((task) => task.id === state.timer.selectedTaskId);
  activeTaskLabel.textContent = activeTask
    ? `Linked to: ${activeTask.name}`
    : "No task selected";

  customTimerFields.classList.toggle("hidden", state.timer.mode !== "custom");
  presetButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === state.timer.mode);
  });
}

function renderStats() {
  const completedCount = state.tasks.filter((task) => task.done).length;

  totalTasksStat.textContent = String(state.tasks.length);
  completedTasksStat.textContent = String(completedCount);
  focusRoundsStat.textContent = String(state.timer.focusRounds);
}

function renderBattery() {
  const totalTasks = state.tasks.length;
  const completedTasks = state.tasks.filter((task) => task.done).length;
  const percent = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

  batteryFill.style.width = `${percent}%`;
  batteryPercent.textContent = `${percent}%`;
  batteryRatio.textContent = `${completedTasks} of ${totalTasks} tasks completed`;
  batteryMessage.textContent = getBatteryMessage(percent, totalTasks);
}

function getBatteryMessage(percent, totalTasks) {
  if (totalTasks === 0) {
    return "Add tasks to begin charging your productivity battery.";
  }

  if (percent === 100) {
    return "Battery full. Every task is completed.";
  }

  if (percent >= 75) {
    return "High charge. You're very close to finishing everything.";
  }

  if (percent >= 40) {
    return "Nice momentum. Keep completing tasks to power it up.";
  }

  if (percent > 0) {
    return "Battery is charging. A few more completed tasks will boost it fast.";
  }

  return "Start completing tasks to charge your day.";
}

function clampNumber(value, min, max, fallback) {
  if (Number.isNaN(value)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, value));
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
