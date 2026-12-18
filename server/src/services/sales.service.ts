import { CreditTxType, NozzleStatus, PaymentMode, ShiftStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  calculateSaleAmount,
  calculateSoldLitres,
  parseIsoDateOnly,
  round2,
  round3,
  toNumber,
} from '../utils/calculations.js';

export async function listMeterReadingsAndSales(stationId: string) {
  return prisma.meterReading.findMany({
    where: {
      stationId,
      sale: { isVoided: false },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      nozzle: { select: { id: true, name: true } },
      shift: { select: { id: true, shiftName: true, shiftDate: true } },
      sale: {
        select: {
          id: true,
          paymentMode: true,
          litres: true,
          pricePerLitre: true,
          totalAmount: true,
          customerId: true,
          isVoided: true,
          editedByName: true,
          editedByUsername: true,
          editedAt: true,
          editReason: true,
        },
      },
    },
  });
}

export async function recordMeterReadingAndSale(
  authUser: AuthenticatedUser,
  input: {
    shiftId: string;
    nozzleId: string;
    readingDate: string;
    openingReading: number;
    closingReading: number;
    testLitres: number;
    paymentMode: PaymentMode;
    customerId?: string;
  }
) {
  if (input.closingReading < input.openingReading) {
    throw new AppError('Closing reading cannot be less than opening reading.', 400, 'INVALID_METER_READING');
  }
  if (input.testLitres < 0) {
    throw new AppError('Testing litres cannot be negative.', 400, 'INVALID_TEST_LITRES');
  }
  if (input.testLitres > input.closingReading - input.openingReading) {
    throw new AppError(
      'Testing litres cannot exceed total meter difference.',
      400,
      'INVALID_TEST_LITRES'
    );
  }
  if (input.paymentMode === PaymentMode.CREDIT && !input.customerId) {
    throw new AppError('Customer ID is required for credit sales.', 400, 'CUSTOMER_REQUIRED');
  }

  const soldLitres = calculateSoldLitres(
    input.openingReading,
    input.closingReading,
    input.testLitres
  );

  return prisma.$transaction(async (tx) => {
    const lockedShifts = await tx.$queryRaw<
      Array<{ id: string; status: ShiftStatus; totalSales: unknown; cashSales: unknown; creditSales: unknown }>
    >`SELECT id, status, "totalSales", "cashSales", "creditSales" FROM "Shift" WHERE id = ${input.shiftId} AND "stationId" = ${authUser.stationId} FOR UPDATE`;

    const shift = lockedShifts[0];
    if (!shift || shift.status !== ShiftStatus.OPEN) {
      throw new AppError('An open shift in your station is required.', 400, 'OPEN_SHIFT_REQUIRED');
    }

    const lockedNozzles = await tx.$queryRaw<
      Array<{
        id: string;
        name: string;
        tankId: string;
        status: NozzleStatus;
        pricePerLitre: unknown;
      }>
    >`SELECT id, name, "tankId", status, "pricePerLitre" FROM "Nozzle" WHERE id = ${input.nozzleId} AND "stationId" = ${authUser.stationId} FOR UPDATE`;

    const nozzle = lockedNozzles[0];
    if (!nozzle) {
      throw new AppError('Nozzle not found in your station.', 404, 'NOZZLE_NOT_FOUND');
    }
    if (nozzle.status !== NozzleStatus.ACTIVE) {
      throw new AppError(`${nozzle.name} is currently under Maintenance.`, 400, 'NOZZLE_INACTIVE');
    }

    const lockedTanks = await tx.$queryRaw<
      Array<{ id: string; name: string; currentStock: unknown }>
    >`SELECT id, name, "currentStock" FROM "Tank" WHERE id = ${nozzle.tankId} AND "stationId" = ${authUser.stationId} FOR UPDATE`;

    const tank = lockedTanks[0];
    if (!tank) {
      throw new AppError('Linked tank not found.', 404, 'TANK_NOT_FOUND');
    }

    const prevStock = toNumber(tank.currentStock as number);
    if (soldLitres > prevStock) {
      throw new AppError(
        `Insufficient stock in ${tank.name} (${prevStock.toLocaleString()} L available, ${soldLitres.toLocaleString()} L requested).`,
        400,
        'INSUFFICIENT_STOCK'
      );
    }

    // Server-authoritative price from database
    const pricePerLitre = toNumber(nozzle.pricePerLitre as number);
    const totalAmount = calculateSaleAmount(soldLitres, pricePerLitre);
    const newStock = round3(prevStock - soldLitres);

    let lockedCustomer: { id: string; currentBalance: unknown; isActive: boolean } | undefined;
    if (input.paymentMode === PaymentMode.CREDIT && input.customerId) {
      const custRows = await tx.$queryRaw<
        Array<{ id: string; currentBalance: unknown; isActive: boolean }>
      >`SELECT id, "currentBalance", "isActive" FROM "Customer" WHERE id = ${input.customerId} AND "stationId" = ${authUser.stationId} FOR UPDATE`;

      lockedCustomer = custRows[0];
      if (!lockedCustomer || !lockedCustomer.isActive) {
        throw new AppError('Active credit customer not found in your station.', 404, 'CUSTOMER_NOT_FOUND');
      }
    }

    const readingDate = parseIsoDateOnly(input.readingDate);

    const meterReading = await tx.meterReading.create({
      data: {
        stationId: authUser.stationId,
        shiftId: shift.id,
        nozzleId: nozzle.id,
        recordedById: authUser.id,
        readingDate,
        openingReading: input.openingReading,
        closingReading: input.closingReading,
        testLitres: input.testLitres,
        soldLitres,
      },
    });

    const sale = await tx.sale.create({
      data: {
        stationId: authUser.stationId,
        shiftId: shift.id,
        meterReadingId: meterReading.id,
        customerId: lockedCustomer?.id ?? null,
        paymentMode: input.paymentMode,
        litres: soldLitres,
        pricePerLitre,
        totalAmount,
      },
    });

    await tx.nozzle.update({
      where: { id: nozzle.id },
      data: { currentReading: input.closingReading },
    });

    await tx.tank.update({
      where: { id: tank.id },
      data: { currentStock: newStock },
    });

    const isCredit = input.paymentMode === PaymentMode.CREDIT;
    await tx.shift.update({
      where: { id: shift.id },
      data: {
        totalSales: round2(toNumber(shift.totalSales as number) + totalAmount),
        cashSales: isCredit
          ? toNumber(shift.cashSales as number)
          : round2(toNumber(shift.cashSales as number) + totalAmount),
        creditSales: isCredit
          ? round2(toNumber(shift.creditSales as number) + totalAmount)
          : toNumber(shift.creditSales as number),
      },
    });

    if (isCredit && lockedCustomer) {
      const newBalance = round2(toNumber(lockedCustomer.currentBalance as number) + totalAmount);
      await tx.customer.update({
        where: { id: lockedCustomer.id },
        data: { currentBalance: newBalance },
      });

      await tx.creditTransaction.create({
        data: {
          stationId: authUser.stationId,
          customerId: lockedCustomer.id,
          shiftId: shift.id,
          saleId: sale.id,
          txDate: readingDate,
          type: CreditTxType.FUEL_PURCHASE,
          amount: totalAmount,
          balanceAfter: newBalance,
          referenceNo: sale.id,
          notes: `${soldLitres} L (${nozzle.name})`,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'SALE_RECORDED',
        entityType: 'Sale',
        entityId: sale.id,
        previousData: { tankStock: prevStock },
        newData: {
          nozzleId: nozzle.id,
          soldLitres,
          pricePerLitre,
          totalAmount,
          paymentMode: input.paymentMode,
          tankStock: newStock,
        },
      },
    });

    return { meterReading, sale };
  });
}
