const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Returns YYYY-MM-DD in Asia/Jakarta (UTC+7) so date comparisons match RS Permata Cirebon local time.
 */
const getTodayJakarta = (now = new Date()) => {
  const jakartaDate = new Date(now.getTime() + JAKARTA_OFFSET_MS);
  return jakartaDate.toISOString().slice(0, 10);
};

const addDaysToDateString = (dateStr, days) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
};

const getWeekRangeJakarta = (referenceDateStr = getTodayJakarta()) => {
  const [y, m, d] = referenceDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = dt.getUTCDay(); // 0=Sun .. 6=Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const start = addDaysToDateString(referenceDateStr, diffToMonday);
  const end = addDaysToDateString(start, 6);
  return { start, end };
};

const getMonthRangeJakarta = (referenceDateStr = getTodayJakarta()) => {
  const [y, m] = referenceDateStr.split('-').map(Number);
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end };
};

const diffDays = (startDateStr, endDateStr) => {
  const start = new Date(`${startDateStr}T00:00:00Z`);
  const end = new Date(`${endDateStr}T00:00:00Z`);
  return Math.round((end - start) / (24 * 60 * 60 * 1000));
};

const listDatesBetween = (startDateStr, endDateStr) => {
  const dates = [];
  const totalDays = diffDays(startDateStr, endDateStr);
  for (let i = 0; i <= totalDays; i += 1) {
    dates.push(addDaysToDateString(startDateStr, i));
  }
  return dates;
};

module.exports = {
  getTodayJakarta,
  addDaysToDateString,
  getWeekRangeJakarta,
  getMonthRangeJakarta,
  diffDays,
  listDatesBetween,
};
