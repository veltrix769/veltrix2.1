import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, User, Sparkles, BookOpen, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(username, password);
      if (user.mustChangePassword) {
        navigate('/change-password');
      } else if (user.role === 'PARENT') {
        navigate('/parent');
      } else {
        navigate('/admin');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'تعذر تسجيل الدخول، يرجى التحقق من البيانات');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 overflow-hidden bg-gradient-to-br from-[#00B4D8] via-[#0096B7] to-[#007A99]">
      {/* Subtle sunflower petals decoration on edges */}
      <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#FFD60A]/20 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-[#FFD60A]/25 blur-2xl" />
      <svg
        className="pointer-events-none absolute top-6 left-6 w-28 h-28 text-[#FFD60A]/25"
        viewBox="0 0 100 100"
        fill="currentColor"
      >
        <ellipse cx="50" cy="18" rx="10" ry="18" />
        <ellipse cx="50" cy="82" rx="10" ry="18" />
        <ellipse cx="18" cy="50" rx="18" ry="10" />
        <ellipse cx="82" cy="50" rx="18" ry="10" />
        <ellipse cx="26" cy="26" rx="10" ry="18" transform="rotate(-45 26 26)" />
        <ellipse cx="74" cy="74" rx="10" ry="18" transform="rotate(-45 74 74)" />
      </svg>
      <svg
        className="pointer-events-none absolute bottom-6 right-6 w-32 h-32 text-[#FFD60A]/20"
        viewBox="0 0 100 100"
        fill="currentColor"
      >
        <ellipse cx="50" cy="18" rx="10" ry="18" />
        <ellipse cx="50" cy="82" rx="10" ry="18" />
        <ellipse cx="18" cy="50" rx="18" ry="10" />
        <ellipse cx="82" cy="50" rx="18" ry="10" />
      </svg>

      {/* Center white rounded card */}
      <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 rounded-[24px] shadow-2xl p-6 sm:p-8 border border-white/40">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="relative mb-3">
            <img
              src="/logo.svg"
              alt="مدارس فلوريا الأهلية"
              className="w-24 h-24 rounded-full object-contain bg-[#F4FBFD] p-1 shadow-md border-2 border-[#FFD60A]"
            />
            <Star className="w-5 h-5 text-[#FFD60A] fill-[#FFD60A] absolute -top-1 -right-1" />
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#1B1B1B] dark:text-white">
            بوابة أولياء الأمور
          </h1>
          <p className="text-sm font-semibold text-[#0096B7] mt-0.5">
            مدارس فلوريا الأهلية • Floria Private Schools
          </p>
          <div className="flex items-center gap-2 mt-2 text-xs text-[#5C6770] dark:text-slate-400">
            <BookOpen className="w-3.5 h-3.5 text-[#00B4D8]" />
            <span>نظام إدارة الأقساط والدفعات المدرسية</span>
            <Sparkles className="w-3.5 h-3.5 text-[#FFD60A]" />
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-[#E5484D] text-sm font-medium text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-[#1B1B1B] dark:text-slate-200 mb-1.5">
              اسم المستخدم
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#5C6770] absolute right-3.5 top-3.5" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="أدخل اسم المستخدم"
                className="w-full pr-10 pl-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4FBFD] dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#00B4D8]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-[#1B1B1B] dark:text-slate-200 mb-1.5">
              كلمة السر
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#5C6770] absolute right-3.5 top-3.5" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="أدخل كلمة السر"
                className="w-full pr-10 pl-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4FBFD] dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#00B4D8]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#00B4D8] to-[#0096B7] hover:from-[#0096B7] hover:to-[#007A99] text-white font-bold text-sm shadow-lg shadow-cyan-500/25 transition disabled:opacity-60"
          >
            {submitting ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول'}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-[#5C6770] dark:text-slate-400">
          في حال نسيان كلمة السر يرجى مراجعة إدارة المدرسة
        </div>
      </div>
    </div>
  );
}
