# Shopify Store Metrics Agent

A solution to the [Zero University](https://zero.university) Shopify sample problem: let a store owner ask questions about their orders in plain English. For a question like **"What was my average order value this month?"**, the agent's job is to choose `average_order_value`, resolve `this month` to exact dates, and report the answer calculated from the order history.

The metric functions and date resolver are implemented. They read the included May-October 2025 sample CSV; no Shopify credentials are needed. The conversational agent and its interface are not yet connected.

## Five metrics, five merchant decisions

| Metric | Decision it helps with |
| --- | --- |
| `returns_by_product` | Compare returned units with units sold to decide which product's fit, quality, or listing to review first. |
| `sales_by_day` | Compare daily sales before and after refunds to decide which revenue dips deserve a closer look. |
| `orders_by_day` | Use distinct order counts, rather than item counts, to plan packing shifts for busy days. |
| `average_order_value` | Compare a typical basket's value with the free-shipping threshold to decide whether to test a new threshold. |
| `top_products_by_revenue` | See which products bring in the most revenue after discounts, before refunds, to decide what to feature. |

## Reporting dates

For this sample, **today is Friday, October 31, 2025**, regardless of when the code runs. Weeks start on Monday and both endpoints are inclusive. **Last week** is the previous full Monday through Sunday (**October 20-26**); **this month** is October 1-31. See [date rules](date-rules.md) for other phrases.

All five metrics filter by **order date**. A Utility Chino ordered October 26 and returned October 27 counts in last week's `returns_by_product`: the question is "Which items **sold** last week were returned?", not "Which returns arrived last week?"

## Last week's terminal output

These are selected fields from running all five functions against the sample CSV. Daily results omit dates without orders. October 26 appears with one order but zero net sales because that order was fully refunded.

```text
last week: 2025-10-20 to 2025-10-26
returns_by_product (returned / sold)
  Utility Chino: 1/1
  Northridge Insulated Jacket: 0/1
  Alpine Down Parka: 0/1
  Leather Gloves: 0/1
  Wool Beanie: 0/3
sales_by_day (net sales)
  2025-10-21: $159.00
  2025-10-23: $238.50
  2025-10-25: $72.00
  2025-10-26: $0.00
orders_by_day (distinct orders)
  2025-10-21: 1
  2025-10-23: 1
  2025-10-25: 1
  2025-10-26: 1
average_order_value: $135.88 before refunds; $117.38 after refunds (4 orders)
top_products_by_revenue (after discounts, before refunds)
  Alpine Down Parka: $197.10
  Northridge Insulated Jacket: $159.00
  Utility Chino: $74.00
  Wool Beanie: $72.00
  Leather Gloves: $41.40
```

To inspect the full results, run this from the project root:

```sh
bun -e '
  import { METRICS } from "./lib/metrics";
  import { resolveDateRange } from "./lib/date-range";
  const { startDate, endDate } = resolveDateRange("last week");
  for (const [name, fn] of Object.entries(METRICS))
    console.log(name, fn(startDate, endDate));
'
```

## Claude Code prompt excerpt

> Treat each CSV row as a line item, not an order. Count distinct order IDs for order counts and AOV, and sum quantity for units.
