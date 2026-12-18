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
