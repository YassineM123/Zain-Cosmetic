import { OrderStatus } from "@dashboard/graphql";

import {
  type AnalyticsOrder,
  compareMetric,
  computeAnalyticsMetrics,
  getAnalyticsWindow,
  getBucketIndex,
  summarizeHomeAnalytics,
} from "./analytics";

const order = (overrides: Partial<AnalyticsOrder> = {}): AnalyticsOrder => ({
  created: new Date(2026, 10, 28, 10).toISOString(),
  status: OrderStatus.UNFULFILLED,
  subtotalNet: 100,
  totalGross: 119,
  undiscountedTotalGross: 119,
  shippingGross: 7,
  totalCharged: 119,
  totalRefunded: 0,
  customer: { userId: null, email: "client@example.com", name: null },
  shippingRegion: null,
  lines: [],
  ...overrides,
});

describe("getAnalyticsWindow", () => {
  it("covers today plus the 29 previous days for 30 days, compared with the 30 days before", () => {
    // Arrange
    const now = new Date(2026, 10, 28, 14, 30);

    // Act
    const window = getAnalyticsWindow("30d", now);

    // Assert
    expect(window.currentStart).toEqual(new Date(2026, 9, 30));
    expect(window.previousStart).toEqual(new Date(2026, 8, 30));
    expect(window.buckets).toHaveLength(30);
    expect(window.buckets[0]).toEqual(new Date(2026, 9, 30));
    expect(window.buckets[29]).toEqual(new Date(2026, 10, 28));
    expect(window.bucketUnit).toBe("day");
  });

  it("compares today until now with yesterday until the same time", () => {
    // Arrange
    const now = new Date(2026, 10, 28, 14, 30);

    // Act
    const window = getAnalyticsWindow("today", now);

    // Assert
    expect(window.currentStart).toEqual(new Date(2026, 10, 28));
    expect(window.previousStart).toEqual(new Date(2026, 10, 27));
    expect(window.previousEnd).toEqual(new Date(2026, 10, 27, 14, 30));
    expect(window.bucketUnit).toBe("hour");
    expect(window.buckets).toHaveLength(15);
  });
});

describe("getBucketIndex", () => {
  it("places dates in their local day and ignores dates outside the current period", () => {
    // Arrange
    const window = getAnalyticsWindow("7d", new Date(2026, 10, 28, 12));

    // Act & Assert
    expect(getBucketIndex(window, new Date(2026, 10, 22, 0, 0))).toBe(0);
    expect(getBucketIndex(window, new Date(2026, 10, 28, 9))).toBe(6);
    expect(getBucketIndex(window, new Date(2026, 10, 21, 23, 59))).toBe(-1);
    expect(getBucketIndex(window, new Date(2026, 10, 28, 13))).toBe(-1);
  });
});

describe("computeAnalyticsMetrics", () => {
  it("returns zeros without orders", () => {
    // Arrange & Act
    const metrics = computeAnalyticsMetrics({ orders: [], newCustomers: 0, fractionDigits: 3 });

    // Assert
    expect(metrics).toEqual({
      netSales: 0,
      refunds: 0,
      discounts: 0,
      shipping: 0,
      totalCollected: 0,
      orders: 0,
      averageOrderValue: 0,
      newCustomers: 0,
      fulfillmentRate: 0,
      cancellationRate: 0,
    });
  });

  it("counts canceled orders only for refunds, collected money and the cancellation rate", () => {
    // Arrange
    const orders = [
      order({ status: OrderStatus.FULFILLED, subtotalNet: 50.125, totalRefunded: 10 }),
      order({ status: OrderStatus.UNFULFILLED, subtotalNet: 30.25 }),
      order({
        status: OrderStatus.CANCELED,
        subtotalNet: 999,
        totalCharged: 20,
        totalRefunded: 20,
      }),
    ];

    // Act
    const metrics = computeAnalyticsMetrics({ orders, newCustomers: 4, fractionDigits: 3 });

    // Assert
    expect(metrics.netSales).toBe(80.375);
    expect(metrics.orders).toBe(2);
    expect(metrics.averageOrderValue).toBe(40.188);
    expect(metrics.refunds).toBe(30);
    expect(metrics.totalCollected).toBe(119 * 2 + 20);
    expect(metrics.shipping).toBe(14);
    expect(metrics.fulfillmentRate).toBe(0.5);
    expect(metrics.cancellationRate).toBeCloseTo(1 / 3);
    expect(metrics.newCustomers).toBe(4);
  });

  it("sums discounts per order and never lets a surcharge reduce them", () => {
    // Arrange
    const orders = [
      order({ undiscountedTotalGross: 130, totalGross: 119 }),
      order({ undiscountedTotalGross: 100, totalGross: 105 }),
    ];

    // Act
    const metrics = computeAnalyticsMetrics({ orders, newCustomers: 0, fractionDigits: 3 });

    // Assert
    expect(metrics.discounts).toBe(11);
  });

  it("treats partially returned and returned orders as fulfilled", () => {
    // Arrange
    const orders = [
      order({ status: OrderStatus.PARTIALLY_RETURNED }),
      order({ status: OrderStatus.RETURNED }),
      order({ status: OrderStatus.PARTIALLY_FULFILLED }),
      order({ status: OrderStatus.UNFULFILLED }),
    ];

    // Act
    const metrics = computeAnalyticsMetrics({ orders, newCustomers: 0, fractionDigits: 3 });

    // Assert
    expect(metrics.fulfillmentRate).toBe(0.5);
  });

  it("ignores draft, unconfirmed and expired orders entirely", () => {
    // Arrange
    const orders = [
      order({ status: OrderStatus.DRAFT }),
      order({ status: OrderStatus.UNCONFIRMED }),
      order({ status: OrderStatus.EXPIRED }),
    ];

    // Act
    const metrics = computeAnalyticsMetrics({ orders, newCustomers: 0, fractionDigits: 3 });

    // Assert
    expect(metrics.orders).toBe(0);
    expect(metrics.totalCollected).toBe(0);
    expect(metrics.cancellationRate).toBe(0);
  });
});

describe("summarizeHomeAnalytics", () => {
  it("splits orders and customers between the current period, the previous period and the buckets", () => {
    // Arrange
    const window = getAnalyticsWindow("7d", new Date(2026, 10, 28, 12));
    const orders = [
      order({ created: new Date(2026, 10, 28, 9).toISOString(), subtotalNet: 10 }),
      order({ created: new Date(2026, 10, 22, 8).toISOString(), subtotalNet: 20 }),
      order({ created: new Date(2026, 10, 18, 8).toISOString(), subtotalNet: 5 }),
      // Previous period ends at 12:00 on Nov 21: this one is after that, so it is not compared.
      order({ created: new Date(2026, 10, 21, 13).toISOString(), subtotalNet: 1000 }),
    ];
    const customerJoinDates = [
      new Date(2026, 10, 28, 8).toISOString(),
      new Date(2026, 10, 16, 8).toISOString(),
    ];

    // Act
    const summary = summarizeHomeAnalytics({
      window,
      orders,
      customerJoinDates,
      fractionDigits: 3,
    });

    // Assert
    expect(summary.current.netSales).toBe(30);
    expect(summary.current.newCustomers).toBe(1);
    expect(summary.previous.netSales).toBe(5);
    expect(summary.previous.newCustomers).toBe(1);
    expect(summary.series.netSales).toEqual([20, 0, 0, 0, 0, 0, 10]);
    expect(summary.series.newCustomers).toEqual([0, 0, 0, 0, 0, 0, 1]);
  });
});

describe("compareMetric", () => {
  it("describes the change versus the previous period", () => {
    // Arrange & Act & Assert
    expect(compareMetric(5, 5)).toEqual({ kind: "unchanged" });
    expect(compareMetric(0, 0)).toEqual({ kind: "unchanged" });
    expect(compareMetric(10, 0)).toEqual({ kind: "new" });
    expect(compareMetric(15, 10)).toEqual({ kind: "change", ratio: 0.5 });
    expect(compareMetric(5, 10)).toEqual({ kind: "change", ratio: -0.5 });
  });
});
