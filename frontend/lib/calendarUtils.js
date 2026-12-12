/**
 * Pure date, grid, overlap-layout, and scheduling-slot helpers for Workplace Calendar.
 */

export function startOfLocalDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function addMonths(date, months) {
  const next = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const maxDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(date.getDate(), maxDay));
  return next;
}

export function toLocalDateKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Return 42 dates (6 weeks, Sunday-first) for a monthly calendar matrix.
 */
export function getMonthMatrix(monthAnchor) {
  const firstOfMonth = new Date(monthAnchor.getFullYear(), monthAnchor.getMonth(), 1);
  const startDayOfWeek = firstOfMonth.getDay(); // 0=Sun
  const gridStart = addDays(firstOfMonth, -startDayOfWeek);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    cells.push(addDays(gridStart, i));
  }
  return cells;
}

/**
 * Return visible column dates for Day, Work week (Mon-Fri), or Week (Sun-Sat).
 */
export function getVisibleRangeDays(anchorDate, viewMode) {
  const base = startOfLocalDay(anchorDate);
  if (viewMode === "day") {
    return [base];
  }
  if (viewMode === "month") {
    return getMonthMatrix(base);
  }
  const sun = addDays(base, -base.getDay());
  if (viewMode === "week") {
    return Array.from({ length: 7 }, (_, i) => addDays(sun, i));
  }
  // "work_week" -> Monday through Friday of the Sunday-first calendar week
  return Array.from({ length: 5 }, (_, i) => addDays(sun, i + 1));
}

export function formatCalendarHeading(anchorDate, viewMode) {
  if (viewMode === "month" || viewMode === "day") {
    return anchorDate.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
  }
  const days = getVisibleRangeDays(anchorDate, viewMode);
  const first = days[0];
  const last = days[days.length - 1];
  if (
    first.getMonth() === last.getMonth() &&
    first.getFullYear() === last.getFullYear()
  ) {
    return first.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
  }
  if (first.getFullYear() === last.getFullYear()) {
    return `${first.toLocaleDateString("en-US", { month: "short" })} – ${last.toLocaleDateString("en-US", { month: "short", year: "numeric" })}`;
  }
  return `${first.toLocaleDateString("en-US", { month: "short", year: "numeric" })} – ${last.toLocaleDateString("en-US", { month: "short", year: "numeric" })}`;
}

export function formatHourLabel(hour24) {
  if (hour24 === 0) return "";
  if (hour24 < 12) return `${hour24} AM`;
  if (hour24 === 12) return "12 PM";
  return `${hour24 - 12} PM`;
}

export function getScheduleQueryForSlot(dayDate, hour24 = 10) {
  const dateParam = toLocalDateKey(dayDate);
  const period = hour24 >= 12 ? "PM" : "AM";
  const displayHour = hour24 % 12 || 12;
  const timeParam = `${displayHour}:00`;
  return `/schedule?date=${encodeURIComponent(dateParam)}&time=${encodeURIComponent(timeParam)}&period=${period}`;
}

/**
 * Compute top/duration and side-by-side column positioning for overlapping events in a day.
 */
export function layoutDayMeetings(dayMeetings) {
  const normalized = dayMeetings
    .filter((m) => Boolean(m.scheduled_start))
    .map((m) => {
      const dt = new Date(m.scheduled_start);
      const startMinutes = dt.getHours() * 60 + dt.getMinutes();
      const rawDuration = Number(m.duration_minutes) || 40;
      const visualDuration = Math.max(25, rawDuration);
      const endMinutes = Math.min(1440, startMinutes + visualDuration);
      return {
        meeting: m,
        startMinutes,
        endMinutes,
        actualDuration: rawDuration,
      };
    })
    .sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes);

  if (normalized.length === 0) return [];

  // Group into connected overlap clusters
  const clusters = [];
  let currentCluster = [normalized[0]];
  let clusterEnd = normalized[0].endMinutes;

  for (let i = 1; i < normalized.length; i++) {
    const item = normalized[i];
    if (item.startMinutes < clusterEnd) {
      currentCluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.endMinutes);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = item.endMinutes;
    }
  }
  clusters.push(currentCluster);

  const positioned = [];
  for (const cluster of clusters) {
    const colEnds = [];
    const assigned = [];
    for (const item of cluster) {
      let col = colEnds.findIndex((end) => end <= item.startMinutes);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.endMinutes);
      } else {
        colEnds[col] = item.endMinutes;
      }
      assigned.push({ ...item, col });
    }
    const totalCols = Math.max(1, colEnds.length);
    for (const item of assigned) {
      positioned.push({
        ...item,
        totalCols,
      });
    }
  }
  return positioned;
}
