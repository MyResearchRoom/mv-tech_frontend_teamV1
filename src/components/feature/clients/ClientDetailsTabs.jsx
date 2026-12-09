import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

import ClientOverviewTab from './tabs/ClientOverviewTab';
import ClientProjectsTab from './tabs/ClientProjectsTab';
import ClientQuotationTab from './tabs/ClientQuotationTab';
import ClientPurchaseOrderTab from './tabs/ClientPurchaseOrderTab';
import ClientSalesOrdersTab from './tabs/ClientSalesOrdersTab';
import ClientDocumentsTab from './tabs/ClientDocumentsTab';
import ClientActivityTab from './tabs/ClientActivityTab';

const tabs = [
  'Overview',
  'Projects / Sites',
  'Approved Quotations',
  'Purchase Order',
  'Sales Orders',
  'Documents',
  'Activity Timeline',
];

// Same tab bar as ProspectDetailsTabs (dropdown on mobile, tabs from md up).
export default function ClientDetailsTabs({
  client,
  salesOrders,
  documents,
  onDocumentsChange,
  notify,
}) {
  const [activeTab, setActiveTab] = useState('Overview');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setIsDropdownOpen(false);
  };

  return (
    <div>
      <div className="relative border-t border-slate-200 px-4 pt-3 pb-1 md:hidden">
        <button
          type="button"
          onClick={() => setIsDropdownOpen((prev) => !prev)}
          className={`flex w-full items-center justify-between rounded-lg px-4 py-2 text-sm font-semibold transition ${
            isDropdownOpen ? 'border border-blue-500 bg-blue-50 text-blue-700' : 'border-2 border-blue-500 bg-white text-slate-700'
          }`}
          aria-expanded={isDropdownOpen}
        >
          <span>{activeTab}</span>
          {isDropdownOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {isDropdownOpen && (
          <div className="absolute left-4 right-4 top-full z-30 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
            {tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => handleTabChange(tab)}
                className={`block w-full px-4 py-3 text-left text-sm transition ${
                  activeTab === tab ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="hidden gap-1 overflow-x-auto border-t border-slate-200 px-4 pt-1 sm:px-6 md:flex">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => handleTabChange(tab)}
            className={`shrink-0 border-b-2 px-4 py-3 text-sm font-medium transition ${
              activeTab === tab
                ? 'rounded-lg border-blue-600 bg-blue-50 text-blue-600'
                : 'border-transparent text-slate-500 hover:rounded-lg hover:bg-slate-100 hover:text-slate-800'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="p-3 md:p-4">
        {activeTab === 'Overview' ? (
          <ClientOverviewTab client={client} />
        ) : activeTab === 'Projects / Sites' ? (
          <ClientProjectsTab client={client} />
        ) : activeTab === 'Approved Quotations' ? (
          <ClientQuotationTab client={client} />
        ) : activeTab === 'Purchase Order' ? (
          <ClientPurchaseOrderTab client={client} />
        ) : activeTab === 'Sales Orders' ? (
          <ClientSalesOrdersTab client={client} salesOrders={salesOrders} />
        ) : activeTab === 'Documents' ? (
          <ClientDocumentsTab
            client={client}
            documents={documents}
            onChange={onDocumentsChange}
            notify={notify}
          />
        ) : (
          <ClientActivityTab client={client} />
        )}
      </div>
    </div>
  );
}
