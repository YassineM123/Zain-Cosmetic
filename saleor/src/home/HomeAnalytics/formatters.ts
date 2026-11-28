import { formatMoneyAmount } from "@dashboard/components/Money";

import { type AnalyticsBucketUnit } from "./analytics";

/** Locale-aware number formatting used by the home analytics. */
export const createAnalyticsFormatters = (locale: string, currency: string) => {
  const count = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const signedPercent = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
  const signedNumber = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
  const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
  const hour = new Intl.DateTimeFormat(locale, { hour: "numeric" });

  return {
    /** Amount with the currency's decimals (TND = 3), without the currency code. */
    money: (amount: number): string => formatMoneyAmount({ amount, currency }, locale),
    count: (value: number): string => count.format(value),
    /** 0.473 → "47.3%". */
    rate: (value: number): string => percent.format(value),
    /** 0.125 → "+12.5%". */
    change: (ratio: number): string => signedPercent.format(ratio),
    /** Difference of two rates in percentage points: 0.021 → "+2.1". */
    pointsChange: (difference: number): string => signedNumber.format(difference * 100),
    /** Short axis label: 12500 → "12.5K". */
    axis: (value: number): string => compact.format(value),
    bucket: (date: Date, unit: AnalyticsBucketUnit): string =>
      unit === "hour" ? hour.format(date) : day.format(date),
  };
};

export type AnalyticsFormatters = ReturnType<typeof createAnalyticsFormatters>;

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "now", "5 minutes ago"… in the given locale. */
export const formatRelativeTime = (date: Date, now: Date, locale: string): string => {
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);

  for (const [unit, unitSeconds] of RELATIVE_UNITS) {
    if (Math.abs(seconds) >= unitSeconds) {
      return formatter.format(Math.trunc(seconds / unitSeconds), unit);
    }
  }

  return formatter.format(0, "second");
};
