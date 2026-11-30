# Shopify Store Metrics Agent

A solution to the [Zero University](https://zero.university) Shopify sample problem: let a store owner ask questions about their orders in plain English. For a question like **"What were my net sales this month?"**, the agent's job is to choose the `net_sales` metric, resolve `this month` to exact dates, and report the answer calculated from the order history.

The metric functions and date resolver are implemented. They read the included May-October 2025 sample CSV; no Shopify credentials are needed. The conversational agent and its interface are not yet connected.

## Example questions

| Store owner's question                                     | Metric                       | Date phrase    |
| ---------------------------------------------------------- | ---------------------------- | -------------- |
| Which products sold the most units last week?              | `top_products_by_units_sold` | `last week`    |
| Why did customers return items this quarter?               | `returns_by_reason`          | `this quarter` |
| Which orders from the past 30 days still need fulfillment? | `unfulfilled_orders`         | `past 30 days` |
