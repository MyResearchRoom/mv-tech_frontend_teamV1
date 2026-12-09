import { useEffect, useRef, useState } from 'react';
import {
  Eye,
  File as FileGeneric,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Trash2,
  UploadCloud,
} from 'lucide-react';

import DocumentPreviewModal from '@/components/common/DocumentPreviewModal';
import { downloadBlob, getPreviewKind } from '@/utils/documentPreview';

const ALLOWED_EXTENSIONS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'png', 'jpg', 'jpeg'];
const ACCEPT = ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(',');

const formatSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const getFileIcon = (file) => {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (['xls', 'xlsx', 'csv'].includes(ext))
    return { Icon: FileSpreadsheet, color: 'bg-emerald-50 text-emerald-600' };
  if (['png', 'jpg', 'jpeg'].includes(ext))
    return { Icon: ImageIcon, color: 'bg-purple-50 text-purple-600' };
  if (ext === 'pdf') return { Icon: FileText, color: 'bg-red-50 text-red-600' };
  if (['doc', 'docx'].includes(ext))
    return { Icon: FileText, color: 'bg-blue-50 text-blue-600' };
  return { Icon: FileGeneric, color: 'bg-slate-100 text-slate-600' };
};

export default function DocumentPicker({
  label = 'Document',
  value,                 // File | null
  onChange,              // (File | null) => void
  onError,               // (message: string) => void
  maxSizeMB = 10,
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [preview, setPreview] = useState(null);

  // Revoke any blob URL if the picker unmounts while previewing
  useEffect(() => () => preview?.url && URL.revokeObjectURL(preview.url), [preview]);

  const validateAndSelect = (file) => {
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      onError?.('Allowed file types: PDF, Word, Excel, PNG, JPG.');
      return;
    }
    if (file.size > maxSizeMB * 1024 * 1024) {
      onError?.(`File size must be ${maxSizeMB} MB or less.`);
      return;
    }
    onChange?.(file);
  };

  const handleRemove = () => {
    onChange?.(null);
    // Clear the input so the same file can be selected again
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleView = () => {
    if (!value) return;
    const kind = getPreviewKind(value.type, value.name);
    const url = kind === 'pdf' || kind === 'image' ? URL.createObjectURL(value) : null;
    setPreview({ kind, blob: value, url, fileName: value.name });
  };

  const closePreview = () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };

  const canPreview = value && getPreviewKind(value.type, value.name) !== 'download';
  const fileIcon = value ? getFileIcon(value) : null;

  return (
    <div className="sm:col-span-2">
      <label className="mb-1.5 block text-xs font-medium text-slate-700">{label}</label>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => validateAndSelect(e.target.files?.[0])}
      />

      {!value ? (
        /* Empty state: drop zone */
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            validateAndSelect(e.dataTransfer.files?.[0]);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
            isDragging
              ? 'border-brand-500 bg-brand-50'
              : 'border-slate-300 bg-slate-50 hover:border-brand-400 hover:bg-brand-50/40'
          }`}
        >
          <UploadCloud size={26} className="text-brand-600" />
          <p className="text-sm font-medium text-slate-700">
            Click to upload or drag and drop
          </p>
          <p className="text-[11px] text-slate-500">
            PDF, Word, Excel, PNG or JPG (max {maxSizeMB} MB)
          </p>
        </div>
      ) : (
        /* Selected state: file card */
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${fileIcon.color}`}>
            <fileIcon.Icon size={22} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-800" title={value.name}>
              {value.name}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {formatSize(value.size)}
              {!canPreview && ' · Preview not available for this file type'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {canPreview && (
              <button
                type="button"
                onClick={handleView}
                title="View document"
                aria-label="View document"
                className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50"
              >
                <Eye size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={handleRemove}
              title="Remove document"
              aria-label="Remove document"
              className="rounded-lg p-2 text-red-500 transition hover:bg-red-50"
            >
              <Trash2 size={18} />
            </button>
          </div>
        </div>
      )}

      {value && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-1.5 text-[11px] font-medium text-brand-600 hover:underline"
        >
          Replace file
        </button>
      )}

      <DocumentPreviewModal
        preview={preview}
        onClose={closePreview}
        onDownload={() => preview && downloadBlob(preview.blob, preview.fileName)}
      />
    </div>
  );
}