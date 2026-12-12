const XLSX = require('xlsx');
const bcrypt = require('bcryptjs');
const db = require('../config/prisma');
const { toCents, fromCents } = require('../utils/decimal');
const { recordPayment, computeStatus } = require('./installmentService');
const { recordAudit } = require('../utils/audit');

function normalizeKey(key) {
  return String(key || '').trim().replace(/\s+/g, ' ');
}

function pickField(row, candidates) {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const found = entries.find(([k]) => normalizeKey(k) === cand);
    if (found && found[1] !== undefined && found[1] !== null && String(found[1]).trim() !== '') {
      return String(found[1]).trim();
    }
  }
  return '';
}

function parseExcelBuffer(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  const sheet = workbook.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(sheet, { defval: '' });
}

function parseDateFlexible(val) {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val.getTime())) return val;
  const d = new Date(val);
  if (!isNaN(d.getTime())) return d;
  return null;
}

async function previewExcelImport(buffer, importType) {
  const rawRows = parseExcelBuffer(buffer);
  const rows = [];
  const seenKeys = new Set();

  for (let i = 0; i < rawRows.length; i++) {
    const raw = rawRows[i];
    const rowNumber = i + 2; // 1-indexed + header row
    const errors = [];
    let normalized = {};

    if (importType === 'PARENTS') {
      const parentName = pickField(raw, ['اسم ولي الأمر', 'اسم ولي الامر', 'parentName', 'parent_name']);
      const studentName = pickField(raw, ['اسم التلميذ', 'اسم الطالب', 'studentName', 'student_name']);
      const grade = pickField(raw, ['الصف', 'grade']);
      const section = pickField(raw, ['الشعبة', 'section']);
      const phone = pickField(raw, ['رقم الهاتف', 'الهاتف', 'phone']);
      const username = pickField(raw, ['اسم المستخدم', 'username']);
      const password = pickField(raw, ['كلمة السر', 'كلمة المرور', 'password']);

      normalized = { parentName, studentName, grade, section, phone, username, hasPassword: Boolean(password), _password: password };

      if (!parentName) errors.push('اسم ولي الأمر مفقود');
      if (!studentName) errors.push('اسم التلميذ مفقود');
      if (!grade) errors.push('الصف مفقود');
      if (!section) errors.push('الشعبة مفقودة');
      if (!username) errors.push('اسم المستخدم مفقود');

      const dupKey = `${username}::${studentName}`;
      if (username && seenKeys.has(dupKey)) {
        errors.push('صف مكرر داخل الملف');
      }
      if (username) seenKeys.add(dupKey);
    } else if (importType === 'INSTALLMENTS') {
      const identifier = pickField(raw, ['اسم المستخدم أو رقم التلميذ', 'اسم المستخدم', 'رقم التلميذ', 'identifier', 'username', 'studentCode']);
      const totalStr = pickField(raw, ['إجمالي القسط', 'اجمالي القسط', 'totalAmount', 'total']);
      const paidStr = pickField(raw, ['المدفوع', 'paidAmount', 'paid']) || '0';
      const remainingStr = pickField(raw, ['المتبقي', 'remainingAmount', 'remaining']);
      const dueDatesStr = pickField(raw, ['تواريخ الاستحقاق', 'تاريخ الاستحقاق', 'dueDates', 'dueDate']);

      const totalNum = Number(totalStr);
      const paidNum = Number(paidStr);

      if (!identifier) errors.push('اسم المستخدم أو رقم التلميذ مفقود');
      if (!totalStr || !Number.isFinite(totalNum) || totalNum <= 0) {
        errors.push('إجمالي القسط غير صالح');
      }
      if (!Number.isFinite(paidNum) || paidNum < 0) {
        errors.push('المبلغ المدفوع غير صالح');
      }

      if (identifier && seenKeys.has(identifier)) {
        errors.push('صف مكرر لنفس المستخدم/التلميذ');
      }
      if (identifier) seenKeys.add(identifier);

      if (identifier) {
        const user = await db.prisma.user.findUnique({ where: { username: identifier } });
        const student = !user ? await db.prisma.student.findUnique({ where: { studentCode: identifier } }) : null;
        if (!user && !student) {
          errors.push(`لم يتم العثور على ولي أمر أو تلميذ بالمعرف: ${identifier}`);
        }
      }

      normalized = {
        identifier,
        totalAmount: totalStr,
        paidAmount: paidStr,
        remainingAmount: remainingStr || fromCents(Math.max(0, toCents(totalStr) - toCents(paidStr))),
        dueDates: dueDatesStr,
      };
    } else if (importType === 'PAYMENTS') {
      const username = pickField(raw, ['اسم المستخدم', 'username']);
      const amountStr = pickField(raw, ['المبلغ', 'amount']);
      const dateStr = pickField(raw, ['التاريخ', 'paymentDate', 'date']);
      const receiptNumber = pickField(raw, ['رقم الوصل', 'receiptNumber', 'receipt']);
      const paymentMethod = pickField(raw, ['طريقة الدفع', 'paymentMethod']) || 'نقدي';

      const amountNum = Number(amountStr);
      const parsedDate = parseDateFlexible(dateStr) || new Date();

      if (!username) errors.push('اسم المستخدم مفقود');
      if (!amountStr || !Number.isFinite(amountNum) || amountNum <= 0) {
        errors.push('المبلغ غير صالح');
      }
      if (!receiptNumber) errors.push('رقم الوصل مفقود');
      if (dateStr && !parseDateFlexible(dateStr)) errors.push('تاريخ الدفعة غير صالح');

      if (receiptNumber && seenKeys.has(receiptNumber)) {
        errors.push('رقم الوصل مكرر داخل الملف');
      }
      if (receiptNumber) seenKeys.add(receiptNumber);

      if (username) {
        const user = await db.prisma.user.findUnique({ where: { username } });
        if (!user) errors.push(`اسم المستخدم غير موجود: ${username}`);
      }
      if (receiptNumber) {
        const existingRec = await db.prisma.payment.findUnique({ where: { receiptNumber } });
        if (existingRec) errors.push(`رقم الوصل مسجل مسبقاً: ${receiptNumber}`);
      }

      normalized = {
        username,
        amount: amountStr,
        paymentDate: parsedDate.toISOString().slice(0, 10),
        receiptNumber,
        paymentMethod,
      };
    }

    rows.push({
      rowNumber,
      valid: errors.length === 0,
      errors,
      data: {
        ...normalized,
        _password: undefined,
      },
      _internal: normalized,
    });
  }

  return {
    importType,
    totalRows: rows.length,
    validCount: rows.filter((r) => r.valid).length,
    errorCount: rows.filter((r) => !r.valid).length,
    rows: rows.map(({ _internal, ...rest }) => rest),
    _parsedRows: rows,
  };
}

async function commitExcelImport(buffer, importType, fileName, actorId, ipAddress = null) {
  const preview = await previewExcelImport(buffer, importType);
  let successCount = 0;
  const failedRows = [];
  const exportedCredentials = [];

  for (const row of preview._parsedRows) {
    if (!row.valid) {
      failedRows.push({ rowNumber: row.rowNumber, errors: row.errors });
      continue;
    }

    try {
      const d = row._internal;
      if (importType === 'PARENTS') {
        const existingUser = await db.prisma.user.findUnique({ where: { username: d.username } });
        const rawPassword = d._password || `Floria@${Math.floor(1000 + Math.random() * 9000)}`;
        const passwordHash = await bcrypt.hash(rawPassword, 10);

        let parent;
        if (existingUser) {
          parent = await db.prisma.user.update({
            where: { id: existingUser.id },
            data: {
              fullName: d.parentName,
              phone: d.phone || existingUser.phone,
              ...(d._password ? { passwordHash, mustChangePassword: true } : {}),
            },
          });
        } else {
          parent = await db.prisma.user.create({
            data: {
              username: d.username,
              passwordHash,
              fullName: d.parentName,
              phone: d.phone || null,
              role: 'PARENT',
              mustChangePassword: true,
              isActive: true,
            },
          });
          exportedCredentials.push({
            fullName: d.parentName,
            username: d.username,
            temporaryPassword: rawPassword,
          });
        }

        // Create or link student
        const studentCode = `STU-${d.username}-${d.studentName.slice(0, 6).replace(/\s+/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
        const existingLink = await db.prisma.parentStudent.findFirst({
          where: {
            parentId: parent.id,
            student: { fullName: d.studentName },
          },
          include: { student: true },
        });

        if (existingLink) {
          await db.prisma.student.update({
            where: { id: existingLink.student.id },
            data: { grade: d.grade, section: d.section },
          });
        } else {
          const student = await db.prisma.student.create({
            data: {
              studentCode,
              fullName: d.studentName,
              grade: d.grade,
              section: d.section,
            },
          });
          await db.prisma.parentStudent.create({
            data: { parentId: parent.id, studentId: student.id },
          });
        }
        successCount++;
      } else if (importType === 'INSTALLMENTS') {
        let parentId = null;
        let studentId = null;
        const user = await db.prisma.user.findUnique({ where: { username: d.identifier } });
        if (user) {
          parentId = user.id;
          const link = await db.prisma.parentStudent.findFirst({ where: { parentId } });
          if (link) studentId = link.studentId;
        } else {
          const student = await db.prisma.student.findUnique({
            where: { studentCode: d.identifier },
            include: { parentStudents: true },
          });
          if (student && student.parentStudents.length > 0) {
            studentId = student.id;
            parentId = student.parentStudents[0].parentId;
          }
        }

        if (!parentId) {
          failedRows.push({ rowNumber: row.rowNumber, errors: ['لم يتم ربط التلميذ بولي أمر'] });
          continue;
        }

        const datesList = String(d.dueDates || '')
          .split(/[,،;|]/)
          .map((s) => parseDateFlexible(s.trim()))
          .filter(Boolean);

        const finalDates = datesList.length > 0 ? datesList : [new Date()];
        const totalCents = toCents(d.totalAmount);
        const paidCents = toCents(d.paidAmount);
        const count = finalDates.length;
        const baseAmt = Math.floor(totalCents / count);
        const rem = totalCents - baseAmt * count;

        let remainingPaid = paidCents;
        for (let idx = 0; idx < count; idx++) {
          const instCents = baseAmt + (idx < rem ? 1 : 0);
          const instPaid = Math.min(remainingPaid, instCents);
          remainingPaid -= instPaid;

          await db.prisma.installment.create({
            data: {
              parentId,
              studentId,
              installmentNumber: idx + 1,
              dueDate: finalDates[idx],
              originalAmount: fromCents(instCents),
              amount: fromCents(instCents),
              paidAmount: fromCents(instPaid),
              status: computeStatus(instCents / 100, instPaid / 100, finalDates[idx]),
            },
          });
        }
        successCount++;
      } else if (importType === 'PAYMENTS') {
        const user = await db.prisma.user.findUnique({ where: { username: d.username } });
        await recordPayment({
          parentId: user.id,
          amount: d.amount,
          paymentDate: d.paymentDate,
          paymentMethod: d.paymentMethod,
          receiptNumber: d.receiptNumber,
          referenceNumber: `EXCEL-${d.receiptNumber}`,
          source: 'EXCEL',
          recordedById: actorId,
          ipAddress,
        });
        successCount++;
      }
    } catch (err) {
      failedRows.push({ rowNumber: row.rowNumber, errors: [err.message] });
    }
  }

  const importLog = await db.prisma.importLog.create({
    data: {
      userId: actorId,
      importType,
      fileName: fileName || 'import.xlsx',
      totalRows: preview.totalRows,
      successCount,
      failedCount: failedRows.length,
      errorsJson: failedRows,
    },
  });

  await recordAudit({
    userId: actorId,
    action: 'EXCEL_IMPORT',
    entity: 'ImportLog',
    entityId: importLog.id,
    details: { importType, fileName, totalRows: preview.totalRows, successCount, failedCount: failedRows.length },
    ipAddress,
  });

  return {
    importLogId: importLog.id,
    importType,
    totalRows: preview.totalRows,
    successCount,
    failedCount: failedRows.length,
    failedRows,
    exportedCredentials,
  };
}

function generateExcelTemplate(importType) {
  let rows = [];
  let sheetName = 'Template';

  if (importType === 'PARENTS') {
    sheetName = 'حسابات أولياء الأمور';
    rows = [
      {
        'اسم ولي الأمر': 'أحمد كريم محمد',
        'اسم التلميذ': 'زينب أحمد كريم',
        'الصف': 'الخامس الابتدائي',
        'الشعبة': 'أ',
        'رقم الهاتف': '07701234567',
        'اسم المستخدم': 'parent_ahmed',
        'كلمة السر': 'Floria@2026',
      },
    ];
  } else if (importType === 'INSTALLMENTS') {
    sheetName = 'تقارير الأقساط';
    rows = [
      {
        'اسم المستخدم أو رقم التلميذ': 'parent_ahmed',
        'إجمالي القسط': 2500000,
        'المدفوع': 500000,
        'المتبقي': 2000000,
        'تواريخ الاستحقاق': '2026-10-01, 2026-11-01, 2026-12-01, 2027-01-01',
      },
    ];
  } else if (importType === 'PAYMENTS') {
    sheetName = 'الدفعات';
    rows = [
      {
        'اسم المستخدم': 'parent_ahmed',
        'المبلغ': 500000,
        'التاريخ': '2026-10-05',
        'رقم الوصل': 'FPS-261005-1001',
        'طريقة الدفع': 'نقدي',
      },
    ];
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = {
  previewExcelImport,
  commitExcelImport,
  generateExcelTemplate,
};
