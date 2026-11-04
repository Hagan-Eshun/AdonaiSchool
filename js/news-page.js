document.addEventListener("DOMContentLoaded", () => {
  const dateElement = document.getElementById("current-date");
  const timeElement = document.getElementById("current-time");
  const monthElement = document.getElementById("calendar-month");
  const calendarGrid = document.getElementById("calendar-grid");
  const todayButton = document.getElementById("calendar-today");
  const previousButton = document.getElementById("calendar-previous");
  const nextButton = document.getElementById("calendar-next");
  if (!dateElement || !timeElement || !monthElement || !calendarGrid || !todayButton || !previousButton || !nextButton) return;

  const nowFormatter = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });
  const timeFormatter = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
  const monthFormatter = new Intl.DateTimeFormat(undefined, {month: "long", year: "numeric"});
  let visibleYear;
  let visibleMonth;
  let lastCalendarDate = "";

  function updateClock() {
    const now = new Date();
    dateElement.textContent = nowFormatter.format(now);
    timeElement.dateTime = now.toISOString();
    timeElement.textContent = timeFormatter.format(now);
    const dateKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
    if (dateKey !== lastCalendarDate) {
      visibleYear = now.getFullYear();
      visibleMonth = now.getMonth();
      lastCalendarDate = dateKey;
      renderCalendar(now);
    }
  }

  function renderCalendar(now = new Date()) {
    monthElement.textContent = monthFormatter.format(new Date(visibleYear, visibleMonth, 1));
    const firstWeekday = new Date(visibleYear, visibleMonth, 1).getDay();
    const daysInMonth = new Date(visibleYear, visibleMonth + 1, 0).getDate();
    const daysInPreviousMonth = new Date(visibleYear, visibleMonth, 0).getDate();
    const cells = [];

    for (let index = 0; index < 42; index += 1) {
      const dayNumber = index - firstWeekday + 1;
      const cell = document.createElement("span");
      cell.className = "calendar-day";

      let date;
      if (dayNumber < 1) {
        const displayedDay = daysInPreviousMonth + dayNumber;
        date = new Date(visibleYear, visibleMonth - 1, displayedDay);
        cell.classList.add("calendar-day-outside");
        cell.textContent = String(displayedDay);
      } else if (dayNumber > daysInMonth) {
        const displayedDay = dayNumber - daysInMonth;
        date = new Date(visibleYear, visibleMonth + 1, displayedDay);
        cell.classList.add("calendar-day-outside");
        cell.textContent = String(displayedDay);
      } else {
        date = new Date(visibleYear, visibleMonth, dayNumber);
        cell.textContent = String(dayNumber);
      }

      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-label", nowFormatter.format(date));
      if (
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth() &&
        date.getDate() === now.getDate()
      ) {
        cell.classList.add("calendar-day-today");
        cell.setAttribute("aria-current", "date");
      }
      cells.push(cell);
    }
    calendarGrid.replaceChildren(...calendarGrid.querySelectorAll(".calendar-weekday"), ...cells);
  }

  function moveMonth(offset) {
    const month = new Date(visibleYear, visibleMonth + offset, 1);
    visibleYear = month.getFullYear();
    visibleMonth = month.getMonth();
    renderCalendar();
  }

  previousButton.addEventListener("click", () => moveMonth(-1));
  nextButton.addEventListener("click", () => moveMonth(1));
  todayButton.addEventListener("click", () => {
    const now = new Date();
    visibleYear = now.getFullYear();
    visibleMonth = now.getMonth();
    renderCalendar(now);
  });

  updateClock();
  window.setInterval(updateClock, 1000);
});
