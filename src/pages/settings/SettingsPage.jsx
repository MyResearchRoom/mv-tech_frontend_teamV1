import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import { openAddCompany } from '@/store/slices/uiSlice';
import useAuth from '@/hooks/useAuth';
import { ADMIN_ONLY_SETTINGS_TABS } from '@/constants/accessControl';

import AccessControlTab from '@/components/feature/settings/AccessControlTab';
import CompanyDetailsTab from '@/components/feature/settings/CompanyDetailsTab';
import CompanyListTab from '@/components/feature/settings/CompanyListTab';
import EmployeeManagementTab from '@/components/feature/settings/EmployeeManagementTab';
import SettingsTabNavigation from '@/components/feature/settings/SettingsTabNavigation';
import UserCompanyAccessTab from '@/components/feature/settings/UserCompanyAccessTab';

const settingsTabs = [
  { value: 'list', label: 'Company List' },
  { value: 'details', label: 'Company Details' },
  { value: 'access', label: 'User Company Access' },
  { value: 'employee', label: 'Employee Management' },
  { value: 'control', label: 'Access Control' },
];

export default function SettingsPage() {
  const dispatch = useDispatch();
  const [searchParams] = useSearchParams();
  const { isAdmin } = useAuth();

  const [activeTab, setActiveTab] = useState(
    () => searchParams.get('tab') || 'list'
  );
  const [selectedCompany, setSelectedCompany] = useState(null);

  const visibleSettingsTabs = isAdmin
    ? settingsTabs
    : settingsTabs.filter((tab) => !ADMIN_ONLY_SETTINGS_TABS.includes(tab.value));

  useEffect(() => {
    if (!isAdmin && ADMIN_ONLY_SETTINGS_TABS.includes(activeTab)) {
      setActiveTab('list');
    }
  }, [activeTab, isAdmin]);

  const handleView = (company) => {
    setSelectedCompany(company);
    setActiveTab('details');
  };

  const handleEdit = (company) => {
    setSelectedCompany(company);
    dispatch(openAddCompany(company.id));
  };

  const tabContent = {
    details: (
      <CompanyDetailsTab
        company={selectedCompany}
        onEdit={handleEdit}
      />
    ),
    access: <UserCompanyAccessTab />,
    employee: <EmployeeManagementTab />,
    control: <AccessControlTab />,
  }[activeTab];

  return (
    <section className="w-full pb-6">

      {/* Page Header */}
      <header className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-600">
            Multi-Company ERP
          </p>

          <h1 className="mt-1 text-lg font-semibold text-slate-900 md:text-xl lg:text-2xl">
            Organization Settings
          </h1>

          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Manage companies, employees, user access and organizational permissions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => dispatch(openAddCompany())}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
        >
          <Plus size={17} />
           New Company
        </button>
      </header>

      <div className="hidden md:block mb-5">
        <SettingsTabNavigation
          activeTab={activeTab}
          onChange={setActiveTab}
          isAdmin={isAdmin}
        />
      </div>

      <div className="md:hidden mb-5">
        <label
          htmlFor="settings-subtab"
          className="mb-2 block text-xs font-semibold text-slate-600"
        >
          Select Settings Section
        </label>

        <select
          id="settings-subtab"
          value={activeTab}
          onChange={(e) => setActiveTab(e.target.value)}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 shadow-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
        >
          {visibleSettingsTabs.map((tab) => (
            <option key={tab.value} value={tab.value}>
              {tab.label}
            </option>
          ))}
        </select>
      </div>


      {activeTab === 'list' ? (
        <CompanyListTab
          onView={handleView}
          onEdit={handleEdit}
        />
      ) : tabContent}

    </section>
  );
}