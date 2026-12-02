import { OrderStatus } from "@dashboard/graphql";

import { type AnalyticsOrder, isPlacedOrder } from "./analytics";

/** Statuses shown in the order status breakdown, in workflow order. */
export const OPERATIONS_STATUSES = [
  OrderStatus.UNFULFILLED,
  OrderStatus.PARTIALLY_FULFILLED,
  OrderStatus.FULFILLED,
  OrderStatus.PARTIALLY_RETURNED,
  OrderStatus.RETURNED,
  OrderStatus.CANCELED,
] as const;

export type OperationsStatus = (typeof OPERATIONS_STATUSES)[number];

export interface StatusCount {
  status: OperationsStatus;
  count: number;
}

export interface RegionCount {
  /** Null for the bucket that groups every region past the limit. */
  region: string | null;
  orders: number;
}

export interface OperationsSummary {
  statuses: StatusCount[];
  /** Placed orders per shipping region, most orders first. */
  regions: RegionCount[];
  /** Placed orders still waiting to ship after `STALE_UNFULFILLED_HOURS`. */
  staleUnfulfilled: number;
  /** Placed orders with a zero total: usually a pricing or voucher mistake. */
  zeroTotal: number;
}

export const STALE_UNFULFILLED_HOURS = 48;

export const MAX_REGIONS = 8;

const WAITING_STATUSES: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.UNFULFILLED,
  OrderStatus.PARTIALLY_FULFILLED,
]);

const countRegions = (orders: AnalyticsOrder[]): RegionCount[] => {
  const counts = new Map<string, number>();

  orders.forEach(order => {
    const region = order.shippingRegion?.trim();

    if (region) {
      counts.set(region, (counts.get(region) ?? 0) + 1);
    }
  });

  const sorted = [...counts.entries()]
    .map(([region, count]) => ({ region, orders: count }))
    .sort((a, b) => b.orders - a.orders || a.region.localeCompare(b.region));

  if (sorted.length <= MAX_REGIONS) {
    return sorted;
  }

  const shown: RegionCount[] = sorted.slice(0, MAX_REGIONS - 1);
  const others = sorted.slice(MAX_REGIONS - 1).reduce((total, entry) => total + entry.orders, 0);

  return [...shown, { region: null, orders: others }];
};

/**
 * Operational view of the current period. `allOrders` may reach further back:
 * an order placed before the period that still waits to ship is still a problem.
 */
export const summarizeOperations = ({
  currentOrders,
  allOrders,
  now,
}: {
  currentOrders: AnalyticsOrder[];
  allOrders: AnalyticsOrder[];
  now: Date;
}): OperationsSummary => {
  const placed = currentOrders.filter(isPlacedOrder);
  const staleBefore = now.getTime() - STALE_UNFULFILLED_HOURS * 60 * 60 * 1000;

  return {
    statuses: OPERATIONS_STATUSES.map(status => ({
      status,
      count: currentOrders.filter(order => order.status === status).length,
    })),
    regions: countRegions(placed),
    staleUnfulfilled: allOrders.filter(
      order =>
        WAITING_STATUSES.has(order.status) && new Date(order.created).getTime() < staleBefore,
    ).length,
    zeroTotal: placed.filter(order => order.totalGross === 0).length,
  };
};
