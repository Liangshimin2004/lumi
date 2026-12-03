import type { Market } from "./types";

export function formatCNY(value: number, digits = 0): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  return `${sign}¥${abs.toLocaleString("zh-CN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function formatLocal(
  value: number,
  market: Market,
  digits?: number,
): string {
  const d = digits ?? (market.currency === "JPY" ? 0 : 2);
  return `${market.symbol}${value.toLocaleString("en-US", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  })}`;
}

export function formatPct(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString("zh-CN", { maximumFractionDigits: 0 });
}
