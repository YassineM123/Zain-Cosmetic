import { useApolloClient } from "@apollo/client";
import { getCurrencyDecimalPoints } from "@dashboard/components/PriceField/utils";
import { useCallback, useEffect, useState } from "react";

import {
  type AnalyticsPeriod,
  type AnalyticsWindow,
  getAnalyticsWindow,
  type HomeAnalyticsSummary,
  summarizeHomeAnalytics,
} from "./analytics";
import { fetchHomeAnalyticsData } from "./fetchHomeAnalytics";

export interface HomeAnalyticsResult {
  window: AnalyticsWindow;
  summary: HomeAnalyticsSummary;
  currency: string;
  ordersCapped: boolean;
  ordersLoaded: number;
  ordersTotalCount: number;
  customersCapped: boolean;
  lastUpdated: Date;
}

export interface UseHomeAnalytics {
  /** Latest successful result; kept while a refresh or a new period loads. */
  result: HomeAnalyticsResult | null;
  loading: boolean;
  error: Error | null;
  refetch: () => void;
}

interface UseHomeAnalyticsOptions {
  channelId: string | null;
  currency: string | null;
  period: AnalyticsPeriod;
  /** False when the user cannot read orders: nothing is requested. */
  enabled: boolean;
}

export const useHomeAnalytics = ({
  channelId,
  currency,
  period,
  enabled,
}: UseHomeAnalyticsOptions): UseHomeAnalytics => {
  const client = useApolloClient();
  const [result, setResult] = useState<HomeAnalyticsResult | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<Error | null>(null);
  const [requestId, setRequestId] = useState(0);

  const refetch = useCallback(() => setRequestId(id => id + 1), []);

  useEffect(
    function loadHomeAnalytics() {
      if (!enabled || !channelId || !currency) {
        setLoading(false);

        return;
      }

      let isCurrent = true;
      const now = new Date();
      const window = getAnalyticsWindow(period, now);

      setLoading(true);
      setError(null);

      fetchHomeAnalyticsData(client, { channelId, from: window.previousStart, to: now })
        .then(data => {
          if (!isCurrent) {
            return;
          }

          setResult({
            window,
            summary: summarizeHomeAnalytics({
              window,
              orders: data.orders,
              customerJoinDates: data.customerJoinDates,
              fractionDigits: getCurrencyDecimalPoints(currency),
            }),
            currency,
            ordersCapped: data.ordersCapped,
            ordersLoaded: data.orders.length,
            ordersTotalCount: data.ordersTotalCount,
            customersCapped: data.customersCapped,
            lastUpdated: now,
          });
          setLoading(false);
        })
        .catch((reason: unknown) => {
          if (!isCurrent) {
            return;
          }

          setError(reason instanceof Error ? reason : new Error(String(reason)));
          setLoading(false);
        });

      return function ignoreStaleAnalyticsResponse() {
        isCurrent = false;
      };
    },
    [client, channelId, currency, period, enabled, requestId],
  );

  return { result, loading, error, refetch };
};
