import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: string;
  organizationId?: string;
  hotelId?: string;
  userId?: string;
  ipAddress?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Journal d'audit append-only : uniquement des creations, jamais de update
 * ni de delete expose. A utiliser explicitement dans les services pour
 * toute action sensible (auth, licence, facturation, droits, suppression).
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntry): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        organizationId: entry.organizationId,
        hotelId: entry.hotelId,
        userId: entry.userId,
        ipAddress: entry.ipAddress,
        metadata: entry.metadata as never,
      },
    });
  }
}
