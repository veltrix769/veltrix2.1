# بوابة أولياء الأمور – مدارس فلوريا الأهلية (Floria Private Schools)

نظام ويب متكامل باللغة العربية (RTL) لإدارة الأقساط المدرسية، الدفعات، الخصومات، استيراد ملفات Excel، الربط المحاسبي، والتذكير التلقائي عبر واتساب و SMS. مصمم بتجربة **Mobile-First** وهوية مدارس فلوريا الأهلية.

---

## 1. هيكل المشروع

```text
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        # نموذج قاعدة البيانات (14 جدولاً باستخدام Decimal)
│   │   └── seed.js              # بيانات تجريبية (Admin, Accountant, Parents)
│   ├── scripts/
│   │   └── generateSampleExcel.js
│   ├── src/
│   │   ├── config/              # إعدادات البيئة و Prisma
│   │   ├── integrations/
│   │   │   ├── accounting/      # Adapter Pattern للربط المحاسبي (REST / File)
│   │   │   └── messaging/       # مزودو الرسائل (WhatsApp Business / UltraMsg / Twilio / Mock)
│   │   ├── middleware/          # JWT, RBAC, Rate Limit, Error Handler
│   │   ├── routes/              # auth, parent, admin, integration
│   │   ├── services/            # installmentService, excelService, messagingService, syncService, backupService
│   │   ├── utils/               # decimal.js (حسابات دقيقة بالسنت/فلس), audit.js
│   │   ├── app.js
│   │   └── server.js            # الخادم + مهام Cron (مزامنة، تذكير، نسخ احتياطي)
│   └── tests/core.test.js       # اختبارات الحالات الأساسية (Vitest)
├── frontend/
│   ├── public/logo.svg          # شعار المدرسة (يمكن استبداله بملف الشعار الرسمي)
│   └── src/
│       ├── components/          # Navbar
│       ├── context/             # AuthContext, ThemeContext (Dark mode & IQD/USD)
│       ├── lib/                 # api.js, format.js
│       └── pages/               # LoginPage, ChangePasswordPage, ParentDashboard, AdminDashboard
├── sample-excel/                # ملفات Excel نموذجية جاهزة للاستيراد
├── .env.example
└── package.json
```

---

## 2. التشغيل المحلي (Local Development)

### المتطلبات
- Node.js 18+
- PostgreSQL 14+

### الخطوات
1. انسخ ملف البيئة:
   ```bash
   cp .env.example .env
   ```
   وحدّث `DATABASE_URL` و `JWT_SECRET` في ملف `.env`.

2. ثبّت الحزم للخادم والواجهة:
   ```bash
   npm run install:all
   ```

3. أنشئ جداول قاعدة البيانات وأضف البيانات التجريبية:
   ```bash
   cd backend
   npx prisma db push
   npx prisma generate
   npm run seed
   ```

4. شغّل الخادم والواجهة:
   ```bash
   # في نافذة أولى (Backend - المنفذ 5000)
   npm run dev:backend

   # في نافذة ثانية (Frontend - المنفذ 5173)
   npm run dev:frontend
   ```

---

## 3. حسابات الاختبار التجريبية (Seed)

| الدور | اسم المستخدم | كلمة السر | ملاحظات |
|---|---|---|---|
| **الأدمن (Admin)** | `admin` | `Admin@1234` | صلاحيات كاملة |
| **المحاسب (Accountant)** | `accountant` | `Account@1234` | رفع Excel وتسجيل الدفعات فقط |
| **ولي الأمر (Parent)** | `parent_demo` | `Parent@1234` | لديه ابنان (زينب ومصطفى) وخصم وقسط متأخر |
| **ولي أمر (دخول أول)** | `parent_overdue` | `Parent@1234` | يُلزم بتغيير كلمة السر عند أول دخول |

> **ملاحظة حول الشعار:** تم وضع شعار SVG مبدئي في `frontend/public/logo.svg`. لاستخدام ملف الشعار المرفق لديكم دون أي تعديل في الكود، استبدلوا الملف `frontend/public/logo.svg` مباشرة.

---

## 4. ملفات Excel النموذجية
توجد 3 ملفات جاهزة في مجلد `sample-excel/` ويمكن أيضاً تحميلها مباشرة من تبويب **استيراد Excel** في لوحة الأدمن:
1. `1_parents_accounts_template.xlsx`: حسابات أولياء الأمور والتلاميذ.
2. `2_installments_report_template.xlsx`: تقارير الأقساط وتواريخ الاستحقاق.
3. `3_payments_template.xlsx`: سجل الدفعات.

---

## 5. إعداد الربط مع النظام المحاسبي للمدرسة

يدعم النظام طريقتين للربط عبر **Adapter Pattern**:

### أ) Webhook / REST API (فوري)
يرسل النظام المحاسبي أو بوابة الدفع طلب `POST` إلى:
```http
POST /api/integration/payments
Headers:
  x-api-key: <ACCOUNTING_WEBHOOK_API_KEY>
  Content-Type: application/json

Body:
{
  "username": "parent_demo",
  "amount": 500000,
  "paymentDate": "2026-11-10",
  "paymentMethod": "ماستر كارد",
  "receiptNumber": "ACC-2026-881",
  "referenceNumber": "TXN-UNIQUE-998811",
  "notes": "دفعة إلكترونية"
}
```
- يستخدم النظام `referenceNumber` لضمان عدم تكرار الدفعة (**Idempotency**).

### ب) المزامنة الدورية (Scheduled Sync)
- من تبويب **الربط والإعدادات** في لوحة الأدمن، أدخل رابط API النظام المحاسبي ومفتاحه وفعّل المزامنة الدورية.
- يمكن تخصيص محوّل جديد بسهولة داخل `backend/src/integrations/accounting/AccountingAdapter.js`.
- في حال عدم توفر الربط، يعمل النظام بالكامل يدوياً وعبر ملفات Excel.

---

## 6. إعداد مزوّد الرسائل (WhatsApp / SMS)
من صفحة **الربط والإعدادات** أو ملف `.env`:
- `mock`: وضع تجريبي يطبع الرسائل في سجل الخادم دون إرسال فعلي.
- `whatsapp_business`: Meta WhatsApp Cloud API (`WHATSAPP_API_URL`, `WHATSAPP_API_TOKEN`).
- `ultramsg`: UltraMsg WhatsApp API (`ULTRAMSG_INSTANCE_ID`, `ULTRAMSG_TOKEN`).
- `twilio`: Twilio WhatsApp أو SMS (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`).

---

## 7. النشر على Railway أو Render

### النشر كخدمة واحدة (Single Service):
1. أضف قاعدة بيانات **PostgreSQL** في Railway أو Render.
2. اضبط متغيرات البيئة من `.env.example` (أهمها `DATABASE_URL` و `JWT_SECRET`).
3. أمر البناء (**Build Command**):
   ```bash
   npm run install:all && npm run build && cd backend && npx prisma generate && npx prisma db push
   ```
4. أمر التشغيل (**Start Command**):
   ```bash
   npm start
   ```
   سيقوم خادم Express بتقديم واجهة React المبنية (`frontend/dist`) مع مسارات `/api/*` تلقائياً.

---

## 8. تشغيل الاختبارات
```bash
npm test
```
تغطي الاختبارات: استيراد ملف Excel خاطئ، منع تكرار الدفعة (Idempotency)، تطبيق الخصم وإعادة احتساب الأقساط، ومنع تكرار رسالة التذكير في اليوم نفسه.
