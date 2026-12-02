import { type ApolloClient } from "@apollo/client";
import {
  HomeAnalyticsCustomersDocument,
  type HomeAnalyticsCustomersQuery,
  type HomeAnalyticsCustomersQueryVariables,
  HomeAnalyticsOrdersDocument,
  type HomeAnalyticsOrdersQuery,
  type HomeAnalyticsOrdersQueryVariables,
} from "@dashboard/graphql";

import { type AnalyticsCustomer, type AnalyticsOrder, type AnalyticsOrderLine } from "./analytics";

export const ANALYTICS_PAGE_SIZE = 100;

/** At most 2,000 orders are read; beyond that the oldest ones are left out and the UI says so. */
export const MAX_ANALYTICS_ORDER_PAGES = 20;

export const MAX_ANALYTICS_CUSTOMER_PAGES = 10;

export class HomeAnalyticsFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HomeAnalyticsFetchError";
  }
}

interface Page<TNode> {
  nodes: TNode[];
  totalCount: number | null;
  hasNextPage: boolean;
  endCursor: string | null;
}

interface CollectedPages<TNode> {
  nodes: TNode[];
  totalCount: number;
  capped: boolean;
}

/**
 * Reads pages until the end or until `maxPages`. Hitting the cap is not an
 * error (the caller reports it), but a cursor that does not move is.
 */
export const collectPages = async <TNode>(
  fetchPage: (after: string | null) => Promise<Page<TNode>>,
  maxPages: number,
): Promise<CollectedPages<TNode>> => {
  const nodes: TNode[] = [];
  let after: string | null = null;
  let totalCount = 0;

  for (let pageNumber = 1; pageNumber <= maxPages; pageNumber += 1) {
    const page = await fetchPage(after);

    nodes.push(...page.nodes);
    totalCount = page.totalCount ?? nodes.length;

    if (!page.hasNextPage) {
      return { nodes, totalCount, capped: false };
    }

    if (!page.endCursor || page.endCursor === after || page.nodes.length === 0) {
      throw new HomeAnalyticsFetchError("Pagination did not advance while loading analytics");
    }

    after = page.endCursor;
  }

  return { nodes, totalCount, capped: true };
};

export interface HomeAnalyticsData {
  orders: AnalyticsOrder[];
  customerJoinDates: string[];
  /** Orders matching the window on the server, including those beyond the cap. */
  ordersTotalCount: number;
  ordersCapped: boolean;
  customersCapped: boolean;
}

type OrderNode = NonNullable<HomeAnalyticsOrdersQuery["orders"]>["edges"][number]["node"];

const joinName = (firstName?: string | null, lastName?: string | null): string | null =>
  [firstName, lastName].filter(Boolean).join(" ").trim() || null;

const toAnalyticsCustomer = (node: OrderNode): AnalyticsCustomer => ({
  userId: node.user?.id ?? null,
  email: node.user?.email || node.userEmail || null,
  name:
    joinName(node.user?.firstName, node.user?.lastName) ??
    joinName(node.billingAddress?.firstName, node.billingAddress?.lastName),
});

const toShippingRegion = (node: OrderNode): string | null => {
  const address = node.shippingAddress;

  if (!address) {
    return null;
  }

  return address.countryArea || address.city || address.country.country || null;
};

const toAnalyticsOrderLine = (line: OrderNode["lines"][number]): AnalyticsOrderLine => ({
  productId: line.variant?.product.id ?? null,
  productName: line.productName,
  thumbnailUrl: line.thumbnail?.url ?? null,
  quantity: line.quantity,
  totalNet: line.totalPrice.net.amount,
});

const toAnalyticsOrder = (node: OrderNode): AnalyticsOrder => ({
  created: node.created,
  status: node.status,
  subtotalNet: node.subtotal.net.amount,
  totalGross: node.total.gross.amount,
  undiscountedTotalGross: node.undiscountedTotal.gross.amount,
  shippingGross: node.shippingPrice.gross.amount,
  totalCharged: node.totalCharged.amount,
  totalRefunded: node.totalRefunded.amount,
  customer: toAnalyticsCustomer(node),
  shippingRegion: toShippingRegion(node),
  lines: node.lines.map(toAnalyticsOrderLine),
});

export const fetchHomeAnalyticsData = async (
  client: ApolloClient<object>,
  { channelId, from, to }: { channelId: string; from: Date; to: Date },
): Promise<HomeAnalyticsData> => {
  const [orders, customers] = await Promise.all([
    collectPages(async after => {
      const variables: HomeAnalyticsOrdersQueryVariables = {
        first: ANALYTICS_PAGE_SIZE,
        after,
        channelId,
        createdGte: from.toISOString(),
        createdLte: to.toISOString(),
      };
      const result = await client.query<HomeAnalyticsOrdersQuery>({
        query: HomeAnalyticsOrdersDocument,
        variables,
        fetchPolicy: "network-only",
      });
      const connection = result.data?.orders;

      if (result.error || !connection) {
        throw new HomeAnalyticsFetchError(result.error?.message ?? "Orders could not be loaded");
      }

      return {
        nodes: connection.edges.map(edge => toAnalyticsOrder(edge.node)),
        totalCount: connection.totalCount,
        hasNextPage: connection.pageInfo.hasNextPage,
        endCursor: connection.pageInfo.endCursor,
      };
    }, MAX_ANALYTICS_ORDER_PAGES),
    collectPages(async after => {
      const variables: HomeAnalyticsCustomersQueryVariables = {
        first: ANALYTICS_PAGE_SIZE,
        after,
        joinedGte: from.toISOString(),
        joinedLte: to.toISOString(),
      };
      const result = await client.query<HomeAnalyticsCustomersQuery>({
        query: HomeAnalyticsCustomersDocument,
        variables,
        fetchPolicy: "network-only",
      });
      const connection = result.data?.customers;

      if (result.error || !connection) {
        throw new HomeAnalyticsFetchError(result.error?.message ?? "Customers could not be loaded");
      }

      return {
        nodes: connection.edges.map(edge => edge.node.dateJoined as string),
        totalCount: connection.totalCount,
        hasNextPage: connection.pageInfo.hasNextPage,
        endCursor: connection.pageInfo.endCursor,
      };
    }, MAX_ANALYTICS_CUSTOMER_PAGES),
  ]);

  return {
    orders: orders.nodes,
    customerJoinDates: customers.nodes,
    ordersTotalCount: orders.totalCount,
    ordersCapped: orders.capped,
    customersCapped: customers.capped,
  };
};
