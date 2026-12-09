import { useRef, useState } from 'react';
import { X, PackagePlus } from 'lucide-react';
import { useDispatch } from 'react-redux';

import {
  FormInput,
  FormSelect,
} from '@/components/common/FormFields';
import DocumentPicker from '@/components/common/DocumentPicker';

import { inventoryService } from '../../services/inventryService';
import { showToast } from '@/store/slices/uiSlice';

function getErrorMessage(error, fallback) {
  const responseData = error?.response?.data;

  const validationMessages = Array.isArray(responseData?.errors)
    ? responseData.errors
        .map((item) =>
          typeof item === 'string' ? item : item?.msg || item?.message
        )
        .filter(Boolean)
    : [];

  return (
    validationMessages.join(', ') ||
    responseData?.message ||
    error?.message ||
    fallback
  );
}

function Section({ number, title, subtitle, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200">
      <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-xs font-semibold text-white">
          {number}
        </span>

        <div>
          <h3 className="text-sm font-semibold text-slate-800">
            {title}
          </h3>

          {subtitle && (
            <p className="text-[11px] text-slate-500">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
        {children}
      </div>
    </section>
  );
}

export default function AddStockModal({
  onClose,
  onSubmit,
  inventoryOptions = [],
}) {
  const dispatch = useDispatch();
  const formRef = useRef(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [quantity, setQuantity] = useState('');
  const [rate, setRate] = useState('');
  const [documentFile, setDocumentFile] = useState(null);
  const [selectedCompany, setSelectedCompany] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');


  const companyOptions = [...new Set(
    inventoryOptions.map((option) => option.company).filter(Boolean)
  )]
    .sort((first, second) => first.localeCompare(second))
    .map((company) => ({ label: company, value: company }));
  const filteredInventoryOptions = selectedCompany
    ? inventoryOptions.filter((option) => option.company === selectedCompany)
    : [];

  const amount =
    quantity !== '' && rate !== ''
      ? (Number(quantity) * Number(rate)).toFixed(2)
      : '';

  const handleSubmit = async (event) => {
    event.preventDefault();

    const form = formRef.current;

    if (!form.reportValidity()) {
      const invalidField = form.querySelector(':invalid');

      dispatch(
        showToast({
          type: 'error',
          message:
            invalidField?.validationMessage ||
            'Please complete all required fields correctly.',
        })
      );

      return;
    }

    const formData = new FormData(form);

    const payload = {
      itemId: formData.get('itemId'),
      entryDate: formData.get('entryDate'),
      quantity: Number(formData.get('quantity')),
      rate: Number(formData.get('rate')),
      supplierName: formData.get('supplierName')?.trim() || '',
      remarks: formData.get('remarks')?.trim() || '',
    };

    if (
      !Number.isFinite(payload.quantity) ||
      payload.quantity <= 0
    ) {
      dispatch(
        showToast({
          type: 'error',
          message: 'Quantity must be greater than zero.',
        })
      );

      return;
    }

    if (
      !Number.isFinite(payload.rate) ||
      payload.rate < 0
    ) {
      dispatch(
        showToast({
          type: 'error',
          message: 'Rate must be a valid non-negative number.',
        })
      );

      return;
    }

    try {
      setIsSubmitting(true);

      const uploadData = new FormData();

      Object.entries(payload).forEach(([key, value]) => {
        uploadData.append(key, value);
      });

      if (documentFile) {
        uploadData.append('document', documentFile);
      }

      const response =
        await inventoryService.addInventoryStock(uploadData);

      if (response?.data?.success) {
        await onSubmit?.();

        dispatch(
          showToast({
            type: 'success',
            message:
              response.data.message ||
              'Stock entry added successfully.',
          })
        );

        onClose?.();
      } else {
        throw new Error(
          getErrorMessage(
            { response: { data: response?.data } },
            'Failed to add stock entry.'
          )
        );
      }
    } catch (err) {
      dispatch(
        showToast({
          type: 'error',
          message: getErrorMessage(
            err,
            'Failed to add stock entry.'
          ),
        })
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !isSubmitting
        ) {
          onClose?.();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-stock-title"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        {/* Header */}
        <header className="flex shrink-0 items-start justify-between border-b border-slate-200 px-5 py-4 sm:px-7">
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-brand-600">
              INVENTORY MANAGEMENT
            </p>

            <h2
              id="add-stock-title"
              className="mt-1 text-xl font-semibold text-slate-900"
            >
              Add Stock Entry
            </h2>

            <p className="mt-1 text-xs text-slate-500">
              Enter inventory stock details and quantity information.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close"
            className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </header>

        {/* Form */}
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="thin-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
            {/* Section 1 */}
            <Section
              number="1"
              title="Stock Entry Details"
              subtitle="Select the inventory item and enter stock details"
            >
              <FormSelect
                label="Company"
                placeholder="Select company"
                options={companyOptions}
                value={selectedCompany}
                onChange={(event) => {
                  setSelectedCompany(event.target.value);
                  setSelectedItemId('');
                }}
                required
              />

              <FormSelect
                label="Inventory Item"
                name="itemId"
                // disabled={!selectedCompany}
                placeholder="Select inventory item"
                options={filteredInventoryOptions}
                value={selectedItemId}
                onClick={() => {
                  if (!selectedCompany) {
                    dispatch(
                      showToast({
                        type: 'error',
                        message: 'Please select a company first.'
                      })
                    );
                  }
                }}
                onChange={(event) => setSelectedItemId(event.target.value)}
                required
              />

              <FormInput
                label="Entry Date"
                name="entryDate"
                type="date"
                required
              />

              <FormInput
                label="Supplier Name"
                name="supplierName"
                placeholder="Enter supplier name"
                maxLength={200}
                required
              />

               
            </Section>

            {/* Section 2 */}
            <Section
              number="2"
              title="Quantity & Amount Details"
              subtitle="Enter quantity and rate to calculate the total amount"
            >
              <FormInput
                label="Quantity"
                name="quantity"
                type="number"
                placeholder="Enter quantity"
                min="0.001"
                step="0.001"
                required
                value={quantity}
                onChange={(event) =>
                  setQuantity(event.target.value)
                }
              />

              <FormInput
                label="Rate"
                name="rate"
                type="number"
                placeholder="Enter per-unit rate"
                min="0"
                step="0.01"
                required
                value={rate}
                onChange={(event) =>
                  setRate(event.target.value)
                }
              />

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Amount
                </label>

                <input
                  type="number"
                  name="amount"
                  value={amount}
                  readOnly
                  placeholder="Automatically calculated"
                  className="h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 outline-none"
                />

                <p className="mt-1 text-[10px] text-slate-500">
                  Amount = Quantity × Rate
                </p>
              </div>
            </Section>

            {/* Section 3 */}
            <Section
              number="3"
              title="Additional Information"
              subtitle="Upload a supporting document and add remarks"
            >

              <DocumentPicker
                value={documentFile}
                onChange={setDocumentFile}
                onError={(message) => dispatch(showToast({ type: 'error', message }))}
              />
           
              <div className="sm:col-span-2">
                <label
                  htmlFor="stock-remarks"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Remarks
                </label>

                <textarea
                  id="stock-remarks"
                  name="remarks"
                  rows={3}
                  maxLength={500}
                  placeholder="Enter additional remarks"
                  className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                />
              </div>
            </Section>
          </div>

          {/* Footer */}
          <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
            <p className="text-[11px] text-slate-500">
              Fields marked with an asterisk are required.
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <PackagePlus size={16} />
                {isSubmitting ? 'Saving...' : 'Add Stock'}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}
