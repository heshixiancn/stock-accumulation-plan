// Run after building: node backend/bench-portfolio.mjs ./dist 10000 10
import { createHash } from "node:crypto";
const [root = "./dist", count = "10000", symbols = "10"] = process.argv.slice(2);
const { buildPortfolioPositions, applyPortfolioToStocks } = await import(root + "/services/portfolio-service.js");
const stocks = Array.from({ length: +symbols }, (_, i) => ({
  stockCode: String(i), currentPrice: 15, targetShares: 500, dividendYield: 0.03, dividendPerShare: 0,
}));
const trades = Array.from({ length: +count }, (_, i) => ({
  stockCode: String(i % stocks.length), tradeDate: "2026-01-01", createdAt: String(i).padStart(8, "0"),
  tradeType: Math.floor(i / stocks.length) % 3 === 2 ? "卖出" : "买入",
  price: 10 + i % 7, shares: 100, fee: 5, tax: 1,
})).reverse();
const dividends = stocks.map(({ stockCode }) => ({ stockCode, netDividend: 12.34 }));
function run() {
  const positions = buildPortfolioPositions(stocks, trades, dividends);
  return [positions, applyPortfolioToStocks(stocks, trades, dividends, positions)];
}
let result = run();
const times = [];
for (let i = 0; i < 7; i++) {
  const start = performance.now();
  result = run();
  times.push(performance.now() - start);
}
console.log({ count, symbols, medianMs: times.sort((a,b) => a-b)[3],
  peakKiB: process.resourceUsage().maxRSS,
  digest: createHash("sha256").update(JSON.stringify(result)).digest("hex") });
