import { OrderStatus } from "@dashboard/graphql";

import { type AnalyticsOrder } from "./analytics";
import { MAX_REGIONS, summarizeOperations } from "./operations";

const now = new Date(2026, 10, 30, 12);

const hoursAgo = (hours: number): string =>
  new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString();

const order = (overrides: Partial<AnalyticsOrder> = {}): AnalyticsOrder => ({
  created: hoursAgo(1),
  status: OrderStatus.UNFULFILLED,
  subtotalNet: 100,
  totalGross: 119,
  undiscountedTotalGross: 119,
  shippingGross: 7,
  totalCharged: 0,
  totalRefunded: 0,
  customer: { userId: null, email: "client@example.com", name: null },
  shippingRegion: "Tunis",
  lines: [],
  ...overrides,
});

describe("summarizeOperations", () => {
  it("counts orders per status of the current period", () => {
    // Arrange
    const currentOrders = [
      order(),
      order({ status: OrderStatus.FULFILLED }),
      order({ status: OrderStatus.FULFILLED }),
      order({ status: OrderStatus.CANCELED }),
    ];

    // Act
    const { statuses } = summarizeOperations({ currentOrders, allOrders: currentOrders, now });

    // Assert
    expect(statuses).toEqual([
      { status: OrderStatus.UNFULFILLED, count: 1 },
      { status: OrderStatus.PARTIALLY_FULFILLED, count: 0 },
      { status: OrderStatus.FULFILLED, count: 2 },
      { status: OrderStatus.PARTIALLY_RETURNED, count: 0 },
      { status: OrderStatus.RETURNED, count: 0 },
      { status: OrderStatus.CANCELED, count: 1 },
    ]);
  });

  it("ranks shipping regions of placed orders and groups the tail", () => {
    // Arrange
    const regions = Array.from({ length: MAX_REGIONS + 2 }, (_, index) => `Region ${index}`);
    const currentOrders = [
      order({ shippingRegion: "Sfax" }),
      order({ shippingRegion: "Sfax" }),
      order({ shippingRegion: "Sfax", status: OrderStatus.CANCELED }),
      order({ shippingRegion: null }),
      ...regions.map(region => order({ shippingRegion: region })),
    ];

    // Act
    const summary = summarizeOperations({ currentOrders, allOrders: currentOrders, now });

    // Assert
    expect(summary.regions).toHaveLength(MAX_REGIONS);
    expect(summary.regions[0]).toEqual({ region: "Sfax", orders: 2 });
    expect(summary.regions[MAX_REGIONS - 1]).toEqual({ region: null, orders: 4 });
  });

  it("flags orders waiting to ship for too long, including older ones", () => {
    // Arrange
    const old = order({ created: hoursAgo(24 * 40) });
    const currentOrders = [
      order({ created: hoursAgo(60), status: OrderStatus.PARTIALLY_FULFILLED }),
      order({ created: hoursAgo(60), status: OrderStatus.FULFILLED }),
      order({ created: hoursAgo(2) }),
      order({ totalGross: 0 }),
    ];

    // Act
    const summary = summarizeOperations({
      currentOrders,
      allOrders: [...currentOrders, old],
      now,
    });

    // Assert
    expect(summary.staleUnfulfilled).toBe(2);
    expect(summary.zeroTotal).toBe(1);
  });
});
