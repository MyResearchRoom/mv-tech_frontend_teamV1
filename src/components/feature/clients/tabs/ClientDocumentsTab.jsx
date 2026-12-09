import { useState } from 'react';
import { FileText, Plus, X } from 'lucide-react';

import DocumentPicker from '@/components/common/DocumentPicker';
import { FormInput } from '@/components/common/FormFields';
import TableComponent from '@/components/common/tableComponent';
import { formatDate } from '@/data/clientsData';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const emptyForm = () => ({ file: null, type: '', uploadedOn: today(), uploadedBy: '' });

export default function ClientDocumentsTab({ documents = [], onChange, notify }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const closeModal = () => {
    setIsModalOpen(false);
    setForm(emptyForm());
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!form.file || !form.type.trim() || !form.uploadedBy.trim() || !form.uploadedOn) {
      notify?.('Complete all document fields before saving.', 'error');
      return;
    }

    const document = {
      id: `doc-${Date.now()}`,
      name: form.file.name,
      type: form.type.trim(),
      uploadedOn: form.uploadedOn,
      uploadedBy: form.uploadedBy.trim(),
      file: form.file,
    };

    onChange?.([document, ...documents]);
    notify?.('Document added to this client.');
    closeModal();
  };

  const columns = [
    {
      label: 'DOCUMENT',
      width: '42%',
      className: 'text-left',
      headerClassName: 'text-left',
      render: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-brand-600">
            <FileText size={15} />
          </span>
          <span className="truncate text-xs font-semibold text-slate-800">{row.name}</span>
        </div>
      ),
    },
    {
      label: 'TYPE',
      width: '20%',
      render: (row) => (
        <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
          {row.type}
        </span>
      ),
    },
    { label: 'UPLOADED ON', width: '19%', render: (row) => <span className="text-xs text-slate-600">{formatDate(row.uploadedOn)}</span> },
    { label: 'UPLOADED BY', width: '19%', render: (row) => <span className="text-xs text-slate-600">{row.uploadedBy || '—'}</span> },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">Documents</h3>
          <p className="text-[11px] text-slate-500">Purchase orders, approved quotations, drawings and agreements of this client.</p>
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-700"
        >
          <Plus size={14} /> Add document
        </button>
      </div>
      <TableComponent columns={columns} data={documents} />

      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="client-document-modal-title"
            className="w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 id="client-document-modal-title" className="text-base font-semibold text-slate-900">Add client document</h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={19} />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <DocumentPicker
                    label="Document"
                    value={form.file}
                    onChange={(file) => setForm((current) => ({ ...current, file }))}
                    onError={(message) => notify?.(message, 'error')}
                  />
                </div>
                <FormInput
                  label="Type"
                  required
                  value={form.type}
                  onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))}
                  placeholder="e.g. Purchase Order"
                />
                <FormInput
                  label="Uploaded on"
                  type="date"
                  required
                  value={form.uploadedOn}
                  onChange={(event) => setForm((current) => ({ ...current, uploadedOn: event.target.value }))}
                />
                <FormInput
                  label="Uploaded by"
                  required
                  value={form.uploadedBy}
                  onChange={(event) => setForm((current) => ({ ...current, uploadedBy: event.target.value }))}
                  placeholder="Name or team"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  Add document
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
