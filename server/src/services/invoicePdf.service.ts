import PDFDocument from 'pdfkit';
import { prisma } from '../db/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { toNumber } from '../utils/calculations.js';

export async function generateInvoicePdfBuffer(
  invoiceId: string,
  restrictToStationId?: string
): Promise<{ fileName: string; buffer: Buffer }> {
  const [invoice, settings] = await Promise.all([
    prisma.subscriptionInvoice.findUnique({
      where: { id: invoiceId },
      include: {
        plan: true,
        installation: {
          include: {
            client: true,
            station: true,
          },
        },
        payments: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    }),
    prisma.billingSettings.findUnique({ where: { id: 'default' } }),
  ]);

  if (!invoice) {
    throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND');
  }

  if (restrictToStationId && invoice.installation?.stationId !== restrictToStationId) {
    throw new AppError('Invoice not found for your station.', 404, 'INVOICE_NOT_FOUND');
  }

  const clientName = invoice.installation?.client.name ?? invoice.archivedClientName ?? 'FUELFLOW Client';
  const stationName = invoice.installation?.station?.name ?? invoice.installation?.name ?? 'Petrol Station';
  const stationCode = invoice.installation?.station?.code ?? invoice.archivedStationCode ?? '—';
  const contactName = invoice.installation?.client.contactName ?? '—';
  const contactPhone = invoice.installation?.client.contactPhone ?? '—';
  const contactEmail = invoice.installation?.client.contactEmail ?? '—';
  const city = invoice.installation?.station?.city ?? invoice.installation?.client.city ?? '';

  const baseAmount = toNumber(invoice.amountPkr);
  const creditAdj = toNumber(invoice.creditAdjustmentPkr);
  const netAmount = Math.max(0, baseAmount - creditAdj);

  const issueDateStr = invoice.issueDate.toISOString().slice(0, 10);
  const dueDateStr = invoice.dueDate.toISOString().slice(0, 10);
  const periodStr =
    invoice.billingPeriodStart && invoice.billingPeriodEnd
      ? `${invoice.billingPeriodStart.toISOString().slice(0, 10)} to ${invoice.billingPeriodEnd.toISOString().slice(0, 10)}`
      : invoice.billingMonth;

  const instructions =
    settings?.paymentInstructions ??
    'Please pay via Bank Transfer, JazzCash, or EasyPaisa and submit your reference number in the FUELFLOW Billing section.';

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header Banner
    doc.rect(0, 0, doc.page.width, 104).fill('#071D3B');
    doc.fillColor('#FFFFFF').fontSize(22).font('Helvetica-Bold').text('FUELFLOW', 48, 30);
    doc
      .fillColor('#93C5FD')
      .fontSize(10)
      .font('Helvetica')
      .text('Petrol Pump Management & SaaS Platform', 48, 56);

    doc
      .fillColor('#FFFFFF')
      .fontSize(16)
      .font('Helvetica-Bold')
      .text('SUBSCRIPTION INVOICE', 320, 32, { align: 'right', width: 227 });
    doc
      .fillColor('#CBD5E1')
      .fontSize(10)
      .font('Helvetica')
      .text(`Invoice #: ${invoice.invoiceNo}`, 320, 56, { align: 'right', width: 227 });

    // Status pill
    const statusColors: Record<string, string> = {
      PAID: '#059669',
      UNPAID: '#D97706',
      OVERDUE: '#DC2626',
      PENDING_VERIFICATION: '#2563EB',
      VOID: '#64748B',
    };
    const pillColor = statusColors[invoice.status] ?? '#475569';
    doc.roundedRect(437, 122, 110, 24, 4).fill(pillColor);
    doc
      .fillColor('#FFFFFF')
      .fontSize(9)
      .font('Helvetica-Bold')
      .text(invoice.status.replace('_', ' '), 437, 129, { width: 110, align: 'center' });

    // Client & Invoice Meta
    doc.fillColor('#0F172A').fontSize(10).font('Helvetica-Bold').text('Billed To:', 48, 126);
    doc.font('Helvetica-Bold').fontSize(11).text(clientName, 48, 142);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#334155')
      .text(`Station: ${stationName} (${stationCode})${city ? ` • ${city}` : ''}`, 48, 158)
      .text(`Contact: ${contactName} • ${contactPhone}`, 48, 172)
      .text(`Email: ${contactEmail}`, 48, 186);

    doc.fillColor('#0F172A').fontSize(9.5).font('Helvetica-Bold').text('Issue Date:', 340, 158);
    doc.font('Helvetica').text(issueDateStr, 430, 158, { width: 117, align: 'right' });

    doc.font('Helvetica-Bold').text('Due Date:', 340, 174);
    doc.font('Helvetica').text(dueDateStr, 430, 174, { width: 117, align: 'right' });

    doc.font('Helvetica-Bold').text('Billing Period:', 340, 190);
    doc.font('Helvetica').text(periodStr, 415, 190, { width: 132, align: 'right' });

    // Line items table header
    const tableTop = 230;
    doc.rect(48, tableTop, 499, 26).fill('#F1F5F9');
    doc
      .fillColor('#0F172A')
      .fontSize(9.5)
      .font('Helvetica-Bold')
      .text('Description', 58, tableTop + 8)
      .text('Plan', 310, tableTop + 8)
      .text('Amount (PKR)', 430, tableTop + 8, { width: 107, align: 'right' });

    // Line item row
    const rowY = tableTop + 36;
    doc
      .fillColor('#0F172A')
      .fontSize(10)
      .font('Helvetica-Bold')
      .text(`FUELFLOW ${invoice.plan.name} Subscription`, 58, rowY);
    doc
      .fillColor('#475569')
      .fontSize(9)
      .font('Helvetica')
      .text(invoice.notes || `Monthly software license for ${periodStr}`, 58, rowY + 15, {
        width: 240,
      });
    doc.fillColor('#0F172A').fontSize(10).text(invoice.plan.code, 310, rowY);
    doc
      .font('Helvetica-Bold')
      .text(`PKR ${baseAmount.toLocaleString('en-PK', { minimumFractionDigits: 2 })}`, 430, rowY, {
        width: 107,
        align: 'right',
      });

    let summaryY = rowY + 52;
    doc.moveTo(48, summaryY).lineTo(547, summaryY).strokeColor('#E2E8F0').stroke();

    if (creditAdj > 0) {
      summaryY += 12;
      doc.fillColor('#059669').fontSize(9.5).font('Helvetica').text('Credit / Adjustment:', 330, summaryY);
      doc
        .font('Helvetica-Bold')
        .text(`- PKR ${creditAdj.toLocaleString('en-PK', { minimumFractionDigits: 2 })}`, 430, summaryY, {
          width: 107,
          align: 'right',
        });
    }

    summaryY += 18;
    doc
      .fillColor('#071D3B')
      .fontSize(12)
      .font('Helvetica-Bold')
      .text('Total Payable:', 330, summaryY);
    doc.text(`PKR ${netAmount.toLocaleString('en-PK', { minimumFractionDigits: 2 })}`, 415, summaryY, {
      width: 122,
      align: 'right',
    });

    if (invoice.paidAt) {
      summaryY += 20;
      doc
        .fillColor('#059669')
        .fontSize(9.5)
        .font('Helvetica-Bold')
        .text(
          `Paid on ${invoice.paidAt.toISOString().slice(0, 10)}${invoice.paymentMethod ? ` via ${invoice.paymentMethod.replace('_', ' ')}` : ''}${invoice.paymentReference ? ` (Ref: ${invoice.paymentReference})` : ''}`,
          48,
          summaryY
        );
    }

    // Payment Instructions box
    const boxY = Math.max(summaryY + 42, 390);
    doc.roundedRect(48, boxY, 499, 88, 6).fill('#F8FAFC').strokeColor('#CBD5E1').stroke();
    doc
      .fillColor('#071D3B')
      .fontSize(10)
      .font('Helvetica-Bold')
      .text('Payment Instructions & Support', 62, boxY + 14);
    doc
      .fillColor('#334155')
      .fontSize(9)
      .font('Helvetica')
      .text(instructions, 62, boxY + 32, { width: 470 });
    if (settings?.supportEmail || settings?.supportPhone) {
      doc.text(
        `Support: ${[settings.supportPhone, settings.supportEmail].filter(Boolean).join(' • ')}`,
        62,
        boxY + 64
      );
    }

    doc
      .fillColor('#94A3B8')
      .fontSize(8)
      .text(
        'Generated automatically by FUELFLOW SaaS Billing Engine. This is a computer-generated invoice.',
        48,
        760,
        { align: 'center', width: 499 }
      );

    doc.end();
  });

  return {
    fileName: `${invoice.invoiceNo}.pdf`,
    buffer,
  };
}
