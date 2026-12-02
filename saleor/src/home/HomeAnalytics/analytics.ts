import { roundMoneyByDigits } from "@dashboard/components/Money";
import { OrderStatus } from "@dashboard/graphql";

export type AnalyticsPeriod = "today" | "7d" | "30d" | "90d";

export const ANALYTICS_PERIODS: readonly AnalyticsPeriod[] = ["today", "7d", "30d", "90d"];

export const DEFAULT_ANALYTICS_PERIOD: AnalyticsPeriod = "30d";

const PERIOD_DAYS: Record<AnalyticsPeriod, number> = {
  today: 1,
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

export type AnalyticsBucketUnit = "hour" | "day";

/**
 * Time ranges used by the home analytics, in the browser's local time.
 *
 * - The current period ends now and starts at local midnight, N - 1 days ago
 *   ("30 days" = today plus the 29 days before it).
 * - The previous period has the same length and ends where the current one
 *   starts, so "today until 14:00" is compared with "yesterday until 14:00".
 */
export interface AnalyticsWindow {
  period: AnalyticsPeriod;
  currentStart: Date;
  now: Date;
  previousStart: Date;
  previousEnd: Date;
  bucketUnit: AnalyticsBucketUnit;
  /** Start of every chart bucket of the current period, oldest first. */
  buckets: Date[];
}

const startOfLocalDay = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

const addLocalDays = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export const getAnalyticsWindow = (period: AnalyticsPeriod, now: Date): AnalyticsWindow => {
  const days = PERIOD_DAYS[period];
  const currentStart = addLocalDays(startOfLocalDay(now), -(days - 1));
  const previousStart = addLocalDays(currentStart, -days);
  const previousEnd = new Date(previousStart.getTime() + (now.getTime() - currentStart.getTime()));

  if (period === "today") {
    const buckets = Array.from(
      { length: now.getHours() + 1 },
      (_, hour) =>
        new Date(currentStart.getFullYear(), currentStart.getMonth(), currentStart.getDate(), hour),
    );

    return { period, currentStart, now, previousStart, previousEnd, bucketUnit: "hour", buckets };
  }

  const buckets = Array.from({ length: days }, (_, day) => addLocalDays(currentStart, day));

  return { period, currentStart, now, previousStart, previousEnd, bucketUnit: "day", buckets };
};

export interface AnalyticsOrderLine {
  /** Null when the product was deleted after the order was placed. */
  productId: string | null;
  productName: string;
  thumbnailUrl: string | null;
  quantity: number;
  /** Line total without tax. */
  totalNet: number;
}

export interface AnalyticsCustomer {
  /** Staff-facing account id, null for guest checkouts. */
  userId: string | null;
  email: string | null;
  /** "First Last" from the account or the billing address, null when unknown. */
  name: string | null;
}

/** Order fields the analytics need, already flattened from the GraphQL response. */
export interface AnalyticsOrder {
  created: string;
  status: OrderStatus;
  subtotalNet: number;
  totalGross: number;
  undiscountedTotalGross: number;
  shippingGross: number;
  totalCharged: number;
  totalRefunded: number;
  customer: AnalyticsCustomer;
  /** Region of the shipping address (the governorate for Tunisia), null without one. */
  shippingRegion: string | null;
  lines: AnalyticsOrderLine[];
}

export interface AnalyticsMetrics {
  /** Sum of order subtotals after discounts, without tax and shipping, of placed orders. */
  netSales: number;
  /** Sum of amounts refunded on orders created in the period (placed or canceled). */
  refunds: number;
  /** Sum of (undiscounted total - total) of placed orders; never negative per order. */
  discounts: number;
  /** Sum of shipping prices (gross) of placed orders. */
  shipping: number;
  /** Sum of amounts charged on orders created in the period (placed or canceled). */
  totalCollected: number;
  /** Number of placed orders. */
  orders: number;
  /** Net sales divided by the number of placed orders, 0 without orders. */
  averageOrderValue: number;
  /** Customer accounts created in the period (shop-wide, guests are not counted). */
  newCustomers: number;
  /** Share (0..1) of placed orders that are fully fulfilled or returned afterwards. */
  fulfillmentRate: number;
  /** Share (0..1) of canceled orders among placed and canceled orders. */
  cancellationRate: number;
}

export type AnalyticsMetricKey = keyof AnalyticsMetrics;

/** Orders that were placed and not canceled. DRAFT, UNCONFIRMED and EXPIRED never count. */
const PLACED_STATUSES: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.UNFULFILLED,
  OrderStatus.PARTIALLY_FULFILLED,
  OrderStatus.FULFILLED,
  OrderStatus.PARTIALLY_RETURNED,
  OrderStatus.RETURNED,
]);

/** Placed orders whose items all left the warehouse (returns happen after fulfillment). */
const FULFILLED_STATUSES: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.FULFILLED,
  OrderStatus.PARTIALLY_RETURNED,
  OrderStatus.RETURNED,
]);

export const isPlacedOrder = (order: { status: OrderStatus }): boolean =>
  PLACED_STATUSES.has(order.status);

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

const ratio = (part: number, whole: number): number => (whole > 0 ? part / whole : 0);

export const computeAnalyticsMetrics = ({
  orders,
  newCustomers,
  fractionDigits,
}: {
  orders: AnalyticsOrder[];
  newCustomers: number;
  /** Minor-unit precision of the channel currency (TND = 3). */
  fractionDigits: number;
}): AnalyticsMetrics => {
  const placed = orders.filter(order => PLACED_STATUSES.has(order.status));
  const canceledCount = orders.filter(order => order.status === OrderStatus.CANCELED).length;
  const counted = orders.filter(
    order => PLACED_STATUSES.has(order.status) || order.status === OrderStatus.CANCELED,
  );
  const round = (amount: number): number => roundMoneyByDigits(amount, fractionDigits);
  const netSales = round(sum(placed.map(order => order.subtotalNet)));

  return {
    netSales,
    refunds: round(sum(counted.map(order => order.totalRefunded))),
    discounts: round(
      sum(placed.map(order => Math.max(0, order.undiscountedTotalGross - order.totalGross))),
    ),
    shipping: round(sum(placed.map(order => order.shippingGross))),
    totalCollected: round(sum(counted.map(order => order.totalCharged))),
    orders: placed.length,
    averageOrderValue: round(ratio(netSales, placed.length)),
    newCustomers,
    fulfillmentRate: ratio(
      placed.filter(order => FULFILLED_STATUSES.has(order.status)).length,
      placed.length,
    ),
    cancellationRate: ratio(canceledCount, placed.length + canceledCount),
  };
};

const isWithin = (date: Date, start: Date, end: Date, includeEnd: boolean): boolean =>
  date >= start && (includeEnd ? date <= end : date < end);

/** Index of the chart bucket a date falls into, or -1 when it is outside the current period. */
export const getBucketIndex = (window: AnalyticsWindow, date: Date): number => {
  if (!isWithin(date, window.currentStart, window.now, true)) {
    return -1;
  }

  if (window.bucketUnit === "hour") {
    return date.getHours() < window.buckets.length ? date.getHours() : -1;
  }

  const dayStart = startOfLocalDay(date).getTime();

  return window.buckets.findIndex(bucket => bucket.getTime() === dayStart);
};

export interface HomeAnalyticsSummary {
  current: AnalyticsMetrics;
  previous: AnalyticsMetrics;
  /** Value of every metric for each bucket of `window.buckets`. */
  series: Record<AnalyticsMetricKey, number[]>;
}

const METRIC_KEYS: AnalyticsMetricKey[] = [
  "netSales",
  "refunds",
  "discounts",
  "shipping",
  "totalCollected",
  "orders",
  "averageOrderValue",
  "newCustomers",
  "fulfillmentRate",
  "cancellationRate",
];

export const summarizeHomeAnalytics = ({
  window,
  orders,
  customerJoinDates,
  fractionDigits,
}: {
  window: AnalyticsWindow;
  orders: AnalyticsOrder[];
  customerJoinDates: string[];
  fractionDigits: number;
}): HomeAnalyticsSummary => {
  const ordersWithDate = orders.map(order => ({ order, date: new Date(order.created) }));
  const joinDates = customerJoinDates.map(value => new Date(value));

  const currentOrders = ordersWithDate
    .filter(({ date }) => isWithin(date, window.currentStart, window.now, true))
    .map(({ order }) => order);
  const previousOrders = ordersWithDate
    .filter(({ date }) => isWithin(date, window.previousStart, window.previousEnd, false))
    .map(({ order }) => order);

  const ordersPerBucket: AnalyticsOrder[][] = window.buckets.map(() => []);
  const customersPerBucket: number[] = window.buckets.map(() => 0);

  ordersWithDate.forEach(({ order, date }) => {
    const index = getBucketIndex(window, date);

    if (index >= 0) {
      ordersPerBucket[index].push(order);
    }
  });
  joinDates.forEach(date => {
    const index = getBucketIndex(window, date);

    if (index >= 0) {
      customersPerBucket[index] += 1;
    }
  });

  const bucketMetrics = ordersPerBucket.map((bucketOrders, index) =>
    computeAnalyticsMetrics({
      orders: bucketOrders,
      newCustomers: customersPerBucket[index],
      fractionDigits,
    }),
  );
  const series = Object.fromEntries(
    METRIC_KEYS.map(key => [key, bucketMetrics.map(metrics => metrics[key])]),
  ) as Record<AnalyticsMetricKey, number[]>;

  return {
    current: computeAnalyticsMetrics({
      orders: currentOrders,
      newCustomers: joinDates.filter(date => isWithin(date, window.currentStart, window.now, true))
        .length,
      fractionDigits,
    }),
    previous: computeAnalyticsMetrics({
      orders: previousOrders,
      newCustomers: joinDates.filter(date =>
        isWithin(date, window.previousStart, window.previousEnd, false),
      ).length,
      fractionDigits,
    }),
    series,
  };
};

export type MetricChange =
  | { kind: "unchanged" }
  | { kind: "new" }
  | { kind: "change"; ratio: number };

/**
 * Change of a metric versus the previous period. "new" when the previous value
 * was zero and the current one is not; the ratio is relative (0.25 = +25%).
 */
export const compareMetric = (current: number, previous: number): MetricChange => {
  if (current === previous) {
    return { kind: "unchanged" };
  }

  if (previous === 0) {
    return { kind: "new" };
  }

  return { kind: "change", ratio: (current - previous) / Math.abs(previous) };
};
