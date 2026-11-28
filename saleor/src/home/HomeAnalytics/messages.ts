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
  salesChartPerDay: {
    id: "yIJ96d",
    defaultMessage: "Net sales per day",
    description: "home analytics, title of the main chart",
  },
  salesChartPerHour: {
    id: "DXD2UA",
    defaultMessage: "Net sales per hour",
    description: "home analytics, title of the main chart for today",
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
