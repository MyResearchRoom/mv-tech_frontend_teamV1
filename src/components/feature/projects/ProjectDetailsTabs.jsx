import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, ClipboardList } from 'lucide-react';

import { formatProjectDate, formatProjectINR } from '@/data/projectsData';

const TABS = [
  'Overview',
  'Design / Drawings',
  'BOQ / Estimation',
  'Work Orders',
  'Procurement',
  'Installation',
  'Inspection',
  'Handover',
  'Finance',
  'Activity',
];

function Section({ title, subtitle, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
        {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function EmptyState({ title, description }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
      <ClipboardList size={26} className="mx-auto text-slate-300" />
      <p className="mt-3 text-sm font-semibold text-slate-700">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">{description}</p>
    </div>
  );
}

function DataTable({ columns, rows, emptyTitle, emptyDescription }) {
  if (!rows?.length) return <EmptyState title={emptyTitle} description={emptyDescription} />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
            {columns.map((column) => <th key={column.key} className="px-3 py-2 font-semibold">{column.label}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.id} className="text-slate-700">
              {columns.map((column) => (
                <td key={column.key} className="px-3 py-3 font-medium">
                  {column.render ? column.render(row) : row[column.key] || '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusPill({ children }) {
  const style = String(children).toLowerCase().includes('complete') || String(children).toLowerCase() === 'paid' || String(children).toLowerCase() === 'received'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
    : String(children).toLowerCase().includes('progress') || String(children).toLowerCase() === 'scheduled'
      ? 'border-blue-200 bg-blue-50 text-blue-700'
      : 'border-amber-200 bg-amber-50 text-amber-700';
  return <span className={`inline-flex rounded-full border px-2 py-1 text-[10px] font-semibold ${style}`}>{children || 'Pending'}</span>;
}

function OverviewTab({ project }) {
  const details = [
    ['Project code', project.code],
    ['Client', project.client],
    ['Project type', project.projectType],
    ['Project manager', project.projectManager],
    ['Location', project.location],
    ['Buildings / floors', `${project.buildings} / ${project.floors}`],
    ['Start date', formatProjectDate(project.startDate)],
    ['Target handover', formatProjectDate(project.dueDate)],
  ];

  return (
    <div className="space-y-4">
      <Section title="Project overview" subtitle={project.description}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {details.map(([label, value]) => (
            <div key={label} className="min-w-0 rounded-lg bg-slate-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
              <p className="mt-1 break-words text-xs font-semibold text-slate-800">{value || '—'}</p>
            </div>
          ))}
        </div>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Project progress">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600">Overall completion</span>
            <span className="text-lg font-bold text-blue-700">{project.progress}%</span>
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-blue-600" style={{ width: `${project.progress}%` }} />
          </div>
          <div className="mt-4 flex justify-between text-xs text-slate-500">
            <span>Contract value</span>
            <span className="font-semibold text-slate-800">{formatProjectINR(project.contractValue)}</span>
          </div>
        </Section>
        <Section title="Key milestones">
          <div className="space-y-3">
            {project.milestones.map((milestone) => (
              <div key={milestone.name} className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <CheckCircle2 size={16} className={milestone.status === 'Completed' ? 'shrink-0 text-emerald-600' : 'shrink-0 text-slate-300'} />
                  <span className="truncate text-xs font-medium text-slate-700">{milestone.name}</span>
                </div>
                <span className="whitespace-nowrap text-[11px] text-slate-500">{formatProjectDate(milestone.date)}</span>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}

function DrawingsTab({ project }) {
  return (
    <Section title="Design / Drawings" subtitle="Drawing register and review status for this project.">
      <DataTable
        columns={[
          { key: 'id', label: 'Drawing ID' },
          { key: 'name', label: 'Drawing' },
          { key: 'revision', label: 'Revision' },
          { key: 'updated', label: 'Last updated', render: (row) => formatProjectDate(row.updated) },
          { key: 'status', label: 'Status', render: (row) => <StatusPill>{row.status}</StatusPill> },
        ]}
        rows={project.drawings}
        emptyTitle="No drawings added"
        emptyDescription="Project drawings and design revisions will appear here."
      />
    </Section>
  );
}

function BoqTab({ project }) {
  const total = project.boq.reduce((sum, item) => sum + item.amount, 0);
  return (
    <Section title="BOQ / Estimation" subtitle="Estimated quantities and values for the project scope.">
      <DataTable
        columns={[
          { key: 'id', label: 'Item code' },
          { key: 'description', label: 'Description' },
          { key: 'quantity', label: 'Quantity' },
          { key: 'unit', label: 'Unit' },
          { key: 'amount', label: 'Amount', render: (row) => formatProjectINR(row.amount) },
        ]}
        rows={project.boq}
        emptyTitle="No BOQ items available"
        emptyDescription="The project estimate and BOQ line items will appear here."
      />
      {!!project.boq.length && (
        <div className="mt-3 flex justify-end border-t border-slate-100 pt-3 text-xs">
          <span className="mr-4 font-medium text-slate-500">Estimated total</span>
          <span className="font-bold text-slate-800">{formatProjectINR(total)}</span>
        </div>
      )}
    </Section>
  );
}

function WorkOrdersTab({ project }) {
  return (
    <Section title="Work Orders" subtitle="Work packages and contractor assignments.">
      <DataTable
        columns={[
          { key: 'id', label: 'Work order' },
          { key: 'scope', label: 'Scope' },
          { key: 'contractor', label: 'Contractor' },
          { key: 'value', label: 'Value', render: (row) => formatProjectINR(row.value) },
          { key: 'status', label: 'Status', render: (row) => <StatusPill>{row.status}</StatusPill> },
        ]}
        rows={project.workOrders}
        emptyTitle="No work orders created"
        emptyDescription="Work orders raised for project contractors will be listed here."
      />
    </Section>
  );
}

function ProcurementTab({ project }) {
  return (
    <Section title="Procurement" subtitle="Track project materials, suppliers and receipt progress.">
      <DataTable
        columns={[
          { key: 'id', label: 'Purchase order' },
          { key: 'item', label: 'Item' },
          { key: 'supplier', label: 'Supplier' },
          { key: 'quantity', label: 'Received / ordered' },
          { key: 'status', label: 'Status', render: (row) => <StatusPill>{row.status}</StatusPill> },
        ]}
        rows={project.procurement}
        emptyTitle="No procurement records"
        emptyDescription="Purchase orders and material delivery status will appear here."
      />
    </Section>
  );
}

function InstallationTab({ project }) {
  return (
    <Section title="Installation" subtitle="Installation progress by project area and activity.">
      {!project.installations.length ? (
        <EmptyState title="No installation updates" description="Installation activities and completion progress will appear here." />
      ) : (
        <div className="space-y-4">
          {project.installations.map((task) => (
            <div key={task.area} className="rounded-lg border border-slate-100 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-800">{task.area}</p>
                  <p className="mt-1 text-[11px] text-slate-500">{task.activity}</p>
                </div>
                <StatusPill>{task.status}</StatusPill>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-blue-600" style={{ width: `${task.completed}%` }} />
                </div>
                <span className="w-10 text-right text-[11px] font-semibold text-slate-600">{task.completed}%</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

function InspectionTab({ project }) {
  return (
    <Section title="Inspection" subtitle="Quality checks, site inspections and their outcomes.">
      <DataTable
        columns={[
          { key: 'id', label: 'Inspection' },
          { key: 'area', label: 'Area' },
          { key: 'type', label: 'Inspection type' },
          { key: 'date', label: 'Date', render: (row) => formatProjectDate(row.date) },
          { key: 'status', label: 'Status', render: (row) => <StatusPill>{row.status}</StatusPill> },
        ]}
        rows={project.inspections}
        emptyTitle="No inspections scheduled"
        emptyDescription="Inspection requests, checklists and results will appear here."
      />
    </Section>
  );
}

function HandoverTab({ project }) {
  return (
    <Section title="Handover" subtitle="Track handover documents and project completion readiness.">
      {!project.handovers.length ? (
        <EmptyState title="Handover not started" description="Completion certificates, handover documents and sign-off status will appear here." />
      ) : (
        <DataTable
          columns={[
            { key: 'id', label: 'Reference' },
            { key: 'document', label: 'Document' },
            { key: 'date', label: 'Date', render: (row) => formatProjectDate(row.date) },
            { key: 'status', label: 'Status', render: (row) => <StatusPill>{row.status}</StatusPill> },
          ]}
          rows={project.handovers}
          emptyTitle="No handover records"
          emptyDescription="Handover records will appear here."
        />
      )}
    </Section>
  );
}

function FinanceTab({ project }) {
  const paid = project.transactions.filter((item) => item.status === 'Paid').reduce((sum, item) => sum + item.amount, 0);
  const pending = project.transactions.filter((item) => item.status !== 'Paid').reduce((sum, item) => sum + item.amount, 0);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['Contract value', project.contractValue],
          ['Paid', paid],
          ['Pending', pending],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className="mt-2 text-lg font-bold text-slate-800">{formatProjectINR(value)}</p>
          </div>
        ))}
      </div>
      <Section title="Finance transactions" subtitle="Project invoices, payments and outstanding amounts.">
        <DataTable
          columns={[
            { key: 'id', label: 'Reference' },
            { key: 'description', label: 'Description' },
            { key: 'date', label: 'Date', render: (row) => formatProjectDate(row.date) },
            { key: 'type', label: 'Type' },
            { key: 'amount', label: 'Amount', render: (row) => formatProjectINR(row.amount) },
            { key: 'status', label: 'Status', render: (row) => <StatusPill>{row.status}</StatusPill> },
          ]}
          rows={project.transactions}
          emptyTitle="No finance transactions"
          emptyDescription="Project invoices, payment entries and outstanding balances will appear here."
        />
      </Section>
    </div>
  );
}

function ActivityTab({ project }) {
  return (
    <Section title="Activity" subtitle="Recent updates recorded against this project.">
      {!project.activity.length ? (
        <EmptyState title="No activity recorded" description="Project updates and status changes will appear here." />
      ) : (
        <div className="space-y-0">
          {project.activity.map((activity, index) => (
            <div key={activity.id} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span className="mt-1 h-2.5 w-2.5 rounded-full bg-blue-500" />
                {index < project.activity.length - 1 && <span className="my-1 w-px flex-1 bg-slate-200" />}
              </div>
              <div className="min-w-0 flex-1 pb-5">
                <p className="text-xs font-semibold text-slate-800">{activity.title}</p>
                <p className="mt-1 text-[11px] text-slate-500">{activity.by} · {formatProjectDate(activity.date)}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

export default function ProjectDetailsTabs({ project }) {
  const [activeTab, setActiveTab] = useState('Overview');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setIsDropdownOpen(false);
  };

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'Design / Drawings': return <DrawingsTab project={project} />;
      case 'BOQ / Estimation': return <BoqTab project={project} />;
      case 'Work Orders': return <WorkOrdersTab project={project} />;
      case 'Procurement': return <ProcurementTab project={project} />;
      case 'Installation': return <InstallationTab project={project} />;
      case 'Inspection': return <InspectionTab project={project} />;
      case 'Handover': return <HandoverTab project={project} />;
      case 'Finance': return <FinanceTab project={project} />;
      case 'Activity': return <ActivityTab project={project} />;
      default: return <OverviewTab project={project} />;
    }
  };

  return (
    <div>
      <div className="relative border-t border-slate-200 px-4 pt-3 pb-1 md:hidden">
        <button
          type="button"
          onClick={() => setIsDropdownOpen((previous) => !previous)}
          className={`flex w-full items-center justify-between rounded-lg px-4 py-2 text-sm font-semibold transition ${
            isDropdownOpen ? 'border border-blue-500 bg-blue-50 text-blue-700' : 'border-2 border-blue-500 bg-white text-slate-700'
          }`}
          aria-expanded={isDropdownOpen}
        >
          <span>{activeTab}</span>
          {isDropdownOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        {isDropdownOpen && (
          <div className="absolute left-4 right-4 top-full z-30 mt-1 max-h-[60vh] overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
            {TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => handleTabChange(tab)}
                className={`block w-full px-4 py-3 text-left text-sm transition ${
                  activeTab === tab ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="hidden gap-1 overflow-x-auto border-t border-slate-200 px-4 pt-1 md:flex">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => handleTabChange(tab)}
            className={`shrink-0 border-b-2 px-3 py-3 text-xs font-medium transition ${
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
        {renderActiveTab()}
      </div>
    </div>
  );
}
