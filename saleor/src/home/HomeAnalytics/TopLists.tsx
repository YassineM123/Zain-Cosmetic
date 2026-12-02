import { iconSize, iconStrokeWidth } from "@dashboard/components/icons";
import {
  InsetSegmentedControl,
  type InsetSegmentedControlOption,
} from "@dashboard/components/InsetSegmentedControl/InsetSegmentedControl";
import { Link } from "@dashboard/components/Link";
import { customerUrl } from "@dashboard/customers/urls";
import { productUrl } from "@dashboard/products/urls";
import { Box, Text } from "@saleor/macaw-ui-next";
import { Package, Trophy, UserRound } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { useIntl } from "react-intl";

import { type AnalyticsFormatters } from "./formatters";
import styles from "./HomeAnalytics.module.css";
import { homeAnalyticsMessages as messages } from "./messages";
import {
  type CustomerRanking,
  type ProductRanking,
  sortCustomers,
  sortProducts,
  TOP_LIST_SIZE,
  type TopCustomer,
  type TopProduct,
} from "./rankings";

interface TopListRowProps {
  rank: number;
  media: ReactNode;
  title: string;
  subtitle: string;
  value: string;
  href: string | null;
  dataTestId: string;
}

const TopListRow = ({
  rank,
  media,
  title,
  subtitle,
  value,
  href,
  dataTestId,
}: TopListRowProps): JSX.Element => {
  const content = (
    <Box className={styles.topRow} data-test-id={dataTestId}>
      <Text size={2} color="default2" className={styles.tabular}>
        {rank}
      </Text>
      <Box className={styles.topMedia}>{media}</Box>
      <Box className={styles.topText}>
        <Text size={3} fontWeight="medium" className={styles.ellipsis}>
          {title}
        </Text>
        <Text size={2} color="default2" className={styles.ellipsis}>
          {subtitle}
        </Text>
      </Box>
      <Text size={3} fontWeight="medium" className={styles.tabular}>
        {value}
      </Text>
    </Box>
  );

  return href ? (
    <Link href={href} color="secondary" inline={false} className={styles.topLink}>
      {content}
    </Link>
  ) : (
    content
  );
};

interface TopCardProps<T extends string> {
  title: string;
  options: Array<InsetSegmentedControlOption<T>>;
  value: T;
  onChange: (value: T) => void;
  empty: string;
  children: ReactNode[];
  dataTestId: string;
}

const TopCard = <T extends string>({
  title,
  options,
  value,
  onChange,
  empty,
  children,
  dataTestId,
}: TopCardProps<T>): JSX.Element => (
  <Box className={styles.topCard} data-test-id={dataTestId}>
    <Box className={styles.topHeader}>
      <Box display="flex" alignItems="center" gap={1.5}>
        <Trophy size={iconSize.small} strokeWidth={iconStrokeWidth} />
        <Text as="h2" size={4} fontWeight="medium">
          {title}
        </Text>
      </Box>
      <InsetSegmentedControl<T>
        size="sm"
        options={options}
        value={value}
        onChange={onChange}
        aria-label={title}
      />
    </Box>
    {children.length > 0 ? (
      <Box className={styles.topList}>{children}</Box>
    ) : (
      <Text size={2} color="default2">
        {empty}
      </Text>
    )}
  </Box>
);

interface TopListsProps {
  products: TopProduct[];
  customers: TopCustomer[];
  formatters: AnalyticsFormatters;
  currency: string;
}

/** Best products and customers of the selected period, side by side. */
export const TopLists = ({
  products,
  customers,
  formatters,
  currency,
}: TopListsProps): JSX.Element => {
  const intl = useIntl();
  const [productRanking, setProductRanking] = useState<ProductRanking>("revenue");
  const [customerRanking, setCustomerRanking] = useState<CustomerRanking>("spend");

  const shownProducts = useMemo(
    () => sortProducts(products, productRanking).slice(0, TOP_LIST_SIZE),
    [products, productRanking],
  );
  const shownCustomers = useMemo(
    () => sortCustomers(customers, customerRanking).slice(0, TOP_LIST_SIZE),
    [customers, customerRanking],
  );

  const money = (amount: number): string => `${formatters.money(amount)} ${currency}`;

  return (
    <Box className={styles.topGrid}>
      <TopCard<ProductRanking>
        title={intl.formatMessage(messages.topProducts)}
        options={[
          { value: "revenue", label: intl.formatMessage(messages.rankByRevenue) },
          { value: "quantity", label: intl.formatMessage(messages.rankByQuantity) },
        ]}
        value={productRanking}
        onChange={setProductRanking}
        empty={intl.formatMessage(messages.noTopProducts)}
        dataTestId="home-analytics-top-products"
      >
        {shownProducts.map((product, index) => (
          <TopListRow
            key={product.key}
            rank={index + 1}
            media={
              product.thumbnailUrl ? (
                <img src={product.thumbnailUrl} alt="" className={styles.topThumbnail} />
              ) : (
                <Package size={iconSize.small} strokeWidth={iconStrokeWidth} />
              )
            }
            title={product.name}
            subtitle={intl.formatMessage(messages.unitsSold, {
              count: formatters.count(product.quantity),
            })}
            value={
              productRanking === "revenue"
                ? money(product.revenue)
                : formatters.count(product.quantity)
            }
            href={product.productId ? productUrl(product.productId) : null}
            dataTestId="home-analytics-top-product"
          />
        ))}
      </TopCard>
      <TopCard<CustomerRanking>
        title={intl.formatMessage(messages.topCustomers)}
        options={[
          { value: "spend", label: intl.formatMessage(messages.rankBySpend) },
          { value: "orders", label: intl.formatMessage(messages.orders) },
        ]}
        value={customerRanking}
        onChange={setCustomerRanking}
        empty={intl.formatMessage(messages.noTopCustomers)}
        dataTestId="home-analytics-top-customers"
      >
        {shownCustomers.map((customer, index) => (
          <TopListRow
            key={customer.key}
            rank={index + 1}
            media={<UserRound size={iconSize.small} strokeWidth={iconStrokeWidth} />}
            title={customer.name ?? customer.email ?? intl.formatMessage(messages.guest)}
            subtitle={[
              customer.name ? customer.email : null,
              intl.formatMessage(messages.orderCount, { count: customer.orders }),
            ]
              .filter(Boolean)
              .join(" · ")}
            value={
              customerRanking === "spend"
                ? money(customer.spend)
                : formatters.count(customer.orders)
            }
            href={customer.userId ? customerUrl(customer.userId) : null}
            dataTestId="home-analytics-top-customer"
          />
        ))}
      </TopCard>
    </Box>
  );
};
