import { iconSize, iconStrokeWidth } from "@dashboard/components/icons";
import { Link } from "@dashboard/components/Link";
import { transformOrderStatus } from "@dashboard/misc";
import { orderListUrl } from "@dashboard/orders/urls";
import { StatusType } from "@dashboard/types";
import { Box, Text } from "@saleor/macaw-ui-next";
import clsx from "clsx";
import { CircleAlert, CircleCheck, ListChecks, MapPin } from "lucide-react";
import { type ReactNode } from "react";
import { useIntl } from "react-intl";

import { type AnalyticsFormatters } from "./formatters";
import styles from "./HomeAnalytics.module.css";
import { homeAnalyticsMessages as messages } from "./messages";
import { type OperationsSummary, STALE_UNFULFILLED_HOURS } from "./operations";

const BAR_COLORS: Record<StatusType, string> = {
  [StatusType.SUCCESS]: "var(--mu-colors-text-success1)",
  [StatusType.WARNING]: "var(--mu-colors-text-warning1)",
  [StatusType.ERROR]: "var(--mu-colors-text-critical1)",
  [StatusType.INFO]: "var(--mu-colors-text-info1)",
  [StatusType.ATTENTION]: "var(--mu-colors-text-accent1)",
  [StatusType.NEUTRAL]: "var(--mu-colors-text-default2)",
};

interface BarRowProps {
  label: string;
  value: number;
  max: number;
  color: string;
  formatters: AnalyticsFormatters;
  dataTestId: string;
}

const BarRow = ({ label, value, max, color, formatters, dataTestId }: BarRowProps): JSX.Element => (
  <Box className={styles.barRow} data-test-id={dataTestId}>
    <Text size={2} className={styles.ellipsis}>
      {label}
    </Text>
    <Box className={styles.barTrack}>
      <Box
        className={styles.barFill}
        style={{ width: `${max > 0 ? (value / max) * 100 : 0}%`, backgroundColor: color }}
      />
    </Box>
    <Text size={2} fontWeight="medium" className={styles.tabular}>
      {formatters.count(value)}
    </Text>
  </Box>
);

const Panel = ({
  icon,
  title,
  children,
  dataTestId,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  dataTestId: string;
}): JSX.Element => (
  <Box className={styles.topCard} data-test-id={dataTestId}>
    <Box display="flex" alignItems="center" gap={1.5}>
      {icon}
      <Text as="h2" size={4} fontWeight="medium">
        {title}
      </Text>
    </Box>
    {children}
  </Box>
);

interface OperationsPanelsProps {
  operations: OperationsSummary;
  formatters: AnalyticsFormatters;
}

/** Order status mix, shipping regions and things that need attention, for the Operations view. */
export const OperationsPanels = ({
  operations,
  formatters,
}: OperationsPanelsProps): JSX.Element => {
  const intl = useIntl();
  const statusMax = Math.max(0, ...operations.statuses.map(entry => entry.count));
  const regionMax = Math.max(0, ...operations.regions.map(entry => entry.orders));
  const alerts: string[] = [
    operations.staleUnfulfilled > 0 &&
      intl.formatMessage(messages.alertStaleUnfulfilled, {
        count: operations.staleUnfulfilled,
        hours: STALE_UNFULFILLED_HOURS,
      }),
    operations.zeroTotal > 0 &&
      intl.formatMessage(messages.alertZeroTotal, { count: operations.zeroTotal }),
  ].filter((alert): alert is string => typeof alert === "string");
  const iconProps = { size: iconSize.small, strokeWidth: iconStrokeWidth };

  return (
    <Box className={clsx(styles.topGrid, styles.opsGrid)}>
      <Panel
        icon={<ListChecks {...iconProps} />}
        title={intl.formatMessage(messages.orderStatus)}
        dataTestId="home-analytics-order-status"
      >
        <Box className={styles.topList}>
          {operations.statuses.map(({ status, count }) => {
            const { localized, status: type } = transformOrderStatus(status, intl);

            return (
              <BarRow
                key={status}
                label={localized}
                value={count}
                max={statusMax}
                color={BAR_COLORS[type]}
                formatters={formatters}
                dataTestId={`home-analytics-status-${status}`}
              />
            );
          })}
        </Box>
      </Panel>

      <Panel
        icon={<MapPin {...iconProps} />}
        title={intl.formatMessage(messages.ordersByRegion)}
        dataTestId="home-analytics-regions"
      >
        {operations.regions.length > 0 ? (
          <Box className={styles.topList}>
            {operations.regions.map(({ region, orders }) => (
              <BarRow
                key={region ?? "other"}
                label={region ?? intl.formatMessage(messages.otherRegions)}
                value={orders}
                max={regionMax}
                color="var(--mu-colors-text-accent1)"
                formatters={formatters}
                dataTestId="home-analytics-region"
              />
            ))}
          </Box>
        ) : (
          <Text size={2} color="default2">
            {intl.formatMessage(messages.noRegions)}
          </Text>
        )}
      </Panel>

      <Panel
        icon={<CircleAlert {...iconProps} />}
        title={intl.formatMessage(messages.operationalAlerts)}
        dataTestId="home-analytics-alerts"
      >
        {alerts.length > 0 ? (
          <Box className={styles.topList}>
            {alerts.map(alert => (
              <Link
                key={alert}
                href={orderListUrl()}
                color="secondary"
                inline={false}
                className={styles.topLink}
              >
                <Box className={styles.alertRow} data-test-id="home-analytics-alert">
                  <CircleAlert {...iconProps} color="var(--mu-colors-text-warning1)" />
                  <Text size={2}>{alert}</Text>
                </Box>
              </Link>
            ))}
          </Box>
        ) : (
          <Box className={styles.alertRow}>
            <CircleCheck {...iconProps} color="var(--mu-colors-text-success1)" />
            <Text size={2} color="default2">
              {intl.formatMessage(messages.noAlerts)}
            </Text>
          </Box>
        )}
      </Panel>
    </Box>
  );
};
