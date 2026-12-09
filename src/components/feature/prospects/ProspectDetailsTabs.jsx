import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronUp } from 'lucide-react';

import ProspectOverviewTab from './ProspectOverviewTab';
import ProspectProspectTab from './prospectProjectTab';
import ProspectDocument from './prospectDocument';
import InternalEstimationTab from './ProspectEstimation/InternalEstimationTab';
import ProspectBOQTab from './prospectBOQ/ProspectBOQTab';
import ProspectQuotationTab from './ProspectQuotation/ProspectQuotationTab';


const tabs = [
  'Overview',
  'Project Details',
  'Drawings & Documents',
  'Internal Estimation',
  'BOQ',
  'Quotation',
  'Feedback & Revisions',
  'Activity Timeline',
];

// ?tab=quotation opens a tab from a link (e.g. a client's approved quotation);
// with &quotationId=<id> the Quotation tab opens that quotation.
const TAB_FROM_PARAM = {
  overview: 'Overview',
  project: 'Project Details',
  documents: 'Drawings & Documents',
  estimation: 'Internal Estimation',
  boq: 'BOQ',
  quotation: 'Quotation',
};

export default function ProspectDetailsTabs({ prospect }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = TAB_FROM_PARAM[String(searchParams.get('tab') || '').toLowerCase()];
  const quotationIdParam = Number(searchParams.get('quotationId')) || null;

  const [activeTab, setActiveTab] = useState(tabParam || 'Overview');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // a new link to the same prospect (another quotation) switches the tab too
  useEffect(() => {
    if (tabParam) setActiveTab(tabParam);
  }, [tabParam, quotationIdParam]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setIsDropdownOpen(false);
    // a tab picked by hand: drop the link's tab / quotation from the URL
    if (searchParams.has('tab') || searchParams.has('quotationId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('tab');
      next.delete('quotationId');
      setSearchParams(next, { replace: true });
    }
  };

  return (
    <div>
      <div className="relative border-t border-slate-200 px-4 pt-3 pb-1 md:hidden">
        <button
          type="button"
          onClick={() => setIsDropdownOpen((prev) => !prev)}
          className={`flex w-full items-center justify-between rounded-lg  px-4 py-2 text-sm font-semibold transition ${
            isDropdownOpen
              ? 'border border-blue-500 bg-blue-50 text-blue-700'
              : 'border-2 border-blue-500 bg-white text-slate-700'
          }`}
          aria-expanded={isDropdownOpen}
        >
          <span>{activeTab}</span>

          {isDropdownOpen ? (
            <ChevronUp size={18} />
          ) : (
            <ChevronDown size={18} />
          )}
        </button>

        {isDropdownOpen && (
          <div className="absolute left-4 right-4 top-full z-30 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
            {tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => handleTabChange(tab)}
                className={`block w-full px-4 py-3 text-left text-sm transition ${
                  activeTab === tab
                    ? 'bg-blue-50 font-semibold text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        )}
      </div>


      <div className="pt-1 hidden overflow-x-auto border-t border-slate-200 px-4 md:flex sm:px-6 gap-1">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => handleTabChange(tab)}
            className={`shrink-0 border-b-2 px-4 py-3 text-sm font-medium transition ${
              activeTab === tab
                ? 'border-blue-600 text-blue-600 bg-blue-50 rounded-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100 hover:rounded-lg'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

   
      <div className="p-3 md:p-4 ">
        {activeTab === 'Overview' ? (
          <ProspectOverviewTab prospect={prospect} />
        ) : activeTab === 'Project Details' ? (
          <ProspectProspectTab prospect={prospect} />
        ) : activeTab === 'Drawings & Documents' ? (
          <ProspectDocument prospectId={prospect.id} />
        ) : activeTab === 'Internal Estimation' ? (
          <InternalEstimationTab prospect={prospect} />
        ) : activeTab === 'BOQ' ? (
          <ProspectBOQTab prospect={prospect} />
        ) : activeTab === 'Quotation' ? (
          <ProspectQuotationTab
            key={quotationIdParam || 'list'}
            prospect={prospect}
            initialQuotationId={tabParam === 'Quotation' ? quotationIdParam : null}
          />
        ) : (
          <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
            <div className="text-center">
              <p className="text-sm font-semibold text-slate-700">
                {activeTab}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                This section will be added next.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
