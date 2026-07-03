import { ConsoleLogger } from "@nestjs/common";
import type { LoggerService, LogLevel } from "@nestjs/common";

interface LogLine {
  timestamp: string;
  level: LogLevel;
  context?: string;
  message: string;
}

/**
 * Logger JSON structure (une ligne par entree) plutot que le format
 * colore/multi-lignes par defaut de Nest : facilite l'ingestion par un
 * collecteur de logs (ELK, Loki, CloudWatch...) en production.
 */
export class StructuredLogger extends ConsoleLogger implements LoggerService {
  override log(message: unknown, context?: string): void {
    this.write("log", message, context);
  }

  override error(message: unknown, trace?: string, context?: string): void {
    this.write("error", message, context, trace);
  }

  override warn(message: unknown, context?: string): void {
    this.write("warn", message, context);
  }

  override debug(message: unknown, context?: string): void {
    this.write("debug", message, context);
  }

  override verbose(message: unknown, context?: string): void {
    this.write("verbose", message, context);
  }

  private write(level: LogLevel, message: unknown, context?: string, trace?: string): void {
    const line: LogLine & { trace?: string } = {
      timestamp: new Date().toISOString(),
      level,
      context,
      message: typeof message === "string" ? message : JSON.stringify(message),
      ...(trace ? { trace } : {}),
    };
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(line));
  }
}
