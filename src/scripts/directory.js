import { rankMatch, searchSortKey } from "../lib/search-rank.ts";

const TODAY = "2026-12-21";
const wraps = [...document.querySelectorAll("[data-wrap]")];
const listView = document.getElementById("list-view");
const originalDirectoryOrder = listView ? [...listView.children] : [];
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
  year: "",
  month: new Date("2027-01-01T00:00:00"),
};

function matches(el, options = {}) {
  const ignoreSchedule = options.ignoreSchedule === true;
  const hay = `${el.dataset.name} ${el.dataset.country} ${el.querySelector(".meta")?.textContent || ""} ${el.dataset.speakers}`.toLowerCase();
  if (state.query && !hay.includes(state.query)) return false;
  if (!ignoreSchedule) {
    if (state.when === "upcoming" && el.dataset.upcoming !== "1") return false;
    if (state.when === "past" && el.dataset.upcoming === "1") return false;
    if (state.chip === "2027" && !(el.dataset.start || "").startsWith("2027")) return false;
    if (state.chip === "past" && el.dataset.upcoming === "1") return false;
    if (state.chip === "upcoming" && el.dataset.upcoming !== "1") return false;
    if (state.chip === "recently-added" && el.dataset.upcoming !== "1") return false;
    if (state.year && el.dataset.startYear !== state.year) return false;
  }
  if (state.region && el.dataset.region !== state.region) return false;
  if (state.country && el.dataset.country !== state.country) return false;
  if (state.attendance && el.dataset.attendance !== state.attendance) return false;
  if (state.discount && el.dataset.discount !== "1") return false;
  if (state.speaker && !(el.dataset.speakers || "").toLowerCase().includes(state.speaker)) return false;
  if (state.chip === "discount" && el.dataset.discount !== "1") return false;
  if (state.chip === "usa" && el.dataset.region !== "usa") return false;
  if (state.chip === "europe" && el.dataset.region !== "europe") return false;
  return true;
}

function yearFilterView() {
  return state.chip === "past" || state.chip === "all" || state.when === "past" || state.when === "all";
}

function syncYearUi() {
  const yearView = yearFilterView();
  const showAllYears = state.chip === "all" || state.when === "all";
  const bar = document.getElementById("year-chips");
  if (bar) bar.hidden = !yearView;
  if (!yearView) state.year = "";
  document.querySelectorAll("#year-chips [data-year]").forEach((chip) => {
    if (chip.hasAttribute("data-year-all-only")) chip.hidden = !showAllYears;
    chip.classList.toggle("active", (chip.dataset.year || "") === state.year);
  });
  const select = document.getElementById("filter-year");
  if (select && select.value !== state.year) select.value = state.year;
}

function syncYearChart() {
  const chart = document.getElementById("year-chart");
  if (!chart) return;
  const visible = state.chip === "past" || state.chip === "all";
  const show2027 = state.chip === "all";
  chart.hidden = !visible;
  const plot = chart.querySelector(".year-chart-plot");
  if (plot) plot.style.gridTemplateColumns = show2027 ? "repeat(17, minmax(0, 1fr))" : "repeat(16, minmax(0, 1fr))";
  chart.querySelectorAll("[data-year-bar]").forEach((bar) => {
    const year = bar.dataset.yearBar || "";
    bar.hidden = !show2027 && year === "2027";
    const active = Boolean(state.year) && state.year === year;
    bar.classList.toggle("is-active", active);
    bar.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function applyYearFilter(year) {
  if (state.year === year) {
    state.year = "";
  } else {
    state.year = year || "";
    if (state.year === "2027") {
      state.chip = "all";
      state.when = "all";
    } else if (state.chip !== "all" && state.when !== "all") {
      state.chip = "past";
      state.when = "past";
    }
  }
  document.querySelectorAll("#quick-chips [data-chip]").forEach((chip) => chip.classList.toggle("active", chip.dataset.chip === state.chip));
  const when = document.getElementById("filter-when");
  if (when) when.value = state.when;
  if (state.year) state.month = new Date(Number(state.year), 0, 1);
  else if (state.when === "past") state.month = new Date(2026, 11, 1);
}

function isDefaultDirectoryState() {
  return !state.query
    && state.chip === "upcoming"
    && state.when === "upcoming"
    && !state.region
    && !state.country
    && !state.attendance
    && !state.discount
    && !state.speaker
    && !state.year;
}

function syncResetButton() {
  const reset = document.getElementById("reset-filters");
  if (reset) reset.hidden = isDefaultDirectoryState();
}

function newestFirst() {
  return state.when === "all" || state.when === "past";
}

function sortValue(el) {
  return el.dataset.sort || el.dataset.start || "";
}

function compareUpcoming(a, b) {
  const pinA = a.dataset.pinned === "1" ? 0 : 1;
  const pinB = b.dataset.pinned === "1" ? 0 : 1;
  if (pinA !== pinB) return pinA - pinB;
  return sortValue(a).localeCompare(sortValue(b)) || (a.dataset.name || "").localeCompare(b.dataset.name || "");
}

function compareNewest(a, b) {
  return sortValue(b).localeCompare(sortValue(a)) || (a.dataset.name || "").localeCompare(b.dataset.name || "");
}

function compareRecentlyAdded(a, b) {
  const added = (b.dataset.addedAt || "").localeCompare(a.dataset.addedAt || "");
  if (added) return added;
  const start = (a.dataset.start || "9999-99-99").localeCompare(b.dataset.start || "9999-99-99");
  if (start) return start;
  return (a.dataset.name || "").localeCompare(b.dataset.name || "");
}

function compareSearch(a, b) {
  const rank = rankMatch(a.dataset.name || "", state.query) - rankMatch(b.dataset.name || "", state.query);
  if (rank) return rank;
  return searchSortKey(a.dataset.name || "").localeCompare(searchSortKey(b.dataset.name || ""))
    || (a.dataset.name || "").localeCompare(b.dataset.name || "");
}

function reorderDirectory() {
  if (!listView) return;
  if (state.query) {
    wraps.sort(compareSearch);
    wraps.forEach((node) => listView.appendChild(node));
    [...listView.querySelectorAll("[data-ad-slot]")].forEach((node) => listView.appendChild(node));
    return;
  }
  if (state.chip === "recently-added") {
    wraps.sort(compareRecentlyAdded);
    wraps.forEach((node) => listView.appendChild(node));
    [...listView.querySelectorAll("[data-ad-slot]")].forEach((node) => listView.appendChild(node));
    return;
  }
  if (!newestFirst()) {
    originalDirectoryOrder.forEach((node) => listView.appendChild(node));
    wraps.sort(compareUpcoming);
    return;
  }
  wraps.sort(compareNewest);
  wraps.forEach((node) => listView.appendChild(node));
  [...listView.querySelectorAll("[data-ad-slot]")].forEach((node) => listView.appendChild(node));
}

function monthFromDate(value) {
  if (!value || !/^\d{4}-\d{2}/.test(value)) return null;
  return new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, 1);
}

function latestVisibleMonth() {
  const dated = wraps.filter((el) => matches(el) && el.dataset.start);
  const dayDates = dated
    .filter((el) => el.dataset.precision === "day")
    .map((el) => el.dataset.start)
    .sort();
  const dates = (dayDates.length ? dayDates : dated.map((el) => el.dataset.start)).sort();
  return monthFromDate(dates[dates.length - 1]);
}

function apply() {
  syncYearUi();
  syncYearChart();
  syncResetButton();
  reorderDirectory();
  let visible = 0;
  wraps.forEach((el) => {
    const show = matches(el);
    el.hidden = !show;
    if (show) visible += 1;
  });
  const showAds = !state.query && !state.region && !state.country && !state.attendance && !state.discount && !state.speaker && !state.year && (state.chip === "upcoming" || state.chip === "2027") && state.when === "upcoming";
  document.querySelectorAll("[data-ad-slot]").forEach((el) => {
    el.hidden = !showAds;
  });
  if (resultCount) resultCount.textContent = `${visible} conference${visible === 1 ? "" : "s"}`;
  const hint = document.getElementById("archive-hint");
  const hintText = document.getElementById("archive-hint-text");
  const searching = state.query || state.speaker || state.country || state.region;
  const onUpcoming = state.when === "upcoming" && state.chip !== "past";
  let archiveHits = 0;
  if (visible === 0 && searching && onUpcoming) {
    archiveHits = wraps.filter((el) => el.dataset.upcoming !== "1" && matches(el, { ignoreSchedule: true })).length;
  }
  if (hint && hintText) {
    hint.hidden = archiveHits === 0;
    if (archiveHits) {
      hintText.textContent = `${archiveHits} conference${archiveHits === 1 ? "" : "s"} in the 2011–2026 archive.`;
    }
  }
  renderDirectoryPages();
  if (state.view === "calendar") renderCalendar();
}

const singleColumnQuery = window.matchMedia("(max-width: 760px)");

function highlightedView(view) {
  if (view !== "calendar" && singleColumnQuery.matches) return "grid";
  return view;
}

function syncViewButtons() {
  const activeView = highlightedView(state.view);
  document.querySelectorAll("[data-view]").forEach((btn) => {
    const on = btn.dataset.view === activeView;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

function setView(view) {
  state.view = view;
  syncViewButtons();
  if (listView) {
    listView.hidden = view === "calendar";
    listView.classList.toggle("card-grid", view === "grid");
    listView.classList.toggle("card-list", view !== "grid");
  }
  if (calendarView) calendarView.hidden = view !== "calendar";
  if (view === "calendar") renderCalendar();
  else closeCalendarPreview({ restoreFocus: false });
}

function openFilters(open) {
  sheet?.classList.toggle("open", open);
  backdrop?.classList.toggle("open", open);
}

function stickyOffset() {
  const header = document.querySelector(".site-header");
  const toolbar = document.querySelector(".toolbar");
  const headerH = header?.getBoundingClientRect().height || 72;
  const toolbarH = toolbar?.getBoundingClientRect().height || 0;
  return headerH + toolbarH + 10;
}

function scrollToConferenceList() {
  const firstCard = wraps.find((el) => !el.hidden);
  const target = firstCard
    || (state.view === "calendar" ? calendarView : listView)
    || document.querySelector(".results-meta");
  if (!target) return;

  const offset = stickyOffset();
  const top = target.getBoundingClientRect().top + window.scrollY - offset;
  if (window.scrollY <= top + 2) return;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

function copyCode(code, btn) {
  navigator.clipboard?.writeText(code).then(() => {
    const original = btn.textContent;
    btn.textContent = btn.dataset.copied || "Copied";
    setTimeout(() => { btn.textContent = original; }, 1200);
  }).catch(() => {});
}

function monthLabel(date) {
  return date.toLocaleString("en-US", { month: "long", year: "numeric" });
}

function iso(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const calPreview = document.getElementById("cal-preview");
const calPreviewBackdrop = document.getElementById("cal-preview-backdrop");
const calPreviewTitle = document.getElementById("cal-preview-title");
const calPreviewList = document.getElementById("cal-preview-list");
const calPreviewClose = document.getElementById("cal-preview-close");
const calPreviewMobile = window.matchMedia("(max-width: 767px)");
let calendarEvents = [];
let previewDateKey = "";
let previewAnchor = null;
let previewReturnFocus = null;
let previewSwipeStartY = 0;
let previewSwipeDelta = 0;

function calendarEventSlug(event) {
  return event.slug || event.path?.split("/").pop()?.replace(".html", "") || "";
}

function visibleCalendarEvents() {
  const data = JSON.parse(document.getElementById("calendar-data")?.textContent || "[]");
  const visibleSlugs = new Set(
    wraps.filter((el) => !el.hidden).map((el) => el.querySelector("[data-slug]")?.dataset.slug)
  );
  return data
    .filter((event) => event.startDate && event.endDate && event.datePrecision === "day" && visibleSlugs.has(calendarEventSlug(event)))
    .sort((a, b) => {
      if (newestFirst()) {
        return (b.sortKey || b.startDate || "").localeCompare(a.sortKey || a.startDate || "") || (a.name || "").localeCompare(b.name || "");
      }
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return (a.sortKey || a.startDate || "").localeCompare(b.sortKey || b.startDate || "") || (a.name || "").localeCompare(b.name || "");
    });
}

function eventsOnDay(key) {
  return calendarEvents.filter((event) => event.startDate <= key && event.endDate >= key);
}

function previewIsOpen() {
  return Boolean(calPreview && !calPreview.hidden);
}

function previewFocusables() {
  if (!calPreview) return [];
  return [...calPreview.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.hasAttribute("hidden") && el.getClientRects().length > 0);
}

function trapPreviewFocus(event) {
  if (event.key !== "Tab" || !previewIsOpen() || !calPreview) return;
  if (document.querySelector("[data-promo-unlock-dialog][open]")) return;
  const items = previewFocusables();
  if (!items.length) {
    event.preventDefault();
    calPreview.focus({ preventScroll: true });
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function promoPillsFor(slug) {
  const card = document.querySelector(`.card[data-slug="${CSS.escape(slug)}"]`);
  const pills = card?.querySelector(".card-pills");
  if (!pills || !pills.childElementCount) return "";
  return `<div class="card-pills cal-preview-pills">${pills.innerHTML}</div>`;
}

function locationText(event) {
  if (event.location) return event.location;
  return [event.city, event.country].filter(Boolean).join(", ");
}

function previewCardHtml(event) {
  const slug = calendarEventSlug(event);
  const canceled = event.status === "canceled";
  const name = escapeHtml(event.name || "Conference");
  const dateLabel = escapeHtml(event.dateLabel || "");
  const location = escapeHtml(locationText(event));
  const image = event.image
    ? `<img src="${escapeHtml(event.image)}" alt="" width="160" height="90" loading="lazy" decoding="async" />`
    : `<div class="ph" aria-hidden="true"></div>`;
  const tickets = !canceled && event.ticketUrl
    ? `<a class="ticket-btn" href="${escapeHtml(event.ticketUrl)}" target="_blank" rel="noopener noreferrer">Get tickets</a>`
    : "";
  return `<article class="cal-preview-card${canceled ? " canceled" : ""}">
    <div class="cal-preview-thumb">${image}</div>
    <div class="cal-preview-body">
      <h4>${name}</h4>
      ${dateLabel ? `<p class="meta">${dateLabel}</p>` : ""}
      ${location ? `<p class="meta">${location}</p>` : ""}
      ${promoPillsFor(slug)}
      <div class="card-actions">
        <a class="save-btn" href="${escapeHtml(event.path)}">View details</a>
        ${tickets}
      </div>
    </div>
  </article>`;
}

function formatPreviewHeading(key) {
  const [year, month, day] = key.split("-").map(Number);
  if (!year || !month || !day) return key;
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function placeDesktopPreview(anchor) {
  if (!calPreview || !anchor) return;
  const rect = anchor.getBoundingClientRect();
  const gap = 10;
  const width = Math.min(380, window.innerWidth - 24);
  calPreview.style.width = `${width}px`;
  calPreview.style.left = "0px";
  calPreview.style.top = "0px";
  const previewRect = calPreview.getBoundingClientRect();
  let left = rect.left + (rect.width / 2) - (previewRect.width / 2);
  left = Math.max(12, Math.min(left, window.innerWidth - previewRect.width - 12));
  let top = rect.bottom + gap;
  let placement = "below";
  if (top + previewRect.height > window.innerHeight - 12 && rect.top - gap - previewRect.height > 12) {
    top = rect.top - gap - previewRect.height;
    placement = "above";
  }
  top = Math.max(12, Math.min(top, window.innerHeight - previewRect.height - 12));
  calPreview.style.left = `${Math.round(left)}px`;
  calPreview.style.top = `${Math.round(top)}px`;
  calPreview.dataset.placement = placement;
  const caretX = Math.max(18, Math.min(rect.left + rect.width / 2 - left, previewRect.width - 18));
  calPreview.style.setProperty("--caret-x", `${Math.round(caretX)}px`);
}

function syncPreviewLayout() {
  if (!calPreview) return;
  const mobile = calPreviewMobile.matches;
  calPreview.classList.toggle("is-sheet", mobile);
  calPreview.classList.toggle("is-popover", !mobile);
  if (calPreviewBackdrop) {
    calPreviewBackdrop.hidden = !previewIsOpen() || !mobile;
    calPreviewBackdrop.classList.toggle("open", previewIsOpen() && mobile);
  }
  document.documentElement.classList.toggle("cal-preview-open", previewIsOpen() && mobile);
  if (!previewIsOpen()) {
    calPreview.style.left = "";
    calPreview.style.top = "";
    calPreview.style.width = "";
    return;
  }
  if (mobile) {
    calPreview.style.left = "";
    calPreview.style.top = "";
    calPreview.style.width = "";
  } else if (previewAnchor) {
    placeDesktopPreview(previewAnchor);
  }
}

function closeCalendarPreview({ restoreFocus = true } = {}) {
  if (!calPreview || calPreview.hidden) return;
  calPreview.hidden = true;
  calPreview.classList.remove("is-open", "is-dragging");
  calPreview.style.transform = "";
  previewDateKey = "";
  previewAnchor = null;
  previewSwipeDelta = 0;
  syncPreviewLayout();
  document.querySelectorAll(".cal-day.is-previewing").forEach((day) => day.classList.remove("is-previewing"));
  if (restoreFocus && previewReturnFocus && typeof previewReturnFocus.focus === "function") {
    previewReturnFocus.focus({ preventScroll: true });
  }
  previewReturnFocus = null;
}

function openCalendarPreview(dayEl) {
  if (!calPreview || !calPreviewList || !calPreviewTitle || !dayEl) return;
  const key = dayEl.dataset.date;
  if (!key) return;
  const dayEvents = eventsOnDay(key);
  if (!dayEvents.length) return;
  previewDateKey = key;
  previewAnchor = dayEl;
  previewReturnFocus = dayEl;
  calPreviewTitle.textContent = formatPreviewHeading(key);
  calPreviewList.innerHTML = dayEvents.map(previewCardHtml).join("");
  calPreview.hidden = false;
  calPreview.classList.add("is-open");
  document.querySelectorAll(".cal-day.is-previewing").forEach((day) => day.classList.remove("is-previewing"));
  dayEl.classList.add("is-previewing");
  syncPreviewLayout();
  const focusTarget = calPreviewClose || previewFocusables()[0] || calPreview;
  focusTarget.focus({ preventScroll: true });
}

function renderCalendar() {
  calendarEvents = visibleCalendarEvents();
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
    const dayEvents = eventsOnDay(key);
    const conflict = dayEvents.length > 1;
    const bars = dayEvents.slice(0, 3).map((event, index) => {
      const start = event.startDate === key || cell.date.getDay() === 0 || cell.date.getDate() === 1;
      const canceled = event.status === "canceled";
      const labelText = canceled
        ? (start ? `CANCELED · ${event.name}` : "CANCELED")
        : (start ? event.name : "");
      const title = canceled
        ? `CANCELED: ${event.name}${event.cancellationNote ? ` — ${event.cancellationNote}` : ""}`
        : event.name;
      return `<span class="cal-bar ${index % 2 ? "alt" : ""} ${conflict ? "conflict" : ""} ${canceled ? "canceled" : ""}" title="${escapeHtml(title)}">${escapeHtml(labelText)}</span>`;
    }).join("");
    if (!dayEvents.length) {
      return `<div class="cal-day"><div class="num">${cell.date.getDate()}</div><div class="cal-bars">${bars}</div></div>`;
    }
    const heading = formatPreviewHeading(key);
    const countLabel = dayEvents.length === 1 ? "1 conference" : `${dayEvents.length} conferences`;
    return `<div class="cal-day has-events" data-date="${key}" role="button" tabindex="0" aria-haspopup="dialog" aria-label="${escapeHtml(`${heading}, ${countLabel}`)}"><div class="num">${cell.date.getDate()}</div><div class="cal-bars">${bars}</div></div>`;
  }).join("");

  if (previewIsOpen()) {
    const nextAnchor = previewDateKey ? days.querySelector(`.cal-day[data-date="${previewDateKey}"]`) : null;
    if (nextAnchor && eventsOnDay(previewDateKey).length) {
      openCalendarPreview(nextAnchor);
    } else {
      closeCalendarPreview({ restoreFocus: false });
    }
  }
}

document.querySelectorAll("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => setView(btn.dataset.view));
});
singleColumnQuery.addEventListener("change", syncViewButtons);
document.querySelectorAll("#quick-chips [data-chip]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.chip = btn.dataset.chip;
    document.querySelectorAll("#quick-chips [data-chip]").forEach((chip) => chip.classList.toggle("active", chip === btn));
    if (state.chip === "past") {
      state.when = "past";
      if (!state.year) state.month = new Date(2026, 11, 1);
    } else if (state.chip === "all") {
      state.when = "all";
      state.year = "";
      const month = latestVisibleMonth();
      if (month) state.month = month;
    }
    else {
      state.when = "upcoming";
      state.year = "";
      if (state.chip === "upcoming" || state.chip === "recently-added" || state.chip === "2027") state.month = new Date(2027, 0, 1);
    }
    const when = document.getElementById("filter-when");
    if (when) when.value = state.when;
    apply();
    scrollToConferenceList();
  });
});
document.querySelectorAll("#year-chips [data-year]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const year = btn.dataset.year || "";
    if (!year) {
      state.year = "";
    } else if (state.chip === "all" || state.when === "all") {
      state.year = year;
      state.chip = "all";
      state.when = "all";
    } else {
      state.year = year;
      state.chip = "past";
      state.when = "past";
    }
    document.querySelectorAll("#quick-chips [data-chip]").forEach((chip) => chip.classList.toggle("active", chip.dataset.chip === state.chip));
    const when = document.getElementById("filter-when");
    if (when) when.value = state.when;
    if (state.year) state.month = new Date(Number(state.year), 0, 1);
    else if (state.when === "past") state.month = new Date(2026, 11, 1);
    apply();
    scrollToConferenceList();
  });
});
document.querySelectorAll("#year-chart [data-year-bar]").forEach((btn) => {
  btn.addEventListener("click", () => {
    applyYearFilter(btn.dataset.yearBar || "");
    apply();
  });
});
document.getElementById("show-archive")?.addEventListener("click", () => {
  if (state.chip === "upcoming" || state.chip === "recently-added" || state.chip === "all" || state.chip === "2027") state.chip = "past";
  state.when = "past";
  document.querySelectorAll("#quick-chips [data-chip]").forEach((chip) => chip.classList.toggle("active", chip.dataset.chip === state.chip));
  const when = document.getElementById("filter-when");
  if (when) when.value = "past";
  if (!state.year) state.month = new Date(2026, 11, 1);
  apply();
});
search?.addEventListener("input", () => {
  state.query = search.value.trim().toLowerCase();
  apply();
});
document.getElementById("open-filters")?.addEventListener("click", () => openFilters(true));
document.getElementById("close-filters")?.addEventListener("click", () => {
  speakerTypeahead.close();
  openFilters(false);
});
backdrop?.addEventListener("click", () => {
  speakerTypeahead.close();
  openFilters(false);
});
["filter-when", "filter-region", "filter-country", "filter-attendance", "filter-discount"].forEach((id) => {
  document.getElementById(id)?.addEventListener("change", (event) => {
    const value = event.target.value;
    if (id === "filter-when") {
      state.when = value;
      if (state.chip === "recently-added" && value === "upcoming") {
        document.querySelectorAll("#quick-chips [data-chip]").forEach((chip) => chip.classList.toggle("active", chip.dataset.chip === "recently-added"));
      } else if ((state.chip === "upcoming" || state.chip === "recently-added" || state.chip === "past" || state.chip === "all") && state.chip !== value) {
        state.chip = value;
        document.querySelectorAll("#quick-chips [data-chip]").forEach((chip) => chip.classList.toggle("active", chip.dataset.chip === value));
      }
      if (value === "past") state.month = state.year ? new Date(Number(state.year), 0, 1) : new Date(2026, 11, 1);
      if (value === "upcoming") state.month = new Date(2027, 0, 1);
      if (value === "all") {
        state.year = "";
        const month = latestVisibleMonth();
        if (month) state.month = month;
      }
    }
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
document.getElementById("filter-year")?.addEventListener("change", (event) => {
  const year = event.target.value;
  if (!year) {
    state.year = "";
  } else if (state.chip === "all" || state.when === "all" || year === "2027") {
    state.year = year;
    state.chip = "all";
    state.when = "all";
  } else {
    state.year = year;
    state.when = "past";
    state.chip = "past";
  }
  document.querySelectorAll("#quick-chips [data-chip]").forEach((chip) => chip.classList.toggle("active", chip.dataset.chip === state.chip));
  const when = document.getElementById("filter-when");
  if (when) when.value = state.when;
  if (state.year) state.month = new Date(Number(state.year), 0, 1);
  apply();
});
document.getElementById("reset-filters")?.addEventListener("click", () => {
  Object.assign(state, { chip: "upcoming", query: "", when: "upcoming", region: "", country: "", attendance: "", discount: "", speaker: "", year: "" });
  if (search) search.value = "";
  searchTypeahead.close();
  speakerTypeahead.close();
  document.querySelectorAll("#quick-chips [data-chip]").forEach((chip) => chip.classList.toggle("active", chip.dataset.chip === "upcoming"));
  ["filter-region", "filter-country", "filter-attendance", "filter-discount", "filter-speaker", "filter-year"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  const when = document.getElementById("filter-when");
  if (when) when.value = "upcoming";
  state.month = new Date(2027, 0, 1);
  apply();
});
document.getElementById("cal-prev")?.addEventListener("click", () => {
  closeCalendarPreview({ restoreFocus: false });
  state.month = new Date(state.month.getFullYear(), state.month.getMonth() - 1, 1);
  renderCalendar();
});
document.getElementById("cal-next")?.addEventListener("click", () => {
  closeCalendarPreview({ restoreFocus: false });
  state.month = new Date(state.month.getFullYear(), state.month.getMonth() + 1, 1);
  renderCalendar();
});
document.getElementById("cal-days")?.addEventListener("click", (event) => {
  const day = event.target.closest(".cal-day.has-events");
  if (!day) return;
  openCalendarPreview(day);
});
document.getElementById("cal-days")?.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const day = event.target.closest(".cal-day.has-events");
  if (!day) return;
  event.preventDefault();
  openCalendarPreview(day);
});
calPreviewClose?.addEventListener("click", () => closeCalendarPreview());
calPreviewBackdrop?.addEventListener("click", () => closeCalendarPreview());
document.addEventListener("click", (event) => {
  if (!previewIsOpen() || calPreviewMobile.matches) return;
  if (document.querySelector("[data-promo-unlock-dialog][open]")) return;
  if (!(event.target instanceof Element)) return;
  if (event.target.closest("#cal-preview") || event.target.closest(".cal-day.has-events")) return;
  closeCalendarPreview({ restoreFocus: false });
});
document.addEventListener("keydown", (event) => {
  if (!previewIsOpen()) return;
  if (document.querySelector("[data-promo-unlock-dialog][open]")) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeCalendarPreview();
    return;
  }
  trapPreviewFocus(event);
});
calPreview?.addEventListener("touchstart", (event) => {
  if (!calPreviewMobile.matches || !previewIsOpen()) return;
  previewSwipeStartY = event.changedTouches[0]?.clientY || 0;
  previewSwipeDelta = 0;
}, { passive: true });
calPreview?.addEventListener("touchmove", (event) => {
  if (!calPreviewMobile.matches || !previewIsOpen()) return;
  const currentY = event.changedTouches[0]?.clientY || 0;
  previewSwipeDelta = Math.max(0, currentY - previewSwipeStartY);
  if (previewSwipeDelta > 8) {
    calPreview.classList.add("is-dragging");
    calPreview.style.transform = `translateY(${previewSwipeDelta}px)`;
  }
}, { passive: true });
calPreview?.addEventListener("touchend", () => {
  if (!calPreviewMobile.matches || !previewIsOpen()) return;
  calPreview.classList.remove("is-dragging");
  calPreview.style.transform = "";
  if (previewSwipeDelta > 80) closeCalendarPreview();
  previewSwipeDelta = 0;
});
window.addEventListener("resize", () => {
  if (previewIsOpen()) syncPreviewLayout();
});
window.addEventListener("scroll", () => {
  if (previewIsOpen() && !calPreviewMobile.matches && previewAnchor) placeDesktopPreview(previewAnchor);
}, { passive: true });
calPreviewMobile.addEventListener("change", () => {
  if (previewIsOpen()) syncPreviewLayout();
});
if (!window.__pocCopyBound) {
  window.__pocCopyBound = true;
  document.body.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-copy]");
    if (btn) copyCode(btn.dataset.copy, btn);
  });
}

const searchIndex = JSON.parse(document.getElementById("search-index")?.textContent || '{"speakers":[],"conferences":[],"places":[]}');

function renderDirectoryPages() {
  const box = document.getElementById("search-pages");
  if (!box) return;
  const query = state.query;
  const pages = (searchIndex.conferences || [])
    .filter((conf) => conf.path && query && rankMatch(conf.name, query) < 99)
    .sort((a, b) => rankMatch(a.name, query) - rankMatch(b.name, query) || searchSortKey(a.name).localeCompare(searchSortKey(b.name)));
  box.replaceChildren();
  if (!pages.length) {
    box.hidden = true;
    return;
  }
  const heading = document.createElement("h2");
  heading.textContent = "Conference pages";
  box.append(heading);
  pages.forEach((conf) => {
    const paragraph = document.createElement("p");
    const link = document.createElement("a");
    link.href = conf.path;
    link.textContent = conf.name;
    paragraph.append(link);
    if (conf.dateLabel) paragraph.append(` · ${conf.dateLabel}`);
    box.append(paragraph);
  });
  box.hidden = false;
}

function homepageSuggestions(query) {
  const speakers = searchIndex.speakers
    .map((speaker) => ({ ...speaker, rank: rankMatch(speaker.name, query) }))
    .filter((speaker) => speaker.rank < 99)
    .sort((a, b) => a.rank - b.rank || b.count - a.count || a.name.localeCompare(b.name))
    .map((speaker) => ({
      value: speaker.name,
      label: speaker.name,
      meta: speaker.count === 1 ? "Speaker · 1 event" : `Speaker · ${speaker.count} events`,
      path: speaker.path || "",
    }));
  const conferences = searchIndex.conferences
    .map((conf) => ({ ...conf, rank: rankMatch(conf.name, query) }))
    .filter((conf) => conf.rank < 99)
    .sort((a, b) => a.rank - b.rank || searchSortKey(a.name).localeCompare(searchSortKey(b.name)) || a.name.localeCompare(b.name))
    .map((conf) => ({
      value: conf.name,
      label: conf.name,
      meta: conf.path ? "Conference page" : "Conference",
      path: conf.path || "",
      rank: conf.rank,
    }));
  const places = searchIndex.places
    .map((place) => ({ ...place, rank: rankMatch(place.name, query) }))
    .filter((place) => place.rank < 99)
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
    .map((place) => ({ value: place.name, label: place.name, meta: place.kind }));

  const picked = [];
  const seen = new Set();
  const add = (item) => {
    const key = item.value.toLowerCase();
    if (seen.has(key) || picked.length === 8) return;
    seen.add(key);
    picked.push(item);
  };
  const prefixConferences = conferences.filter((item) => item.rank <= 1);
  prefixConferences.forEach(add);
  speakers.slice(0, Math.max(0, 8 - prefixConferences.length)).forEach(add);
  conferences.forEach(add);
  places.forEach(add);
  speakers.forEach(add);
  return picked;
}

function speakerSuggestions(query) {
  return searchIndex.speakers
    .map((speaker) => ({ ...speaker, rank: rankMatch(speaker.name, query) }))
    .filter((speaker) => speaker.rank < 99)
    .sort((a, b) => a.rank - b.rank || b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 8)
    .map((speaker) => ({
      value: speaker.name,
      label: speaker.name,
      meta: speaker.count === 1 ? "1 event" : `${speaker.count} events`,
      path: speaker.path || "",
    }));
}

function attachTypeahead(input, list, getSuggestions, onSelect) {
  if (!input || !list) return { close() {} };
  const wrap = input.closest(".search-suggest");
  let items = [];
  let active = -1;

  function close() {
    list.hidden = true;
    list.innerHTML = "";
    wrap?.classList.remove("open-up");
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    items = [];
    active = -1;
  }

  function placeList() {
    wrap?.classList.remove("open-up");
    const inputRect = input.getBoundingClientRect();
    const spaceBelow = window.innerHeight - inputRect.bottom;
    const spaceAbove = inputRect.top;
    const needed = Math.min(list.scrollHeight || 220, 280);
    if (spaceBelow < needed + 12 && spaceAbove > spaceBelow) {
      wrap?.classList.add("open-up");
    }
    list.scrollIntoView({ block: "nearest" });
  }

  function render() {
    const query = input.value.trim().toLowerCase();
    if (!query) {
      close();
      return;
    }
    items = getSuggestions(query);
    if (!items.length) {
      close();
      return;
    }
    active = 0;
    list.innerHTML = items.map((item, index) => (
      `<button class="suggest-item${index === 0 ? " active" : ""}" type="button" role="option" id="${list.id}-opt-${index}" data-index="${index}" aria-selected="${index === 0 ? "true" : "false"}"><span class="suggest-name">${escapeHtml(item.label)}</span><span class="suggest-meta">${escapeHtml(item.meta)}</span></button>`
    )).join("");
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    input.setAttribute("aria-activedescendant", `${list.id}-opt-0`);
    placeList();
  }

  function highlight(next) {
    if (!items.length) return;
    active = (next + items.length) % items.length;
    [...list.querySelectorAll(".suggest-item")].forEach((el, index) => {
      const on = index === active;
      el.classList.toggle("active", on);
      el.setAttribute("aria-selected", on ? "true" : "false");
    });
    input.setAttribute("aria-activedescendant", `${list.id}-opt-${active}`);
    list.querySelector(".suggest-item.active")?.scrollIntoView({ block: "nearest" });
  }

  function choose(index) {
    const item = items[index];
    if (!item) return;
    input.value = item.value;
    close();
    onSelect(item);
  }

  input.addEventListener("input", render);
  input.addEventListener("focus", render);
  input.addEventListener("keydown", (event) => {
    if (list.hidden) {
      if (event.key === "ArrowDown") render();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      highlight(active + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      highlight(active - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(active < 0 ? 0 : active);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  });
  list.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
  list.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-index]");
    if (btn) choose(Number(btn.dataset.index));
  });
  return { close, render };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const searchTypeahead = attachTypeahead(
  search,
  document.getElementById("search-suggest"),
  homepageSuggestions,
  (item) => {
    if (item.path) {
      window.location.assign(item.path);
      return;
    }
    state.query = item.value.trim().toLowerCase();
    if (search) search.value = item.value;
    apply();
  },
);
const speakerTypeahead = attachTypeahead(
  document.getElementById("filter-speaker"),
  document.getElementById("speaker-suggest"),
  speakerSuggestions,
  (item) => {
    if (item.path) {
      window.location.assign(item.path);
      return;
    }
    state.speaker = item.value.trim().toLowerCase();
    apply();
  },
);

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  if (!event.target.closest(".search-suggest")) {
    searchTypeahead.close();
    speakerTypeahead.close();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    searchTypeahead.close();
    speakerTypeahead.close();
  }
});

const params = new URLSearchParams(location.search);
if (params.get("search") && search) {
  search.value = params.get("search");
  state.query = search.value.trim().toLowerCase();
}
const requestedView = params.get("view");
if (requestedView === "list" || requestedView === "calendar" || requestedView === "grid") {
  setView(requestedView);
} else {
  syncViewButtons();
}
const requestedFilter = params.get("filter");
const requestedYear = params.get("year");
const promoCodeFilters = new Set(["promo-codes", "promo_codes", "promocodes", "promo-code", "promo"]);
const discountFilter = requestedFilter === "discount" || requestedFilter === "discounts" || promoCodeFilters.has(requestedFilter || "");
if (requestedFilter === "past" || requestedFilter === "all" || requestedFilter === "upcoming" || requestedFilter === "recently-added" || discountFilter) {
  state.chip = discountFilter ? "discount" : requestedFilter;
  state.when = requestedFilter === "recently-added" || discountFilter ? "upcoming" : requestedFilter;
  document.querySelectorAll("#quick-chips [data-chip]").forEach((chip) => chip.classList.toggle("active", chip.dataset.chip === state.chip));
  const when = document.getElementById("filter-when");
  if (when) when.value = state.when;
}
if (requestedYear && /^\d{4}$/.test(requestedYear)) {
  state.year = requestedYear;
  if (requestedYear === "2027" || state.chip === "upcoming") {
    state.chip = requestedYear === "2027" ? "all" : (state.chip === "all" ? "all" : "past");
    state.when = state.chip === "all" ? "all" : "past";
  }
  document.querySelectorAll("#quick-chips [data-chip]").forEach((chip) => chip.classList.toggle("active", chip.dataset.chip === state.chip));
  const when = document.getElementById("filter-when");
  if (when) when.value = state.when;
  state.month = new Date(Number(requestedYear), 0, 1);
}
apply();
