import { useApolloClient } from "@apollo/client";
import {
  ProductInsightsOrdersDocument,
  type ProductInsightsOrdersQuery,
  type ProductInsightsOrdersQueryVariables,
  ProductInsightsVariantsDocument,
  type ProductInsightsVariantsQuery,
  type ProductInsightsVariantsQueryVariables,
} from "@dashboard/graphql";
import {
  type AnalyticsPeriod,
  type AnalyticsWindow,
  getAnalyticsWindow,
} from "@dashboard/home/HomeAnalytics/analytics";
import {
  ANALYTICS_PAGE_SIZE,
  collectPages,
  HomeAnalyticsFetchError,
  MAX_ANALYTICS_ORDER_PAGES,
} from "@dashboard/home/HomeAnalytics/fetchHomeAnalytics";
import { useEffect, useState } from "react";

import { type InsightsOrder, type VariantStock } from "./insights";

type OrderNode = NonNullable<ProductInsightsOrdersQuery["orders"]>["edges"][number]["node"];
type VariantNode = NonNullable<
  NonNullable<ProductInsightsVariantsQuery["product"]>["productVariants"]
>["edges"][number]["node"];

const toCustomerKey = (node: OrderNode): string | null => {
  const email = (node.user?.email || node.userEmail)?.trim().toLowerCase();

  if (email) {
    return `email:${email}`;
  }

  return node.user ? `user:${node.user.id}` : null;
};

const toInsightsOrder = (node: OrderNode): InsightsOrder => ({
  created: node.created,
  status: node.status,
  channelId: node.channel.id,
  customerKey: toCustomerKey(node),
  lines: node.lines.map(line => ({
    variantId: line.variant?.id ?? null,
    productId: line.variant?.product.id ?? null,
    quantity: line.quantity,
    totalNet: line.totalPrice.net.amount,
  })),
});

const toVariantStock = (node: VariantNode): VariantStock => ({
  id: node.id,
  name: node.name,
  sku: node.sku ?? null,
  trackInventory: node.trackInventory,
  available: (node.stocks ?? []).reduce(
    (total, stock) => total + stock.quantity - stock.quantityAllocated,
    0,
  ),
});

export interface ProductInsightsData {
  window: AnalyticsWindow;
  orders: InsightsOrder[];
  variants: VariantStock[];
  /** True when more orders matched than were read (the oldest are missing). */
  ordersCapped: boolean;
}

interface UseProductInsights {
  data: ProductInsightsData | null;
  loading: boolean;
  error: boolean;
}

/** Orders of every channel over twice the period (for comparison) and the product's variant stock. */
export const useProductInsights = ({
  productId,
  period,
}: {
  productId: string | undefined;
  period: AnalyticsPeriod;
}): UseProductInsights => {
  const client = useApolloClient();
  const [data, setData] = useState<ProductInsightsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(
    function loadProductInsights() {
      if (!productId) {
        return;
      }

      let isCurrent = true;
      const now = new Date();
      const window = getAnalyticsWindow(period, now);

      setLoading(true);
      setError(false);

      const ordersRequest = collectPages(async after => {
        const variables: ProductInsightsOrdersQueryVariables = {
          first: ANALYTICS_PAGE_SIZE,
          after,
          createdGte: window.previousStart.toISOString(),
          createdLte: now.toISOString(),
        };
        const result = await client.query<ProductInsightsOrdersQuery>({
          query: ProductInsightsOrdersDocument,
          variables,
          fetchPolicy: "network-only",
        });
        const connection = result.data?.orders;

        if (result.error || !connection) {
          throw new HomeAnalyticsFetchError(result.error?.message ?? "Orders could not be loaded");
        }

        return {
          nodes: connection.edges.map(edge => toInsightsOrder(edge.node)),
          totalCount: connection.totalCount,
          hasNextPage: connection.pageInfo.hasNextPage,
          endCursor: connection.pageInfo.endCursor,
        };
      }, MAX_ANALYTICS_ORDER_PAGES);

      const variablesForVariants: ProductInsightsVariantsQueryVariables = { id: productId };
      const variantsRequest = client.query<ProductInsightsVariantsQuery>({
        query: ProductInsightsVariantsDocument,
        variables: variablesForVariants,
        fetchPolicy: "network-only",
      });

      Promise.all([ordersRequest, variantsRequest])
        .then(([orders, variants]) => {
          if (!isCurrent) {
            return;
          }

          setData({
            window,
            orders: orders.nodes,
            variants: (variants.data?.product?.productVariants?.edges ?? []).map(edge =>
              toVariantStock(edge.node),
            ),
            ordersCapped: orders.capped,
          });
          setLoading(false);
        })
        .catch(() => {
          if (!isCurrent) {
            return;
          }

          setError(true);
          setLoading(false);
        });

      return function ignoreStaleProductInsights() {
        isCurrent = false;
      };
    },
    [client, productId, period],
  );

  return { data, loading, error };
};
