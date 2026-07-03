import { Controller, Get, HttpCode, HttpStatus, Res } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import type { Response } from "express";
import type { Queue } from "bullmq";
import { Public } from "./common/decorators/public.decorator";
import { PrismaService } from "./prisma/prisma.service";
import { LICENSE_REMINDERS_QUEUE } from "./jobs/queue.constants";

interface ReadinessCheck {
  status: "ok" | "error";
  checks: Record<string, "ok" | "error">;
  timestamp: string;
}

@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(LICENSE_REMINDERS_QUEUE) private readonly queue: Queue,
  ) {}

  /** Liveness : le process repond. N'atteste d'aucune dependance externe. */
  @Public()
  @Get()
  check(): { status: string; timestamp: string } {
    return { status: "ok", timestamp: new Date().toISOString() };
  }

  /** Readiness : le process peut reellement servir du trafic (DB + Redis joignables). */
  @Public()
  @HttpCode(HttpStatus.OK)
  @Get("ready")
  async ready(@Res({ passthrough: true }) res: Response): Promise<ReadinessCheck> {
    const checks: Record<string, "ok" | "error"> = {};

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      checks.database = "ok";
    } catch {
      checks.database = "error";
    }

    try {
      const client = (await this.queue.client) as unknown as { ping(): Promise<string> };
      await client.ping();
      checks.redis = "ok";
    } catch {
      checks.redis = "error";
    }

    const allOk = Object.values(checks).every((status) => status === "ok");
    if (!allOk) {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }

    return { status: allOk ? "ok" : "error", checks, timestamp: new Date().toISOString() };
  }
}
