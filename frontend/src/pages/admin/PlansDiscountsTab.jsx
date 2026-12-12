import { useEffect, useState } from 'react';
import { Layers, PlusCircle, Percent } from 'lucide-react';
import api from '../../lib/api';
import { formatDateEn, formatMoney } from '../../lib/format';
import { useTheme } from '../../context/ThemeContext';

export default function PlansDiscountsTab() {
  const { currency } = useTheme();
  const [plans, setPlans] = useState([]);
  const [parents, setParents] = useState([]);
  const [discounts, setDiscounts] = useState([]);
  const [msg, setMsg] = useState('');

  const [newTpl, setNewTpl] = useState({ name: '', planType: 'MONTHLY', monthsCount: 10, description: '' });
  const [applyForm, setApplyForm] = useState({
    targetMode: 'PARENT',
    parentId: '',
    grade: 'الخامس الابتدائي',
    feePlanId: '',
    totalAmount: '',
    startDate: new Date().toISOString().slice(0, 10),
    changeNote: '',
  });

  const loadAll = () => {
    api.get('/admin/fee-plans').then((r) => setPlans(r.data.plans)).catch(console.error);
    api.get('/admin/parents').then((r) => setParents(r.data.parents)).catch(console.error);
    api.get('/admin/discounts').then((r) => setDiscounts(r.data.discounts)).catch(console.error);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const createTemplate = async (e) => {
    e.preventDefault();
    await api.post('/admin/fee-plans', newTpl);
    setNewTpl({ name: '', planType: 'MONTHLY', monthsCount: 10, description: '' });
    setMsg('تم حفظ قالب الخطة بنجاح');
    loadAll();
  };

  const applyPlan = async (e) => {
    e.preventDefault();
    const res = await api.post('/admin/fee-plans/apply', {
      parentId: applyForm.targetMode === 'PARENT' ? applyForm.parentId : undefined,
      grade: applyForm.targetMode === 'GRADE' ? applyForm.grade : undefined,
      feePlanId: applyForm.feePlanId,
      totalAmount: applyForm.totalAmount,
      startDate: applyForm.startDate,
      changeNote: applyForm.changeNote,
    });
    setMsg(res.data.message);
    loadAll();
  };

  return (
    <div className="space-y-6">
      {msg && <div className="p-3 rounded-xl bg-[#00B4D8] text-white font-bold text-sm">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Create Plan Template */}
        <form onSubmit={createTemplate} className="floria-card p-5 space-y-3">
          <h3 className="font-extrabold text-base flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-[#00B4D8]" />
            إنشاء قالب خطة أقساط
          </h3>
          <input
            required
            placeholder="اسم القالب (مثلاً: خطة 8 أشهر)"
            value={newTpl.name}
            onChange={(e) => setNewTpl({ ...newTpl, name: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newTpl.planType}
              onChange={(e) => setNewTpl({ ...newTpl, planType: e.target.value })}
              className="px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
            >
              <option value="MONTHLY">شهري</option>
              <option value="CUSTOM_INSTALLMENTS">دفعات مخصصة</option>
              <option value="FULL_PAYMENT">مدفوع كامل</option>
            </select>
            <input
              type="number"
              min="1"
              placeholder="عدد الأشهر / الدفعات"
              value={newTpl.monthsCount}
              onChange={(e) => setNewTpl({ ...newTpl, monthsCount: e.target.value })}
              className="px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
            />
          </div>
          <input
            placeholder="وصف مختصر"
            value={newTpl.description}
            onChange={(e) => setNewTpl({ ...newTpl, description: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
          />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#00B4D8] text-white font-bold text-sm">
            حفظ القالب
          </button>
        </form>

        {/* Apply Plan to Parent or Grade */}
        <form onSubmit={applyPlan} className="floria-card p-5 space-y-3">
          <h3 className="font-extrabold text-base flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#0096B7]" />
            تطبيق خطة على ولي أمر أو صف كامل
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={applyForm.targetMode}
              onChange={(e) => setApplyForm({ ...applyForm, targetMode: e.target.value })}
              className="px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
            >
              <option value="PARENT">ولي أمر محدد</option>
              <option value="GRADE">صف دراسي كامل</option>
            </select>
            {applyForm.targetMode === 'PARENT' ? (
              <select
                required
                value={applyForm.parentId}
                onChange={(e) => setApplyForm({ ...applyForm, parentId: e.target.value })}
                className="px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
              >
                <option value="">اختر ولي الأمر</option>
                {parents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.username})
                  </option>
                ))}
              </select>
            ) : (
              <input
                required
                placeholder="اسم الصف (مثلاً: الخامس الابتدائي)"
                value={applyForm.grade}
                onChange={(e) => setApplyForm({ ...applyForm, grade: e.target.value })}
                className="px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
              />
            )}
          </div>
          <select
            required
            value={applyForm.feePlanId}
            onChange={(e) => setApplyForm({ ...applyForm, feePlanId: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
          >
            <option value="">اختر قالب الخطة</option>
            {plans.map((pl) => (
              <option key={pl.id} value={pl.id}>
                {pl.name} ({pl.planType})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              required
              placeholder="إجمالي المبلغ"
              value={applyForm.totalAmount}
              onChange={(e) => setApplyForm({ ...applyForm, totalAmount: e.target.value })}
              className="px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
            />
            <input
              type="date"
              required
              value={applyForm.startDate}
              onChange={(e) => setApplyForm({ ...applyForm, startDate: e.target.value })}
              className="px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
            />
          </div>
          <input
            placeholder="ملاحظة التغيير (اختياري)"
            value={applyForm.changeNote}
            onChange={(e) => setApplyForm({ ...applyForm, changeNote: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
          />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#2BB673] text-white font-bold text-sm">
            تطبيق الخطة وتوليد الأقساط
          </button>
        </form>
      </div>

      {/* Discounts Log */}
      <div className="floria-card overflow-hidden">
        <div className="p-4 border-b font-extrabold flex items-center gap-2">
          <Percent className="w-5 h-5 text-[#FFD60A]" />
          سجل الخصومات الممنوحة
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="bg-[#F4FBFD] dark:bg-slate-800">
              <tr>
                <th className="p-3">التاريخ</th>
                <th className="p-3">ولي الأمر</th>
                <th className="p-3">الفئة</th>
                <th className="p-3">القيمة المطبقة</th>
                <th className="p-3">السبب</th>
                <th className="p-3">بواسطة</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {discounts.map((d) => (
                <tr key={d.id}>
                  <td className="p-3 num-en">{formatDateEn(d.createdAt)}</td>
                  <td className="p-3 font-bold">{d.parent?.fullName}</td>
                  <td className="p-3">{d.category}</td>
                  <td className="p-3 text-[#2BB673] font-bold num-en">{formatMoney(d.appliedAmount, currency)}</td>
                  <td className="p-3">{d.reason || '-'}</td>
                  <td className="p-3">{d.addedBy?.fullName || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
