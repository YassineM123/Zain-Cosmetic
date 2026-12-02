import { defineMessages } from "react-intl";

export const productInsightsMessages = defineMessages({
  title: {
    defaultMessage: "Product insights",
    id: "UTS6DQ",
    description: "product page, title of the product sales analytics card",
  },
  periodLabel: {
    defaultMessage: "Period",
    id: "Y8V+5L",
    description: "product insights, screen reader label of the period switch",
  },
  loadError: {
    defaultMessage: "Sales data could not be loaded.",
    id: "wjtONz",
    description: "product insights, loading failed",
  },
  netRevenue: {
    defaultMessage: "Net revenue",
    id: "RUoJNM",
    description: "product insights, revenue of the product without tax",
  },
  unitsSold: {
    defaultMessage: "Units sold",
    id: "QsAFBA",
    description: "product insights, units of the product sold",
  },
  orders: {
    defaultMessage: "Orders",
    id: "l6RRwq",
    description: "product insights, orders containing the product",
  },
  vsPrevious: {
    defaultMessage: "{change} vs prev. period",
    id: "AAJW7/",
    description: "product insights, change compared with the previous period",
  },
  noChange: {
    defaultMessage: "No change",
    id: "nt9ZjF",
    description: "product insights, value equal to the previous period",
  },
  newSales: {
    defaultMessage: "New this period",
    id: "foweXQ",
    description: "product insights, no sales in the previous period",
  },
  byChannel: {
    defaultMessage: "By channel",
    id: "m/sTta",
    description: "product insights, sales per sales channel",
  },
  channelDetail: {
    defaultMessage:
      "{units, plural, one {# unit} other {# units}} · {orders, plural, one {# order} other {# orders}}",
    id: "Y1fzyT",
    description: "product insights, units and orders of one channel",
  },
  newVsReturning: {
    defaultMessage: "New vs returning buyers",
    id: "njZ4Cn",
    description: "product insights, share of first-time and repeat buyers",
  },
  newBuyers: {
    defaultMessage: "{share} new ({count})",
    id: "4pt9B/",
    description: "product insights, first-time buyers",
  },
  returningBuyers: {
    defaultMessage: "{share} returning ({count})",
    id: "Tc/VGt",
    description: "product insights, buyers who ordered before",
  },
  variantVelocity: {
    defaultMessage: "Variants · stock & velocity ({period})",
    id: "3o0SuW",
    description: "product insights, title of the variant stock table; period is e.g. 30d",
  },
  variant: {
    defaultMessage: "Variant",
    id: "JtFsMl",
    description: "product insights, variant column",
  },
  stock: {
    defaultMessage: "Stock",
    id: "qNe6Am",
    description: "product insights, available stock column",
  },
  sold: {
    defaultMessage: "Sold",
    id: "lH3gf8",
    description: "product insights, units sold column",
  },
  daysLeft: {
    defaultMessage: "Days left",
    id: "pNjfJs",
    description: "product insights, days of stock left column",
  },
  days: {
    defaultMessage: "{count}d",
    id: "6YdV6p",
    description: "product insights, number of days of stock left, short",
  },
  partialData: {
    defaultMessage: "Based on the most recent 2,000 orders only.",
    id: "o3kaXH",
    description: "product insights, not all orders of the period could be read",
  },
});
