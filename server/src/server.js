import app from "./app.js";
import { getConfig } from "./config/index.js";
import { connectMongo } from "./lib/mongo.js";
import { logger } from "./lib/logger.js";
import { activeProvider, activeModel, aiConfigured } from "./services/ai.js";

const config = getConfig();

connectMongo()
  .then((conn) => {
    logger.info({ db: `${conn.connection.host}/${conn.connection.name}` }, "MongoDB connected");
    app.listen(config.PORT, () => {
      logger.info(
        {
          port: config.PORT,
          aiProvider: activeProvider(),
          aiModel: activeModel(),
          aiConfigured: aiConfigured(),
        },
        `EduMind API listening on :${config.PORT}`
      );
    });
  })
  .catch((err) => {
    logger.error({ err: err.message }, "Failed to start server");
    process.exit(1);
  });

process.on("unhandledRejection", (err) => {
  logger.error({ err }, "Unhandled rejection");
});
