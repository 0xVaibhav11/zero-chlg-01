import fs from "fs";
import path from "path";

export type FulfillmentStatus =
  "fulfilled" | "partially_fulfilled" | "unfulfilled";

export interface OrderRow {
  order_id: string;
  line_item_id: string;
  order_date: string;
  customer_id: string;
  is_repeat_customer: boolean;
  product_id: string;
  product_title: string;
  product_category: string;
  variant: string;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  line_total: number;
  sales_channel: string;
  fulfillment_status: FulfillmentStatus;
  returned: boolean;
  return_date: string | null;
  return_reason: string | null;
  refund_amount: number;
}

const DEFAULT_CSV_PATH = path.join(
  process.cwd(),
  "Store Order History, May to October 2025.csv",
);

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function pct(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : round2((numerator / denominator) * 100);
}

function normalizeDate(date: string): string {
  return date.trim().slice(0, 10);
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

export function loadOrderRows(
  startDate: string,
  endDate: string,
  csvPath: string = DEFAULT_CSV_PATH,
): OrderRow[] {
  const start = normalizeDate(startDate);
  const end = normalizeDate(endDate);
  const content = fs.readFileSync(csvPath, "utf8").trim();
  if (!content) return [];

  const lines = content.split(/\r?\n/);
  const headers = parseCsvLine(lines[0]);
  const rows: OrderRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const values = parseCsvLine(line);
    const record: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      record[headers[j]] = values[j] ?? "";
    }

    const orderDate = record.order_date;
    if (orderDate < start || orderDate > end) continue;

    rows.push({
      order_id: record.order_id,
      line_item_id: record.line_item_id,
      order_date: orderDate,
      customer_id: record.customer_id,
      is_repeat_customer: record.is_repeat_customer.toLowerCase() === "true",
      product_id: record.product_id,
      product_title: record.product_title,
      product_category: record.product_category,
      variant: record.variant,
      quantity: Number.parseInt(record.quantity, 10),
      unit_price: Number.parseFloat(record.unit_price),
      discount_amount: Number.parseFloat(record.discount_amount) || 0,
      line_total: Number.parseFloat(record.line_total),
      sales_channel: record.sales_channel,
      fulfillment_status: record.fulfillment_status as FulfillmentStatus,
      returned: record.returned.toLowerCase() === "true",
      return_date: record.return_date || null,
      return_reason: record.return_reason || null,
      refund_amount: record.refund_amount
        ? Number.parseFloat(record.refund_amount)
        : 0,
    });
  }

  return rows;
}

type Rows = OrderRow[];
type GroupKey = (r: OrderRow) => string;

function metric<T>(calculate: (rows: Rows) => T) {
  return (startDate: string, endDate: string) =>
    calculate(loadOrderRows(startDate, endDate));
}

function groups(rows: Rows, key: GroupKey) {
  const map = new Map<string, Rows>();
  for (const row of rows) {
    const id = key(row);
    const items = map.get(id);
    if (items) items.push(row);
    else map.set(id, [row]);
  }
  return map;
}

function grouped<T>(
  rows: Rows,
  key: GroupKey,
  summarize: (items: Rows, key: string) => T,
) {
  return Array.from(groups(rows, key), ([id, items]) => summarize(items, id));
}

const byProduct: GroupKey = (r) => r.product_id;
const byVariant: GroupKey = (r) => `${r.product_id}::${r.variant}`;
const byCategory: GroupKey = (r) => r.product_category;
const byChannel: GroupKey = (r) => r.sales_channel;
const byOrder: GroupKey = (r) => r.order_id;
const product = ({ product_id, product_title }: OrderRow) => ({
  product_id,
  product_title,
});
const catalogProduct = (r: OrderRow) => ({
  ...product(r),
  product_category: r.product_category,
});
const variant = (r: OrderRow) => ({ ...product(r), variant: r.variant });
const count = (rows: Rows, field: "order_id" | "customer_id") =>
  new Set(rows.map((r) => r[field])).size;
const sum = (
  rows: Rows,
  field: "quantity" | "refund_amount" | "line_total" | "discount_amount",
) => rows.reduce((n, r) => n + r[field], 0);
const gross = (rows: Rows) =>
  rows.reduce((n, r) => n + r.quantity * r.unit_price, 0);
const returned = (rows: Rows) => rows.filter((r) => r.returned);
const discounted = (rows: Rows) => rows.filter((r) => r.discount_amount > 0);
const average = (n: number, d: number) => (d === 0 ? 0 : round2(n / d));

function sales(rows: Rows) {
  const orders = new Set<string>();
  let units = 0,
    grossSales = 0,
    discounts = 0,
    revenue = 0,
    refunds = 0;
  for (const row of rows) {
    orders.add(row.order_id);
    units += row.quantity;
    grossSales += row.quantity * row.unit_price;
    discounts += row.discount_amount;
    revenue += row.line_total;
    refunds += row.refund_amount;
  }
  return {
    orders: orders.size,
    units,
    gross_sales: round2(grossSales),
    discounts: round2(discounts),
    revenue: round2(revenue),
    refunds: round2(refunds),
    net_sales: round2(revenue - refunds),
  };
}

function orders(rows: Rows) {
  return {
    orders: count(rows, "order_id"),
    units: sum(rows, "quantity"),
    line_items: rows.length,
  };
}

function daily<T>(summary: (items: Rows) => T) {
  return metric((rows) =>
    grouped(
      rows,
      (r) => r.order_date,
      (items, date) => ({ date, ...summary(items) }),
    ).sort((a, b) => a.date.localeCompare(b.date)),
  );
}

function monthly<T>(summary: (items: Rows) => T) {
  return metric((rows) =>
    grouped(
      rows,
      (r) => r.order_date.slice(0, 7),
      (items, month) => ({ month, ...summary(items) }),
    ).sort((a, b) => a.month.localeCompare(b.month)),
  );
}

export const sales_by_day = daily(sales);
export const orders_by_day = daily(orders);
export const sales_by_month = monthly(sales);
export const orders_by_month = monthly(orders);

export const average_order_value = metric((rows) => {
  const { orders, revenue, net_sales } = sales(rows);
  return {
    total_orders: orders,
    pre_return_revenue: revenue,
    net_sales,
    average_order_value: average(revenue, orders),
    net_average_order_value: average(net_sales, orders),
  };
});

export const top_products_by_revenue = metric((rows) =>
  grouped(rows, byProduct, (items) => ({
    ...catalogProduct(items[0]),
    ...sales(items),
  })).sort((a, b) => b.revenue - a.revenue || b.net_sales - a.net_sales),
);

export const top_products_by_units_sold = metric((rows) =>
  grouped(rows, byProduct, (items) => {
    const { units, orders, revenue, net_sales } = sales(items);
    return { ...catalogProduct(items[0]), units, orders, revenue, net_sales };
  }).sort((a, b) => b.units - a.units || b.revenue - a.revenue),
);

export const sales_by_category = metric((rows) =>
  grouped(rows, byCategory, (items, category) => ({
    category,
    ...sales(items),
  })).sort((a, b) => b.net_sales - a.net_sales),
);

export const sales_by_channel = metric((rows) =>
  grouped(rows, byChannel, (items, channel) => {
    const s = sales(items);
    return { channel, ...s, average_order_value: average(s.revenue, s.orders) };
  }).sort((a, b) => b.net_sales - a.net_sales),
);

export const sales_by_variant = metric((rows) =>
  grouped(rows, byVariant, (items) => {
    const { units, revenue, refunds, net_sales } = sales(items);
    return { ...variant(items[0]), units, revenue, refunds, net_sales };
  }).sort((a, b) => b.revenue - a.revenue || b.units - a.units),
);

export const gross_sales = metric((rows) => ({
  gross_sales: round2(gross(rows)),
  total_units: sum(rows, "quantity"),
  total_orders: count(rows, "order_id"),
}));

export const net_sales = metric((rows) => {
  const { gross_sales, discounts, revenue, refunds, net_sales } = sales(rows);
  return {
    gross_sales,
    total_discounts: discounts,
    pre_return_revenue: revenue,
    total_refunds: refunds,
    net_sales,
  };
});

function discounts(rows: Rows) {
  const total_discounts = round2(sum(rows, "discount_amount")),
    gross_sales = round2(gross(rows));
  return {
    total_discounts,
    gross_sales,
    discount_rate: pct(total_discounts, gross_sales),
  };
}

export const total_discounts = metric((rows) => {
  const items = discounted(rows),
    amount = sum(items, "discount_amount");
  return {
    total_discounts: round2(amount),
    discounted_orders: count(items, "order_id"),
    total_orders: count(rows, "order_id"),
    discounted_line_items: items.length,
    total_line_items: rows.length,
    discount_rate_of_gross: pct(amount, gross(rows)),
  };
});

export const discounts_by_product = metric((rows) =>
  grouped(rows, byProduct, (items) => ({
    ...product(items[0]),
    discounted_line_items: discounted(items).length,
    ...discounts(items),
  })).sort((a, b) => b.total_discounts - a.total_discounts),
);

export const discounts_by_channel = metric((rows) =>
  grouped(rows, byChannel, (items, channel) => ({
    channel,
    discounted_orders: count(discounted(items), "order_id"),
    ...discounts(items),
  })).sort((a, b) => b.total_discounts - a.total_discounts),
);

function groupedReturns<T>(
  rows: Rows,
  key: GroupKey,
  label: (r: OrderRow) => T,
) {
  return grouped(rows, key, (items) => {
    const total_units = sum(items, "quantity"),
      returned_units = sum(returned(items), "quantity");
    return {
      ...label(items[0]),
      total_units,
      returned_units,
      return_rate: pct(returned_units, total_units),
      refund_amount: round2(sum(items, "refund_amount")),
    };
  }).sort(
    (a, b) =>
      b.returned_units - a.returned_units || b.refund_amount - a.refund_amount,
  );
}

export const returns_by_product = metric((rows) =>
  groupedReturns(rows, byProduct, catalogProduct),
);
export const returns_by_category = metric((rows) =>
  groupedReturns(rows, byCategory, (r) => ({ category: r.product_category })),
);
export const returns_by_variant = metric((rows) =>
  groupedReturns(rows, byVariant, variant).filter((r) => r.returned_units > 0),
);

export const returns_by_reason = metric((rows) => {
  const returns = returned(rows);
  return grouped(
    returns,
    (r) => r.return_reason ?? "Unknown",
    (items, reason) => ({
      reason,
      returns: items.length,
      units: sum(items, "quantity"),
      refund_amount: round2(sum(items, "refund_amount")),
      share_of_returns: pct(items.length, returns.length),
    }),
  ).sort((a, b) => b.returns - a.returns || b.refund_amount - a.refund_amount);
});

export const return_rate = metric((rows) => {
  const items = returned(rows),
    amount = sum(items, "refund_amount");
  const returned_orders = count(items, "order_id"),
    total_orders = count(rows, "order_id");
  const returned_units = sum(items, "quantity"),
    total_units = sum(rows, "quantity");
  return {
    returned_orders,
    total_orders,
    order_return_rate: pct(returned_orders, total_orders),
    returned_line_items: items.length,
    total_line_items: rows.length,
    line_item_return_rate: pct(items.length, rows.length),
    returned_units,
    total_units,
    unit_return_rate: pct(returned_units, total_units),
    total_refunds: round2(amount),
    refund_rate_of_revenue: pct(amount, sum(rows, "line_total")),
  };
});

function refunds(rows: Rows) {
  const refund_amount = round2(sum(rows, "refund_amount")),
    pre_return_revenue = round2(sum(rows, "line_total"));
  return {
    returned_units: sum(returned(rows), "quantity"),
    refund_amount,
    pre_return_revenue,
    refund_rate: pct(refund_amount, pre_return_revenue),
  };
}

export const refunds_by_month = monthly(refunds);
export const refunds_by_product = metric((rows) =>
  grouped(rows, byProduct, (items) => ({
    ...product(items[0]),
    ...refunds(items),
  })).sort((a, b) => b.refund_amount - a.refund_amount),
);

export const average_days_to_return = metric((rows) => {
  const days = rows
    .filter((r) => r.returned && r.return_date)
    .map((r) => {
      const start = Date.parse(`${r.order_date}T00:00:00Z`),
        end = Date.parse(`${r.return_date}T00:00:00Z`);
      return Math.round((end - start) / 86_400_000);
    });
  return {
    returned_items: days.length,
    average_days: average(
      days.reduce((a, b) => a + b, 0),
      days.length,
    ),
    min_days: days.length ? Math.min(...days) : 0,
    max_days: days.length ? Math.max(...days) : 0,
  };
});

export const repeat_customer_rate = metric((rows) => {
  const repeat = rows.filter((r) => r.is_repeat_customer);
  const total_orders = count(rows, "order_id"),
    repeat_customer_orders = count(repeat, "order_id");
  return {
    total_orders,
    repeat_customer_orders,
    new_customer_orders: count(
      rows.filter((r) => !r.is_repeat_customer),
      "order_id",
    ),
    repeat_order_rate: pct(repeat_customer_orders, total_orders),
    unique_customers: count(rows, "customer_id"),
    repeat_customers: count(repeat, "customer_id"),
  };
});

export const sales_by_customer_type = metric((rows) =>
  (["new", "repeat"] as const).map((customer_type) => {
    const s = sales(
      rows.filter((r) => r.is_repeat_customer === (customer_type === "repeat")),
    );
    return {
      customer_type,
      ...s,
      average_order_value: average(s.revenue, s.orders),
      net_average_order_value: average(s.net_sales, s.orders),
    };
  }),
);

function orderStatus(items: Rows): FulfillmentStatus {
  if (items.every((r) => r.fulfillment_status === "fulfilled"))
    return "fulfilled";
  if (items.every((r) => r.fulfillment_status === "unfulfilled"))
    return "unfulfilled";
  return "partially_fulfilled";
}

export const orders_by_fulfillment_status = metric((rows) => {
  const buckets: Record<FulfillmentStatus, Rows> = {
    fulfilled: [],
    partially_fulfilled: [],
    unfulfilled: [],
  };
  for (const items of groups(rows, byOrder).values())
    buckets[orderStatus(items)].push(...items);
  return (["fulfilled", "partially_fulfilled", "unfulfilled"] as const).map(
    (status) => {
      const items = buckets[status];
      return {
        status,
        orders: count(items, "order_id"),
        line_items: items.length,
        units: sum(items, "quantity"),
        revenue: round2(sum(items, "line_total")),
      };
    },
  );
});

export const unfulfilled_orders = metric((rows) =>
  Array.from(groups(rows, byOrder).values())
    .flatMap((items) => {
      const order_status = orderStatus(items);
      if (order_status === "fulfilled") return [];
      const { order_id, order_date, customer_id, sales_channel } = items[0];
      const pending = items.filter((r) => r.fulfillment_status !== "fulfilled");
      return [
        {
          order_id,
          order_date,
          customer_id,
          sales_channel,
          order_status,
          pending_items: pending.map((r) => ({
            line_item_id: r.line_item_id,
            ...variant(r),
            quantity: r.quantity,
            line_total: round2(r.line_total),
            fulfillment_status: r.fulfillment_status,
          })),
          pending_revenue: round2(sum(pending, "line_total")),
        },
      ];
    })
    .sort((a, b) => a.order_date.localeCompare(b.order_date)),
);

export const METRICS = {
  returns_by_product,
  sales_by_day,
  orders_by_day,
  average_order_value,
  top_products_by_revenue,
  top_products_by_units_sold,
  sales_by_month,
  orders_by_month,
  sales_by_category,
  sales_by_channel,
  sales_by_variant,
  gross_sales,
  net_sales,
  total_discounts,
  discounts_by_product,
  discounts_by_channel,
  return_rate,
  returns_by_category,
  returns_by_reason,
  returns_by_variant,
  refunds_by_product,
  refunds_by_month,
  average_days_to_return,
  repeat_customer_rate,
  sales_by_customer_type,
  orders_by_fulfillment_status,
  unfulfilled_orders,
} as const;

export type MetricName = keyof typeof METRICS;
