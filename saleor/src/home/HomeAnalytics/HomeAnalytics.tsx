import { useUser } from "@dashboard/auth/useUser";
import useAppChannel from "@dashboard/components/AppLayout/AppChannelContext";
import AppChannelSelect from "@dashboard/components/AppLayout/AppChannelSelect";
import { iconSize, iconStrokeWidth } from "@dashboard/components/icons";
import {
  InsetSegmentedControl,
  type InsetSegmentedControlOption,
} from "@dashboard/components/InsetSegmentedControl/InsetSegmentedControl";
import { KpiCard, type KpiDelta } from "@dashboard/components/KpiCard/KpiCard";
import { hasPermissions } from "@dashboard/components/RequirePermissions";
import { PermissionEnum } from "@dashboard/graphql";
import useLocale from "@dashboard/hooks/useLocale";
import { Box, Button, Skeleton, Text } from "@saleor/macaw-ui-next";
import {
  BadgePercent,
  Ban,
  Banknote,
  CircleCheck,
  type LucideIcon,
  Receipt,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  Truck,
  Undo2,
  UserPlus,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { type MessageDescriptor, useIntl } from "react-intl";

import {
  type AnalyticsMetricKey,
  type AnalyticsPeriod,
  compareMetric,
  DEFAULT_ANALYTICS_PERIOD,
} from "./analytics";
import {
  type AnalyticsFormatters,
  createAnalyticsFormatters,
  formatRelativeTime,
} from "./formatters";
import styles from "./HomeAnalytics.module.css";
import { homeAnalyticsMessages as messages } from "./messages";
import { OperationsPanels } from "./OperationsPanels";
import { SalesChart } from "./SalesChart";
import { Sparkline } from "./Sparkline";
import { TopLists } from "./TopLists";
import { type HomeAnalyticsResult, useHomeAnalytics } from "./useHomeAnalytics";

type MetricFormat = "money" | "count" | "rate";

interface MetricDefinition {
  key: AnalyticsMetricKey;
  title: MessageDescriptor;
  info: MessageDescriptor;
  Icon: LucideIcon;
  format: MetricFormat;
  /** Whether a rise is good news (green), bad news (red) or neither. */
  upIs: "positive" | "negative" | "neutral";
}

const METRICS: MetricDefinition[] = [
  {
    key: "netSales",
    title: messages.netSales,
    info: messages.netSalesInfo,
    Icon: Banknote,
    format: "money",
    upIs: "positive",
  },
  {
    key: "refunds",
    title: messages.refunds,
    info: messages.refundsInfo,
    Icon: Undo2,
    format: "money",
    upIs: "negative",
  },
  {
    key: "discounts",
    title: messages.discounts,
    info: messages.discountsInfo,
    Icon: BadgePercent,
    format: "money",
    upIs: "neutral",
  },
  {
    key: "shipping",
    title: messages.shipping,
    info: messages.shippingInfo,
    Icon: Truck,
    format: "money",
    upIs: "positive",
  },
  {
    key: "totalCollected",
    title: messages.totalCollected,
    info: messages.totalCollectedInfo,
    Icon: Receipt,
    format: "money",
    upIs: "positive",
  },
  {
    key: "orders",
    title: messages.orders,
    info: messages.ordersInfo,
    Icon: ShoppingCart,
    format: "count",
    upIs: "positive",
  },
  {
    key: "averageOrderValue",
    title: messages.averageOrderValue,
    info: messages.averageOrderValueInfo,
    Icon: TrendingUp,
    format: "money",
    upIs: "positive",
  },
  {
    key: "newCustomers",
    title: messages.newCustomers,
    info: messages.newCustomersInfo,
    Icon: UserPlus,
    format: "count",
    upIs: "positive",
  },
  {
    key: "fulfillmentRate",
    title: messages.fulfillmentRate,
    info: messages.fulfillmentRateInfo,
    Icon: CircleCheck,
    format: "rate",
    upIs: "positive",
  },
  {
    key: "cancellationRate",
    title: messages.cancellationRate,
    info: messages.cancellationRateInfo,
    Icon: Ban,
    format: "rate",
    upIs: "negative",
  },
];

const PERIOD_MESSAGES: Record<AnalyticsPeriod, MessageDescriptor> = {
  today: messages.periodToday,
  "7d": messages.period7d,
  "30d": messages.period30d,
  "90d": messages.period90d,
};

/** How often the "updated … ago" label is refreshed. */
const RELATIVE_TIME_TICK_MS = 30_000;

const useNow = (intervalMs: number): Date => {
  const [now, setNow] = useState(() => new Date());

  useEffect(
    function tickNow() {
      const id = window.setInterval(() => setNow(new Date()), intervalMs);

      return function stopTickingNow() {
        window.clearInterval(id);
      };
    },
    [intervalMs],
  );

  return now;
};

const Message = ({ title, children }: { title?: ReactNode; children: ReactNode }): JSX.Element => (
  <Box className={styles.message} data-test-id="home-analytics-message">
    {title && (
      <Text size={6} fontWeight="medium">
        {title}
      </Text>
    )}
    <Text size={3} color="default2">
      {children}
    </Text>
  </Box>
);

const formatValue = (
  format: MetricFormat,
  value: number,
  formatters: AnalyticsFormatters,
  currency: string,
): ReactNode => {
  if (format === "money") {
    return (
      <>
        {formatters.money(value)}{" "}
        <Text as="span" size={3} color="default2" fontWeight="medium">
          {currency}
        </Text>
      </>
    );
  }

  return format === "rate" ? formatters.rate(value) : formatters.count(value);
};

const getDelta = (
  metric: MetricDefinition,
  current: number,
  previous: number,
  formatters: AnalyticsFormatters,
  formatMessage: ReturnType<typeof useIntl>["formatMessage"],
): KpiDelta | undefined => {
  const change = compareMetric(current, previous);

  if (change.kind === "unchanged") {
    return undefined;
  }

  const trend = current > previous ? "up" : "down";
  const isGood =
    metric.upIs === "neutral" ? null : (trend === "up") === (metric.upIs === "positive");
  const tone = isGood === null ? "neutral" : isGood ? "positive" : "negative";

  if (metric.format === "rate") {
    return {
      trend,
      tone,
      value: formatMessage(messages.points, { value: formatters.pointsChange(current - previous) }),
    };
  }

  if (change.kind === "new") {
    return { trend, tone, value: formatMessage(messages.newValue) };
  }

  return { trend, tone, value: formatters.change(change.ratio) };
};

type AnalyticsView = "financial" | "operations";

const OPERATIONS_METRICS: ReadonlySet<AnalyticsMetricKey> = new Set([
  "orders",
  "fulfillmentRate",
  "cancellationRate",
]);

const VIEW_METRICS: Record<AnalyticsView, MetricDefinition[]> = {
  financial: METRICS,
  operations: METRICS.filter(metric => OPERATIONS_METRICS.has(metric.key)),
};

const KpiGrid = ({
  metrics,
  result,
  formatters,
  selectedMetric,
  onSelectMetric,
}: {
  metrics: MetricDefinition[];
  result: HomeAnalyticsResult;
  formatters: AnalyticsFormatters;
  selectedMetric: AnalyticsMetricKey;
  onSelectMetric: (metric: AnalyticsMetricKey) => void;
}): JSX.Element => {
  const intl = useIntl();
  const { current, previous, series } = result.summary;

  return (
    <Box className={styles.kpiGrid}>
      {metrics.map(metric => {
        const title = intl.formatMessage(metric.title);
        const delta = getDelta(
          metric,
          current[metric.key],
          previous[metric.key],
          formatters,
          intl.formatMessage,
        );

        return (
          <KpiCard
            key={metric.key}
            dataTestId={`home-analytics-kpi-${metric.key}`}
            title={title}
            icon={<metric.Icon size={iconSize.small} strokeWidth={iconStrokeWidth} />}
            tooltip={intl.formatMessage(metric.info)}
            value={formatValue(metric.format, current[metric.key], formatters, result.currency)}
            delta={delta}
            subtitle={intl.formatMessage(messages.vsPrevious)}
            active={metric.key === selectedMetric}
            onSelect={() => onSelectMetric(metric.key)}
            chart={
              <Box color="accent1" marginTop={2}>
                <Sparkline
                  values={series[metric.key]}
                  label={intl.formatMessage(messages.sparklineLabel, { metric: title })}
                />
              </Box>
            }
          />
        );
      })}
    </Box>
  );
};

const LoadingState = (): JSX.Element => (
  <>
    <Box className={styles.kpiGrid}>
      {METRICS.map(metric => (
        <KpiCard
          key={metric.key}
          title=""
          value=""
          loading
          dataTestId="home-analytics-kpi-loading"
        />
      ))}
    </Box>
    <Box className={styles.panel}>
      <Skeleton __height="280px" />
    </Box>
  </>
);

/**
 * Store overview shown on /home when no app provides homepage widgets:
 * KPIs of the selected channel and period, compared with the previous period.
 */
export const HomeAnalytics = (): JSX.Element => {
  const intl = useIntl();
  const { locale } = useLocale();
  const { user } = useUser();
  const { channel, setChannel } = useAppChannel(false);
  const [period, setPeriod] = useState<AnalyticsPeriod>(DEFAULT_ANALYTICS_PERIOD);
  const [selectedMetric, setSelectedMetric] = useState<AnalyticsMetricKey>("netSales");
  const [view, setView] = useState<AnalyticsView>("financial");
  const now = useNow(RELATIVE_TIME_TICK_MS);

  const channels = user?.accessibleChannels ?? [];
  const canReadOrders = hasPermissions(user?.userPermissions ?? [], [PermissionEnum.MANAGE_ORDERS]);
  const currency = channel?.currencyCode ?? null;

  const { result, loading, error, refetch } = useHomeAnalytics({
    channelId: channel?.id ?? null,
    currency,
    period,
    enabled: canReadOrders,
  });

  const formatters = useMemo(
    () => createAnalyticsFormatters(locale, result?.currency ?? currency ?? "USD"),
    [locale, result?.currency, currency],
  );

  const periodOptions: Array<InsetSegmentedControlOption<AnalyticsPeriod>> = (
    Object.keys(PERIOD_MESSAGES) as AnalyticsPeriod[]
  ).map(value => ({
    value,
    label: intl.formatMessage(PERIOD_MESSAGES[value]),
    testId: `home-analytics-period-${value}`,
  }));

  const heading = (
    <Text as="h1" size={8} fontWeight="medium">
      {intl.formatMessage(messages.title)}
    </Text>
  );

  if (!canReadOrders) {
    return (
      <Box className={styles.root} data-test-id="home-analytics">
        <Message title={intl.formatMessage(messages.noPermissionTitle)}>
          {intl.formatMessage(messages.noPermission)}
        </Message>
      </Box>
    );
  }

  if (!channel) {
    return (
      <Box className={styles.root} data-test-id="home-analytics">
        {heading}
        <Message>{intl.formatMessage(messages.noChannel)}</Message>
      </Box>
    );
  }

  const viewMetrics = VIEW_METRICS[view];
  // A metric picked in the other view falls back to the first card of this one.
  const chartMetric = viewMetrics.find(metric => metric.key === selectedMetric) ?? viewMetrics[0];
  const viewOptions: Array<InsetSegmentedControlOption<AnalyticsView>> = [
    {
      value: "financial",
      label: intl.formatMessage(messages.viewFinancial),
      testId: "home-analytics-view-financial",
    },
    {
      value: "operations",
      label: intl.formatMessage(messages.viewOperations),
      testId: "home-analytics-view-operations",
    },
  ];
  const chartValues = result?.summary.series[chartMetric.key] ?? [];
  const chartTitle = intl.formatMessage(
    result?.window.bucketUnit === "hour" ? messages.metricChartPerHour : messages.metricChartPerDay,
    { metric: intl.formatMessage(chartMetric.title) },
  );

  return (
    <Box className={styles.root} data-test-id="home-analytics">
      <Box className={styles.toolbar}>
        {heading}
        <Box className={styles.toolbarActions}>
          {channels.length > 1 && (
            <AppChannelSelect
              channels={channels}
              selectedChannelId={channel.id}
              onChannelSelect={setChannel}
            />
          )}
          <InsetSegmentedControl<AnalyticsPeriod>
            options={periodOptions}
            value={period}
            onChange={setPeriod}
            aria-label={intl.formatMessage(messages.periodLabel)}
            data-test-id="home-analytics-period"
          />
          {result && (
            <Text size={2} color="default2" data-test-id="home-analytics-updated">
              {intl.formatMessage(messages.updated, {
                time: formatRelativeTime(result.lastUpdated, now, locale),
              })}
            </Text>
          )}
          <Button
            variant="secondary"
            icon={<RefreshCw size={iconSize.small} strokeWidth={iconStrokeWidth} />}
            onClick={refetch}
            disabled={loading}
            aria-label={intl.formatMessage(messages.refresh)}
            title={intl.formatMessage(messages.refresh)}
            data-test-id="home-analytics-refresh"
          />
        </Box>
      </Box>

      {error && (
        <Box className={styles.notice} data-test-id="home-analytics-error">
          <Text size={3} color="critical1">
            {intl.formatMessage(messages.loadError)}
          </Text>
          <Button variant="secondary" size="small" onClick={refetch} disabled={loading}>
            {intl.formatMessage(messages.retry)}
          </Button>
        </Box>
      )}

      {result?.ordersCapped && (
        <Box className={styles.notice} data-test-id="home-analytics-partial">
          <Text size={2} color="default2">
            {intl.formatMessage(messages.partialData, {
              loaded: formatters.count(result.ordersLoaded),
              total: formatters.count(result.ordersTotalCount),
            })}
          </Text>
        </Box>
      )}

      {!result && loading && <LoadingState />}

      {result && (
        <Box className={loading ? styles.refreshing : undefined} aria-busy={loading}>
          <InsetSegmentedControl<AnalyticsView>
            options={viewOptions}
            value={view}
            onChange={setView}
            aria-label={intl.formatMessage(messages.viewLabel)}
            className={styles.viewSwitch}
            data-test-id="home-analytics-view"
          />
          <KpiGrid
            metrics={viewMetrics}
            result={result}
            formatters={formatters}
            selectedMetric={chartMetric.key}
            onSelectMetric={setSelectedMetric}
          />
          <Box className={styles.panel}>
            <Text as="h2" size={4} fontWeight="medium">
              {chartTitle}
            </Text>
            <SalesChart
              values={chartValues}
              labels={result.window.buckets.map(bucket =>
                formatters.bucket(bucket, result.window.bucketUnit),
              )}
              formatAxisValue={chartMetric.format === "rate" ? formatters.rate : formatters.axis}
              label={chartTitle}
            />
          </Box>
          {view === "financial" ? (
            <TopLists
              products={result.topProducts}
              customers={result.topCustomers}
              formatters={formatters}
              currency={result.currency}
            />
          ) : (
            <OperationsPanels operations={result.operations} formatters={formatters} />
          )}
        </Box>
      )}
    </Box>
  );
};
