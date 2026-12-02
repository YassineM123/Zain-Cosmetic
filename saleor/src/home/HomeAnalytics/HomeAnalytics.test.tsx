import { useUser } from "@dashboard/auth/useUser";
import useAppChannel from "@dashboard/components/AppLayout/AppChannelContext";
import { OrderStatus, PermissionEnum } from "@dashboard/graphql";
import { ThemeProvider } from "@saleor/macaw-ui-next";
import { fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";

import { type AnalyticsMetrics, getAnalyticsWindow } from "./analytics";
import { HomeAnalytics } from "./HomeAnalytics";
import { type HomeAnalyticsResult, useHomeAnalytics } from "./useHomeAnalytics";

jest.mock("@dashboard/auth/useUser", () => ({ useUser: jest.fn() }));
jest.mock("@dashboard/components/AppLayout/AppChannelContext", () => jest.fn());
jest.mock("@dashboard/components/AppLayout/AppChannelSelect", () => {
  const AppChannelSelect = (): JSX.Element => <div data-test-id="app-channel-select" />;

  return AppChannelSelect;
});
jest.mock("@dashboard/hooks/useLocale", () => () => ({ locale: "en", setLocale: jest.fn() }));
jest.mock("./useHomeAnalytics", () => ({ useHomeAnalytics: jest.fn() }));

const useUserMock = useUser as jest.Mock;
const useAppChannelMock = useAppChannel as jest.Mock;
const useHomeAnalyticsMock = useHomeAnalytics as jest.Mock;

const channel = {
  id: "Q2hhbm5lbDox",
  name: "Tunisie",
  slug: "default-channel",
  currencyCode: "TND",
};

const metrics = (overrides: Partial<AnalyticsMetrics> = {}): AnalyticsMetrics => ({
  netSales: 1234.5,
  refunds: 10,
  discounts: 5,
  shipping: 70,
  totalCollected: 1300,
  orders: 12,
  averageOrderValue: 102.875,
  newCustomers: 3,
  fulfillmentRate: 0.5,
  cancellationRate: 0.1,
  ...overrides,
});

const result = (overrides: Partial<HomeAnalyticsResult> = {}): HomeAnalyticsResult => {
  const window = getAnalyticsWindow("7d", new Date(2026, 10, 28, 12));

  return {
    window,
    summary: {
      current: metrics(),
      previous: metrics({ netSales: 1000, refunds: 0, cancellationRate: 0.05 }),
      series: Object.fromEntries(
        Object.keys(metrics()).map(key => [key, window.buckets.map(() => 1)]),
      ) as HomeAnalyticsResult["summary"]["series"],
    },
    topProducts: [
      {
        key: "UHJvZHVjdDox",
        productId: "UHJvZHVjdDox",
        name: "Serum",
        thumbnailUrl: null,
        revenue: 80,
        quantity: 2,
      },
      {
        key: "UHJvZHVjdDoy",
        productId: "UHJvZHVjdDoy",
        name: "Lip balm",
        thumbnailUrl: null,
        revenue: 20,
        quantity: 10,
      },
    ],
    topCustomers: [
      {
        key: "email:amira@example.com",
        userId: null,
        email: "amira@example.com",
        name: "Amira Ben Ali",
        spend: 119,
        orders: 1,
      },
    ],
    operations: {
      statuses: [
        { status: OrderStatus.UNFULFILLED, count: 4 },
        { status: OrderStatus.FULFILLED, count: 7 },
        { status: OrderStatus.CANCELED, count: 1 },
      ],
      regions: [{ region: "Sfax", orders: 5 }],
      staleUnfulfilled: 2,
      zeroTotal: 0,
    },
    currency: "TND",
    ordersCapped: false,
    ordersLoaded: 12,
    ordersTotalCount: 12,
    customersCapped: false,
    lastUpdated: new Date(),
    ...overrides,
  };
};

const Wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <MemoryRouter>
    <ThemeProvider>{children}</ThemeProvider>
  </MemoryRouter>
);

const givenUser = (permissions: PermissionEnum[], channels = [channel]): void => {
  useUserMock.mockReturnValue({
    user: {
      userPermissions: permissions.map(code => ({ code, name: code })),
      accessibleChannels: channels,
    },
  });
};

describe("HomeAnalytics", () => {
  const refetch = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useAppChannelMock.mockReturnValue({ channel, setChannel: jest.fn() });
    useHomeAnalyticsMock.mockReturnValue({ result: null, loading: false, error: null, refetch });
  });

  it("explains the page to staff who cannot manage orders and requests nothing", () => {
    // Arrange
    givenUser([]);

    // Act
    render(<HomeAnalytics />, { wrapper: Wrapper });

    // Assert
    expect(screen.getByTestId("home-analytics-message")).toBeInTheDocument();
    expect(useHomeAnalyticsMock).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
  });

  it("shows loading cards before the first result", () => {
    // Arrange
    givenUser([PermissionEnum.MANAGE_ORDERS]);
    useHomeAnalyticsMock.mockReturnValue({ result: null, loading: true, error: null, refetch });

    // Act
    render(<HomeAnalytics />, { wrapper: Wrapper });

    // Assert
    expect(screen.getAllByTestId("home-analytics-kpi-loading")).toHaveLength(10);
  });

  it("shows the KPIs in the channel currency with their change", () => {
    // Arrange
    givenUser([PermissionEnum.MANAGE_ORDERS]);
    useHomeAnalyticsMock.mockReturnValue({
      result: result(),
      loading: false,
      error: null,
      refetch,
    });

    // Act
    render(<HomeAnalytics />, { wrapper: Wrapper });

    // Assert
    const netSales = screen.getByTestId("home-analytics-kpi-netSales");

    expect(netSales).toHaveTextContent("1,234.500");
    expect(netSales).toHaveTextContent("TND");
    expect(netSales).toHaveTextContent("+23.5%");
    expect(screen.getByTestId("home-analytics-kpi-refunds")).toHaveTextContent("New");
    expect(screen.getByTestId("home-analytics-kpi-cancellationRate")).toHaveTextContent("+5 pts");
    expect(screen.getByTestId("home-analytics-kpi-fulfillmentRate")).toHaveTextContent("50%");
    expect(screen.getAllByTestId("home-analytics-sparkline")).toHaveLength(10);
    expect(screen.getByTestId("home-analytics-sales-chart")).toBeInTheDocument();
    expect(screen.queryByTestId("app-channel-select")).not.toBeInTheDocument();
  });

  it("charts the KPI card the user selects", () => {
    // Arrange
    givenUser([PermissionEnum.MANAGE_ORDERS]);
    useHomeAnalyticsMock.mockReturnValue({
      result: result(),
      loading: false,
      error: null,
      refetch,
    });
    render(<HomeAnalytics />, { wrapper: Wrapper });

    expect(screen.getByRole("heading", { name: "Net sales per day" })).toBeInTheDocument();

    // Act
    fireEvent.click(screen.getByTestId("home-analytics-kpi-cancellationRate"));

    // Assert
    expect(screen.getByRole("heading", { name: "Cancellation rate per day" })).toBeInTheDocument();
    expect(screen.getByTestId("home-analytics-kpi-cancellationRate")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("home-analytics-kpi-netSales")).not.toHaveAttribute("aria-pressed");
  });

  it("lists top products and re-ranks them by quantity sold", () => {
    // Arrange
    givenUser([PermissionEnum.MANAGE_ORDERS]);
    useHomeAnalyticsMock.mockReturnValue({
      result: result(),
      loading: false,
      error: null,
      refetch,
    });
    render(<HomeAnalytics />, { wrapper: Wrapper });

    expect(screen.getAllByTestId("home-analytics-top-product")[0]).toHaveTextContent("Serum");
    expect(screen.getByTestId("home-analytics-top-customer")).toHaveTextContent("Amira Ben Ali");

    // Act
    fireEvent.click(screen.getByRole("button", { name: "Qty sold" }));

    // Assert
    expect(screen.getAllByTestId("home-analytics-top-product")[0]).toHaveTextContent("Lip balm");
  });

  it("switches to the operations view with its own cards, chart and panels", () => {
    // Arrange
    givenUser([PermissionEnum.MANAGE_ORDERS]);
    useHomeAnalyticsMock.mockReturnValue({
      result: result(),
      loading: false,
      error: null,
      refetch,
    });
    render(<HomeAnalytics />, { wrapper: Wrapper });

    // Act
    fireEvent.click(screen.getByTestId("home-analytics-view-operations"));

    // Assert
    expect(screen.queryByTestId("home-analytics-kpi-netSales")).not.toBeInTheDocument();
    expect(screen.getByTestId("home-analytics-kpi-fulfillmentRate")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Orders per day" })).toBeInTheDocument();
    expect(screen.getByTestId(`home-analytics-status-${OrderStatus.FULFILLED}`)).toHaveTextContent(
      "7",
    );
    expect(screen.getByTestId("home-analytics-region")).toHaveTextContent("Sfax");
    expect(screen.getByTestId("home-analytics-alert")).toHaveTextContent(
      "2 orders have waited more than 48 hours to ship",
    );
    expect(screen.queryByTestId("home-analytics-top-products")).not.toBeInTheDocument();
  });

  it("says when only part of the orders could be loaded", () => {
    // Arrange
    givenUser([PermissionEnum.MANAGE_ORDERS]);
    useHomeAnalyticsMock.mockReturnValue({
      result: result({ ordersCapped: true, ordersLoaded: 2000, ordersTotalCount: 2450 }),
      loading: false,
      error: null,
      refetch,
    });

    // Act
    render(<HomeAnalytics />, { wrapper: Wrapper });

    // Assert
    expect(screen.getByTestId("home-analytics-partial")).toHaveTextContent("2,000");
    expect(screen.getByTestId("home-analytics-partial")).toHaveTextContent("2,450");
  });

  it("offers to retry after an error", () => {
    // Arrange
    givenUser([PermissionEnum.MANAGE_ORDERS]);
    useHomeAnalyticsMock.mockReturnValue({
      result: null,
      loading: false,
      error: new Error("Network"),
      refetch,
    });
    render(<HomeAnalytics />, { wrapper: Wrapper });

    // Act
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    // Assert
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("loads the selected period and shows the channel picker for several channels", () => {
    // Arrange
    givenUser([PermissionEnum.MANAGE_ORDERS], [channel, { ...channel, id: "Q2hhbm5lbDoy" }]);
    useHomeAnalyticsMock.mockReturnValue({
      result: result(),
      loading: false,
      error: null,
      refetch,
    });
    render(<HomeAnalytics />, { wrapper: Wrapper });

    // Act
    fireEvent.click(screen.getByTestId("home-analytics-period-7d"));

    // Assert
    expect(useHomeAnalyticsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        period: "7d",
        channelId: channel.id,
        currency: "TND",
        enabled: true,
      }),
    );
    expect(screen.getByTestId("app-channel-select")).toBeInTheDocument();
  });

  it("asks to create a channel when the store has none", () => {
    // Arrange
    givenUser([PermissionEnum.MANAGE_ORDERS], []);
    useAppChannelMock.mockReturnValue({ channel: null, setChannel: jest.fn() });

    // Act
    render(<HomeAnalytics />, { wrapper: Wrapper });

    // Assert
    expect(screen.getByTestId("home-analytics-message")).toBeInTheDocument();
  });
});
