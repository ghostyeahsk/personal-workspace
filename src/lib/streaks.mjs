/**
 * Format Date as YYYY-MM-DD in local time.
 */
export function formatDateISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return formatDateISO(dt);
}

/**
 * Calculate current streak, best streak, and last 30 days completion list for a habit.
 * @param {string[]} loggedDates - Array of YYYY-MM-DD strings
 * @param {string} todayStr - Today's YYYY-MM-DD
 */
export function computeHabitStats(loggedDates, todayStr = formatDateISO()) {
  const dateSet = new Set(loggedDates);

  // Current streak: count backwards from today (or yesterday if not yet logged today)
  let currentStreak = 0;
  let cursor = dateSet.has(todayStr) ? todayStr : addDaysISO(todayStr, -1);
  while (dateSet.has(cursor)) {
    currentStreak += 1;
    cursor = addDaysISO(cursor, -1);
  }

  // Best streak across all logged dates
  const sorted = Array.from(dateSet).sort();
  let bestStreak = 0;
  let run = 0;
  let prev = null;
  for (const d of sorted) {
    if (prev && addDaysISO(prev, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prev = d;
  }

  // Last 30 days array (oldest -> newest)
  const last30Days = [];
  for (let i = 29; i >= 0; i -= 1) {
    const date = addDaysISO(todayStr, -i);
    last30Days.push({ date, completed: dateSet.has(date) });
  }

  const completedToday = dateSet.has(todayStr);
  const completedLast7 = last30Days.slice(-7).filter((d) => d.completed).length;

  return {
    currentStreak,
    bestStreak,
    completedToday,
    completedLast7,
    totalCount: dateSet.size,
    last30Days,
  };
}
