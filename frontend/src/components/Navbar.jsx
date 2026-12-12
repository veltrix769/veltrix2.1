import { LogOut, Moon, Sun, Coins, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Link } from 'react-router-dom';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { dark, toggleDark, currency, toggleCurrency } = useTheme();

  const roleLabels = {
    ADMIN: 'مدير النظام',
    ACCOUNTANT: 'المحاسب المالي',
    PARENT: 'ولي الأمر',
  };

  return (
    <header className="no-print sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-cyan-100 dark:border-slate-800 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/logo.svg"
            alt="شعار مدارس فلوريا الأهلية"
            className="w-11 h-11 rounded-full object-contain bg-cyan-50 p-0.5 border border-cyan-200"
          />
          <div>
            <h1 className="text-sm sm:text-base font-extrabold text-[#007A99] dark:text-[#00B4D8] leading-tight">
              مدارس فلوريا الأهلية
            </h1>
            <p className="text-[11px] text-[#5C6770] dark:text-slate-400">
              بوابة أولياء الأمور • Floria Private Schools
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={toggleCurrency}
            title="تبديل العملة"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-[#E0F7FC] text-[#007A99] hover:bg-cyan-100 dark:bg-slate-800 dark:text-cyan-300 transition"
          >
            <Coins className="w-4 h-4" />
            <span className="num-en">{currency}</span>
          </button>

          <button
            onClick={toggleDark}
            title={dark ? 'الوضع النهاري' : 'الوضع الليلي'}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-amber-300 hover:bg-slate-200 transition"
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user && (
            <>
              <div className="hidden md:flex flex-col items-end text-xs">
                <span className="font-bold text-[#1B1B1B] dark:text-white">{user.fullName}</span>
                <span className="text-[11px] text-[#0096B7] dark:text-cyan-400 font-semibold">
                  {roleLabels[user.role] || user.role}
                </span>
              </div>

              <Link
                to="/change-password"
                title="تغيير كلمة السر"
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-[#0096B7] transition"
              >
                <KeyRound className="w-4 h-4" />
              </Link>

              <button
                onClick={logout}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-red-50 text-[#E5484D] hover:bg-red-100 dark:bg-red-950/40 dark:text-red-400 transition"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">خروج</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
