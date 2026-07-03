import { ReportingService } from "./reporting.service";
import type { PrismaService } from "../prisma/prisma.service";

describe("ReportingService", () => {
  const HOTEL_ID = "hotel-1";

  it("computes the occupancy rate from distinct occupied rooms on the given date", async () => {
    const prisma = {
      room: { count: jest.fn().mockResolvedValue(10) },
      reservation: {
        findMany: jest.fn().mockResolvedValue([{ roomId: "r1" }, { roomId: "r2" }, { roomId: "r3" }]),
      },
    } as unknown as PrismaService;
    const service = new ReportingService(prisma);

    const result = await service.getOccupancy(HOTEL_ID, new Date("2026-08-01T00:00:00Z"));

    expect(result).toMatchObject({ totalRooms: 10, occupiedRooms: 3, occupancyRate: 0.3 });
  });

  it("returns an occupancy rate of 0 when the hotel has no rooms yet", async () => {
    const prisma = {
      room: { count: jest.fn().mockResolvedValue(0) },
      reservation: { findMany: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;
    const service = new ReportingService(prisma);

    const result = await service.getOccupancy(HOTEL_ID, new Date());
    expect(result.occupancyRate).toBe(0);
  });

  it("sums invoice line amounts by category", async () => {
    const prisma = {
      invoiceLine: {
        groupBy: jest.fn().mockResolvedValue([
          { category: "ROOM", _sum: { amount: "150000" } },
          { category: "SERVICE", _sum: { amount: "20000" } },
        ]),
      },
    } as unknown as PrismaService;
    const service = new ReportingService(prisma);

    const result = await service.getRevenueByCategory(HOTEL_ID, new Date(), new Date());

    expect(result).toEqual([
      { category: "ROOM", total: 150000 },
      { category: "SERVICE", total: 20000 },
    ]);
  });
});
