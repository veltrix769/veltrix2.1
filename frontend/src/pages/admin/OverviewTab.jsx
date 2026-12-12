import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { Wallet, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import api from '../../lib/api';
import { useTheme } from '../../context/ThemeContext';
import { formatMoney } from '../../lib/format';

export default function OverviewTab() {
  const [data, setData] = useState(null);
  const { currency } = useTheme();

  useEffect(() => {
    api.get('/admin/dashboard').then((res) => setData(res.data)).catch(console.error);
  }, []);

  if (!data) {
    return <div className="floria-card p-8 text-center text-[#5C6770]">جاري تحميل الإحصائيات...</div>;
  }

  const { kpis, statusDistribution, monthlyCollection } = data;

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="floria-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs sm:text-sm font-bold text-[#5C6770]">إجمالي المستحق</span>
            <div className="w-9 h-9 rounded-xl bg-[#E0F7FC] text-[#0096B7] flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <p className="text-lg sm:text-2xl font-extrabold num-en">{formatMoney(kpis.totalDue, currency)}</p>
        </div>

        <div className="floria-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs sm:text-sm font-bold text-[#5C6770]">إجمالي المحصّل</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#2BB673] flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <p className="text-lg sm:text-2xl font-extrabold text-[#2BB673] num-en">
            {formatMoney(kpis.totalCollected, currency)}
          </p>
        </div>

        <div className="floria-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs sm:text-sm font-bold text-[#5C6770]">إجمالي المتبقي</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-[#F59E0B] flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <p className="text-lg sm:text-2xl font-extrabold text-[#F59E0B] num-en">
            {formatMoney(kpis.totalRemaining, currency)}
          </p>
        </div>

        <div className="floria-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs sm:text-sm font-bold text-[#5C6770]">عدد المتأخرين</span>
            <div className="w-9 h-9 rounded-xl bg-red-50 text-[#E5484D] flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
          </div>
          <p className="text-lg sm:text-2xl font-extrabold text-[#E5484D] num-en">
            {kpis.overdueParentsCount} <span className="text-xs font-normal text-[#5C6770]">ولي أمر</span>
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="floria-card p-5">
          <h3 className="font-extrabold text-base mb-4">التحصيل الشهري</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyCollection}>
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip formatter={(val) => formatMoney(val, currency)} />
                <Bar dataKey="amount" name="المبلغ المحصّل" fill="#00B4D8" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="floria-card p-5">
          <h3 className="font-extrabold text-base mb-4">توزيع حالات الأقساط</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={90}
                  paddingAngle={4}
                >
                  {statusDistribution.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
