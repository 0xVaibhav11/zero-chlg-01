# Shopify Store Metrics Agent

A solution to the [Zero University](https://zero.university) Shopify sample problem: let a store owner ask questions about their orders in plain English. For a question like **"What was my average order value this month?"**, the agent's job is to choose `average_order_value`, resolve `this month` to exact dates, and report the answer calculated from the order history.

The metric functions and date resolver are implemented. They read the included May-October 2025 sample CSV; no Shopify credentials are needed. The conversational agent and its interface are not yet connected.

## Example questions

| Store owner's question                                     | Metric                       | Date phrase    |
| ---------------------------------------------------------- | ---------------------------- | -------------- |
| Which products brought in the most revenue last week?      | `top_products_by_revenue`    | `last week`    |
| Which products sold this quarter had the most returns?     | `returns_by_product`         | `this quarter` |
| How many orders did we get each day over the past 30 days? | `orders_by_day`              | `past 30 days` |
