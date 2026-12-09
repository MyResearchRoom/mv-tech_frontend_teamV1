import { useEffect, useState } from 'react';
import { FileText, Trash2, UploadCloud, X } from 'lucide-react';
import AuthService from '@/services/authService';

const MAX_FILES_PER_UPLOAD = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx'];
const ACCEPT_ATTRIBUTE = ACCEPTED_EXTENSIONS.map((extension) => `.${extension}`).join(',');

export default function UploadEmployeeDocumentsModal({
  open,
  employeeId,
  onClose,
  onUploaded,
}) {
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const availableSlots = MAX_FILES_PER_UPLOAD - selectedFiles.length;
  const isLimitReached = selectedFiles.length >= MAX_FILES_PER_UPLOAD;

  useEffect(() => {
    if (open) {
      setSelectedFiles([]);
      setError('');
      setSuccess('');
      setIsUploading(false);
    }
  }, [open, employeeId]);

  if (!open) return null;

  const handleFileChange = (event) => {
    const newFiles = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    setError('');
    setSuccess('');

    if (!newFiles.length) return;
    if (newFiles.length > availableSlots) {
      setError(
        `You can select only ${availableSlots} more document(s) in this upload. The maximum is ${MAX_FILES_PER_UPLOAD}.`
      );
      return;
    }

    const invalidType = newFiles.find((file) => {
      const extension = file.name.split('.').pop()?.toLowerCase();
      return !extension || !ACCEPTED_EXTENSIONS.includes(extension);
    });
    if (invalidType) {
      setError(`${invalidType.name}: PDF, JPG, PNG, DOC or DOCX files are allowed.`);
      return;
    }

    const oversizedFile = newFiles.find((file) => file.size > MAX_FILE_SIZE);
    if (oversizedFile) {
      setError(`${oversizedFile.name}: file must be 5 MB or smaller.`);
      return;
    }

    setSelectedFiles((currentFiles) => [...currentFiles, ...newFiles]);
  };

  const handleRemoveFile = (fileIndex) => {
    setSelectedFiles((currentFiles) =>
      currentFiles.filter((_, index) => index !== fileIndex)
    );
    setError('');
    setSuccess('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!selectedFiles.length) {
      setError('Select at least one document to upload.');
      return;
    }

    try {
      setIsUploading(true);
      const result = await AuthService.uploadEmployeeDocuments(
        employeeId,
        selectedFiles
      );
      await onUploaded?.();
      setSelectedFiles([]);
      setSuccess(result?.message || 'Employee documents uploaded successfully.');
    } catch (uploadError) {
      setError(
        uploadError?.response?.data?.message ||
          uploadError?.message ||
          'Unable to upload employee documents. Please try again.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isUploading) onClose?.();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-employee-documents-title"
        className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2
              id="upload-employee-documents-title"
              className="text-lg font-semibold text-slate-900"
            >
              Add Employee Documents
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Upload up to {MAX_FILES_PER_UPLOAD} documents at a time. You can add more in another upload.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            disabled={isUploading}
            className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 p-5">
            <label
              htmlFor="employee-document-files"
              className={`flex min-h-36 flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition ${
                isLimitReached
                  ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
                  : 'cursor-pointer border-slate-300 bg-slate-50 text-slate-600 hover:border-brand-400 hover:bg-brand-50/40'
              }`}
            >
              <UploadCloud size={26} className="mb-2 text-brand-600" />
              <span className="text-sm font-semibold">
                {isLimitReached ? 'Maximum documents reached' : 'Choose documents'}
              </span>
              <span className="mt-1 text-xs">
                PDF, JPG, PNG, DOC or DOCX · 5 MB max per file
              </span>
              <span className="mt-1 text-xs">
                {selectedFiles.length}/{MAX_FILES_PER_UPLOAD} documents selected
              </span>
            </label>
            <input
              id="employee-document-files"
              type="file"
              accept={ACCEPT_ATTRIBUTE}
              multiple
              disabled={isLimitReached || isUploading}
              onChange={handleFileChange}
              className="sr-only"
            />

            {selectedFiles.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Selected files ({selectedFiles.length})
                </p>
                {selectedFiles.map((file, index) => (
                  <div
                    key={`${file.name}-${file.lastModified}-${index}`}
                    className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <FileText size={17} className="shrink-0 text-brand-600" />
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-700">
                      {file.name}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-400">
                      {(file.size / 1024 / 1024).toFixed(2)} MB
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      onClick={() => handleRemoveFile(index)}
                      disabled={isUploading}
                      className="shrink-0 rounded-md p-1.5 text-red-500 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {error}
              </p>
            )}
            {success && (
              <p
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
              >
                {success}
              </p>
            )}
          </div>

          <footer className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isUploading}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={isUploading || selectedFiles.length === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UploadCloud size={16} />
              {isUploading ? 'Uploading...' : 'Upload'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
