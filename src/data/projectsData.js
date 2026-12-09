// Same list as the backend Project.STATUSES. A converted project starts in MOBILISATION.
export const PROJECT_STATUS_META = {
  MOBILISATION: { label: 'Mobilisation', style: 'border-blue-200 bg-blue-50 text-blue-700' },
  DESIGN: { label: 'Design', style: 'border-indigo-200 bg-indigo-50 text-indigo-700' },
  EXECUTION: { label: 'Execution', style: 'border-amber-200 bg-amber-50 text-amber-700' },
  TESTING_COMMISSIONING: { label: 'Testing & commissioning', style: 'border-violet-200 bg-violet-50 text-violet-700' },
  HANDOVER: { label: 'Handover', style: 'border-cyan-200 bg-cyan-50 text-cyan-700' },
  COMPLETED: { label: 'Completed', style: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  ON_HOLD: { label: 'On hold', style: 'border-slate-200 bg-slate-100 text-slate-600' },
  CANCELLED: { label: 'Cancelled', style: 'border-rose-200 bg-rose-50 text-rose-700' },
};

export const PROJECT_STATUSES = Object.keys(PROJECT_STATUS_META);

// Statuses counted as "in progress" in the summary cards.
export const ACTIVE_PROJECT_STATUSES = ['MOBILISATION', 'DESIGN', 'EXECUTION', 'TESTING_COMMISSIONING', 'HANDOVER'];

export const projectStatusLabel = (status) => PROJECT_STATUS_META[status]?.label || status || '—';
export const projectStatusStyle = (status) => PROJECT_STATUS_META[status]?.style || PROJECT_STATUS_META.ON_HOLD.style;

export const MOCK_PROJECTS = [
  {
    id: 'prj-001',
    code: 'PRJ-2026-001',
    name: 'Vertex Business Hub',
    client: 'Vertex Realty Developers Pvt. Ltd.',
    location: 'Baner, Pune',
    projectType: 'Commercial',
    status: 'IN_PROGRESS',
    progress: 58,
    startDate: '2026-10-12',
    dueDate: '2027-06-30',
    projectManager: 'Amit Kulkarni',
    contractValue: 3420600,
    description: 'Fire alarm and safety systems for the Vertex Business Hub development.',
    buildings: 2,
    floors: 28,
    milestones: [
      { name: 'Design approval', status: 'Completed', date: '2026-11-18' },
      { name: 'Procurement', status: 'In progress', date: '2027-01-20' },
      { name: 'Installation', status: 'Upcoming', date: '2027-03-15' },
      { name: 'Handover', status: 'Upcoming', date: '2027-06-30' },
    ],
    activity: [
      { id: 'a1', date: '2026-12-05', title: 'Project progress updated to 58%', by: 'Amit Kulkarni' },
      { id: 'a2', date: '2026-12-03', title: 'Fire alarm layout approved', by: 'Design Team' },
      { id: 'a3', date: '2026-11-28', title: 'Purchase order received from client', by: 'Sales Team' },
    ],
    drawings: [
      { id: 'DWG-001', name: 'Fire Alarm Layout - Tower A', revision: 'R02', status: 'Approved', updated: '2026-12-03' },
      { id: 'DWG-002', name: 'Fire Alarm Layout - Tower B', revision: 'R01', status: 'Under review', updated: '2026-12-02' },
    ],
    boq: [
      { id: 'BOQ-001', description: 'Addressable Smoke Detector', quantity: 240, unit: 'Nos.', amount: 1080000 },
      { id: 'BOQ-002', description: 'Fire Alarm Control Panel', quantity: 2, unit: 'Nos.', amount: 625000 },
      { id: 'BOQ-003', description: 'Installation and Testing', quantity: 1, unit: 'Lot', amount: 540000 },
    ],
    workOrders: [{ id: 'WO-2026-014', scope: 'Fire alarm system - Tower A', contractor: 'SafeBuild Systems', status: 'In progress', value: 1280000 }],
    procurement: [
      { id: 'PO-2026-031', item: 'Addressable Smoke Detector', supplier: 'SecureTech India', quantity: '160 / 240', status: 'Partially received' },
      { id: 'PO-2026-032', item: 'Fire Alarm Control Panel', supplier: 'Apex Controls', quantity: '2 / 2', status: 'Received' },
    ],
    installations: [
      { area: 'Tower A - Floors 1-7', activity: 'Detector installation', completed: 78, status: 'In progress' },
      { area: 'Tower A - Floors 8-14', activity: 'Cable routing', completed: 42, status: 'In progress' },
    ],
    inspections: [{ id: 'INSP-008', area: 'Tower A - Floors 1-7', type: 'Installation quality check', date: '2026-12-08', status: 'Scheduled' }],
    handovers: [],
    transactions: [
      { id: 'INV-2026-014', description: 'Mobilization advance', date: '2026-11-15', type: 'Invoice', amount: 684120, status: 'Paid' },
      { id: 'INV-2026-026', description: 'Material delivery - phase 1', date: '2026-12-01', type: 'Invoice', amount: 512000, status: 'Pending' },
    ],
  },
  {
    id: 'prj-002',
    code: 'PRJ-2026-002',
    name: 'Sunrise Multispeciality Hospital',
    client: 'Sunrise Hospitals Pvt. Ltd.',
    location: 'Kharadi, Pune',
    projectType: 'Healthcare',
    status: 'IN_PROGRESS',
    progress: 36,
    startDate: '2026-11-22',
    dueDate: '2027-09-15',
    projectManager: 'Neha Joshi',
    contractValue: 12850000,
    description: 'Integrated fire detection and life safety systems for the hospital campus.',
    buildings: 1,
    floors: 9,
    milestones: [
      { name: 'Design approval', status: 'Completed', date: '2026-11-30' },
      { name: 'Procurement', status: 'In progress', date: '2027-02-01' },
      { name: 'Installation', status: 'Upcoming', date: '2027-05-10' },
      { name: 'Handover', status: 'Upcoming', date: '2027-09-15' },
    ],
    activity: [
      { id: 'a1', date: '2026-12-06', title: 'Procurement schedule confirmed', by: 'Neha Joshi' },
      { id: 'a2', date: '2026-11-30', title: 'Design package approved', by: 'Design Team' },
    ],
    drawings: [],
    boq: [],
    workOrders: [],
    procurement: [],
    installations: [],
    inspections: [],
    handovers: [],
    transactions: [],
  },
  {
    id: 'prj-003',
    code: 'PRJ-2026-003',
    name: 'Greenfield Residency',
    client: 'Greenfield Infra LLP',
    location: 'Wakad, Pune',
    projectType: 'Residential',
    status: 'COMPLETED',
    progress: 100,
    startDate: '2026-04-04',
    dueDate: '2026-10-30',
    projectManager: 'Sanjay Patil',
    contractValue: 6425000,
    description: 'Fire detection and alarm systems for the Greenfield Residency residential project.',
    buildings: 1,
    floors: 12,
    milestones: [
      { name: 'Design approval', status: 'Completed', date: '2026-04-18' },
      { name: 'Procurement', status: 'Completed', date: '2026-06-12' },
      { name: 'Installation', status: 'Completed', date: '2026-09-20' },
      { name: 'Handover', status: 'Completed', date: '2026-10-30' },
    ],
    activity: [{ id: 'a1', date: '2026-10-30', title: 'Project handed over to client', by: 'Project Team' }],
    drawings: [],
    boq: [],
    workOrders: [],
    procurement: [],
    installations: [],
    inspections: [],
    handovers: [
      { id: 'HO-2026-003', document: 'Project Completion Certificate', date: '2026-10-30', status: 'Completed' },
      { id: 'HO-2026-004', document: 'Client Handover Checklist', date: '2026-10-30', status: 'Completed' },
    ],
    transactions: [
      { id: 'INV-2026-009', description: 'Final project invoice', date: '2026-10-20', type: 'Invoice', amount: 642500, status: 'Paid' },
    ],
  },
];

export const getMockProjectById = (id) =>
  MOCK_PROJECTS.find((project) => String(project.id) === String(id)) || null;

export const formatProjectDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
};

export const formatProjectINR = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;
