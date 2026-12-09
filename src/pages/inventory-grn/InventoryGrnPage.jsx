import { useState } from 'react';

import InventoryTab from '@/components/feature/inventory-grn/InventoryTab';
import StocksTab from '@/components/feature/inventory-grn/StocksTab';
import ItemMasterTab from '@/components/feature/inventory-grn/ItemMasterTab';
import { cn } from '@/utils/helpers';
import { Boxes, ClipboardList, Package } from 'lucide-react';
import StockDetailsPage from '@/components/feature/inventory-grn/StockDetailsPage';

const inventoryTabs = [
  { value: 'itemMaster', label: 'Item Master', icon: Package },
  { value: 'inventory', label: 'Inventory', icon: Boxes },
  { value: 'stocks', label: 'Stocks', icon: ClipboardList },
];

export default function InventoryGrnPage() {
  const [activeTab, setActiveTab] = useState('itemMaster');

  const [selectedInventoryItem, setSelectedInventoryItem] = useState(null);

  if (selectedInventoryItem) {
    return (
      <StockDetailsPage
        inventoryItem={selectedInventoryItem}
        onBack={() => setSelectedInventoryItem(null)}
      />
    );
  }

  const renderTabContent = () => {
    switch (activeTab) {
      case 'itemMaster':
        return <ItemMasterTab />;

      case 'inventory':
        return <InventoryTab />;

      case 'stocks':
        return (
          <StocksTab
            onViewDetails={(stock) => {
              const item = {
                id: stock.itemId,
                itemCode: `ITM-${String(stock.itemId).padStart(3, '0')}`,
                itemName: stock.itemName,
                company: stock.company,
                category: 'Safety Sensors',
                itemGroup: 'Detection Devices',
                unit: 'Nos',
                reorderLevel: 10,
                currentStock: 50,
              };

              setSelectedInventoryItem(item);
            }}
          />
        );

      default:
        return null;
    }
  };

  return (
    <section className="w-full space-y-5 pb-6">
      {/* Page Header */}
      <header>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-600">
            Inventory Management
          </p>

          <h1 className="mt-1 text-lg font-semibold text-slate-900 md:text-xl lg:text-2xl">
            Inventory & Stocks
          </h1>

          <p className=" text-xs text-slate-500 sm:text-sm">
            Manage item master, inventory items, stock entries and available quantities.
          </p>
        </div>
      </header>


      <div className="hidden md:block">
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
          <div className="flex min-w-max gap-1" role="tablist" aria-label="Inventory sections">
          {inventoryTabs.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={activeTab === value}
              onClick={() => setActiveTab(value)}
              className={cn('inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold transition-all duration-200', activeTab === value ? 'border-blue-200 bg-blue-50 text-blue-800 shadow-sm ring-1 ring-blue-100' : 'border-transparent text-slate-500 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-700')}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
          </div>
        </div>
      </div>


      <div className="md:hidden">
        <label
          htmlFor="inventory-subtab"
          className="mb-2 block text-xs font-semibold text-slate-600"
        >
          Select Inventory Section
        </label>

        <select
          id="inventory-subtab"
          value={activeTab}
          onChange={(e) => setActiveTab(e.target.value)}
          className={`w-full rounded-lg border-2 border-blue-600 px-3 py-2.5 text-sm text-blue-700 font-semibold bg-blue-50 shadow-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 `}
        >
          {inventoryTabs.map((tab) => (
            <option key={tab.value} value={tab.value} className='py-2'>
              {tab.label}
            </option>
          ))}
        </select>
      </div>

      <div>{renderTabContent()}</div>
    </section>
  );
}