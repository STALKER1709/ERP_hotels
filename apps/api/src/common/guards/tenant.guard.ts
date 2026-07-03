import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { PrismaService } from "../../prisma/prisma.service";
import type { AuthenticatedUser } from "../../auth/auth.types";

/**
 * Defense en profondeur contre l'IDOR : verifie que le :hotelId de l'URL
 * appartient bien a l'organisation de l'utilisateur authentifie. Les
 * services metier doivent en plus systematiquement filtrer leurs requetes
 * par organizationId/hotelId issus du contexte utilisateur, jamais du seul
 * parametre client.
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user: AuthenticatedUser }>();
    const user = request.user;
    const hotelId = request.params.hotelId;

    if (!hotelId) {
      return true;
    }

    if (!user) {
      throw new ForbiddenException("Acces refuse");
    }

    if (user.hotelId && user.hotelId !== hotelId) {
      throw new ForbiddenException("Acces refuse a cet etablissement");
    }

    const hotel = await this.prisma.hotel.findUnique({
      where: { id: hotelId },
      select: { organizationId: true },
    });

    if (!hotel || hotel.organizationId !== user.organizationId) {
      throw new ForbiddenException("Acces refuse a cet etablissement");
    }

    return true;
  }
}
