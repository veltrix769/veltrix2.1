import { useEffect, useState } from 'react';
import { Settings, RefreshCw, Database, Shield } from 'lucide-react';
import api from '../../lib/api';
import { formatDateEn } from '../../lib/format';

export default function SettingsSyncTab() {
  const [settings, setSettings] = useState({});
  const [syncLogs, setSyncLogs] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [msg, setMsg] = useState('');

  const loadAll = () => {
    api.get('/admin/settings').then((r) => setSettings(r.data.settings)).catch(console.error);
    api.get('/admin/sync/logs').then((r) => setSyncLogs(r.data.logs)).catch(console.error);
    api.get('/admin/audit-logs').then((r) => setAuditLogs(r.data.logs)).catch(console.error);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveSettings = async (e) => {
    e.preventDefault();
    await api.put('/admin/settings', { settings });
    setMsg('تم حفظ الإعدادات بنجاح');
  };

  const runSyncNow = async () => {
    await api.post('/admin/sync/run');
    setMsg('تم تنفيذ المزامنة');
    loadAll();
  };

  const retrySync = async (id) => {
    await api.post(`/admin/sync/retry/${id}`);
    setMsg('تمت إعادة محاولة المزامنة');
    loadAll();
  };

  const runBackup = async () => {
    const res = await api.post('/admin/backup');
    setMsg(`تم إنشاء النسخة الاحتياطية: ${res.data.fileName}`);
  };

  return (
    <div className="space-y-6">
      {msg && <div className="p-3 rounded-xl bg-[#00B4D8] text-white font-bold text-sm">{msg}</div>}

      {/* Integration & Messaging Settings */}
      <form onSubmit={saveSettings} className="floria-card p-5 space-y-4">
        <h3 className="font-extrabold text-base flex items-center gap-2">
          <Settings className="w-5 h-5 text-[#00B4D8]" />
          إعدادات الربط المحاسبي ومزود الرسائل
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-bold mb-1">رابط API النظام المحاسبي</label>
            <input
              value={settings.accounting_api_url || ''}
              onChange={(e) => setSettings({ ...settings, accounting_api_url: e.target.value })}
              placeholder="https://accounting.school.iq/api/payments"
              className="w-full px-3 py-2 rounded-xl border dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">مفتاح API النظام المحاسبي</label>
            <input
              type="password"
              value={settings.accounting_api_key || ''}
              onChange={(e) => setSettings({ ...settings, accounting_api_key: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">تفعيل المزامنة الدورية</label>
            <select
              value={settings.accounting_sync_enabled || 'false'}
              onChange={(e) => setSettings({ ...settings, accounting_sync_enabled: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border dark:bg-slate-900"
            >
              <option value="false">معطّل (يدوي / إكسل فقط)</option>
              <option value="true">مفعّل</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">مزوّد الرسائل</label>
            <select
              value={settings.messaging_provider || 'mock'}
              onChange={(e) => setSettings({ ...settings, messaging_provider: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border dark:bg-slate-900"
            >
              <option value="mock">تجريبي (Mock Console)</option>
              <option value="whatsapp_business">WhatsApp Business API</option>
              <option value="ultramsg">UltraMsg (WhatsApp)</option>
              <option value="twilio">Twilio (WhatsApp / SMS)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">التذكير التلقائي للمتأخرين</label>
            <select
              value={settings.auto_reminder_enabled || 'false'}
              onChange={(e) => setSettings({ ...settings, auto_reminder_enabled: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border dark:bg-slate-900"
            >
              <option value="false">معطّل</option>
              <option value="true">مفعّل</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">عدد أيام التأخير قبل التذكير التلقائي</label>
            <input
              type="number"
              value={settings.auto_reminder_days || '3'}
              onChange={(e) => setSettings({ ...settings, auto_reminder_days: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border dark:bg-slate-900"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="submit" className="px-5 py-2 rounded-xl bg-[#00B4D8] text-white font-bold text-sm">
            حفظ الإعدادات
          </button>
          <button
            type="button"
            onClick={runSyncNow}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0096B7] text-white font-bold text-sm"
          >
            <RefreshCw className="w-4 h-4" />
            تشغيل المزامنة الآن
          </button>
          <button
            type="button"
            onClick={runBackup}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 text-white font-bold text-sm"
          >
            <Database className="w-4 h-4" />
            نسخ احتياطي فوري
          </button>
        </div>
      </form>

      {/* Sync Logs */}
      <div className="floria-card overflow-hidden">
        <div className="p-4 border-b font-extrabold">سجل المزامنة مع النظام المحاسبي</div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="bg-[#F4FBFD] dark:bg-slate-800">
              <tr>
                <th className="p-3">التاريخ</th>
                <th className="p-3">المصدر</th>
                <th className="p-3">الحالة</th>
                <th className="p-3">المعالجة / الجديدة</th>
                <th className="p-3">التفاصيل</th>
                <th className="p-3">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {syncLogs.map((l) => (
                <tr key={l.id}>
                  <td className="p-3 num-en">{formatDateEn(l.createdAt)}</td>
                  <td className="p-3">{l.source}</td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        l.status === 'SUCCESS' ? 'bg-emerald-50 text-[#2BB673]' : 'bg-red-50 text-[#E5484D]'
                      }`}
                    >
                      {l.status === 'SUCCESS' ? 'نجاح' : 'فشل'}
                    </span>
                  </td>
                  <td className="p-3 num-en">
                    {l.recordsProcessed} / {l.recordsCreated}
                  </td>
                  <td className="p-3 text-[#E5484D]">{l.errorMessage || '-'}</td>
                  <td className="p-3">
                    <button
                      onClick={() => retrySync(l.id)}
                      className="px-2.5 py-1 rounded-lg bg-[#E0F7FC] text-[#007A99] font-bold"
                    >
                      إعادة المحاولة
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="floria-card overflow-hidden">
        <div className="p-4 border-b font-extrabold flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#0096B7]" />
          سجل التدقيق الأمني (Audit Log)
        </div>
        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-xs text-right">
            <thead className="bg-[#F4FBFD] dark:bg-slate-800">
              <tr>
                <th className="p-3">التاريخ</th>
                <th className="p-3">المستخدم</th>
                <th className="p-3">العملية</th>
                <th className="p-3">الكيان</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {auditLogs.map((a) => (
                <tr key={a.id}>
                  <td className="p-3 num-en">{formatDateEn(a.createdAt)}</td>
                  <td className="p-3">{a.user?.fullName || 'النظام'}</td>
                  <td className="p-3 font-bold">{a.action}</td>
                  <td className="p-3">{a.entity} #{a.entityId || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
