import { useEffect, useState } from 'react';
import {
  Search,
  UserPlus,
  KeyRound,
  CreditCard,
  MessageSquare,
  Percent,
  Ban,
  CheckCircle,
  Trash2,
} from 'lucide-react';
import api from '../../lib/api';
import { useTheme } from '../../context/ThemeContext';
import { formatMoney, STATUS_META } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';

export default function ParentsTab() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const { currency } = useTheme();

  const [parents, setParents] = useState([]);
  const [search, setSearch] = useState('');
  const [grade, setGrade] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [newParent, setNewParent] = useState({
    fullName: '',
    username: '',
    phone: '',
    studentName: '',
    grade: 'الخامس الابتدائي',
    section: 'أ',
  });
  const [oneTimeCreds, setOneTimeCreds] = useState(null);

  const [payModal, setPayModal] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', paymentMethod: 'نقدي', notes: '' });

  const [discountModal, setDiscountModal] = useState(null);
  const [discountForm, setDiscountForm] = useState({
    kind: 'FIXED',
    category: 'SIBLINGS',
    value: '',
    reason: '',
  });

  const [msgModal, setMsgModal] = useState(null);
  const [msgText, setMsgText] = useState('');
  const [toast, setToast] = useState('');

  const fetchParents = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/parents', { params: { search, grade, status } });
      setParents(res.data.parents);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchParents();
  }, [search, grade, status]);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/admin/parents', {
        fullName: newParent.fullName,
        username: newParent.username,
        phone: newParent.phone,
        students: newParent.studentName
          ? [{ fullName: newParent.studentName, grade: newParent.grade, section: newParent.section }]
          : [],
      });
      setOneTimeCreds(res.data.oneTimeCredentials);
      setShowCreate(false);
      setNewParent({ fullName: '', username: '', phone: '', studentName: '', grade: 'الخامس الابتدائي', section: 'أ' });
      fetchParents();
    } catch (err) {
      notify(err.response?.data?.message || 'فشل إنشاء الحساب');
    }
  };

  const handleToggleActive = async (p) => {
    await api.patch(`/admin/parents/${p.id}`, { isActive: !p.isActive });
    notify(p.isActive ? 'تم تعطيل الحساب' : 'تم تفعيل الحساب');
    fetchParents();
  };

  const handleResetPassword = async (p) => {
    const res = await api.post(`/admin/parents/${p.id}/reset-password`);
    setOneTimeCreds(res.data.oneTimeCredentials);
  };

  const handleDelete = async (p) => {
    if (!window.confirm(`هل أنت متأكد من حذف حساب ${p.fullName}؟`)) return;
    await api.delete(`/admin/parents/${p.id}`);
    notify('تم حذف الحساب');
    fetchParents();
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/payments', {
        parentId: payModal.id,
        amount: payForm.amount,
        paymentMethod: payForm.paymentMethod,
        notes: payForm.notes,
      });
      setPayModal(null);
      setPayForm({ amount: '', paymentMethod: 'نقدي', notes: '' });
      notify('تم تسجيل الدفعة بنجاح');
      fetchParents();
    } catch (err) {
      notify(err.response?.data?.message || 'خطأ في تسجيل الدفعة');
    }
  };

  const handleApplyDiscount = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/discounts', {
        parentId: discountModal.id,
        ...discountForm,
      });
      setDiscountModal(null);
      setDiscountForm({ kind: 'FIXED', category: 'SIBLINGS', value: '', reason: '' });
      notify('تم تطبيق الخصم وإعادة احتساب الأقساط');
      fetchParents();
    } catch (err) {
      notify(err.response?.data?.message || 'خطأ في تطبيق الخصم');
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/messages/send', {
        parentId: msgModal.id,
        channel: 'WHATSAPP',
        content: msgText,
      });
      setMsgModal(null);
      setMsgText('');
      notify('تم إرسال الرسالة بنجاح');
    } catch (err) {
      notify(err.response?.data?.message || 'فشل إرسال الرسالة');
    }
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="p-3 rounded-xl bg-[#00B4D8] text-white text-sm font-bold shadow">{toast}</div>
      )}

      {oneTimeCreds && (
        <div className="floria-card p-4 border-2 border-[#FFD60A] bg-amber-50/70 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="font-extrabold text-sm text-[#1B1B1B] dark:text-white">
              بيانات الدخول المؤقتة (تُعرض لمرة واحدة فقط):
            </h4>
            <p className="text-sm mt-1">
              اسم المستخدم: <strong className="num-en">{oneTimeCreds.username}</strong> • كلمة السر:{' '}
              <strong className="num-en text-[#007A99]">{oneTimeCreds.temporaryPassword}</strong>
            </p>
          </div>
          <button
            onClick={() => setOneTimeCreds(null)}
            className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
          >
            تم النسخ، إغلاق
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="floria-card p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#5C6770] absolute right-3 top-3" />
            <input
              type="text"
              placeholder="بحث بالاسم، اسم المستخدم، أو الهاتف..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4FBFD] dark:bg-slate-900 text-sm"
            />
          </div>

          <select
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          >
            <option value="">كل الصفوف</option>
            <option value="الأول الابتدائي">الأول الابتدائي</option>
            <option value="الثاني الابتدائي">الثاني الابتدائي</option>
            <option value="الخامس الابتدائي">الخامس الابتدائي</option>
            <option value="الأول المتوسط">الأول المتوسط</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          >
            <option value="">كل الحالات</option>
            <option value="PAID">مدفوع بالكامل</option>
            <option value="PENDING">متبقٍ</option>
            <option value="OVERDUE">متأخر</option>
          </select>
        </div>

        {isAdmin && (
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#00B4D8] hover:bg-[#0096B7] text-white font-bold text-sm"
          >
            <UserPlus className="w-4 h-4" />
            إضافة ولي أمر
          </button>
        )}
      </div>

      {/* Parents Table */}
      <div className="floria-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-[#F4FBFD] dark:bg-slate-800/70 text-[#5C6770] text-xs">
              <tr>
                <th className="py-3 px-4">ولي الأمر</th>
                <th className="py-3 px-4">الأبناء</th>
                <th className="py-3 px-4">الهاتف</th>
                <th className="py-3 px-4">المستحق</th>
                <th className="py-3 px-4">المدفوع</th>
                <th className="py-3 px-4">المتبقي</th>
                <th className="py-3 px-4">الحالة</th>
                <th className="py-3 px-4">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {!loading &&
                parents.map((p) => {
                  const meta = STATUS_META[p.paymentStatus] || STATUS_META.PENDING;
                  return (
                    <tr key={p.id} className={!p.isActive ? 'opacity-50' : ''}>
                      <td className="py-3 px-4">
                        <div className="font-bold">{p.fullName}</div>
                        <div className="text-xs text-[#5C6770] num-en">{p.username}</div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {p.students.map((s) => (
                          <div key={s.id}>
                            {s.fullName} ({s.grade} - {s.section})
                          </div>
                        ))}
                      </td>
                      <td className="py-3 px-4 num-en text-xs">{p.phone || '-'}</td>
                      <td className="py-3 px-4 font-bold num-en">{formatMoney(p.totalDue, currency)}</td>
                      <td className="py-3 px-4 text-[#2BB673] font-bold num-en">
                        {formatMoney(p.totalPaid, currency)}
                      </td>
                      <td className="py-3 px-4 text-[#F59E0B] font-bold num-en">
                        {formatMoney(p.totalRemaining, currency)}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${meta.bg}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            onClick={() => setPayModal(p)}
                            title="تسجيل دفعة"
                            className="p-1.5 rounded-lg bg-emerald-50 text-[#2BB673] hover:bg-emerald-100"
                          >
                            <CreditCard className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                onClick={() => setDiscountModal(p)}
                                title="إضافة خصم"
                                className="p-1.5 rounded-lg bg-amber-50 text-[#9A7B00] hover:bg-amber-100"
                              >
                                <Percent className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => {
                                  setMsgModal(p);
                                  setMsgText(
                                    `مرحباً ${p.fullName}، تذكير من مدارس فلوريا الأهلية بمتابعة الأقساط المستحقة.`
                                  );
                                }}
                                title="إرسال رسالة"
                                className="p-1.5 rounded-lg bg-[#E0F7FC] text-[#0096B7] hover:bg-cyan-100"
                              >
                                <MessageSquare className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleResetPassword(p)}
                                title="إعادة تعيين كلمة السر"
                                className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                              >
                                <KeyRound className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleToggleActive(p)}
                                title={p.isActive ? 'تعطيل' : 'تفعيل'}
                                className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                              >
                                {p.isActive ? <Ban className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                              </button>
                              <button
                                onClick={() => handleDelete(p)}
                                title="حذف"
                                className="p-1.5 rounded-lg bg-red-50 text-[#E5484D] hover:bg-red-100"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Parent Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white dark:bg-slate-900 rounded-[20px] max-w-md w-full p-6 space-y-3">
            <h3 className="font-extrabold text-lg">إضافة ولي أمر جديد</h3>
            <input
              required
              placeholder="اسم ولي الأمر الكامل"
              value={newParent.fullName}
              onChange={(e) => setNewParent({ ...newParent, fullName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
            />
            <input
              required
              placeholder="اسم المستخدم (بالإنجليزية)"
              value={newParent.username}
              onChange={(e) => setNewParent({ ...newParent, username: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
            />
            <input
              placeholder="رقم الهاتف"
              value={newParent.phone}
              onChange={(e) => setNewParent({ ...newParent, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
            />
            <hr className="my-2" />
            <input
              placeholder="اسم التلميذ"
              value={newParent.studentName}
              onChange={(e) => setNewParent({ ...newParent, studentName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="الصف"
                value={newParent.grade}
                onChange={(e) => setNewParent({ ...newParent, grade: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
              />
              <input
                placeholder="الشعبة"
                value={newParent.section}
                onChange={(e) => setNewParent({ ...newParent, section: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-bold">
                إلغاء
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#00B4D8] text-white text-sm font-bold">
                إنشاء الحساب
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Payment Modal */}
      {payModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleRecordPayment} className="bg-white dark:bg-slate-900 rounded-[20px] max-w-md w-full p-6 space-y-3">
            <h3 className="font-extrabold text-lg">تسجيل دفعة - {payModal.fullName}</h3>
            <input
              type="number"
              step="0.01"
              required
              placeholder="المبلغ"
              value={payForm.amount}
              onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
            />
            <select
              value={payForm.paymentMethod}
              onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
            >
              <option value="نقدي">نقدي</option>
              <option value="زين كاش">زين كاش</option>
              <option value="ماستر كارد">ماستر كارد</option>
              <option value="تحويل بنكي">تحويل بنكي</option>
            </select>
            <input
              placeholder="ملاحظات"
              value={payForm.notes}
              onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayModal(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-bold">
                إلغاء
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#2BB673] text-white text-sm font-bold">
                تأكيد الدفع
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Discount Modal */}
      {discountModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleApplyDiscount} className="bg-white dark:bg-slate-900 rounded-[20px] max-w-md w-full p-6 space-y-3">
            <h3 className="font-extrabold text-lg">إضافة خصم - {discountModal.fullName}</h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={discountForm.kind}
                onChange={(e) => setDiscountForm({ ...discountForm, kind: e.target.value })}
                className="px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
              >
                <option value="FIXED">مبلغ ثابت</option>
                <option value="PERCENTAGE">نسبة مئوية (%)</option>
              </select>
              <select
                value={discountForm.category}
                onChange={(e) => setDiscountForm({ ...discountForm, category: e.target.value })}
                className="px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
              >
                <option value="SIBLINGS">إخوة</option>
                <option value="STAFF">موظف</option>
                <option value="EXCELLENCE">تفوق</option>
                <option value="EARLY_PAYMENT">سداد مبكر</option>
                <option value="OTHER">أخرى</option>
              </select>
            </div>
            <input
              type="number"
              step="0.01"
              required
              placeholder={discountForm.kind === 'PERCENTAGE' ? 'النسبة (مثلاً 10)' : 'مبلغ الخصم'}
              value={discountForm.value}
              onChange={(e) => setDiscountForm({ ...discountForm, value: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
            />
            <input
              placeholder="السبب والملاحظات"
              value={discountForm.reason}
              onChange={(e) => setDiscountForm({ ...discountForm, reason: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDiscountModal(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-bold">
                إلغاء
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#FFD60A] text-[#1B1B1B] text-sm font-bold">
                تطبيق الخصم
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Direct Message Modal */}
      {msgModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSendMessage} className="bg-white dark:bg-slate-900 rounded-[20px] max-w-md w-full p-6 space-y-3">
            <h3 className="font-extrabold text-lg">إرسال رسالة - {msgModal.fullName}</h3>
            <textarea
              rows={4}
              required
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMsgModal(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-bold">
                إلغاء
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#00B4D8] text-white text-sm font-bold">
                إرسال
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
