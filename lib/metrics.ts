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
  "data",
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
const catalogProduct = ({ product_id, product_title, product_category }: OrderRow) => ({
  product_id,
  product_title,
  product_category,
});
const sum = (
  rows: Rows,
  field: "quantity" | "refund_amount",
) => rows.reduce((n, r) => n + r[field], 0);
const returned = (rows: Rows) => rows.filter((r) => r.returned);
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
    orders: new Set(rows.map((r) => r.order_id)).size,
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

export const sales_by_day = daily(sales);
export const orders_by_day = daily(orders);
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

export const returns_by_product = metric((rows) =>
  grouped(rows, byProduct, (items) => {
    const total_units = sum(items, "quantity"),
      returned_units = sum(returned(items), "quantity");
    return {
      ...catalogProduct(items[0]),
      total_units,
      returned_units,
      return_rate: pct(returned_units, total_units),
      refund_amount: round2(sum(items, "refund_amount")),
    };
  }).sort(
    (a, b) =>
      b.returned_units - a.returned_units || b.refund_amount - a.refund_amount,
  ),
);
export const METRICS = {
  returns_by_product,
  sales_by_day,
  orders_by_day,
  average_order_value,
  top_products_by_revenue,
} as const;

export type MetricName = keyof typeof METRICS;
