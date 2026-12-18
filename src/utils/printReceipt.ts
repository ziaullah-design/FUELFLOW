export function printReceiptHtml(options: {
  title: string;
  stationName: string;
  subtitle?: string;
  rows: Array<{ label: string; value: string; bold?: boolean }>;
  footer?: string;
}) {
  const win = window.open('', '_blank', 'width=420,height=640');
  if (!win) return;

  const rowsHtml = options.rows
    .map(
      (r) => `
      <div class="row ${r.bold ? 'bold' : ''}">
        <span>${r.label}</span>
        <span>${r.value}</span>
      </div>`
    )
    .join('');

  win.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${options.title}</title>
    <style>
      body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; margin: 0; padding: 16px; color: #052E23; }
      .slip { max-width: 340px; margin: 0 auto; border: 1px dashed #94a3b8; padding: 16px; border-radius: 8px; }
      h1 { font-size: 16px; margin: 0 0 4px; text-align: center; }
      h2 { font-size: 13px; margin: 0 0 8px; text-align: center; text-transform: uppercase; letter-spacing: 0.06em; color: #047857; }
      .sub { font-size: 11px; text-align: center; color: #64748b; margin-bottom: 12px; }
      .divider { border-top: 1px dashed #cbd5e1; margin: 10px 0; }
      .row { display: flex; justify-content: space-between; font-size: 12px; padding: 3px 0; gap: 8px; }
      .row.bold { font-weight: 800; font-size: 13px; }
      .footer { margin-top: 14px; font-size: 11px; text-align: center; color: #475569; border-top: 1px dashed #cbd5e1; padding-top: 10px; }
      @media print { body { padding: 0; } .slip { border: none; } }
    </style>
  </head>
  <body>
    <div class="slip">
      <h1>${options.stationName}</h1>
      <h2>${options.title}</h2>
      ${options.subtitle ? `<div class="sub">${options.subtitle}</div>` : ''}
      <div class="divider"></div>
      ${rowsHtml}
      <div class="footer">${options.footer || 'Thank you for fueling with FUELFLOW'}</div>
    </div>
    <script>window.onload = function() { window.print(); };</script>
  </body>
</html>`);
  win.document.close();
}

export function openWhatsAppShare(message: string) {
  const url = `https://wa.me/?text=${encodeURIComponent(message)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function printOnePageReport(options: {
  stationName: string;
  reportTitle: string;
  dateRangeLabel: string;
  kpis: Array<{ label: string; value: string }>;
  tableHeaders: string[];
  tableRows: Array<Array<string | number>>;
  footerNote?: string;
}) {
  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) return;

  const esc = (v: unknown) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const kpiHtml = options.kpis
    .map(
      (k) => `
      <div class="kpi">
        <div class="kpi-label">${esc(k.label)}</div>
        <div class="kpi-value">${esc(k.value)}</div>
      </div>`
    )
    .join('');

  const thHtml = options.tableHeaders.map((h) => `<th>${esc(h)}</th>`).join('');
  const trHtml =
    options.tableRows.length === 0
      ? `<tr><td colspan="${options.tableHeaders.length}" style="text-align:center;color:#64748b;padding:14px;">No records found for this period.</td></tr>`
      : options.tableRows
          .map(
            (row) =>
              `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`
          )
          .join('');

  win.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${esc(options.reportTitle)} — ${esc(options.stationName)}</title>
    <style>
      @page { size: A4; margin: 12mm; }
      * { box-sizing: border-box; }
      body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 16px; background: #fff; }
      .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #052E23; padding-bottom: 10px; margin-bottom: 14px; }
      .brand { font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: #047857; }
      h1 { font-size: 20px; margin: 2px 0 0; color: #052E23; }
      .meta { text-align: right; font-size: 11px; color: #475569; line-height: 1.4; }
      .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
      .kpi { border: 1px solid #cbd5e1; border-top: 3px solid #059669; border-radius: 6px; padding: 8px 10px; background: #f8fafc; }
      .kpi-label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; }
      .kpi-value { font-size: 14px; font-weight: 800; color: #052E23; margin-top: 3px; }
      table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 18px; }
      th { background: #052E23; color: #fff; text-align: left; padding: 7px 8px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; }
      td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; }
      tr:nth-child(even) td { background: #f8fafc; }
      .footer { display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px dashed #94a3b8; padding-top: 12px; margin-top: 14px; font-size: 10px; color: #475569; }
      .sig { border-top: 1px solid #334155; width: 160px; text-align: center; padding-top: 4px; font-weight: 700; color: #052E23; }
      @media print { body { padding: 0; } }
    </style>
  </head>
  <body>
    <div class="header">
      <div>
        <div class="brand">FUELFLOW • OFFICIAL STATION REPORT</div>
        <h1>${esc(options.stationName)} — ${esc(options.reportTitle)}</h1>
      </div>
      <div class="meta">
        <div><strong>Period:</strong> ${esc(options.dateRangeLabel)}</div>
        <div><strong>Printed:</strong> ${esc(new Date().toLocaleString())}</div>
      </div>
    </div>

    <div class="kpis">${kpiHtml}</div>

    <table>
      <thead><tr>${thHtml}</tr></thead>
      <tbody>${trHtml}</tbody>
    </table>

    <div class="footer">
      <div>${esc(options.footerNote || 'Generated by FUELFLOW Petrol Pump Management System (PKR)')}</div>
      <div class="sig">Manager / Owner Signature</div>
    </div>

    <script>window.onload = function() { window.print(); };</script>
  </body>
</html>`);
  win.document.close();
}
