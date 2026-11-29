import type { Prisma } from "@prisma/client";

export type OrderQuoteBasis = { amount: number; source: "receipt" | "breakdown" };

function isYen(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 2147483647;
}

export function orderQuoteBasis(quote: Prisma.JsonValue | undefined, order: { basePrice: number | null; optionPrice: number | null }): OrderQuoteBasis | null {
  if (quote && typeof quote === "object" && !Array.isArray(quote)) {
    if (isYen(quote.price)) return { amount: quote.price, source: "receipt" };
    if (isYen(quote.basePrice) && isYen(quote.optionPrice)) {
      const amount = quote.basePrice + quote.optionPrice;
      if (isYen(amount)) return { amount, source: "receipt" };
    }
    if (quote.intent === "CONSULTATION") return { amount: 0, source: "receipt" };
  }

  if (!isYen(order.basePrice) && !isYen(order.optionPrice)) return null;
  const amount = (order.basePrice ?? 0) + (order.optionPrice ?? 0);
  return isYen(amount) ? { amount, source: "breakdown" } : null;
}

export function quoteDifferenceLabel(amount: number) {
  return `${amount < 0 ? "差額 −" : amount > 0 ? "要見積分 +" : "要見積分 "}¥${Math.abs(amount).toLocaleString("ja-JP")}`;
}
