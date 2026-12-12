import { useState } from 'react';
import { BarChart3, Users, FileSpreadsheet, Layers, MessageSquare, Settings } from 'lucide-react';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import OverviewTab from './admin/OverviewTab';
import ParentsTab from './admin/ParentsTab';
import ExcelImportTab from './admin/ExcelImportTab';
import PlansDiscountsTab from './admin/PlansDiscountsTab';
import MessagingTab from './admin/MessagingTab';
import SettingsSyncTab from './admin/SettingsSyncTab';

export default function AdminDashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const tabs = [
    { id: 'overview', label: 'لوحة التحكم', icon: BarChart3, allowAccountant: true },
    { id: 'parents', label: 'أولياء الأمور', icon: Users, allowAccountant: true },
    { id: 'excel', label: 'استيراد Excel', icon: FileSpreadsheet, allowAccountant: true },
    { id: 'plans', label: 'الخطط والخصومات', icon: Layers, allowAccountant: false },
    { id: 'messages', label: 'الرسائل والتذكير', icon: MessageSquare, allowAccountant: false },
    { id: 'settings', label: 'الربط والإعدادات', icon: Settings, allowAccountant: false },
  ].filter((t) => isAdmin || t.allowAccountant);

  const [activeTab, setActiveTab] = useState(isAdmin ? 'overview' : 'excel');

  return (
    <div className="min-h-screen bg-[#F4FBFD] dark:bg-slate-950 pb-12">
      <Navbar />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Tabs Navigation (Mobile-first scrollable) */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 no-print">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold whitespace-nowrap transition ${
                  active
                    ? 'bg-[#00B4D8] text-white shadow-md shadow-cyan-500/20'
                    : 'bg-white dark:bg-slate-800 text-[#5C6770] dark:text-slate-300 hover:bg-[#E0F7FC] hover:text-[#007A99]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Active Tab Content */}
        {activeTab === 'overview' && <OverviewTab />}
        {activeTab === 'parents' && <ParentsTab />}
        {activeTab === 'excel' && <ExcelImportTab />}
        {activeTab === 'plans' && isAdmin && <PlansDiscountsTab />}
        {activeTab === 'messages' && isAdmin && <MessagingTab />}
        {activeTab === 'settings' && isAdmin && <SettingsSyncTab />}
      </div>
    </div>
  );
}
