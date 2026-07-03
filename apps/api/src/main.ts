import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";
import { StructuredLogger } from "./common/logging/structured-logger.service";
import type { EnvConfig } from "./config/env.validation";

async function bootstrap(): Promise<void> {
  // Logs JSON structures en production (ingestion facile par un collecteur
  // centralise) ; format lisible par defaut en developpement.
  const logger =
    process.env.NODE_ENV === "production"
      ? new StructuredLogger()
      : undefined;

  const app = await NestFactory.create(AppModule, {
    logger: logger ?? ["error", "warn", "log"],
  });

  const config = app.get(ConfigService<EnvConfig, true>);

  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config.get("CORS_ORIGIN", { infer: true }).split(","),
    credentials: true,
  });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.setGlobalPrefix("api/v1");

  const port = config.get("PORT", { infer: true });
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`ERP Hotels API demarree sur le port ${port}`);
}

bootstrap();
