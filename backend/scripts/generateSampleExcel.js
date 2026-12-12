const fs = require('fs');
const path = require('path');
const { generateExcelTemplate } = require('../src/services/excelService');

const outDir = path.resolve(__dirname, '../../sample-excel');
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

const files = [
  { type: 'PARENTS', name: '1_parents_accounts_template.xlsx' },
  { type: 'INSTALLMENTS', name: '2_installments_report_template.xlsx' },
  { type: 'PAYMENTS', name: '3_payments_template.xlsx' },
];

for (const f of files) {
  const buf = generateExcelTemplate(f.type);
  const fullPath = path.join(outDir, f.name);
  fs.writeFileSync(fullPath, buf);
  console.log(`Generated: ${fullPath}`);
}
