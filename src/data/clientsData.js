// Demo data for the Clients module (frontend only). Replace with the clients API later.
// A client is created when a prospect is converted after its quotation is approved.
// Its details come from that prospect and its approved estimation / BOQ / quotation.
// import { MOCK_QUOTATION_DETAILS } from '@/components/feature/prospects/ProspectQuotation/ProspectQuotationDetails';

export const CLIENT_STATUSES = ['ACTIVE', 'INACTIVE'];

export const SALES_ORDER_STATUS = {
  DRAFT: { label: 'Draft', className: 'border-amber-200 bg-amber-50 text-amber-700' },
  CONFIRMED: { label: 'Confirmed', className: 'border-blue-200 bg-blue-50 text-blue-700' },
  IN_EXECUTION: { label: 'In execution', className: 'border-violet-200 bg-violet-50 text-violet-700' },
  COMPLETED: { label: 'Completed', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  CANCELLED: { label: 'Cancelled', className: 'border-rose-200 bg-rose-50 text-rose-700' },
};

export const MOCK_QUOTATION_DETAILS = {
  id: 'q1',
  quotationCode: 'QTN-001',
  revision: 2,
  status: 'ACCEPTED',
  towerId: 'tower-a',
  towerName: 'Tower A',
  quotationDate: '2026-12-01',
  validUntil: '2026-12-31',
  title: 'Supply & Installation of Fire Alarm System',
  boqRef: 'BOQ-001 / V01',
  createdAt: '2026-12-01',

  // BOQ lines. gstPct and labourRate are per unit; amounts are worked out below.
  boqItems: [
    { id: 'i20', itemCode: 'Item-20', hsn: '85311020', material: 'Bosch FCP-O320 Conventional Optical Smoke Detector', brand: 'Bosch', model: 'FCP-O320', unit: 'Nos', qty: 8, rate: 1000, gstPct: 18, labourRate: 20, towers: [{ towerName: 'Tower A', qty: 8 }] },
    { id: 'i45', itemCode: 'Item-45', hsn: '85181000', material: 'Bosch LBB 1956/00 Plena Voice Alarm Call Station', brand: 'Bosch', model: 'LBB 1956/00', unit: 'Nos', qty: 4, rate: 2500, gstPct: 18, labourRate: 50, towers: [{ towerName: 'Tower A', qty: 4 }] },
    { id: 'i50', itemCode: 'Item-50', hsn: '85182900', material: 'Bosch LBC 3090/31 EN 54-24 Ceiling Loudspeaker with Fire Dome (6W)', brand: 'Bosch', model: 'LBC 3090/31', unit: 'Nos', qty: 2, rate: 150, gstPct: 18, labourRate: 10, towers: [{ towerName: 'Tower A', qty: 2 }] },
    { id: 'i51', itemCode: 'Item-51', hsn: '85182900', material: 'Bosch LBC 3482/00 EN 54-24 Horn Loudspeaker (25W, IP65)', brand: 'Bosch', model: 'LBC 3482/00', unit: 'Nos', qty: 9, rate: 200, gstPct: 18, labourRate: 40, towers: [{ towerName: 'Tower A', qty: 9 }] },
    { id: 'i49', itemCode: 'Item-49', hsn: '85184000', material: 'Bosch PRA-AD608 PRAESENSA 8-Channel 600W IP Amplifier', brand: 'Bosch', model: 'PRA-AD608', unit: 'Nos', qty: 4, rate: 300, gstPct: 18, labourRate: 30, towers: [{ towerName: 'Tower A', qty: 4 }] },
    { id: 'i52', itemCode: 'Item-52', hsn: '136525', material: 'smoke dector', brand: 'bosch', model: '136666', unit: 'nos', qty: 11, rate: 400, gstPct: 18, labourRate: 20, towers: [{ towerName: 'Tower A', qty: 11 }] },
  ],
  additionalCharges: [
    { id: 'c1', name: 'Transport', amount: 2000, gstPct: 20 },
    { id: 'c2', name: 'Transport 1', amount: 400, gstPct: 0 },
  ],

  paymentTerms: [
    { milestone: 'Advance with purchase order', percent: 30 },
    { milestone: 'On delivery of material at site', percent: 40 },
    { milestone: 'On testing & commissioning', percent: 30 },
  ],
  delivery: {
    deliveryPeriod: '4 Weeks',
    deliveryLocation: 'Vertex Business Hub, Baner, Pune',
    mobilisationPeriod: '7 Days',
    executionPeriod: '8 Weeks',
    warrantyMonths: 12,
    warrantyStartsFrom: 'Date of handover',
    defectLiabilityMonths: 12,
  },
  scopeInclusions: [
    'Supply of materials as per BOQ',
    'Installation and fixing',
    'Cabling and conduiting',
    'Testing and commissioning',
  ],
  scopeExclusions: [
    'Civil works (chasing, core cutting, making good)',
    'Painting and false ceiling work',
    'Scaffolding above 4 m height',
  ],
  termsAndConditions: [
    'Installation is subject to site readiness.',
    'Additional work outside the agreed BOQ shall be charged separately after approval.',
    'Payment shall be made according to the agreed milestones.',
  ],
};


export const MOCK_CLIENTS = [
  {
    id: 'c1',
    clientCode: 'CLT-003',
    clientType: 'Builder / Developer',
    name: 'Vertex Realty Developers Pvt. Ltd.',
    contactPerson: 'Rahul Deshmukh',
    designation: 'Purchase Manager',
    mobile: '9850011111',
    alternateContact: '9850022222',
    email: 'purchase@vertexrealty.in',
    website: 'www.vertexrealty.in',
    gstin: '27AAFCV5678K1Z2',
    pan: 'AAFCV5678K',
    registeredAddress: 'Vertex House, Survey No. 45, Baner Road',
    city: 'Pune',
    state: 'Maharashtra',
    pinCode: '411045',
    country: 'India',
    status: 'ACTIVE',
    convertedOn: '2026-12-05',
    createdAt: '2026-12-05',
    // Where the client came from
    source: {
      prospectId: 101,
      prospectCode: 'PRO-0012',
      projectName: 'Vertex Business Hub',
      projectLocation: 'Baner, Pune',
      estimationRef: 'EST-P12-T1-V2',
      boqRef: 'BOQ-001 / V01',
      quotationCode: 'QTN-001/R02',
      quotationApprovedOn: '2026-12-03',
      approvedValue: 34206,
    },
    // Client PO received against the approved quotation (same PO as the Purchase Order tab).
    purchaseOrder: { poNumber: 'VRD/PO/2026-27/0148', poDate: '2026-12-04', towerName: 'Tower A' },
    projects: [
      { id: 't1', towerName: 'Tower A', floors: 14, flats: 52, occupancy: 'Commercial', orderStatus: 'PO received' },
      { id: 't2', towerName: 'Tower B', floors: 14, flats: 52, occupancy: 'Commercial', orderStatus: 'Quotation pending' },
    ],
    salesOrders: [
      {
        id: 'so-c1',
        soNumber: 'SO-2026-0022',
        soDate: '2026-12-05',
        towerName: 'Tower A',
        quotationCode: 'QTN-001/R02',
        poNumber: 'VRD/PO/2026-27/0148',
        poDate: '2026-12-04',
        value: 34206,
        status: 'DRAFT',
      },
    ],
    documents: [
      { id: 'd1', name: 'Purchase Order VRD-PO-0148.pdf', type: 'Purchase Order', uploadedOn: '2026-12-04', uploadedBy: 'Sales Team' },
      { id: 'd2', name: 'Approved Quotation QTN-001-R02.pdf', type: 'Quotation', uploadedOn: '2026-12-03', uploadedBy: 'Sales Team' },
      { id: 'd3', name: 'Approved Fire Alarm Layout - Tower A.dwg', type: 'Drawing', uploadedOn: '2026-11-28', uploadedBy: 'Design Team' },
    ],
    activity: [
      { id: 'a2', date: '2026-12-05', title: 'Converted from prospect PRO-0012 to client CLT-003', by: 'Admin' },
      { id: 'a3', date: '2026-12-04', title: 'Purchase order VRD/PO/2026-27/0148 received', by: 'Sales Team' },
      { id: 'a4', date: '2026-12-03', title: 'Quotation QTN-001/R02 approved by client', by: 'Sales Team' },
    ],
  },
  {
    id: 'c2',
    clientCode: 'CLT-002',
    clientType: 'Corporate',
    name: 'Sunrise Hospitals Pvt. Ltd.',
    contactPerson: 'Dr. Meera Joshi',
    designation: 'Facility Head',
    mobile: '9822033333',
    alternateContact: '',
    email: 'facility@sunrisehospitals.in',
    website: 'www.sunrisehospitals.in',
    gstin: '27AACCS4321L1Z8',
    pan: 'AACCS4321L',
    registeredAddress: 'Plot 18, Kharadi Bypass Road',
    city: 'Pune',
    state: 'Maharashtra',
    pinCode: '411014',
    country: 'India',
    status: 'ACTIVE',
    convertedOn: '2026-11-20',
    createdAt: '2026-11-20',
    source: {
      prospectId: 96,
      prospectCode: 'PRO-0009',
      projectName: 'Sunrise Multispeciality Hospital',
      projectLocation: 'Kharadi, Pune',
      estimationRef: 'EST-P9-T1-V1',
      boqRef: 'BOQ-007 / V02',
      quotationCode: 'QTN-007/R01',
      quotationApprovedOn: '2026-11-18',
      approvedValue: 1285000,
    },
    projects: [{ id: 't1', towerName: 'Main Block', floors: 9, flats: 0, occupancy: 'Hospital', orderStatus: 'Ordered' }],
    salesOrders: [
      {
        id: 'so1',
        soNumber: 'SO-2026-0017',
        soDate: '2026-11-22',
        towerName: 'Main Block',
        quotationCode: 'QTN-007/R01',
        poNumber: 'SHPL/PO/1187',
        poDate: '2026-11-19',
        value: 1285000,
        status: 'IN_EXECUTION',
      },
    ],
    documents: [{ id: 'd1', name: 'PO SHPL-1187.pdf', type: 'Purchase Order', uploadedOn: '2026-11-19', uploadedBy: 'Sales Team' }],
    activity: [
      { id: 'a1', date: '2026-11-25', title: 'Execution started for SO-2026-0017', by: 'Project Team' },
      { id: 'a2', date: '2026-11-22', title: 'Sales order SO-2026-0017 confirmed', by: 'Sales Team' },
      { id: 'a3', date: '2026-11-20', title: 'Converted from prospect PRO-0009 to client CLT-002', by: 'Admin' },
    ],
  },
  {
    id: 'c3',
    clientCode: 'CLT-001',
    clientType: 'Builder / Developer',
    name: 'Greenfield Infra LLP',
    contactPerson: 'Sanjay Patil',
    designation: 'Project Director',
    mobile: '9765044444',
    alternateContact: '',
    email: 'projects@greenfieldinfra.in',
    website: '',
    gstin: '27AAGFG8765M1Z4',
    pan: 'AAGFG8765M',
    registeredAddress: '3rd Floor, Orion Plaza, FC Road',
    city: 'Pune',
    state: 'Maharashtra',
    pinCode: '411004',
    country: 'India',
    status: 'INACTIVE',
    convertedOn: '2026-10-02',
    createdAt: '2026-10-02',
    source: {
      prospectId: 81,
      prospectCode: 'PRO-0004',
      projectName: 'Greenfield Residency',
      projectLocation: 'Wakad, Pune',
      estimationRef: 'EST-P4-T1-V1',
      boqRef: 'BOQ-004 / V01',
      quotationCode: 'QTN-004/R00',
      quotationApprovedOn: '2026-09-28',
      approvedValue: 642500,
    },
    projects: [{ id: 't1', towerName: 'Wing A', floors: 12, flats: 48, occupancy: 'Residential', orderStatus: 'Completed' }],
    salesOrders: [
      {
        id: 'so1',
        soNumber: 'SO-2026-0009',
        soDate: '2026-10-04',
        towerName: 'Wing A',
        quotationCode: 'QTN-004/R00',
        poNumber: 'GIL/PO/0456',
        poDate: '2026-09-30',
        value: 642500,
        status: 'COMPLETED',
      },
    ],
    documents: [],
    activity: [
      { id: 'a1', date: '2026-11-30', title: 'Sales order SO-2026-0009 completed and handed over', by: 'Project Team' },
      { id: 'a2', date: '2026-10-02', title: 'Converted from prospect PRO-0004 to client CLT-001', by: 'Admin' },
    ],
  },
];

// Replace with ClientService.getClientById(id) once the API exists.
export const getMockClientById = (id) => MOCK_CLIENTS.find((client) => String(client.id) === String(id)) || null;

// Full approved quotation of a client. Demo: only the first client has one (the same quotation
// the prospect's Quotation tab shows); the others return null until the API exists.
export const getMockApprovedQuotation = (client) => (client?.id === 'c1' ? MOCK_QUOTATION_DETAILS : null);

// Shape the Purchase Order tab expects (it reads prospect-style field names).
export const clientAsBuyer = (client) =>
  client
    ? {
        prospectName: client.name,
        registeredAddress: client.registeredAddress,
        city: client.city,
        state: client.state,
        pinCode: client.pinCode,
        gstin: client.gstin,
        pan: client.pan,
        contactPersonName: client.contactPerson,
        designation: client.designation,
        email: client.email,
        mobileNumber: client.mobile,
      }
    : null;

export const formatINR = (value) => '₹' + Number(value || 0).toLocaleString('en-IN');

export const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
};

export const totalOrderValue = (client) =>
  (client?.salesOrders || [])
    .filter((order) => order.status !== 'CANCELLED')
    .reduce((sum, order) => sum + (Number(order.value) || 0), 0);
