import cors from "cors";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ZodError } from "zod";
import { env } from "./config/env.js";
import { apiRouter } from "./routes/index.js";
import { startDailyEmailReportScheduler } from "./services/daily-email-report-scheduler.js";
import { startAutomaticMarketSyncScheduler } from "./services/market-sync-scheduler.js";
import { HttpError } from "./utils/errors.js";

const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDistPath = path.resolve(__dirname, "../../frontend/dist");

app.use(
  cors({
    origin: env.CORS_ORIGIN.split(",").map((item) => item.trim()),
  }),
);
app.disable("x-powered-by");
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Content-Type-Options", "nosniff");
  next();
});
app.use(express.json({ limit: "10mb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api", apiRouter);

if (process.env.NODE_ENV === "production") {
  app.use(express.static(frontendDistPath));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(frontendDistPath, "index.html"));
  });
}

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      message: "Validation failed",
      errors: error.flatten(),
    });
    return;
  }

  if (error instanceof HttpError) {
    res.status(error.statusCode).json({
      message: error.message,
      details: error.statusCode < 500 ? error.details : undefined,
    });
    return;
  }

  if (error instanceof Error && "status" in error && "type" in error) {
    if (error.type === "entity.too.large") return void res.status(413).json({ message: "请求体过大" });
    if (error.type === "entity.parse.failed") return void res.status(400).json({ message: "JSON 格式错误" });
  }
  res.status(500).json({ message: "服务器内部错误" });
});

app.listen(env.PORT, () => {
  console.log(`stock-accumulator-notion server running on port ${env.PORT}`);
  startAutomaticMarketSyncScheduler();
  startDailyEmailReportScheduler();
});
