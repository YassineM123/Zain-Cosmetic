import { roundMoneyByDigits } from "@dashboard/components/Money";

import { type AnalyticsOrder, isPlacedOrder } from "./analytics";

export const TOP_LIST_SIZE = 10;

export interface TopProduct {
  key: string;
  /** Null when the product no longer exists; the row is then not a link. */
  productId: string | null;
  name: string;
  thumbnailUrl: string | null;
  /** Sum of line totals without tax. */
  revenue: number;
  quantity: number;
}

export interface TopCustomer {
  key: string;
  /** Null for guest checkouts; the row is then not a link. */
  userId: string | null;
  email: string | null;
  name: string | null;
  /** Sum of order totals (gross, shipping included): what the customer paid. */
  spend: number;
  orders: number;
}

export type ProductRanking = "revenue" | "quantity";

export type CustomerRanking = "spend" | "orders";

/**
 * The same person often checks out as a guest first and with an account later,
 * so the email (case-insensitive) identifies a customer; the account id is
 * only used when an order has no email at all.
 */
const getCustomerKey = (order: AnalyticsOrder): string | null => {
  const email = order.customer.email?.trim().toLowerCase();

  if (email) {
    return `email:${email}`;
  }

  return order.customer.userId ? `user:${order.customer.userId}` : null;
};

/** Products sold in placed orders, best revenue first. */
export const aggregateTopProducts = (
  orders: AnalyticsOrder[],
  fractionDigits: number,
): TopProduct[] => {
  const products = new Map<string, TopProduct>();

  orders.filter(isPlacedOrder).forEach(order => {
    order.lines.forEach(line => {
      const key = line.productId ?? `name:${line.productName}`;
      const product = products.get(key) ?? {
        key,
        productId: line.productId,
        name: line.productName,
        thumbnailUrl: line.thumbnailUrl,
        revenue: 0,
        quantity: 0,
      };

      product.revenue = roundMoneyByDigits(product.revenue + line.totalNet, fractionDigits);
      product.quantity += line.quantity;
      product.thumbnailUrl ??= line.thumbnailUrl;
      products.set(key, product);
    });
  });

  return sortProducts([...products.values()], "revenue");
};

/** Customers of placed orders, biggest spend first. Orders without email or account are skipped. */
export const aggregateTopCustomers = (
  orders: AnalyticsOrder[],
  fractionDigits: number,
): TopCustomer[] => {
  const customers = new Map<string, TopCustomer>();

  orders.filter(isPlacedOrder).forEach(order => {
    const key = getCustomerKey(order);

    if (!key) {
      return;
    }

    const customer = customers.get(key) ?? {
      key,
      userId: null,
      email: order.customer.email,
      name: null,
      spend: 0,
      orders: 0,
    };

    customer.spend = roundMoneyByDigits(customer.spend + order.totalGross, fractionDigits);
    customer.orders += 1;
    customer.userId ??= order.customer.userId;
    customer.name ??= order.customer.name;
    customers.set(key, customer);
  });

  return sortCustomers([...customers.values()], "spend");
};

const byName = (a: { name: string | null }, b: { name: string | null }): number =>
  (a.name ?? "").localeCompare(b.name ?? "");

export const sortProducts = (products: TopProduct[], by: ProductRanking): TopProduct[] =>
  [...products].sort((a, b) => b[by] - a[by] || byName(a, b));

export const sortCustomers = (customers: TopCustomer[], by: CustomerRanking): TopCustomer[] =>
  [...customers].sort((a, b) => b[by] - a[by] || byName(a, b));
