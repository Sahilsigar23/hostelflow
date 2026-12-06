import Decimal from "decimal.js";

Decimal.set({
  precision: 20,
  rounding: Decimal.ROUND_HALF_UP,
});

export type MoneyInput = Decimal.Value;

export function toDecimal(value: MoneyInput): Decimal {
  return new Decimal(value);
}

export function formatMoneyString(value: MoneyInput): string {
  return toDecimal(value).toFixed(2);
}

export function formatINR(value: MoneyInput): string {
  const num = Number(toDecimal(value).toFixed(2));
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function addMoney(a: MoneyInput, b: MoneyInput): Decimal {
  return toDecimal(a).plus(toDecimal(b));
}

export function subMoney(a: MoneyInput, b: MoneyInput): Decimal {
  return toDecimal(a).minus(toDecimal(b));
}

export function sumMoney(values: MoneyInput[]): Decimal {
  return values.reduce<Decimal>(
    (acc, val) => acc.plus(toDecimal(val)),
    new Decimal(0),
  );
}

export function minMoney(a: MoneyInput, b: MoneyInput): Decimal {
  const da = toDecimal(a);
  const db = toDecimal(b);
  return da.lte(db) ? da : db;
}

export function maxMoney(a: MoneyInput, b: MoneyInput): Decimal {
  const da = toDecimal(a);
  const db = toDecimal(b);
  return da.gte(db) ? da : db;
}

export function getMonthCycleBounds(
  year: number,
  month: number,
): {
  periodStart: Date;
  periodEnd: Date;
  totalDays: number;
} {
  const periodStart = new Date(Date.UTC(year, month - 1, 1));
  const periodEnd = new Date(Date.UTC(year, month, 0));
  const totalDays = periodEnd.getUTCDate();
  return { periodStart, periodEnd, totalDays };
}

function toUtcDayMs(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function inclusiveDaysBetween(start: Date, end: Date): number {
  const diff = toUtcDayMs(end) - toUtcDayMs(start);
  if (diff < 0) return 0;
  return Math.round(diff / 86_400_000) + 1;
}

/**
 * Calculates prorated rent for an allocation segment within [cycleStart, cycleEnd].
 * Uses Decimal arithmetic with ROUND_HALF_UP to 2 decimal places.
 */
export function computeProratedRent(params: {
  monthlyRent: MoneyInput;
  cycleStart: Date;
  cycleEnd: Date;
  activeStart: Date;
  activeEnd: Date | null;
}): {
  activeDays: number;
  totalDays: number;
  amount: Decimal;
} {
  const totalDays = inclusiveDaysBetween(params.cycleStart, params.cycleEnd);
  const effectiveStart =
    toUtcDayMs(params.activeStart) > toUtcDayMs(params.cycleStart)
      ? params.activeStart
      : params.cycleStart;
  const effectiveEnd =
    params.activeEnd &&
    toUtcDayMs(params.activeEnd) < toUtcDayMs(params.cycleEnd)
      ? params.activeEnd
      : params.cycleEnd;

  const activeDays = inclusiveDaysBetween(effectiveStart, effectiveEnd);
  if (activeDays <= 0 || totalDays <= 0) {
    return { activeDays: 0, totalDays, amount: new Decimal(0) };
  }

  if (activeDays === totalDays) {
    return {
      activeDays,
      totalDays,
      amount: toDecimal(params.monthlyRent).toDecimalPlaces(2),
    };
  }

  const amount = toDecimal(params.monthlyRent)
    .mul(activeDays)
    .div(totalDays)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  return { activeDays, totalDays, amount };
}
