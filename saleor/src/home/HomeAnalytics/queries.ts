import { gql } from "@apollo/client";

/**
 * Orders of one channel created inside the analytics window (previous period
 * start → now). Newest first, so when the page cap is hit the current period
 * stays complete and only the oldest part of the previous period is missing.
 *
 * DRAFT, UNCONFIRMED and EXPIRED orders are never placed orders, so they are
 * not fetched. CANCELED is fetched for the cancellation rate.
 */
export const homeAnalyticsOrders = gql`
  query HomeAnalyticsOrders(
    $first: Int!
    $after: String
    $channelId: ID!
    $createdGte: DateTime!
    $createdLte: DateTime!
  ) {
    orders(
      first: $first
      after: $after
      sortBy: { field: CREATED_AT, direction: DESC }
      where: {
        AND: [
          { channelId: { eq: $channelId } }
          { createdAt: { gte: $createdGte, lte: $createdLte } }
          {
            status: {
              oneOf: [
                UNFULFILLED
                PARTIALLY_FULFILLED
                FULFILLED
                PARTIALLY_RETURNED
                RETURNED
                CANCELED
              ]
            }
          }
        ]
      }
    ) {
      totalCount
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          created
          status
          subtotal {
            net {
              amount
            }
          }
          total {
            gross {
              amount
            }
          }
          undiscountedTotal {
            gross {
              amount
            }
          }
          shippingPrice {
            gross {
              amount
            }
          }
          totalCharged {
            amount
          }
          totalRefunded {
            amount
          }
          userEmail
          user {
            id
            email
            firstName
            lastName
          }
          billingAddress {
            id
            firstName
            lastName
          }
          shippingAddress {
            id
            countryArea
            city
            country {
              code
              country
            }
          }
          lines {
            id
            productName
            quantity
            thumbnail(size: 64) {
              url
            }
            variant {
              id
              product {
                id
              }
            }
            totalPrice {
              net {
                amount
              }
            }
          }
        }
      }
    }
  }
`;

/** Customer accounts that joined inside the analytics window (shop-wide). */
export const homeAnalyticsCustomers = gql`
  query HomeAnalyticsCustomers(
    $first: Int!
    $after: String
    $joinedGte: DateTime!
    $joinedLte: DateTime!
  ) {
    customers(
      first: $first
      after: $after
      sortBy: { field: CREATED_AT, direction: DESC }
      where: { dateJoined: { gte: $joinedGte, lte: $joinedLte } }
    ) {
      totalCount
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          dateJoined
        }
      }
    }
  }
`;
