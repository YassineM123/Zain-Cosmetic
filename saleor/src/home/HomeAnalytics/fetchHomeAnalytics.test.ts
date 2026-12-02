import { type ApolloClient } from "@apollo/client";
import { HomeAnalyticsOrdersDocument, OrderStatus } from "@dashboard/graphql";

import {
  collectPages,
  fetchHomeAnalyticsData,
  HomeAnalyticsFetchError,
} from "./fetchHomeAnalytics";

const page = (nodes: number[], hasNextPage: boolean, endCursor: string | null) => ({
  nodes,
  totalCount: 10,
  hasNextPage,
  endCursor,
});

describe("collectPages", () => {
  it("reads every page until the last one", async () => {
    // Arrange
    const fetchPage = jest
      .fn()
      .mockResolvedValueOnce(page([1, 2], true, "a"))
      .mockResolvedValueOnce(page([3], false, null));

    // Act
    const result = await collectPages(fetchPage, 5);

    // Assert
    expect(result).toEqual({ nodes: [1, 2, 3], totalCount: 10, capped: false });
    expect(fetchPage).toHaveBeenNthCalledWith(1, null);
    expect(fetchPage).toHaveBeenNthCalledWith(2, "a");
  });

  it("stops at the page cap and reports it", async () => {
    // Arrange
    let cursor = 0;
    const fetchPage = jest.fn(async () => {
      cursor += 1;

      return page([cursor], true, `c${cursor}`);
    });

    // Act
    const result = await collectPages(fetchPage, 3);

    // Assert
    expect(result.capped).toBe(true);
    expect(result.nodes).toEqual([1, 2, 3]);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it("fails when the cursor does not advance", async () => {
    // Arrange
    const fetchPage = jest
      .fn()
      .mockResolvedValueOnce(page([1], true, "a"))
      .mockResolvedValueOnce(page([2], true, "a"));

    // Act & Assert
    await expect(collectPages(fetchPage, 5)).rejects.toBeInstanceOf(HomeAnalyticsFetchError);
  });
});

describe("fetchHomeAnalyticsData", () => {
  const orderNode = {
    __typename: "Order",
    id: "T3JkZXI6MQ==",
    created: "2026-11-28T09:00:00+00:00",
    status: OrderStatus.FULFILLED,
    subtotal: { __typename: "TaxedMoney", net: { __typename: "Money", amount: 50.5 } },
    total: { __typename: "TaxedMoney", gross: { __typename: "Money", amount: 60 } },
    undiscountedTotal: { __typename: "TaxedMoney", gross: { __typename: "Money", amount: 65 } },
    shippingPrice: { __typename: "TaxedMoney", gross: { __typename: "Money", amount: 7 } },
    totalCharged: { __typename: "Money", amount: 60 },
    totalRefunded: { __typename: "Money", amount: 0 },
    userEmail: "guest@example.com",
    user: null,
    billingAddress: { __typename: "Address", firstName: "Amira", lastName: "Ben Ali" },
    shippingAddress: {
      __typename: "Address",
      countryArea: "Sfax",
      city: "Sakiet Ezzit",
      country: { __typename: "CountryDisplay", code: "TN", country: "Tunisia" },
    },
    lines: [
      {
        __typename: "OrderLine",
        id: "T3JkZXJMaW5lOjE=",
        productName: "Serum",
        quantity: 2,
        thumbnail: { __typename: "Image", url: "https://cdn.example.com/serum.png" },
        variant: {
          __typename: "ProductVariant",
          id: "UHJvZHVjdFZhcmlhbnQ6MQ==",
          product: { __typename: "Product", id: "UHJvZHVjdDox" },
        },
        totalPrice: { __typename: "TaxedMoney", net: { __typename: "Money", amount: 50.5 } },
      },
    ],
  };

  it("flattens orders and customers for the analytics window", async () => {
    // Arrange
    const query = jest.fn(async ({ query: document }) => {
      if (document === HomeAnalyticsOrdersDocument) {
        return {
          data: {
            orders: {
              totalCount: 1,
              pageInfo: { hasNextPage: false, endCursor: null },
              edges: [{ node: orderNode }],
            },
          },
        };
      }

      return {
        data: {
          customers: {
            totalCount: 1,
            pageInfo: { hasNextPage: false, endCursor: null },
            edges: [{ node: { id: "VXNlcjox", dateJoined: "2026-11-27T10:00:00+00:00" } }],
          },
        },
      };
    });
    const client = { query } as unknown as ApolloClient<object>;
    const from = new Date("2026-10-01T00:00:00Z");
    const to = new Date("2026-11-28T12:00:00Z");

    // Act
    const data = await fetchHomeAnalyticsData(client, { channelId: "Q2hhbm5lbDox", from, to });

    // Assert
    expect(data).toEqual({
      orders: [
        {
          created: "2026-11-28T09:00:00+00:00",
          status: OrderStatus.FULFILLED,
          subtotalNet: 50.5,
          totalGross: 60,
          undiscountedTotalGross: 65,
          shippingGross: 7,
          totalCharged: 60,
          totalRefunded: 0,
          customer: { userId: null, email: "guest@example.com", name: "Amira Ben Ali" },
          shippingRegion: "Sfax",
          lines: [
            {
              productId: "UHJvZHVjdDox",
              productName: "Serum",
              thumbnailUrl: "https://cdn.example.com/serum.png",
              quantity: 2,
              totalNet: 50.5,
            },
          ],
        },
      ],
      customerJoinDates: ["2026-11-27T10:00:00+00:00"],
      ordersTotalCount: 1,
      ordersCapped: false,
      customersCapped: false,
    });
    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        query: HomeAnalyticsOrdersDocument,
        fetchPolicy: "network-only",
        variables: expect.objectContaining({
          channelId: "Q2hhbm5lbDox",
          createdGte: from.toISOString(),
          createdLte: to.toISOString(),
          first: 100,
        }),
      }),
    );
  });

  it("turns a GraphQL error into a fetch error", async () => {
    // Arrange
    const client = {
      query: jest.fn(async () => ({ data: undefined, error: new Error("Permission denied") })),
    } as unknown as ApolloClient<object>;

    // Act & Assert
    await expect(
      fetchHomeAnalyticsData(client, {
        channelId: "Q2hhbm5lbDox",
        from: new Date(),
        to: new Date(),
      }),
    ).rejects.toThrow("Permission denied");
  });
});
