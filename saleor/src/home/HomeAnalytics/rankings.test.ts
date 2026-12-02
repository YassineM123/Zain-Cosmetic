import { OrderStatus } from "@dashboard/graphql";

import { type AnalyticsOrder, type AnalyticsOrderLine } from "./analytics";
import {
  aggregateTopCustomers,
  aggregateTopProducts,
  sortCustomers,
  sortProducts,
} from "./rankings";

const line = (overrides: Partial<AnalyticsOrderLine> = {}): AnalyticsOrderLine => ({
  productId: "UHJvZHVjdDox",
  productName: "Serum",
  thumbnailUrl: null,
  quantity: 1,
  totalNet: 10,
  ...overrides,
});

const order = (overrides: Partial<AnalyticsOrder> = {}): AnalyticsOrder => ({
  created: new Date(2026, 10, 28, 10).toISOString(),
  status: OrderStatus.UNFULFILLED,
  subtotalNet: 100,
  totalGross: 119,
  undiscountedTotalGross: 119,
  shippingGross: 7,
  totalCharged: 0,
  totalRefunded: 0,
  customer: { userId: null, email: "amira@example.com", name: "Amira Ben Ali" },
  shippingRegion: "Tunis",
  lines: [line()],
  ...overrides,
});

describe("aggregateTopProducts", () => {
  it("adds up revenue and quantity per product of placed orders only", () => {
    // Arrange
    const orders = [
      order({ lines: [line({ quantity: 2, totalNet: 20.1 }), line({ totalNet: 0.2 })] }),
      order({
        lines: [
          line({ productId: "UHJvZHVjdDoy", productName: "Cream", quantity: 5, totalNet: 15 }),
        ],
      }),
      order({ status: OrderStatus.CANCELED, lines: [line({ quantity: 50, totalNet: 999 })] }),
    ];

    // Act
    const products = aggregateTopProducts(orders, 3);

    // Assert
    expect(products.map(({ name, revenue, quantity }) => ({ name, revenue, quantity }))).toEqual([
      { name: "Serum", revenue: 20.3, quantity: 3 },
      { name: "Cream", revenue: 15, quantity: 5 },
    ]);
  });

  it("keeps lines of deleted products, grouped by name", () => {
    // Arrange
    const orders = [order({ lines: [line({ productId: null }), line({ productId: null })] })];

    // Act
    const [product] = aggregateTopProducts(orders, 3);

    // Assert
    expect(product).toMatchObject({ productId: null, name: "Serum", quantity: 2 });
  });

  it("can rank by quantity sold", () => {
    // Arrange
    const products = aggregateTopProducts(
      [
        order({ lines: [line({ quantity: 1, totalNet: 100 })] }),
        order({
          lines: [
            line({ productId: "UHJvZHVjdDoy", productName: "Cream", quantity: 9, totalNet: 9 }),
          ],
        }),
      ],
      3,
    );

    // Act
    const byQuantity = sortProducts(products, "quantity");

    // Assert
    expect(byQuantity.map(product => product.name)).toEqual(["Cream", "Serum"]);
  });
});

describe("aggregateTopCustomers", () => {
  it("merges guest and account orders of the same email", () => {
    // Arrange
    const orders = [
      order({ customer: { userId: null, email: "Amira@Example.com", name: null }, totalGross: 50 }),
      order({
        customer: { userId: "VXNlcjox", email: "amira@example.com", name: "Amira Ben Ali" },
        totalGross: 30.5,
      }),
    ];

    // Act
    const [customer] = aggregateTopCustomers(orders, 3);

    // Assert
    expect(customer).toMatchObject({
      userId: "VXNlcjox",
      name: "Amira Ben Ali",
      spend: 80.5,
      orders: 2,
    });
  });

  it("skips canceled orders and orders without any customer reference", () => {
    // Arrange
    const orders = [
      order({ status: OrderStatus.CANCELED }),
      order({ customer: { userId: null, email: null, name: "Walk-in" } }),
    ];

    // Act
    const customers = aggregateTopCustomers(orders, 3);

    // Assert
    expect(customers).toEqual([]);
  });

  it("can rank by number of orders", () => {
    // Arrange
    const customers = aggregateTopCustomers(
      [
        order({
          customer: { userId: null, email: "big@example.com", name: null },
          totalGross: 900,
        }),
        order({ customer: { userId: null, email: "loyal@example.com", name: null } }),
        order({ customer: { userId: null, email: "loyal@example.com", name: null } }),
      ],
      3,
    );

    // Act
    const byOrders = sortCustomers(customers, "orders");

    // Assert
    expect(byOrders.map(customer => customer.email)).toEqual([
      "loyal@example.com",
      "big@example.com",
    ]);
  });
});
