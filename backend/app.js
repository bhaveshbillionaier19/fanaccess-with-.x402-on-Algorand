import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";

import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFoundHandler } from "./middleware/notFound.js";
import compatibilityRoutes from "./routes/compatibility.js";
import nftRoutes from "./routes/nft.js";
import paymentRoutes from "./routes/payment.js";
import { logger } from "./utils/logger.js";

const app = express();
const normalizeOrigin = (origin) => origin.replace(/\/$/, "");
const allowedOrigins =
  env.FRONTEND_ORIGIN === "*"
    ? "*"
    : env.FRONTEND_ORIGIN.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
        .map(normalizeOrigin);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins === "*") {
        callback(null, true);
        return;
      }

      const normalizedOrigin = normalizeOrigin(origin);

      if (allowedOrigins.includes(normalizedOrigin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origin ${origin} is not allowed by CORS.`));
    },
    credentials: true,
  }),
);
app.use(
  helmet({
    crossOriginResourcePolicy: false,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));
app.use(
  morgan("combined", {
    stream: {
      write: (message) => logger.info("http_request", { message: message.trim() }),
    },
  }),
);

app.get("/health", async (_req, res) => {
  res.status(200).json({
    status: "ok",
    mode: "stateless",
    network: env.ALGORAND_NETWORK,
    timestamp: new Date().toISOString(),
  });
});

app.use("/", compatibilityRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/nfts", nftRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
