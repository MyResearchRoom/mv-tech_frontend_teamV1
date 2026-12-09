import { formatDate, formatINR } from '@/data/clientsData';

const formatValue = (value) => (value === undefined || value === null || value === '' ? '—' : String(value));

// Same card layout as the prospect's Overview tab.
function DetailCard({ title, subtitle, fields }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
      <div className="border-b border-slate-300 bg-slate-100 px-4 py-3.5">
        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
        {subtitle && <p className="mt-1 text-[11px] text-slate-500">{subtitle}</p>}
      </div>
      <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0 sm:px-4">
        {fields.map((field) => (
          <div
            key={field.key}
            className={`grid min-w-0 grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] items-start gap-3 px-4 py-3 sm:border-b sm:border-slate-100 sm:px-2 ${
              field.fullWidth ? 'sm:col-span-2 sm:grid-cols-[minmax(0,0.425fr)_minmax(0,1.575fr)]' : ''
            }`}
          >
            <p className="text-xs font-medium text-slate-500">{field.label}</p>
            <p className={`min-w-0 break-words text-xs font-semibold text-slate-800 ${field.className || ''}`}>
              {formatValue(field.value)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function ClientOverviewTab({ client = {} }) {
  const source = client.source || {};

  const basicFields = [
    { key: 'clientCode', label: 'Client Code', value: client.clientCode },
    { key: 'clientType', label: 'Client Type', value: client.clientType },
    { key: 'name', label: 'Client / Company Name', value: client.name },
    { key: 'contactPerson', label: 'Contact Person Name', value: client.contactPerson },
    { key: 'designation', label: 'Designation', value: client.designation },
    { key: 'mobile', label: 'Mobile Number', value: client.mobile },
    { key: 'alternateContact', label: 'Alternate Contact', value: client.alternateContact },
    { key: 'email', label: 'Email Address', value: client.email },
    { key: 'website', label: 'Website', value: client.website },
    { key: 'gstin', label: 'GSTIN', value: client.gstin },
    { key: 'pan', label: 'PAN', value: client.pan },
    { key: 'country', label: 'Country', value: client.country },
    { key: 'city', label: 'City', value: client.city },
    { key: 'state', label: 'State', value: client.state },
    { key: 'pinCode', label: 'PIN Code', value: client.pinCode },
    {
      key: 'fireAuthority',
      label: 'Governing Fire Authority',
      value: client.fireAuthorityMaster?.name || client.fireAuthority,
    },
    { key: 'fireRequirements', label: 'Fire Safety Requirements', value: client.fireRequirements },
    { key: 'registeredAddress', label: 'Registered Address', value: client.registeredAddress, fullWidth: true },
  ];

  const sourceFields = [
    { key: 'prospectCode', label: 'Source Prospect', value: source.prospectCode },
    { key: 'convertedOn', label: 'Converted On', value: formatDate(client.convertedOn) },
    { key: 'projectName', label: 'Project', value: source.projectName },
    { key: 'projectLocation', label: 'Project Location', value: source.projectLocation },
    { key: 'estimationRef', label: 'Approved Estimation', value: source.estimationRef },
    { key: 'boqRef', label: 'Approved BOQ', value: source.boqRef },
    { key: 'quotationCode', label: 'Approved Quotation', value: source.quotationCode, className: 'text-brand-600' },
    { key: 'quotationApprovedOn', label: 'Quotation Approved On', value: formatDate(source.quotationApprovedOn) },
    { key: 'approvedValue', label: 'Approved Value', value: formatINR(source.approvedValue) },
  ];

  return (
    <div className="space-y-4">
      <DetailCard
        title="Basic Client Details"
        subtitle="Carried over from the prospect when it was converted to a client."
        fields={basicFields}
      />
      <DetailCard
        title="Converted From"
        subtitle="The prospect and the approved estimation, BOQ and quotation this client was created from."
        fields={sourceFields}
      />
    </div>
  );
}
