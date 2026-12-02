import { useUser } from "@dashboard/auth/useUser";
import useAppChannel from "@dashboard/components/AppLayout/AppChannelContext";
import AppChannelSelect from "@dashboard/components/AppLayout/AppChannelSelect";
import { DashboardCard } from "@dashboard/components/Card";
import { iconSize, iconStrokeWidth } from "@dashboard/components/icons";
import {
  InsetSegmentedControl,
  type InsetSegmentedControlOption,
} from "@dashboard/components/InsetSegmentedControl/InsetSegmentedControl";
import { getCurrencyDecimalPoints } from "@dashboard/components/PriceField/utils";
import { hasPermissions } from "@dashboard/components/RequirePermissions";
import { PermissionEnum } from "@dashboard/graphql";
import { type AnalyticsPeriod, compareMetric } from "@dashboard/home/HomeAnalytics/analytics";
import { createAnalyticsFormatters } from "@dashboard/home/HomeAnalytics/formatters";
import { Sparkline } from "@dashboard/home/HomeAnalytics/Sparkline";
import useLocale from "@dashboard/hooks/useLocale";
import { Box, Skeleton, Text } from "@saleor/macaw-ui-next";
import { Activity } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { useIntl } from "react-intl";

import { computeProductInsights, computeVariantVelocity } from "./insights";
import { productInsightsMessages as messages } from "./messages";
import styles from "./ProductInsightsCard.module.css";
import { useProductInsights } from "./useProductInsights";

type InsightsPeriod = Exclude<AnalyticsPeriod, "today">;

const PERIOD_DAYS: Record<InsightsPeriod, number> = { "7d": 7, "30d": 30, "90d": 90 };

const Stat = ({
  label,
  value,
  change,
  chart,
  dataTestId,
}: {
  label: string;
  value: string;
  change: ReactNode;
  chart?: ReactNode;
  dataTestId: string;
}): JSX.Element => (
  <Box className={styles.stat} data-test-id={dataTestId}>
    <Text size={1} color="default2" fontWeight="medium">
      {label}
    </Text>
    <Text size={5} fontWeight="bold" className={styles.tabular}>
      {value}
    </Text>
    {chart}
    <Text size={1} color="default2">
      {change}
    </Text>
  </Box>
);

interface ProductInsightsCardProps {
  productId: string | undefined;
}

/** Sales, buyers and stock velocity of one product, like a mini store overview. */
export const ProductInsightsCard = ({
  productId,
}: ProductInsightsCardProps): JSX.Element | null => {
  const intl = useIntl();
  const { locale } = useLocale();
  const { user } = useUser();
  const { channel: appChannel, availableChannels } = useAppChannel(false);
  const [period, setPeriod] = useState<InsightsPeriod>("30d");
  const [channelId, setChannelId] = useState<string | null>(null);
  const canReadOrders = hasPermissions(user?.userPermissions ?? [], [PermissionEnum.MANAGE_ORDERS]);

  const { data, loading, error } = useProductInsights({
    productId: canReadOrders ? productId : undefined,
    period,
  });

  const channel =
    availableChannels.find(entry => entry.id === channelId) ?? appChannel ?? availableChannels[0];
  const currency = channel?.currencyCode ?? "USD";
  const formatters = useMemo(() => createAnalyticsFormatters(locale, currency), [locale, currency]);
  const channelFractionDigits = useMemo(
    () =>
      Object.fromEntries(
        availableChannels.map(entry => [entry.id, getCurrencyDecimalPoints(entry.currencyCode)]),
      ),
    [availableChannels],
  );
  const channelFormatters = useMemo(
    () =>
      new Map(
        availableChannels.map(entry => [
          entry.id,
          createAnalyticsFormatters(locale, entry.currencyCode),
        ] as const),
      ),
    [availableChannels, locale],
  );

  const insights = useMemo(
    () =>
      data && channel && productId
        ? computeProductInsights({
            orders: data.orders,
            productId,
            channelId: channel.id,
            window: data.window,
            fractionDigits: getCurrencyDecimalPoints(currency),
            channelFractionDigits,
          })
        : null,
    [data, channel, productId, currency, channelFractionDigits],
  );
  const velocity = useMemo(
    () =>
      data && insights
        ? computeVariantVelocity({
            variants: data.variants,
            unitsByVariant: insights.unitsByVariant,
            periodDays: PERIOD_DAYS[period],
          })
        : [],
    [data, insights, period],
  );

  if (!canReadOrders || !productId) {
    return null;
  }

  const periodOptions: Array<InsetSegmentedControlOption<InsightsPeriod>> = (
    Object.keys(PERIOD_DAYS) as InsightsPeriod[]
  ).map(value => ({ value, label: value, testId: `product-insights-period-${value}` }));

  const formatChange = (current: number, previous: number): string => {
    const change = compareMetric(current, previous);

    if (change.kind === "unchanged") {
      return intl.formatMessage(messages.noChange);
    }

    if (change.kind === "new") {
      return intl.formatMessage(messages.newSales);
    }

    return intl.formatMessage(messages.vsPrevious, { change: formatters.change(change.ratio) });
  };

  const channelName = (id: string): string =>
    availableChannels.find(entry => entry.id === id)?.name ?? id;
  const channelCurrency = (id: string): string =>
    availableChannels.find(entry => entry.id === id)?.currencyCode ?? "";
  const buyers = insights ? insights.buyers.new + insights.buyers.returning : 0;
  const newShare = buyers > 0 && insights ? insights.buyers.new / buyers : 0;
  const maxChannelOrders = Math.max(1, ...(insights?.byChannel ?? []).map(entry => entry.orders));

  return (
    <DashboardCard data-test-id="product-insights">
      <DashboardCard.Header>
        <DashboardCard.Title>
          <Box display="flex" alignItems="center" gap={1.5}>
            <Activity size={iconSize.small} strokeWidth={iconStrokeWidth} />
            {intl.formatMessage(messages.title)}
          </Box>
        </DashboardCard.Title>
      </DashboardCard.Header>
      <DashboardCard.Content display="flex" flexDirection="column" gap={4}>
        <Box className={styles.toolbar}>
          {availableChannels.length > 1 && channel && (
            <AppChannelSelect
              channels={availableChannels}
              selectedChannelId={channel.id}
              onChannelSelect={setChannelId}
            />
          )}
          <InsetSegmentedControl<InsightsPeriod>
            size="sm"
            options={periodOptions}
            value={period}
            onChange={setPeriod}
            aria-label={intl.formatMessage(messages.periodLabel)}
          />
        </Box>

        {error && (
          <Text size={2} color="critical1" data-test-id="product-insights-error">
            {intl.formatMessage(messages.loadError)}
          </Text>
        )}

        {!insights && loading && <Skeleton __height="160px" />}

        {insights && (
          <Box
            display="flex"
            flexDirection="column"
            gap={4}
            className={loading ? styles.refreshing : undefined}
          >
            <Box className={styles.stats}>
              <Stat
                label={intl.formatMessage(messages.netRevenue)}
                value={`${formatters.money(insights.current.revenue)} ${currency}`}
                change={formatChange(insights.current.revenue, insights.previous.revenue)}
                chart={
                  <Box color="accent1">
                    <Sparkline
                      values={insights.series.revenue}
                      label={intl.formatMessage(messages.netRevenue)}
                    />
                  </Box>
                }
                dataTestId="product-insights-revenue"
              />
              <Stat
                label={intl.formatMessage(messages.unitsSold)}
                value={formatters.count(insights.current.units)}
                change={formatChange(insights.current.units, insights.previous.units)}
                dataTestId="product-insights-units"
              />
              <Stat
                label={intl.formatMessage(messages.orders)}
                value={formatters.count(insights.current.orders)}
                change={formatChange(insights.current.orders, insights.previous.orders)}
                dataTestId="product-insights-orders"
              />
            </Box>

            {insights.byChannel.length > 0 && (
              <Box className={styles.section} data-test-id="product-insights-channels">
                <Text size={2} fontWeight="medium">
                  {intl.formatMessage(messages.byChannel)}
                </Text>
                {insights.byChannel.map(entry => (
                  <Box key={entry.channelId} display="flex" flexDirection="column" gap={1}>
                    <Box display="flex" justifyContent="space-between" gap={2}>
                      <Text size={2}>{channelName(entry.channelId)}</Text>
                      <Text size={2} fontWeight="medium" className={styles.tabular}>
                        {`${(channelFormatters.get(entry.channelId) ?? formatters).money(entry.revenue)} ${channelCurrency(entry.channelId)}`}
                      </Text>
                    </Box>
                    <Box className={styles.track}>
                      <Box
                        className={styles.fill}
                        style={{ width: `${(entry.orders / maxChannelOrders) * 100}%` }}
                      />
                    </Box>
                    <Text size={1} color="default2">
                      {intl.formatMessage(messages.channelDetail, {
                        units: entry.units,
                        orders: entry.orders,
                      })}
                    </Text>
                  </Box>
                ))}
              </Box>
            )}

            {buyers > 0 && (
              <Box className={styles.section} data-test-id="product-insights-buyers">
                <Text size={2} fontWeight="medium">
                  {intl.formatMessage(messages.newVsReturning)}
                </Text>
                <Box className={styles.track}>
                  <Box className={styles.fill} style={{ width: `${newShare * 100}%` }} />
                  <Box className={styles.fillReturning} />
                </Box>
                <Box display="flex" justifyContent="space-between" gap={2}>
                  <Text size={1} color="default2">
                    {intl.formatMessage(messages.newBuyers, {
                      share: formatters.rate(newShare),
                      count: insights.buyers.new,
                    })}
                  </Text>
                  <Text size={1} color="default2">
                    {intl.formatMessage(messages.returningBuyers, {
                      share: formatters.rate(1 - newShare),
                      count: insights.buyers.returning,
                    })}
                  </Text>
                </Box>
              </Box>
            )}

            {velocity.length > 0 && (
              <Box className={styles.section} data-test-id="product-insights-variants">
                <Text size={2} fontWeight="medium">
                  {intl.formatMessage(messages.variantVelocity, { period })}
                </Text>
                <Box className={styles.variantRow}>
                  <Text size={1} color="default2">
                    {intl.formatMessage(messages.variant)}
                  </Text>
                  <Text size={1} color="default2">
                    {intl.formatMessage(messages.stock)}
                  </Text>
                  <Text size={1} color="default2">
                    {intl.formatMessage(messages.sold)}
                  </Text>
                  <Text size={1} color="default2">
                    {intl.formatMessage(messages.daysLeft)}
                  </Text>
                </Box>
                {velocity.map(variant => (
                  <Box
                    key={variant.id}
                    className={styles.variantRow}
                    data-test-id="product-insights-variant"
                  >
                    <Box display="flex" flexDirection="column" __minWidth="0">
                      <Text size={2} className={styles.ellipsis}>
                        {variant.name || variant.sku || "—"}
                      </Text>
                      {variant.name && variant.sku && (
                        <Text size={1} color="default2" className={styles.ellipsis}>
                          {variant.sku}
                        </Text>
                      )}
                    </Box>
                    <Text size={2} className={styles.tabular}>
                      {variant.trackInventory ? formatters.count(variant.available) : "∞"}
                    </Text>
                    <Text size={2} className={styles.tabular}>
                      {formatters.count(variant.sold)}
                    </Text>
                    <Text size={2} fontWeight="medium" className={styles.tabular}>
                      {variant.daysLeft === null
                        ? "—"
                        : intl.formatMessage(messages.days, { count: variant.daysLeft })}
                    </Text>
                  </Box>
                ))}
              </Box>
            )}

            {data?.ordersCapped && (
              <Text size={1} color="default2">
                {intl.formatMessage(messages.partialData)}
              </Text>
            )}
          </Box>
        )}
      </DashboardCard.Content>
    </DashboardCard>
  );
};
