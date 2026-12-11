export const FINANCIAL_PERIODS = [
  "today",
  "this_week",
  "this_month",
  "last_month",
  "this_year",
  "custom",
] as const;

export type FinancialPeriod = (typeof FINANCIAL_PERIODS)[number];

export type FinancialDateRange = {
  period: FinancialPeriod;
  startDate: string;
  endDate: string;
  error: boolean;
};

function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function resolveFinancialDateRange(
  periodValue: string | undefined,
  startValue: string | undefined,
  endValue: string | undefined,
  today: string,
): FinancialDateRange {
  const isPeriodValid = FINANCIAL_PERIODS.includes(periodValue as FinancialPeriod);
  const period = isPeriodValid
    ? periodValue as FinancialPeriod
    : "this_month";
  if (periodValue && !isPeriodValid) return monthRange(today, true);

  if (period === "today") {
    return { period, startDate: today, endDate: today, error: false };
  }
  if (period === "this_week") {
    const weekday = new Date(`${today}T00:00:00.000Z`).getUTCDay();
    return { period, startDate: shiftDate(today, -((weekday + 6) % 7)), endDate: today, error: false };
  }
  if (period === "this_year") {
    return { period, startDate: `${today.slice(0, 4)}-01-01`, endDate: today, error: false };
  }
  if (period === "custom") {
    if (isValidDate(startValue ?? "") && isValidDate(endValue ?? "") && startValue! <= endValue!) {
      return { period, startDate: startValue!, endDate: endValue!, error: false };
    }
    return monthRange(today, true);
  }
  if (period === "last_month") {
    const firstOfThisMonth = `${today.slice(0, 7)}-01`;
    const lastOfLastMonth = shiftDate(firstOfThisMonth, -1);
    return { period, startDate: `${lastOfLastMonth.slice(0, 7)}-01`, endDate: lastOfLastMonth, error: false };
  }
  return monthRange(today, false);
}

function monthRange(today: string, error: boolean): FinancialDateRange {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    period: "this_month",
    startDate: `${today.slice(0, 7)}-01`,
    endDate: `${today.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`,
    error,
  };
}

export function formatFinancialDateRange(startDate: string, endDate: string) {
  const format = (date: string) => new Date(`${date}T00:00:00.000Z`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return startDate === endDate ? format(startDate) : `${format(startDate)} – ${format(endDate)}`;
}

export function nextFinancialDate(date: string) {
  return shiftDate(date, 1);
}
