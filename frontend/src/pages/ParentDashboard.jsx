import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  GraduationCap,
  Percent,
  Printer,
  Receipt,
  Wallet,
} from 'lucide-react';
import api from '../lib/api';
import { useTheme } from '../context/ThemeContext';
import { formatDateEn, formatMoney, STATUS_META } from '../lib/format';
import Navbar from '../components/Navbar';

export default function ParentDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedChildId, setSelectedChildId] = useState('ALL');
  const [receiptModal, setReceiptModal] = useState(null);
  const { currency } = useTheme();

  useEffect(() => {
    api
      .get('/parent/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4FBFD] dark:bg-slate-950">
        <Navbar />
        <div className="max-w-6xl mx-auto p-6 text-center text-[#5C6770]">جاري تحميل البيانات...</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F4FBFD] dark:bg-slate-950">
        <Navbar />
        <div className="max-w-6xl mx-auto p-6 text-center text-[#E5484D]">تعذر تحميل بيانات الحساب</div>
      </div>
    );
  }

  const { parent, summary, children, installments, payments } = data;

  const filteredInstallments =
    selectedChildId === 'ALL'
      ? installments
      : installments.filter((i) => i.studentId === Number(selectedChildId));

  const openReceipt = async (paymentId) => {
    try {
      const res = await api.get(`/parent/receipt/${paymentId}`);
      setReceiptModal(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4FBFD] dark:bg-slate-950 pb-12">
      <Navbar />

      {/* Print-only official header */}
      <div className="hidden print-only p-6 border-b-2 border-[#00B4D8] mb-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-[#007A99]">مدارس فلوريا الأهلية – Floria Private Schools</h1>
            <p className="text-sm text-[#5C6770]">كشف حساب الأقساط المدرسية الرسمي</p>
            <p className="text-sm mt-1 font-bold">ولي الأمر: {parent.fullName} ({parent.username})</p>
          </div>
          <img src="/logo.svg" alt="Logo" className="w-16 h-16" />
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Welcome & PDF Statement Button */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1B1B1B] dark:text-white">
              أهلاً بك، {parent.fullName}
            </h2>
            <p className="text-sm text-[#5C6770] dark:text-slate-400">
              ملخص الأقساط والدفعات المدرسية للعائلة
            </p>
          </div>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#00B4D8] hover:bg-[#0096B7] text-white font-bold text-sm shadow-md shadow-cyan-500/20 transition"
          >
            <Download className="w-4 h-4" />
            تحميل كشف الحساب (PDF)
          </button>
        </div>

        {/* Overdue Alert Banner */}
        {summary.hasOverdue && (
          <div className="floria-card border-r-4 border-r-[#E5484D] bg-red-50/80 dark:bg-red-950/30 p-4 flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-[#E5484D] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-extrabold text-[#E5484D] text-sm sm:text-base">
                تنبيه: يوجد لديك {summary.overdueCount} قسط متأخر السداد
              </h3>
              <p className="text-xs sm:text-sm text-[#5C6770] dark:text-slate-300 mt-0.5">
                إجمالي المبلغ المتأخر المستحق حالياً:{' '}
                <span className="font-extrabold text-[#E5484D] num-en">
                  {formatMoney(summary.overdueAmount, currency)}
                </span>
                . يرجى المبادرة بالسداد أو مراجعة إدارة المدرسة.
              </p>
            </div>
          </div>
        )}

        {/* KPI Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="floria-card p-4 sm:p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs sm:text-sm font-bold text-[#5C6770] dark:text-slate-400">
                إجمالي الأقساط (بعد الخصم)
              </span>
              <div className="w-9 h-9 rounded-xl bg-[#E0F7FC] text-[#0096B7] flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
            </div>
            <p className="text-lg sm:text-2xl font-extrabold text-[#1B1B1B] dark:text-white num-en">
              {formatMoney(summary.totalAfterDiscount, currency)}
            </p>
          </div>

          <div className="floria-card p-4 sm:p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs sm:text-sm font-bold text-[#5C6770] dark:text-slate-400">
                المبلغ المدفوع
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#2BB673] flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
            <p className="text-lg sm:text-2xl font-extrabold text-[#2BB673] num-en">
              {formatMoney(summary.totalPaid, currency)}
            </p>
          </div>

          <div className="floria-card p-4 sm:p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs sm:text-sm font-bold text-[#5C6770] dark:text-slate-400">
                المبلغ المتبقي
              </span>
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-[#F59E0B] flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
            </div>
            <p className="text-lg sm:text-2xl font-extrabold text-[#F59E0B] num-en">
              {formatMoney(summary.totalRemaining, currency)}
            </p>
          </div>

          <div className="floria-card p-4 sm:p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs sm:text-sm font-bold text-[#5C6770] dark:text-slate-400">
                قيمة الخصم
              </span>
              <div className="w-9 h-9 rounded-xl bg-[#FFD60A]/25 text-[#9A7B00] flex items-center justify-center">
                <Percent className="w-5 h-5" />
              </div>
            </div>
            <p className="text-lg sm:text-2xl font-extrabold text-[#1B1B1B] dark:text-white num-en">
              {formatMoney(summary.totalDiscount, currency)}
            </p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="floria-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold text-[#1B1B1B] dark:text-white">نسبة السداد الإجمالية</span>
            <span className="text-sm font-extrabold text-[#0096B7] num-en">{summary.progressPercent}%</span>
          </div>
          <div className="w-full h-3.5 rounded-full bg-[#E0F7FC] dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#00B4D8] to-[#2BB673] transition-all duration-500"
              style={{ width: `${summary.progressPercent}%` }}
            />
          </div>
        </div>

        {/* Children Section (if 1 or more children) */}
        {children.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[#00B4D8]" />
                الأبناء المسجلون ({children.length})
              </h3>
              {children.length > 1 && (
                <button
                  onClick={() => setSelectedChildId('ALL')}
                  className={`no-print text-xs font-bold px-3 py-1.5 rounded-xl transition ${
                    selectedChildId === 'ALL'
                      ? 'bg-[#00B4D8] text-white'
                      : 'bg-white dark:bg-slate-800 text-[#5C6770] border border-slate-200'
                  }`}
                >
                  عرض كل الأبناء
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {children.map((child) => (
                <div
                  key={child.id}
                  onClick={() => setSelectedChildId(String(child.id))}
                  className={`floria-card p-4 cursor-pointer border-2 ${
                    selectedChildId === String(child.id)
                      ? 'border-[#00B4D8]'
                      : 'border-transparent hover:border-cyan-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <h4 className="font-extrabold text-[#1B1B1B] dark:text-white">{child.fullName}</h4>
                      <p className="text-xs text-[#5C6770] dark:text-slate-400">
                        {child.grade} • شعبة ({child.section}) • كود:{' '}
                        <span className="num-en">{child.studentCode}</span>
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#E0F7FC] text-[#007A99]">
                      تفاصيل القسط
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-700 text-xs">
                    <div>
                      <span className="text-[#5C6770] block">القسط</span>
                      <strong className="num-en">{formatMoney(child.totalFees, currency)}</strong>
                    </div>
                    <div>
                      <span className="text-[#5C6770] block">المدفوع</span>
                      <strong className="text-[#2BB673] num-en">{formatMoney(child.paidAmount, currency)}</strong>
                    </div>
                    <div>
                      <span className="text-[#5C6770] block">المتبقي</span>
                      <strong className="text-[#F59E0B] num-en">{formatMoney(child.remainingAmount, currency)}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Installments Table */}
        <section className="floria-card overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
            <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#00B4D8]" />
              جدول الأقساط المستحقة
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-[#F4FBFD] dark:bg-slate-800/70 text-[#5C6770] text-xs">
                <tr>
                  <th className="py-3 px-4 font-bold">رقم القسط</th>
                  <th className="py-3 px-4 font-bold">التلميذ</th>
                  <th className="py-3 px-4 font-bold">تاريخ الاستحقاق</th>
                  <th className="py-3 px-4 font-bold">المبلغ</th>
                  <th className="py-3 px-4 font-bold">المدفوع</th>
                  <th className="py-3 px-4 font-bold">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {filteredInstallments.map((inst) => {
                  const meta = STATUS_META[inst.status] || STATUS_META.PENDING;
                  return (
                    <tr key={inst.id} className="hover:bg-cyan-50/40 dark:hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4 font-bold num-en">#{inst.installmentNumber}</td>
                      <td className="py-3 px-4">{inst.student?.fullName || '-'}</td>
                      <td className="py-3 px-4 num-en">{formatDateEn(inst.dueDate)}</td>
                      <td className="py-3 px-4 font-bold num-en">{formatMoney(inst.amount, currency)}</td>
                      <td className="py-3 px-4 text-[#2BB673] font-semibold num-en">
                        {formatMoney(inst.paidAmount, currency)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${meta.bg}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {filteredInstallments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#5C6770]">
                      لا توجد أقساط مسجلة حتى الآن
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Payments History */}
        <section className="floria-card overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-700">
            <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
              <Receipt className="w-5 h-5 text-[#2BB673]" />
              سجل الدفعات والوصولات
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-[#F4FBFD] dark:bg-slate-800/70 text-[#5C6770] text-xs">
                <tr>
                  <th className="py-3 px-4 font-bold">رقم الوصل</th>
                  <th className="py-3 px-4 font-bold">التاريخ</th>
                  <th className="py-3 px-4 font-bold">المبلغ</th>
                  <th className="py-3 px-4 font-bold">طريقة الدفع</th>
                  <th className="py-3 px-4 font-bold no-print">الوصل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-cyan-50/40 dark:hover:bg-slate-800/40 transition">
                    <td className="py-3 px-4 font-bold text-[#007A99] num-en">{pay.receiptNumber}</td>
                    <td className="py-3 px-4 num-en">{formatDateEn(pay.paymentDate)}</td>
                    <td className="py-3 px-4 font-extrabold text-[#2BB673] num-en">
                      {formatMoney(pay.amount, currency)}
                    </td>
                    <td className="py-3 px-4">{pay.paymentMethod}</td>
                    <td className="py-3 px-4 no-print">
                      <button
                        onClick={() => openReceipt(pay.id)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#E0F7FC] text-[#007A99] hover:bg-cyan-100 text-xs font-bold transition"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        عرض / PDF
                      </button>
                    </td>
                  </tr>
                ))}
                {payments.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#5C6770]">
                      لا توجد دفعات مسجلة بعد
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Receipt Preview & Print Modal */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-[20px] max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <img src="/logo.svg" alt="Logo" className="w-10 h-10" />
                <div>
                  <h4 className="font-extrabold text-[#007A99]">وصل قبض رسمي</h4>
                  <p className="text-xs text-[#5C6770]">{receiptModal.schoolName}</p>
                </div>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#E0F7FC] text-[#007A99] num-en">
                {receiptModal.payment.receiptNumber}
              </span>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#5C6770]">استلمنا من السيد/ة:</span>
                <strong>{receiptModal.parent.fullName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C6770]">التاريخ:</span>
                <strong className="num-en">{formatDateEn(receiptModal.payment.paymentDate)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C6770]">طريقة الدفع:</span>
                <strong>{receiptModal.payment.paymentMethod}</strong>
              </div>
              <div className="flex justify-between text-base pt-2 border-t">
                <span className="font-bold">المبلغ المدفوع:</span>
                <strong className="text-[#2BB673] num-en">
                  {formatMoney(receiptModal.payment.amount, currency)}
                </strong>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 no-print">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00B4D8] text-white font-bold text-sm"
              >
                <Printer className="w-4 h-4" />
                طباعة / حفظ PDF
              </button>
              <button
                onClick={() => setReceiptModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-sm"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
