const TODAY = "2026-12-21";
const wraps = [...document.querySelectorAll("[data-wrap]")];
const listView = document.getElementById("list-view");
const calendarView = document.getElementById("calendar-view");
const search = document.getElementById("search");
const resultCount = document.getElementById("result-count");
const sheet = document.getElementById("filter-sheet");
const backdrop = document.getElementById("filter-backdrop");

const state = {
  view: "grid",
  chip: "upcoming",
  query: "",
  when: "upcoming",
  region: "",
  country: "",
  attendance: "",
  discount: "",
  speaker: "",
  month: new Date("2027-01-01T00:00:00"),
};

function matches(el) {
  const hay = `${el.dataset.name} ${el.dataset.country} ${el.querySelector(".meta")?.textContent || ""} ${el.dataset.speakers}`.toLowerCase();
  if (state.query && !hay.includes(state.query)) return false;
  if (state.when === "upcoming" && el.dataset.upcoming !== "1") return false;
  if (state.when === "past" && el.dataset.upcoming === "1") return false;
  if (state.region && el.dataset.region !== state.region) return false;
  if (state.country && el.dataset.country !== state.country) return false;
  if (state.attendance && el.dataset.attendance !== state.attendance) return false;
  if (state.discount && el.dataset.discount !== "1") return false;
  if (state.speaker && !(el.dataset.speakers || "").toLowerCase().includes(state.speaker)) return false;
  if (state.chip === "discount" && el.dataset.discount !== "1") return false;
  if (state.chip === "usa" && el.dataset.region !== "usa") return false;
  if (state.chip === "europe" && el.dataset.region !== "europe") return false;
  if (state.chip === "2027" && !(el.dataset.start || "").startsWith("2027")) return false;
  if (state.chip === "past" && el.dataset.upcoming === "1") return false;
  if (state.chip === "upcoming" && el.dataset.upcoming !== "1") return false;
  return true;
}

function apply() {
  let visible = 0;
  wraps.forEach((el) => {
    const show = matches(el);
    el.hidden = !show;
    if (show) visible += 1;
  });
  const showAds = !state.query && !state.region && !state.country && !state.attendance && !state.discount && !state.speaker && (state.chip === "upcoming" || state.chip === "2027") && state.when === "upcoming";
  document.querySelectorAll("[data-ad-slot]").forEach((el) => {
    el.hidden = !showAds;
  });
  if (resultCount) resultCount.textContent = `${visible} conference${visible === 1 ? "" : "s"}`;
  if (state.view === "calendar") renderCalendar();
}

function setView(view) {
  state.view = view;
  document.querySelectorAll("[data-view]").forEach((btn) => btn.classList.toggle("active", btn.dataset.view === view));
  if (listView) {
    listView.hidden = view === "calendar";
    listView.classList.toggle("card-grid", view === "grid");
    listView.classList.toggle("card-list", view !== "grid");
  }
  if (calendarView) calendarView.hidden = view !== "calendar";
  if (view === "calendar") renderCalendar();
}

function openFilters(open) {
  sheet?.classList.toggle("open", open);
  backdrop?.classList.toggle("open", open);
}

function copyCode(code, btn) {
  navigator.clipboard?.writeText(code).then(() => {
    const original = btn.textContent;
    btn.textContent = "Copied";
    setTimeout(() => { btn.textContent = original; }, 1200);
  }).catch(() => {});
}

function monthLabel(date) {
  return date.toLocaleString("en-US", { month: "long", year: "numeric" });
}

function iso(date) {
  return date.toISOString().slice(0, 10);
}

function renderCalendar() {
  const data = JSON.parse(document.getElementById("calendar-data")?.textContent || "[]");
  const visibleSlugs = new Set(
    wraps.filter((el) => !el.hidden).map((el) => el.querySelector("[data-slug]")?.dataset.slug)
  );
  const events = data.filter((event) => event.startDate && event.endDate && event.datePrecision === "day" && visibleSlugs.has(event.path.split("/").pop().replace(".html", "")));
  const year = state.month.getFullYear();
  const month = state.month.getMonth();
  const first = new Date(year, month, 1);
  const startPad = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const label = document.getElementById("cal-label");
  const dow = document.getElementById("cal-dow");
  const days = document.getElementById("cal-days");
  if (label) label.textContent = monthLabel(state.month);
  if (dow) {
    dow.innerHTML = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<div class="cal-dow">${d}</div>`).join("");
  }
  if (!days) return;

  const cells = [];
  for (let i = 0; i < startPad; i += 1) cells.push({ muted: true, date: null });
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ muted: false, date: new Date(year, month, day) });
  }
  while (cells.length % 7) cells.push({ muted: true, date: null });

  days.innerHTML = cells.map((cell) => {
    if (!cell.date) return `<div class="cal-day muted"></div>`;
    const key = iso(cell.date);
    const dayEvents = events.filter((event) => event.startDate <= key && event.endDate >= key);
    const conflict = dayEvents.length > 1;
    const bars = dayEvents.slice(0, 3).map((event, index) => {
      const start = event.startDate === key || cell.date.getDay() === 0 || cell.date.getDate() === 1;
      const labelText = start ? event.name : "";
      return `<a class="cal-bar ${index % 2 ? "alt" : ""} ${conflict ? "conflict" : ""}" href="${event.path}" title="${event.name}">${labelText}</a>`;
    }).join("");
    return `<div class="cal-day"><div class="num">${cell.date.getDate()}</div><div class="cal-bars">${bars}</div></div>`;
  }).join("");
}

document.querySelectorAll("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => setView(btn.dataset.view));
});
document.querySelectorAll("[data-chip]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.chip = btn.dataset.chip;
    document.querySelectorAll("[data-chip]").forEach((chip) => chip.classList.toggle("active", chip === btn));
    if (state.chip === "past") state.when = "past";
    else if (state.chip === "all") state.when = "all";
    else state.when = "upcoming";
    const when = document.getElementById("filter-when");
    if (when) when.value = state.when;
    apply();
  });
});
search?.addEventListener("input", () => {
  state.query = search.value.trim().toLowerCase();
  apply();
});
document.getElementById("open-filters")?.addEventListener("click", () => openFilters(true));
document.getElementById("close-filters")?.addEventListener("click", () => openFilters(false));
backdrop?.addEventListener("click", () => openFilters(false));
["filter-when", "filter-region", "filter-country", "filter-attendance", "filter-discount"].forEach((id) => {
  document.getElementById(id)?.addEventListener("change", (event) => {
    const value = event.target.value;
    if (id === "filter-when") state.when = value;
    if (id === "filter-region") state.region = value;
    if (id === "filter-country") state.country = value;
    if (id === "filter-attendance") state.attendance = value;
    if (id === "filter-discount") state.discount = value;
    apply();
  });
});
document.getElementById("filter-speaker")?.addEventListener("input", (event) => {
  state.speaker = event.target.value.trim().toLowerCase();
  apply();
});
document.getElementById("reset-filters")?.addEventListener("click", () => {
  Object.assign(state, { chip: "upcoming", query: "", when: "upcoming", region: "", country: "", attendance: "", discount: "", speaker: "" });
  if (search) search.value = "";
  document.querySelectorAll("[data-chip]").forEach((chip) => chip.classList.toggle("active", chip.dataset.chip === "upcoming"));
  ["filter-region", "filter-country", "filter-attendance", "filter-discount", "filter-speaker"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  const when = document.getElementById("filter-when");
  if (when) when.value = "upcoming";
  apply();
});
document.getElementById("cal-prev")?.addEventListener("click", () => {
  state.month = new Date(state.month.getFullYear(), state.month.getMonth() - 1, 1);
  renderCalendar();
});
document.getElementById("cal-next")?.addEventListener("click", () => {
  state.month = new Date(state.month.getFullYear(), state.month.getMonth() + 1, 1);
  renderCalendar();
});
document.body.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-copy]");
  if (btn) copyCode(btn.dataset.copy, btn);
});

const params = new URLSearchParams(location.search);
if (params.get("search") && search) {
  search.value = params.get("search");
  state.query = search.value.trim().toLowerCase();
}
if (params.get("view") === "calendar" || params.get("view") === "grid") {
  setView(params.get("view"));
}
apply();
