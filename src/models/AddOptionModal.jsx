import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

import MasterDropdownService from '@/services/masterDropdownService';

const getErrorMessage = (error) => {
  const data = error?.response?.data;
  const validationMessage = Array.isArray(data?.errors)
    ? data.errors
        .map((item) => (typeof item === 'string' ? item : item?.msg || item?.message))
        .find(Boolean)
    : '';

  return validationMessage || data?.message || error?.message || 'Unable to save option.';
};

// Add mode (default): POST /masterDropdown/add, onSaved(newRecord).
// Edit mode: pass editOption = { id, name }. The input starts with the current
// name and Save calls PUT /masterDropdown/edit/:id, then onSaved(updatedRecord).
export default function AddOptionModal({
  open,
  typeCode,
  title,
  label = 'Option name',
  placeholder = 'Enter value',
  existingOptions = [],
  editOption = null,
  onSaved,
  onClose,
}) {
  const isEdit = Boolean(editOption?.id);
  const heading = title || (isEdit ? `Edit ${label}` : 'Add Option');

  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setValue(isEdit ? String(editOption.name ?? '') : '');
    setError('');
    setIsSaving(false);
    inputRef.current?.focus();
    if (isEdit) inputRef.current?.select();
  }, [open, editOption?.id]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSaving) onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isSaving, onClose]);

  if (!open) return null;

  const handleSave = async () => {
    const trimmed = value.trim();

    if (!trimmed) {
      setError(`Please enter ${label.toLowerCase()}.`);
      inputRef.current?.focus();
      return;
    }

    // Nothing changed: just close.
    if (isEdit && trimmed === String(editOption.name ?? '')) {
      onClose?.();
      return;
    }

    const currentName = isEdit ? String(editOption.name ?? '').toLowerCase() : null;
    if (
      existingOptions.some((option) => {
        const name = String(option).toLowerCase();
        // In edit mode the value's own name doesn't count (allows changing only its case).
        return name === trimmed.toLowerCase() && name !== currentName;
      })
    ) {
      setError('This option already exists.');
      inputRef.current?.focus();
      return;
    }

    try {
      setIsSaving(true);
      const record = isEdit
        ? await MasterDropdownService.editValue(editOption.id, { name: trimmed })
        : await MasterDropdownService.addValue({ typeCode, name: trimmed });
      onSaved?.(record);
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  // Portal to <body> so it sits above the parent modal and is never clipped by it.
  return createPortal(
    <div
      style={{ zIndex: 1000 }}
      className="fixed inset-0 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        event.stopPropagation(); // never let this reach the parent modal's overlay
        if (event.target === event.currentTarget && !isSaving) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-option-title"
        className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id="add-option-title" className="text-base font-semibold text-slate-900">
            {heading}
          </h2>
          <button
            type="button"
            aria-label="Close"
            disabled={isSaving}
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4">
          <label
            htmlFor="add-option-input"
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            {label}
            <span className="ml-1 text-red-500">*</span>
          </label>
          <input
            id="add-option-input"
            ref={inputRef}
            type="text"
            value={value}
            placeholder={placeholder}
            disabled={isSaving}
            maxLength={150}
            onChange={(event) => {
              setValue(event.target.value);
              if (error) setError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                handleSave();
              }
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
          />
          {error && <p className="mt-1.5 text-xs text-red-500">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving ? 'Saving...' : isEdit ? 'Update' : 'Save'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}