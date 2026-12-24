// End-to-end pdf.js tax-PDF parsing check with a locally generated
// fixture PDF (no live fetch). Run after `npm ci`: node tests/pdf-check.mjs
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

// Minimal one-page PDF with real text, correct xref offsets.
function fixturePdf(lines) {
  const stream = 'BT /F1 12 Tf 50 750 Td ' +
    lines.map((line) => `(${line.replace(/([()\\])/g, '\\$1')}) Tj 0 -20 Td`).join(' ') + ' ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
    offsets.map((offset) => String(offset).padStart(10, '0') + ' 00000 n \n').join('') +
    `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array(Buffer.from(pdf, 'latin1'));
}

const data = fixturePdf([
  'Value Added Tax Act',
  'VAT shall be charged on the value of all taxable supplies at the rate of 7.5%',
  'Sales Tax Act section 3',
  'There shall be charged a tax known as sales tax at the rate of eighteen per cent',
]);

const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
pdf.GlobalWorkerOptions.workerSrc =
  fileURLToPath(new URL('../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url));
const document = await pdf.getDocument({ data }).promise;
assert.equal(document.numPages, 1);
const page = await document.getPage(1);
const content = await page.getTextContent();
const text = content.items.map((item) => ('str' in item ? item.str : '')).join(' ').replace(/\s+/g, ' ');
await document.destroy();
assert.match(text, /VAT shall be charged/);

const server = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  logLevel: 'silent',
  server: { middlewareMode: true },
});
try {
  const regionTax = await server.ssrLoadModule('/src/state/regionTax.ts');
  assert.equal(regionTax.parseNigeriaVatRate(text), 7.5);
  assert.equal(regionTax.parsePakistanSalesTaxRate(text), 18);
  assert.equal(regionTax.parseNigeriaVatRate('no rate here'), undefined);
  assert.equal(regionTax.parsePakistanSalesTaxRate('no rate here'), undefined);
  console.log('pdf-check: ALL PASS (fixture PDF parsed by pdf.js, NG 7.5% + PK 18% extracted)');
} finally {
  await server.close();
}
