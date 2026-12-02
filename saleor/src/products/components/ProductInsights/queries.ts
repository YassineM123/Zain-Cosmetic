import { gql } from "@apollo/client";

/**
 * Placed and canceled orders of every channel inside the insights window.
 * Saleor cannot filter orders by product, so the lines are matched client-side.
 */
export const productInsightsOrders = gql`
  query ProductInsightsOrders(
    $first: Int!
    $after: String
    $createdGte: DateTime!
    $createdLte: DateTime!
  ) {
    orders(
      first: $first
      after: $after
      sortBy: { field: CREATED_AT, direction: DESC }
      where: {
        AND: [
          { createdAt: { gte: $createdGte, lte: $createdLte } }
          {
            status: {
              oneOf: [UNFULFILLED, PARTIALLY_FULFILLED, FULFILLED, PARTIALLY_RETURNED, RETURNED]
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
          userEmail
          user {
            id
            email
          }
          channel {
            id
          }
          lines {
            id
            quantity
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

/** Stock of every variant of the product, for the days-of-stock-left estimate. */
export const productInsightsVariants = gql`
  query ProductInsightsVariants($id: ID!) {
    product(id: $id) {
      id
      productVariants(first: 100) {
        edges {
          node {
            id
            name
            sku
            trackInventory
            stocks {
              id
              quantity
              quantityAllocated
            }
          }
        }
      }
    }
  }
`;
