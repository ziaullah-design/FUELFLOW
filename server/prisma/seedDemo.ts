import 'dotenv/config';
import {
  CreditTxType,
  ExpenseCategory,
  NozzleStatus,
  PaymentMode,
  PrismaClient,
  ShiftName,
  ShiftStatus,
} from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const appEnv = process.env.APP_ENV || process.env.NODE_ENV || 'development';
  if (appEnv === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error(
      'SAFETY BLOCK: Demo seed script cannot run in production. Set APP_ENV=staging or development.'
    );
  }

  const station = await prisma.station.findUnique({ where: { code: 'STATION-01' } });
  if (!station) {
    throw new Error('STATION-01 not found. Run npm run prisma:seed first.');
  }

  const existingTanks = await prisma.tank.count({ where: { stationId: station.id } });
  if (existingTanks > 0) {
    console.log('Demo station data already exists (tanks > 0). Skipping without modifying existing data.');
    return;
  }

  const [petrol, diesel, actor] = await Promise.all([
    prisma.fuelProduct.findUnique({
      where: { stationId_code: { stationId: station.id, code: 'PETROL' } },
    }),
    prisma.fuelProduct.findUnique({
      where: { stationId_code: { stationId: station.id, code: 'DIESEL' } },
    }),
    prisma.user.findFirst({ where: { stationId: station.id, isActive: true } }),
  ]);

  if (!petrol || !diesel || !actor) {
    throw new Error('Seeded fuel products (PETROL, DIESEL) and at least one station user are required.');
  }

  const today = new Date().toISOString().split('T')[0];
  const todayDate = new Date(`${today}T00:00:00.000Z`);

  await prisma.$transaction(async (tx) => {
    const tankPetrol = await tx.tank.create({
      data: {
        stationId: station.id,
        fuelProductId: petrol.id,
        name: 'Underground Tank 1 - Petrol',
        capacityLitres: 25000,
        currentStock: 16800,
        lowStockThreshold: 3000,
      },
    });

    const tankDiesel = await tx.tank.create({
      data: {
        stationId: station.id,
        fuelProductId: diesel.id,
        name: 'Underground Tank 2 - Diesel',
        capacityLitres: 30000,
        currentStock: 21400,
        lowStockThreshold: 4000,
      },
    });

    const n1 = await tx.nozzle.create({
      data: {
        stationId: station.id,
        tankId: tankPetrol.id,
        fuelProductId: petrol.id,
        name: 'Nozzle 1 - Petrol',
        currentReading: 45250,
        pricePerLitre: 285.5,
        status: NozzleStatus.ACTIVE,
      },
    });

    await tx.nozzle.create({
      data: {
        stationId: station.id,
        tankId: tankPetrol.id,
        fuelProductId: petrol.id,
        name: 'Nozzle 2 - Petrol',
        currentReading: 38120,
        pricePerLitre: 285.5,
        status: NozzleStatus.ACTIVE,
      },
    });

    const n3 = await tx.nozzle.create({
      data: {
        stationId: station.id,
        tankId: tankDiesel.id,
        fuelProductId: diesel.id,
        name: 'Nozzle 3 - Diesel',
        currentReading: 61900,
        pricePerLitre: 295.0,
        status: NozzleStatus.ACTIVE,
      },
    });

    await tx.nozzle.create({
      data: {
        stationId: station.id,
        tankId: tankDiesel.id,
        fuelProductId: diesel.id,
        name: 'Nozzle 4 - Diesel',
        currentReading: 29400,
        pricePerLitre: 295.0,
        status: NozzleStatus.MAINTENANCE,
      },
    });

    const supPso = await tx.supplier.create({
      data: {
        stationId: station.id,
        fuelProductId: petrol.id,
        name: 'Pakistan State Oil (PSO)',
        contactPerson: 'Kamran Siddiqui',
        phone: '0300-8451200',
        email: 'supply@pso-demo.pk',
        currentPayable: 1350000,
      },
    });

    await tx.supplier.create({
      data: {
        stationId: station.id,
        fuelProductId: diesel.id,
        name: 'Total Parco Pakistan',
        contactPerson: 'Bilal Mahmood',
        phone: '0321-4129800',
        email: 'orders@totalparco-demo.pk',
        currentPayable: 840000,
      },
    });

    await tx.delivery.create({
      data: {
        stationId: station.id,
        supplierId: supPso.id,
        tankId: tankPetrol.id,
        fuelProductId: petrol.id,
        deliveryDate: todayDate,
        litresOrdered: 5000,
        litresDelivered: 5000,
        purchasePricePerLitre: 270,
        totalAmount: 1350000,
        invoiceNumber: 'PSO-INV-8821',
      },
    });

    const cust1 = await tx.customer.create({
      data: {
        stationId: station.id,
        name: 'Lahore Logistics Fleet',
        company: 'Lahore Logistics (Pvt) Ltd',
        phone: '0301-4455667',
        vehicleNumber: 'LEA-4421',
        creditLimit: 500000,
        currentBalance: 147500,
      },
    });

    await tx.customer.create({
      data: {
        stationId: station.id,
        name: 'Al-Madina Transport',
        company: 'Al-Madina Goods Carrier',
        phone: '0333-9988776',
        vehicleNumber: 'LES-7712',
        creditLimit: 300000,
        currentBalance: 85000,
      },
    });

    const shift = await tx.shift.create({
      data: {
        stationId: station.id,
        cashierId: actor.id,
        shiftName: ShiftName.MORNING,
        shiftDate: todayDate,
        status: ShiftStatus.OPEN,
        openingCash: 25000,
        totalSales: 290250,
        cashSales: 142750,
        creditSales: 147500,
        cashCollections: 0,
        expensesTotal: 4500,
      },
    });

    const mr1 = await tx.meterReading.create({
      data: {
        stationId: station.id,
        shiftId: shift.id,
        nozzleId: n1.id,
        recordedById: actor.id,
        readingDate: todayDate,
        openingReading: 44745,
        closingReading: 45250,
        testLitres: 5,
        soldLitres: 500,
      },
    });

    await tx.sale.create({
      data: {
        stationId: station.id,
        shiftId: shift.id,
        meterReadingId: mr1.id,
        paymentMode: PaymentMode.CASH,
        litres: 500,
        pricePerLitre: 285.5,
        totalAmount: 142750,
      },
    });

    const mr2 = await tx.meterReading.create({
      data: {
        stationId: station.id,
        shiftId: shift.id,
        nozzleId: n3.id,
        recordedById: actor.id,
        readingDate: todayDate,
        openingReading: 61400,
        closingReading: 61900,
        testLitres: 0,
        soldLitres: 500,
      },
    });

    const sale2 = await tx.sale.create({
      data: {
        stationId: station.id,
        shiftId: shift.id,
        meterReadingId: mr2.id,
        customerId: cust1.id,
        paymentMode: PaymentMode.CREDIT,
        litres: 500,
        pricePerLitre: 295,
        totalAmount: 147500,
      },
    });

    await tx.creditTransaction.create({
      data: {
        stationId: station.id,
        customerId: cust1.id,
        shiftId: shift.id,
        saleId: sale2.id,
        txDate: todayDate,
        type: CreditTxType.FUEL_PURCHASE,
        amount: 147500,
        balanceAfter: 147500,
        referenceNo: sale2.id,
        notes: '500 L (Nozzle 3 - Diesel)',
      },
    });

    await tx.expense.create({
      data: {
        stationId: station.id,
        shiftId: shift.id,
        recordedById: actor.id,
        expenseDate: todayDate,
        category: ExpenseCategory.UTILITIES,
        amount: 4500,
        paidTo: 'LESCO / Generator Fuel',
        notes: 'Backup generator diesel & station lighting',
      },
    });

    await tx.employee.createMany({
      data: [
        {
          stationId: station.id,
          fullName: 'Muhammad Usman',
          designation: 'Senior Pump Attendant',
          phone: '0302-1122334',
          monthlySalary: 35000,
          shiftPreference: ShiftName.MORNING,
          joinedDate: todayDate,
          isActive: true,
        },
        {
          stationId: station.id,
          fullName: 'Hamza Tariq',
          designation: 'Cashier',
          phone: '0345-5566778',
          monthlySalary: 42000,
          shiftPreference: ShiftName.EVENING,
          joinedDate: todayDate,
          isActive: true,
        },
      ],
    });

    await tx.auditLog.create({
      data: {
        stationId: station.id,
        actorId: actor.id,
        action: 'DEMO_DATA_SEEDED',
        entityType: 'Station',
        entityId: station.id,
        newData: { tanks: 2, nozzles: 4, customers: 2, suppliers: 2, employees: 2 },
      },
    });
  });

  console.log('FUELFLOW demo station data seeded successfully for STATION-01.');
}

main()
  .catch((error) => {
    console.error('Demo seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
