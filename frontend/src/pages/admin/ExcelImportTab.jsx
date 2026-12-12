import { useEffect, useState } from 'react';
import { FileSpreadsheet, Download, Upload, CheckCircle2, AlertTriangle } from 'lucide-react';
import api from '../../lib/api';
import { formatDateEn } from '../../lib/format';

export default function ExcelImportTab() {
  const [importType, setImportType] = useState('PARENTS');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [report, setReport] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadLogs = () => {
    api.get('/admin/excel/logs').then((res) => setLogs(res.data.logs)).catch(console.error);
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const downloadTemplate = async (type) => {
    const res = await api.get(`/admin/excel/template/${type}`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement('a');
    a.href = url;
    a.download = `floria_${type.toLowerCase()}_template.xlsx`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handlePreview = async () => {
    if (!file) return;
    setLoading(true);
    setReport(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('importType', importType);
      const res = await api.post('/admin/excel/preview', fd);
      setPreview(res.data);
    } catch (err) {
      alert(err.response?.data?.message || 'تعذر قراءة الملف');
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('importType', importType);
      const res = await api.post('/admin/excel/commit', fd);
      setReport(res.data);
      setPreview(null);
      loadLogs();
    } catch (err) {
      alert(err.response?.data?.message || 'فشل الاستيراد');
    } finally {
      setLoading(false);
    }
  };

  const exportCredentialsCsv = (creds) => {
    const header = 'fullName,username,temporaryPassword\n';
    const rows = creds.map((c) => `"${c.fullName}","${c.username}","${c.temporaryPassword}"`).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'floria_parent_credentials.csv';
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="floria-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-extrabold text-lg flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#00B4D8]" />
            رفع واستيراد ملفات Excel
          </h3>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => downloadTemplate('PARENTS')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#E0F7FC] text-[#007A99] text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              نموذج أولياء الأمور
            </button>
            <button
              onClick={() => downloadTemplate('INSTALLMENTS')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#E0F7FC] text-[#007A99] text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              نموذج الأقساط
            </button>
            <button
              onClick={() => downloadTemplate('PAYMENTS')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#E0F7FC] text-[#007A99] text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              نموذج الدفعات
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-bold mb-1">نوع الملف</label>
            <select
              value={importType}
              onChange={(e) => {
                setImportType(e.target.value);
                setPreview(null);
              }}
              className="w-full px-3 py-2.5 rounded-xl border text-sm dark:bg-slate-900"
            >
              <option value="PARENTS">1. ملف حسابات أولياء الأمور</option>
              <option value="INSTALLMENTS">2. ملف تقارير الأقساط</option>
              <option value="PAYMENTS">3. ملف الدفعات</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">ملف Excel (.xlsx)</label>
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setPreview(null);
                setReport(null);
              }}
              className="w-full text-xs file:ml-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-[#00B4D8] file:text-white file:font-bold"
            />
          </div>

          <button
            onClick={handlePreview}
            disabled={!file || loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0096B7] text-white font-bold text-sm disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            {loading ? 'جاري الفحص...' : 'معاينة البيانات'}
          </button>
        </div>
      </div>

      {/* Preview Table */}
      {preview && (
        <div className="floria-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-sm">
              <span>إجمالي الصفوف: <strong className="num-en">{preview.totalRows}</strong></span>
              <span className="text-[#2BB673]">صالح: <strong className="num-en">{preview.validCount}</strong></span>
              <span className="text-[#E5484D]">أخطاء: <strong className="num-en">{preview.errorCount}</strong></span>
            </div>
            <button
              onClick={handleCommit}
              disabled={loading || preview.validCount === 0}
              className="px-5 py-2 rounded-xl bg-[#2BB673] text-white font-bold text-sm disabled:opacity-50"
            >
              تأكيد الاستيراد ({preview.validCount} صف)
            </button>
          </div>

          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs text-right">
              <thead className="bg-[#F4FBFD] dark:bg-slate-800">
                <tr>
                  <th className="p-2">الصف #</th>
                  <th className="p-2">الحالة</th>
                  <th className="p-2">البيانات</th>
                  <th className="p-2">الأخطاء</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {preview.rows.map((r) => (
                  <tr key={r.rowNumber} className={!r.valid ? 'bg-red-50/70 dark:bg-red-950/20' : ''}>
                    <td className="p-2 num-en font-bold">{r.rowNumber}</td>
                    <td className="p-2">
                      {r.valid ? (
                        <span className="text-[#2BB673] font-bold">صالح</span>
                      ) : (
                        <span className="text-[#E5484D] font-bold">خطأ</span>
                      )}
                    </td>
                    <td className="p-2 font-mono text-[11px]">{JSON.stringify(r.data)}</td>
                    <td className="p-2 text-[#E5484D] font-bold">{r.errors.join('، ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Post-import Report */}
      {report && (
        <div className="floria-card p-5 border-2 border-[#2BB673] space-y-3">
          <div className="flex items-center gap-2 text-[#2BB673] font-extrabold">
            <CheckCircle2 className="w-5 h-5" />
            تقرير نتيجة الاستيراد
          </div>
          <p className="text-sm">
            تم استيراد <strong className="text-[#2BB673] num-en">{report.successCount}</strong> صف بنجاح، وفشل{' '}
            <strong className="text-[#E5484D] num-en">{report.failedCount}</strong> صف.
          </p>
          {report.exportedCredentials?.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-[#FFD60A] flex items-center justify-between">
              <span className="text-xs font-bold">
                تم إنشاء {report.exportedCredentials.length} حساب جديد — يمكنك تصدير بيانات الدخول لمرة واحدة الآن:
              </span>
              <button
                onClick={() => exportCredentialsCsv(report.exportedCredentials)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
              >
                تصدير بيانات الدخول (CSV)
              </button>
            </div>
          )}
          {report.failedRows?.length > 0 && (
            <div className="text-xs text-[#E5484D] space-y-1">
              {report.failedRows.map((f, i) => (
                <div key={i} className="flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  صف {f.rowNumber}: {f.errors.join('، ')}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Import Logs */}
      <div className="floria-card overflow-hidden">
        <div className="p-4 border-b font-extrabold">سجل عمليات الرفع</div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="bg-[#F4FBFD] dark:bg-slate-800">
              <tr>
                <th className="p-3">التاريخ</th>
                <th className="p-3">الموظف</th>
                <th className="p-3">النوع</th>
                <th className="p-3">الملف</th>
                <th className="p-3">الناجحة</th>
                <th className="p-3">الفاشلة</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="p-3 num-en">{formatDateEn(l.createdAt)}</td>
                  <td className="p-3">{l.user?.fullName}</td>
                  <td className="p-3 font-bold">{l.importType}</td>
                  <td className="p-3">{l.fileName}</td>
                  <td className="p-3 text-[#2BB673] font-bold num-en">{l.successCount}</td>
                  <td className="p-3 text-[#E5484D] font-bold num-en">{l.failedCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
