import { defineMessages } from "react-intl";

export const homeAnalyticsMessages = defineMessages({
  title: {
    id: "snZdLP",
    defaultMessage: "Store overview",
    description: "home analytics page heading",
  },
  periodLabel: {
    id: "M7t8zS",
    defaultMessage: "Period",
    description: "home analytics, accessible label of the period selector",
  },
  periodToday: {
    id: "lxaG+I",
    defaultMessage: "Today",
    description: "home analytics period option",
  },
  period7d: {
    id: "5XJxDD",
    defaultMessage: "7 days",
    description: "home analytics period option",
  },
  period30d: {
    id: "0d5UZu",
    defaultMessage: "30 days",
    description: "home analytics period option",
  },
  period90d: {
    id: "tpjHa4",
    defaultMessage: "90 days",
    description: "home analytics period option",
  },
  updated: {
    id: "Gye8SL",
    defaultMessage: "Updated {time}",
    description:
      "home analytics, when the numbers were loaded; time is relative, e.g. 5 minutes ago",
  },
  refresh: {
    id: "wWD+bS",
    defaultMessage: "Refresh",
    description: "home analytics, button reloading the numbers",
  },
  vsPrevious: {
    id: "gwvC3c",
    defaultMessage: "vs previous period",
    description: "home analytics KPI card, explains what the change is compared with",
  },
  newValue: {
    id: "M37fb7",
    defaultMessage: "New",
    description: "home analytics KPI change when the previous period was zero",
  },
  points: {
    id: "Esh7uw",
    defaultMessage: "{value} pts",
    description: "home analytics, change of a rate in percentage points, e.g. +2.5 pts",
  },
  netSales: {
    id: "MMc06E",
    defaultMessage: "Net sales",
    description: "home analytics KPI title",
  },
  netSalesInfo: {
    id: "yU7y9f",
    defaultMessage:
      "Order subtotals after discounts, without tax and shipping. Canceled orders are not counted.",
    description: "home analytics KPI definition",
  },
  refunds: {
    id: "PkEJBo",
    defaultMessage: "Refunds",
    description: "home analytics KPI title",
  },
  refundsInfo: {
    id: "JHqkn0",
    defaultMessage: "Amounts refunded on orders placed in this period.",
    description: "home analytics KPI definition",
  },
  discounts: {
    id: "CGrLty",
    defaultMessage: "Discounts",
    description: "home analytics KPI title",
  },
  discountsInfo: {
    id: "QazXeA",
    defaultMessage:
      "Difference between the price before and after discounts, vouchers and promotions.",
    description: "home analytics KPI definition",
  },
  shipping: {
    id: "AprXC+",
    defaultMessage: "Shipping",
    description: "home analytics KPI title",
  },
  shippingInfo: {
    id: "nI/V/n",
    defaultMessage: "Shipping charged to customers, tax included.",
    description: "home analytics KPI definition",
  },
  totalCollected: {
    id: "jDtD40",
    defaultMessage: "Total collected",
    description: "home analytics KPI title",
  },
  totalCollectedInfo: {
    id: "zkruuM",
    defaultMessage: "Money actually charged on orders placed in this period.",
    description: "home analytics KPI definition",
  },
  orders: {
    id: "EZQGZd",
    defaultMessage: "Orders",
    description: "home analytics KPI title",
  },
  ordersInfo: {
    id: "n1Ginz",
    defaultMessage: "Orders placed in this period, without drafts and canceled orders.",
    description: "home analytics KPI definition",
  },
  averageOrderValue: {
    id: "OTTaCs",
    defaultMessage: "Average order value",
    description: "home analytics KPI title",
  },
  averageOrderValueInfo: {
    id: "WMfSHB",
    defaultMessage: "Net sales divided by the number of orders.",
    description: "home analytics KPI definition",
  },
  newCustomers: {
    id: "NS7WFL",
    defaultMessage: "New customers",
    description: "home analytics KPI title",
  },
  newCustomersInfo: {
    id: "U+QCuM",
    defaultMessage:
      "Customer accounts created in this period, in all channels. Guest orders are not counted.",
    description: "home analytics KPI definition",
  },
  fulfillmentRate: {
    id: "fiPLQZ",
    defaultMessage: "Fulfillment rate",
    description: "home analytics KPI title",
  },
  fulfillmentRateInfo: {
    id: "7Gh30U",
    defaultMessage: "Share of orders whose items have all been shipped.",
    description: "home analytics KPI definition",
  },
  cancellationRate: {
    id: "lo2o0Y",
    defaultMessage: "Cancellation rate",
    description: "home analytics KPI title",
  },
  cancellationRateInfo: {
    id: "axh7o0",
    defaultMessage: "Share of canceled orders among all orders of this period.",
    description: "home analytics KPI definition",
  },
  sparklineLabel: {
    id: "8Jot6b",
    defaultMessage: "{metric} over the selected period",
    description: "home analytics, screen reader label of a small trend chart",
  },
  metricChartPerDay: {
    id: "NoJ9xc",
    defaultMessage: "{metric} per day",
    description:
      "home analytics, title of the main chart; metric is the selected KPI, e.g. Net sales",
  },
  metricChartPerHour: {
    id: "JRmZEa",
    defaultMessage: "{metric} per hour",
    description:
      "home analytics, title of the main chart for today; metric is the selected KPI, e.g. Net sales",
  },
  topProducts: {
    defaultMessage: "Top products",
    id: "YQD318",
    description: "home analytics, title of the best-selling products list",
  },
  topCustomers: {
    defaultMessage: "Top customers",
    id: "vnca1B",
    description: "home analytics, title of the best customers list",
  },
  rankByRevenue: {
    defaultMessage: "Revenue",
    id: "1i/qgN",
    description: "home analytics, sort top products by revenue",
  },
  rankByQuantity: {
    defaultMessage: "Qty sold",
    id: "JRKQwC",
    description: "home analytics, sort top products by quantity sold",
  },
  rankBySpend: {
    defaultMessage: "Spend",
    id: "pSrqO1",
    description: "home analytics, sort top customers by money spent",
  },
  unitsSold: {
    defaultMessage: "{count} sold",
    id: "ySnmST",
    description: "home analytics, units of a product sold in the period",
  },
  orderCount: {
    defaultMessage: "{count, plural, one {# order} other {# orders}}",
    id: "njNnuL",
    description: "home analytics, number of orders of a customer in the period",
  },
  guest: {
    defaultMessage: "Guest",
    id: "9oWPB4",
    description: "home analytics, customer without name or email",
  },
  noTopProducts: {
    defaultMessage: "No products sold in this period.",
    id: "hhyYjE",
    description: "home analytics, empty top products list",
  },
  noTopCustomers: {
    defaultMessage: "No customers in this period.",
    id: "qSzL3o",
    description: "home analytics, empty top customers list",
  },
  viewFinancial: {
    defaultMessage: "Financial",
    id: "7NJCTF",
    description: "home analytics, tab with sales and money KPIs",
  },
  viewOperations: {
    defaultMessage: "Operations",
    id: "1wnL17",
    description: "home analytics, tab with order processing KPIs",
  },
  viewLabel: {
    defaultMessage: "Analytics view",
    id: "N5s40o",
    description: "home analytics, screen reader label of the Financial/Operations switch",
  },
  orderStatus: {
    defaultMessage: "Order status",
    id: "+O0VRT",
    description: "home analytics, title of the order status breakdown",
  },
  ordersByRegion: {
    defaultMessage: "Orders by governorate",
    id: "jmSLWi",
    description: "home analytics, title of orders per shipping region (governorate in Tunisia)",
  },
  otherRegions: {
    defaultMessage: "Other",
    id: "/ubCWy",
    description: "home analytics, bucket of the remaining shipping regions",
  },
  noRegions: {
    defaultMessage: "No shipped orders in this period.",
    id: "iTTDSN",
    description: "home analytics, empty orders by region",
  },
  operationalAlerts: {
    defaultMessage: "Needs attention",
    id: "B7+lCl",
    description: "home analytics, title of the operational alerts",
  },
  alertStaleUnfulfilled: {
    defaultMessage:
      "{count, plural, one {# order has} other {# orders have}} waited more than {hours} hours to ship",
    id: "d1wm9q",
    description: "home analytics alert, placed orders not shipped for too long",
  },
  alertZeroTotal: {
    defaultMessage: "{count, plural, one {# order has} other {# orders have}} a total of 0",
    id: "rcBmZl",
    description: "home analytics alert, placed orders with zero total (pricing or voucher mistake)",
  },
  noAlerts: {
    defaultMessage: "Nothing needs attention right now.",
    id: "r5z+at",
    description: "home analytics, no operational alerts",
  },
  partialData: {
    id: "ony2jK",
    defaultMessage:
      "Showing the latest {loaded} of {total} orders. Older orders of the comparison period are left out, so the changes may be off.",
    description: "home analytics notice when not all orders could be loaded",
  },
  loadError: {
    id: "aBEQ8E",
    defaultMessage: "The store numbers could not be loaded.",
    description: "home analytics error message",
  },
  retry: {
    id: "t4rHU2",
    defaultMessage: "Try again",
    description: "home analytics, button retrying after an error",
  },
  noPermissionTitle: {
    id: "57sFDz",
    defaultMessage: "Welcome",
    description: "home analytics, heading shown to staff without access to orders",
  },
  noPermission: {
    id: "I464td",
    defaultMessage:
      "Store numbers are visible to staff who can manage orders. Use the menu to get to your work.",
    description: "home analytics, message for staff without the manage orders permission",
  },
  noChannel: {
    id: "uyr109",
    defaultMessage: "Create a channel to start selling; its numbers will appear here.",
    description: "home analytics, message when the store has no channel",
  },
});
