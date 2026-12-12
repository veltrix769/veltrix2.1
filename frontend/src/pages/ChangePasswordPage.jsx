import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, ShieldCheck } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';

export default function ChangePasswordPage() {
  const { user, markPasswordChanged } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      return setError('يجب أن تكون كلمة السر الجديدة 6 أحرف على الأقل');
    }
    if (newPassword !== confirmPassword) {
      return setError('كلمة السر الجديدة وتأكيدها غير متطابقين');
    }

    setLoading(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      markPasswordChanged();
      setSuccess('تم تغيير كلمة السر بنجاح! جاري تحويلك...');
      setTimeout(() => {
        navigate(user?.role === 'PARENT' ? '/parent' : '/admin');
      }, 1000);
    } catch (err) {
      setError(err.response?.data?.message || 'حدث خطأ أثناء تغيير كلمة السر');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4FBFD] dark:bg-slate-950">
      <Navbar />
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="floria-card p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-11 h-11 rounded-2xl bg-[#E0F7FC] text-[#0096B7] flex items-center justify-center">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#1B1B1B] dark:text-white">
                تغيير كلمة السر
              </h2>
              {user?.mustChangePassword && (
                <p className="text-xs text-[#F59E0B] font-semibold">
                  مطلوب تغيير كلمة السر الافتراضية عند أول دخول
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 text-[#E5484D] text-sm font-medium">
              {error}
            </div>
          )}
          {success && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 text-[#2BB673] text-sm font-medium flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-bold mb-1">كلمة السر الحالية</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">كلمة السر الجديدة</label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">تأكيد كلمة السر الجديدة</label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-[#00B4D8] hover:bg-[#0096B7] text-white font-bold text-sm transition"
            >
              {loading ? 'جاري الحفظ...' : 'حفظ كلمة السر الجديدة'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
