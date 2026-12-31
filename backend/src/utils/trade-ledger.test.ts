import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { TradeRecord } from "../types/domain.js";
import { calculateTradeLedger, findOversoldTrade } from "./trade-ledger.js";
import { applyPortfolioToStocks } from "../services/portfolio-service.js";
import { normalizeStockPayload } from "../services/validation.js";

const makeTrade = (values: Partial<TradeRecord>): TradeRecord => ({
  ...values,
  id: values.id ?? randomUUID(),
  title: values.title ?? "test",
  stockCode: values.stockCode ?? "600000",
  stockName: values.stockName ?? "测试股票",
  tradeDate: values.tradeDate ?? "2026-01-01",
  tradeType: values.tradeType ?? "买入",
  price: values.price ?? 10,
  shares: values.shares ?? 100,
  fee: values.fee ?? 0,
  tax: values.tax ?? 0,
  notes: values.notes ?? "",
});

test("stock status follows the ledger through buys, partial sales, closing and reopening", () => {
  const draft = {
    stockCode: "600000", stockName: "测试股票", currentPrice: 12, costPrice: 10,
    targetShares: 500, dividendYield: 0, dividendPerShare: 0, actualDividend: 0, notes: "",
  };
  const plan = normalizeStockPayload({ ...draft, holdingShares: 0, status: "持有中" });
  assert.equal(plan.status, "观察中");
  const [initial] = applyPortfolioToStocks([{
    ...plan, id: "test", marketValue: 0, estimatedTargetCapital: 0, remainingTargetCapital: 0,
    unrealizedProfitLoss: 0, unrealizedProfitLossRate: 0, realizedProfitLoss: 0, dividendIncome: 0,
    totalProfitLoss: 0, isClosed: false, hasTradeLedger: false, estimatedDividendYieldOnCost: 0,
    estimatedDividendYieldOnMarket: 0, estimatedDividendAtTarget: 0, estimatedDividendAtTargetYieldOnCapital: 0,
    progress: 0,
  }], [], []);
  let stock = initial;
  const trades: TradeRecord[] = [];
  for (const [tradeType, shares, expected, status] of [
    ["买入", 200, 200, "持有中"], ["卖出", 100, 100, "持有中"],
    ["卖出", 100, 0, "观察中"], ["买入", 100, 100, "持有中"],
  ] as const) {
    trades.unshift(makeTrade({ tradeType, shares, tradeDate: `2026-01-0${trades.length + 1}` }));
    [stock] = applyPortfolioToStocks([stock], trades, []);
    assert.deepEqual([stock.holdingShares, stock.status], [expected, status]);
  }
});

test("moving-average ledger includes buy fees and sell fees", () => {
  const result = calculateTradeLedger([
    makeTrade({ id: "buy-1", tradeDate: "2026-01-01", price: 10, shares: 100, fee: 1 }),
    makeTrade({ id: "buy-2", tradeDate: "2026-01-02", price: 12, shares: 100, fee: 1 }),
    makeTrade({ id: "sell-1", tradeDate: "2026-01-03", tradeType: "卖出", price: 15, shares: 50, fee: 1 }),
  ]);

  assert.equal(result.holdingShares, 150);
  assert.ok(Math.abs(result.costBasis - 1651.5) < 1e-8);
  assert.ok(Math.abs(result.realizedProfitLoss - 198.5) < 1e-8);
});

test("invalid historical oversell cannot inflate realized profit", () => {
  const result = calculateTradeLedger([
    makeTrade({ id: "buy-1", shares: 10, price: 10 }),
    makeTrade({ id: "sell-1", tradeType: "卖出", shares: 20, price: 20 }),
  ]);

  assert.equal(result.holdingShares, 0);
  assert.equal(result.costBasis, 0);
  assert.equal(result.realizedProfitLoss, 100);
  assert.equal(findOversoldTrade([
    makeTrade({ id: "buy-1", shares: 10, price: 10 }),
    makeTrade({ id: "sell-1", tradeType: "卖出", shares: 20, price: 20 }),
  ])?.availableShares, 10);
});
