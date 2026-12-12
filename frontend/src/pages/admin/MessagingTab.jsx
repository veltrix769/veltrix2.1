import { useEffect, useState } from 'react';
import { Send, RefreshCw, Eye } from 'lucide-react';
import api from '../../lib/api';
import { formatDateEn } from '../../lib/format';

export default function MessagingTab() {
  const [templates, setTemplates] = useState([]);
  const [logs, setLogs] = useState([]);
  const [targetType, setTargetType] = useState('OVERDUE');
  const [grade, setGrade] = useState('');
  const [body, setBody] = useState(
    'السيد/ة {اسم_ولي_الأمر} المحترم، تذكير بقسط التلميذ {اسم_التلميذ} رقم {رقم_القسط} بمبلغ {المبلغ} د.ع المستحق بتاريخ {التاريخ}. {رابط_الفاتورة}'
  );
  const [previewList, setPreviewList] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');

  const loadData = () => {
    api.get('/admin/messages/templates').then((r) => setTemplates(r.data.templates)).catch(console.error);
    api.get('/admin/messages/logs').then((r) => setLogs(r.data.logs)).catch(console.error);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handlePreview = async () => {
    const res = await api.post('/admin/messages/bulk-preview', {
      targetType,
      grade,
      templateBody: body,
    });
    setPreviewList(res.data.recipients);
  };

  const handleBulkSend = async () => {
    if (!previewList?.length) return;
    const res = await api.post('/admin/messages/bulk-send', {
      recipients: previewList,
      channel: 'WHATSAPP',
    });
    setStatusMsg(`تم الإرسال: ${res.data.sent} | متخطى (Rate limit/بدون هاتف): ${res.data.skipped} | فشل: ${res.data.failed}`);
    setPreviewList(null);
    loadData();
  };

  const handleResend = async (logId) => {
    await api.post(`/admin/messages/resend/${logId}`);
    setStatusMsg('تمت إعادة إرسال الرسالة');
    loadData();
  };

  return (
    <div className="space-y-6">
      {statusMsg && <div className="p-3 rounded-xl bg-[#00B4D8] text-white text-sm font-bold">{statusMsg}</div>}

      {/* Bulk Messaging */}
      <div className="floria-card p-5 space-y-4">
        <h3 className="font-extrabold text-base flex items-center gap-2">
          <Send className="w-5 h-5 text-[#00B4D8]" />
          إرسال تذكيرات جماعية (WhatsApp / SMS)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <select
            value={targetType}
            onChange={(e) => setTargetType(e.target.value)}
            className="px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
          >
            <option value="OVERDUE">جميع المتأخرين عن السداد</option>
            <option value="ALL">مجموعة مفلترة (حسب الصف)</option>
          </select>
          <input
            placeholder="تصفية حسب الصف (اختياري)"
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            className="px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
          />
        </div>
        <div>
          <div className="text-xs text-[#5C6770] mb-1">
            المتغيرات المتاحة: {'{اسم_ولي_الأمر}'} {'{اسم_التلميذ}'} {'{رقم_القسط}'} {'{المبلغ}'} {'{التاريخ}'}{' '}
            {'{رابط_الفاتورة}'}
          </div>
          <textarea
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border text-sm dark:bg-slate-900"
          />
        </div>
        <div className="flex gap-2">
          <button
            onClick={handlePreview}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0096B7] text-white text-sm font-bold"
          >
            <Eye className="w-4 h-4" />
            معاينة المستلمين والرسالة
          </button>
          {templates.length > 0 && (
            <button
              onClick={() => setBody(templates[0].body)}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
            >
              استخدام قالب التذكير الافتراضي
            </button>
          )}
        </div>

        {previewList && (
          <div className="p-4 rounded-xl bg-[#F4FBFD] dark:bg-slate-800 space-y-3 border">
            <div className="flex items-center justify-between">
              <strong className="text-sm">عدد المستلمين: {previewList.length}</strong>
              <button
                onClick={handleBulkSend}
                disabled={previewList.length === 0}
                className="px-4 py-2 rounded-xl bg-[#2BB673] text-white text-sm font-bold disabled:opacity-50"
              >
                تأكيد الإرسال الجماعي
              </button>
            </div>
            <div className="max-h-48 overflow-y-auto space-y-2 text-xs">
              {previewList.map((r) => (
                <div key={r.parentId} className="p-2 bg-white dark:bg-slate-900 rounded-lg border">
                  <strong>{r.fullName}</strong> (<span className="num-en">{r.phone || 'بدون هاتف'}</span>):{' '}
                  {r.previewText}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Message Logs */}
      <div className="floria-card overflow-hidden">
        <div className="p-4 border-b font-extrabold">سجل الرسائل المرسلة</div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="bg-[#F4FBFD] dark:bg-slate-800">
              <tr>
                <th className="p-3">التاريخ</th>
                <th className="p-3">ولي الأمر</th>
                <th className="p-3">الهاتف</th>
                <th className="p-3">القناة / المزود</th>
                <th className="p-3">الحالة</th>
                <th className="p-3">إعادة</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="p-3 num-en">{formatDateEn(l.sentAt)}</td>
                  <td className="p-3 font-bold">{l.parent?.fullName}</td>
                  <td className="p-3 num-en">{l.phone}</td>
                  <td className="p-3">{l.channel} ({l.provider})</td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        l.status === 'FAILED' ? 'bg-red-50 text-[#E5484D]' : 'bg-emerald-50 text-[#2BB673]'
                      }`}
                    >
                      {l.status === 'SENT' ? 'أُرسلت' : l.status === 'READ' ? 'قُرئت' : 'فشلت'}
                    </span>
                  </td>
                  <td className="p-3">
                    <button
                      onClick={() => handleResend(l.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200"
                    >
                      <RefreshCw className="w-3 h-3" />
                      إعادة
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
