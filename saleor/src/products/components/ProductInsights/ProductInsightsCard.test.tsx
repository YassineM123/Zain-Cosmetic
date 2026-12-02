import { useUser } from "@dashboard/auth/useUser";
import useAppChannel from "@dashboard/components/AppLayout/AppChannelContext";
import { OrderStatus, PermissionEnum } from "@dashboard/graphql";
import { getAnalyticsWindow } from "@dashboard/home/HomeAnalytics/analytics";
import { ThemeProvider } from "@saleor/macaw-ui-next";
import { render, screen } from "@testing-library/react";
import { type ReactNode } from "react";

import { ProductInsightsCard } from "./ProductInsightsCard";
import { type ProductInsightsData, useProductInsights } from "./useProductInsights";

jest.mock("@dashboard/auth/useUser", () => ({ useUser: jest.fn() }));
jest.mock("@dashboard/components/AppLayout/AppChannelContext", () => jest.fn());
jest.mock("@dashboard/hooks/useLocale", () => () => ({ locale: "en", setLocale: jest.fn() }));
jest.mock("./useProductInsights", () => ({ useProductInsights: jest.fn() }));

const useUserMock = useUser as jest.Mock;
const useAppChannelMock = useAppChannel as jest.Mock;
const useProductInsightsMock = useProductInsights as jest.Mock;

const PRODUCT = "UHJvZHVjdDox";
const channel = { id: "Q2hhbm5lbDox", name: "Tunisie", slug: "tn", currencyCode: "TND" };
const euroChannel = { id: "Q2hhbm5lbDoy", name: "Europe", slug: "eu", currencyCode: "EUR" };

const data = (): ProductInsightsData => {
  const window = getAnalyticsWindow("30d", new Date());
  const createdAt = new Date(window.now.getTime() - 1_000).toISOString();

  return {
    window,
    ordersCapped: false,
    variants: [
      { id: "VmFyaWFudDox", name: "50 ml", sku: "SER-50", trackInventory: true, available: 30 },
    ],
    orders: [
      {
        created: createdAt,
        status: OrderStatus.UNFULFILLED,
        channelId: channel.id,
        customerKey: "email:amira@example.com",
        lines: [{ variantId: "VmFyaWFudDox", productId: PRODUCT, quantity: 3, totalNet: 45 }],
      },
      {
        created: createdAt,
        status: OrderStatus.UNFULFILLED,
        channelId: euroChannel.id,
        customerKey: "email:amira@example.com",
        lines: [{ variantId: "VmFyaWFudDox", productId: PRODUCT, quantity: 1, totalNet: 10.126 }],
      },
    ],
  };
};

const Wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <ThemeProvider>{children}</ThemeProvider>
);

const givenUser = (permissions: PermissionEnum[]): void => {
  useUserMock.mockReturnValue({
    user: { userPermissions: permissions.map(code => ({ code, name: code })) },
  });
};

describe("ProductInsightsCard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAppChannelMock.mockReturnValue({ channel, availableChannels: [channel, euroChannel] });
    useProductInsightsMock.mockReturnValue({ data: data(), loading: false, error: false });
  });

  it("shows the product's sales, buyers and variant stock", () => {
    // Arrange
    givenUser([PermissionEnum.MANAGE_ORDERS]);

    // Act
    render(<ProductInsightsCard productId={PRODUCT} />, { wrapper: Wrapper });

    // Assert
    expect(screen.getByTestId("product-insights-revenue")).toHaveTextContent("45.000 TND");
    expect(screen.getByTestId("product-insights-units")).toHaveTextContent("3");
    expect(screen.getByTestId("product-insights-buyers")).toHaveTextContent("100% new (1)");
    expect(screen.getByTestId("product-insights-variant")).toHaveTextContent("50 ml");
    expect(screen.getByTestId("product-insights-channels")).toHaveTextContent("10.13 EUR");
  });

  it("stays hidden and requests nothing for staff who cannot read orders", () => {
    // Arrange
    givenUser([]);

    // Act
    render(<ProductInsightsCard productId={PRODUCT} />, { wrapper: Wrapper });

    // Assert
    expect(screen.queryByTestId("product-insights")).not.toBeInTheDocument();
    expect(useProductInsightsMock).toHaveBeenCalledWith(
      expect.objectContaining({ productId: undefined }),
    );
  });
});
