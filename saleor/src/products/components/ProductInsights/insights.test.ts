import { OrderStatus } from "@dashboard/graphql";
import { getAnalyticsWindow } from "@dashboard/home/HomeAnalytics/analytics";

import {
  computeProductInsights,
  computeVariantVelocity,
  type InsightsOrder,
  type InsightsOrderLine,
  type ProductInsights,
  type VariantStock,
} from "./insights";

const PRODUCT = "UHJvZHVjdDox";
const TND = "Q2hhbm5lbDox";
const EUR = "Q2hhbm5lbDoy";
const now = new Date(2026, 10, 30, 12);
const window = getAnalyticsWindow("7d", now);

const daysAgo = (days: number): string =>
  new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

const line = (overrides: Partial<InsightsOrderLine> = {}): InsightsOrderLine => ({
  variantId: "VmFyaWFudDox",
  productId: PRODUCT,
  quantity: 1,
  totalNet: 10,
  ...overrides,
});

const order = (overrides: Partial<InsightsOrder> = {}): InsightsOrder => ({
  created: daysAgo(1),
  status: OrderStatus.UNFULFILLED,
  channelId: TND,
  customerKey: "email:amira@example.com",
  lines: [line()],
  ...overrides,
});

const compute = (orders: InsightsOrder[]): ProductInsights =>
  computeProductInsights({
    orders,
    productId: PRODUCT,
    channelId: TND,
    window,
    fractionDigits: 3,
    channelFractionDigits: { [TND]: 3, [EUR]: 2 },
  });

describe("computeProductInsights", () => {
  it("sums the product's lines of placed orders of the selected channel", () => {
    // Arrange
    const orders = [
      order({ lines: [line({ quantity: 2, totalNet: 20.1 }), line({ productId: "other" })] }),
      order({ lines: [line({ totalNet: 0.2 })] }),
      order({ status: OrderStatus.CANCELED }),
      order({ lines: [line({ productId: "other" })] }),
      order({ created: daysAgo(9), lines: [line({ totalNet: 5 })] }),
    ];

    // Act
    const insights = compute(orders);

    // Assert
    expect(insights.current).toEqual({ revenue: 20.3, units: 3, orders: 2 });
    expect(insights.previous).toEqual({ revenue: 5, units: 1, orders: 1 });
    expect(insights.series.units.reduce((total, value) => total + value, 0)).toBe(3);
  });

  it("breaks the current period down by channel and counts variant units across channels", () => {
    // Arrange
    const orders = [
      order(),
      order({ channelId: EUR, lines: [line({ quantity: 3 })] }),
      order({ channelId: EUR }),
    ];

    // Act
    const insights = compute(orders);

    // Assert
    expect(insights.byChannel).toEqual([
      { channelId: EUR, revenue: 20, units: 4, orders: 2 },
      { channelId: TND, revenue: 10, units: 1, orders: 1 },
    ]);
    expect(insights.current.orders).toBe(1);
    expect(insights.unitsByVariant).toEqual({ VmFyaWFudDox: 5 });
  });

  it("rounds each channel's revenue using that channel's currency precision", () => {
    // Arrange
    const orders = [
      order({ channelId: TND, lines: [line({ totalNet: 10.126 })] }),
      order({ channelId: EUR, lines: [line({ totalNet: 10.126 })] }),
    ];

    // Act
    const insights = compute(orders);

    // Assert
    expect(insights.byChannel.find(entry => entry.channelId === TND)?.revenue).toBe(10.126);
    expect(insights.byChannel.find(entry => entry.channelId === EUR)?.revenue).toBe(10.13);
  });

  it("counts buyers with an earlier order of anything as returning", () => {
    // Arrange
    const orders = [
      order({ customerKey: "email:loyal@example.com" }),
      order({
        customerKey: "email:loyal@example.com",
        created: daysAgo(12),
        lines: [line({ productId: "other" })],
      }),
      order({ customerKey: "email:first@example.com" }),
      order({ customerKey: null }),
    ];

    // Act
    const { buyers } = compute(orders);

    // Assert
    expect(buyers).toEqual({ new: 1, returning: 1 });
  });
});

describe("computeVariantVelocity", () => {
  const variant = (overrides: Partial<VariantStock> = {}): VariantStock => ({
    id: "VmFyaWFudDox",
    name: "50 ml",
    sku: "SER-50",
    trackInventory: true,
    available: 30,
    ...overrides,
  });

  it("estimates days of stock left at the period's pace", () => {
    // Arrange
    const variants = [
      variant(),
      variant({ id: "VmFyaWFudDoy", name: "100 ml", available: 5 }),
      variant({ id: "VmFyaWFudDoz", name: "Gift", trackInventory: false }),
    ];

    // Act
    const rows = computeVariantVelocity({
      variants,
      unitsByVariant: { VmFyaWFudDox: 15, VmFyaWFudDoz: 2 },
      periodDays: 30,
    });

    // Assert
    expect(rows.map(({ name, sold, daysLeft }) => ({ name, sold, daysLeft }))).toEqual([
      { name: "50 ml", sold: 15, daysLeft: 60 },
      { name: "Gift", sold: 2, daysLeft: null },
      { name: "100 ml", sold: 0, daysLeft: null },
    ]);
  });
});
