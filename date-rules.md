# Date rules for store queries

Use `2025-10-31` as **today** for this report: it is the end of the reporting month, not the date of the most recent order. Weeks start on Monday. Both endpoints are inclusive.

| Phrase | Rule | Start date | End date |
| --- | --- | --- | --- |
| today | The reporting date only | 2025-10-31 | 2025-10-31 |
| last week | Previous full Monday through Sunday | 2025-10-20 | 2025-10-26 |
| this week | This week's Monday through today | 2025-10-27 | 2025-10-31 |
| this month | First of this month through today | 2025-10-01 | 2025-10-31 |
| last month | First through last day of the previous month | 2025-09-01 | 2025-09-30 |
| yesterday | One calendar day before today | 2025-10-30 | 2025-10-30 |
| day before yesterday / 2 days ago | A single day, not a range | 2025-10-29 | 2025-10-29 |
| past 7 days / last 7 days | Today and the six preceding days | 2025-10-25 | 2025-10-31 |
| last 30 days | Today and the 29 preceding days | 2025-10-02 | 2025-10-31 |
| last weekend | Saturday and Sunday of the previous Monday-start week | 2025-10-25 | 2025-10-26 |
| this quarter | Start of the calendar quarter through today | 2025-10-01 | 2025-10-31 |
| last quarter | Previous complete calendar quarter | 2025-07-01 | 2025-09-30 |
| this year | January 1 through today | 2025-01-01 | 2025-10-31 |
| last year | Previous complete calendar year | 2024-01-01 | 2024-12-31 |

`past N days` and `last N days` accept positive whole numbers; `N days ago` accepts zero as well. `previous` is a synonym for `last` before week, month, quarter, or year. `WTD`, `MTD`, `QTD`, and `YTD` mean week-, month-, quarter-, and year-to-date. The spelled-out forms work with spaces or hyphens, regardless of case.

Try `bun scripts/resolve.ts "last 90 days" "previous quarter" "YTD"`. Ranges are not clipped to the dates with orders.
