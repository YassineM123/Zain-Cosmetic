import { roundMoneyByDigits } from "@dashboard/components/Money";
import { type OrderStatus } from "@dashboard/graphql";
import {
  type AnalyticsWindow,
  getBucketIndex,
  isPlacedOrder,
} from "@dashboard/home/HomeAnalytics/analytics";

export interface InsightsOrderLine {
  /** Null when the variant was deleted after the order was placed. */
  variantId: string | null;
  productId: string | null;
  quantity: number;
  /** Line total without tax, in the order's channel currency. */
  totalNet: number;
}

export interface InsightsOrder {
  created: string;
  status: OrderStatus;
  channelId: string;
  /** Lowercased email, or the account id without email; null when the buyer is unknown. */
  customerKey: string | null;
  lines: InsightsOrderLine[];
}

export interface ProductSales {
  revenue: number;
  units: number;
  orders: number;
}

export interface ChannelSales extends ProductSales {
  channelId: string;
}

export interface ProductInsights {
  /** Sales of the selected channel in the current period. */
  current: ProductSales;
  /** Sales of the selected channel in the previous period of the same length. */
  previous: ProductSales;
  /** Revenue and units of the selected channel for each bucket of the window. */
  series: { revenue: number[]; units: number[] };
  /** Current period, every channel, in each channel's own currency. Most orders first. */
  byChannel: ChannelSales[];
  /** Buyers of the selected channel in the current period. */
  buyers: { new: number; returning: number };
  /** Units sold per variant in the current period, every channel (stock is shared). */
  unitsByVariant: Record<string, number>;
}

const EMPTY_SALES: ProductSales = { revenue: 0, units: 0, orders: 0 };

const productLines = (order: InsightsOrder, productId: string): InsightsOrderLine[] =>
  order.lines.filter(line => line.productId === productId);

const addSales = (
  sales: ProductSales,
  lines: InsightsOrderLine[],
  fractionDigits: number,
): ProductSales => ({
  revenue: roundMoneyByDigits(
    lines.reduce((total, line) => total + line.totalNet, sales.revenue),
    fractionDigits,
  ),
  units: lines.reduce((total, line) => total + line.quantity, sales.units),
  orders: sales.orders + 1,
});

const isBefore = (date: Date, end: Date): boolean => date.getTime() < end.getTime();

/**
 * Sales of one product. `orders` must cover the previous period too: it is
 * used for the comparison and as purchase history for new vs returning buyers.
 * A buyer is "returning" when they placed any order (any product, any channel)
 * before their first purchase of this product in the current period.
 */
export const computeProductInsights = ({
  orders,
  productId,
  channelId,
  window,
  fractionDigits,
  channelFractionDigits = {},
}: {
  orders: InsightsOrder[];
  productId: string;
  channelId: string;
  window: AnalyticsWindow;
  fractionDigits: number;
  /** Currency precision for each channel; defaults to the selected channel precision. */
  channelFractionDigits?: Record<string, number>;
}): ProductInsights => {
  const placed = orders
    .filter(isPlacedOrder)
    .map(order => ({ order, date: new Date(order.created) }));

  let current = EMPTY_SALES;
  let previous = EMPTY_SALES;
  const revenue = window.buckets.map(() => 0);
  const units = window.buckets.map(() => 0);
  const byChannel = new Map<string, ChannelSales>();
  const unitsByVariant: Record<string, number> = {};
  const firstPurchase = new Map<string, Date>();

  placed.forEach(({ order, date }) => {
    const lines = productLines(order, productId);

    if (lines.length === 0) {
      return;
    }

    const bucket = getBucketIndex(window, date);
    const inPreviousPeriod = date >= window.previousStart && isBefore(date, window.previousEnd);
    const isSelectedChannel = order.channelId === channelId;

    if (bucket >= 0) {
      const channel = byChannel.get(order.channelId) ?? {
        channelId: order.channelId,
        ...EMPTY_SALES,
      };

      const channelDigits = channelFractionDigits[order.channelId] ?? fractionDigits;

      byChannel.set(order.channelId, { ...channel, ...addSales(channel, lines, channelDigits) });
      lines.forEach(line => {
        if (line.variantId) {
          unitsByVariant[line.variantId] = (unitsByVariant[line.variantId] ?? 0) + line.quantity;
        }
      });
    }

    if (!isSelectedChannel) {
      return;
    }

    if (bucket >= 0) {
      current = addSales(current, lines, fractionDigits);
      revenue[bucket] = roundMoneyByDigits(
        lines.reduce((total, line) => total + line.totalNet, revenue[bucket]),
        fractionDigits,
      );
      units[bucket] += lines.reduce((total, line) => total + line.quantity, 0);

      if (order.customerKey) {
        const known = firstPurchase.get(order.customerKey);

        if (!known || isBefore(date, known)) {
          firstPurchase.set(order.customerKey, date);
        }
      }
    } else if (inPreviousPeriod) {
      previous = addSales(previous, lines, fractionDigits);
    }
  });

  let returning = 0;

  firstPurchase.forEach((first, customerKey) => {
    const hasEarlierOrder = placed.some(
      ({ order, date }) => order.customerKey === customerKey && isBefore(date, first),
    );

    if (hasEarlierOrder) {
      returning += 1;
    }
  });

  return {
    current,
    previous,
    series: { revenue, units },
    byChannel: [...byChannel.values()].sort((a, b) => b.orders - a.orders),
    buyers: { new: firstPurchase.size - returning, returning },
    unitsByVariant,
  };
};

export interface VariantStock {
  id: string;
  name: string;
  sku: string | null;
  trackInventory: boolean;
  /** Sellable units: stock minus what is already allocated to orders. */
  available: number;
}

export interface VariantVelocity extends VariantStock {
  sold: number;
  /** Days until the available stock runs out at the current pace; null without sales or tracking. */
  daysLeft: number | null;
}

export const computeVariantVelocity = ({
  variants,
  unitsByVariant,
  periodDays,
}: {
  variants: VariantStock[];
  unitsByVariant: Record<string, number>;
  periodDays: number;
}): VariantVelocity[] =>
  variants
    .map(variant => {
      const sold = unitsByVariant[variant.id] ?? 0;
      const perDay = sold / periodDays;

      return {
        ...variant,
        sold,
        daysLeft:
          variant.trackInventory && perDay > 0
            ? Math.floor(Math.max(0, variant.available) / perDay)
            : null,
      };
    })
    .sort((a, b) => b.sold - a.sold || a.name.localeCompare(b.name));
