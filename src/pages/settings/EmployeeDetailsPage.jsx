import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Eye,
  FileText,
  KeyRound,
  Trash2,
  UploadCloud,
  UserRound,
} from 'lucide-react';

import ConfirmationModal from '@/components/common/ConfirmationModal';
import DocumentPreviewModal from '@/components/common/DocumentPreviewModal';
import {
  buildDocumentPreview,
  downloadBlob,
  toDocumentBlob,
} from '@/utils/documentPreview';
import { ROUTES } from '@/constants/routePaths';
import ChangeEmployeePasswordModal from '@/models/settings/ChangeEmployeePasswordModal';
import UploadEmployeeDocumentsModal from '@/models/settings/UploadEmployeeDocumentsModal';
import AuthService from '@/services/authService';
import { showToast } from '@/store/slices/uiSlice';
import { cn } from '@/utils/helpers';
import useAuth from '@/hooks/useAuth';

const formatValue = (value) => {
  if (value === undefined || value === null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') {
    return value.name || value.label || value.fileName || '—';
  }
  return String(value);
};

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatValue(value);

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

function DetailSection({ title, description, fields }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 bg-slate-50/80 px-4 py-3 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
        {description && (
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        )}
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
        {fields.map(({ label, value, multiline = false }) => (
          <div key={label} className="min-w-0">
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {label}
            </dt>
            <dd
              className={cn(
                'mt-1 break-words text-sm font-medium text-slate-700',
                multiline && 'whitespace-pre-line'
              )}
            >
              {formatValue(value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function getDocumentSource(document) {
  const value = document?.document ?? document?.url ?? document?.dataUrl;
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    return value.url || value.dataUrl || '';
  }
  return '';
}

const getDocumentContent = (document) =>
  document?.document ??
  document?.fileData ??
  document?.documentData ??
  document?.content;

// Turns a saved employee document (Blob, URL, data URI or plain base64) into a Blob.
const getEmployeeDocumentBlob = (documentData) =>
  toDocumentBlob(
    getDocumentContent(documentData) ??
      documentData.url ??
      documentData.documentUrl ??
      documentData.fileUrl,
    documentData.documentContentType || ''
  );

export default function EmployeeDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { role: currentUserRole } = useAuth();
  const isAdmin = currentUserRole?.id === 'ADMIN';
  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [viewingDocumentId, setViewingDocumentId] = useState(null);
  // Document shown in DocumentPreviewModal: { kind, blob, url, fileName }
  const [preview, setPreview] = useState(null);
  const previewRef = useRef(null);
  const [documentToDelete, setDocumentToDelete] = useState(null);
  const [isDeletingDocument, setIsDeletingDocument] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setEmployee(null);
    setLoading(true);
    setError('');

    AuthService.getEmployeeById(id)
      .then((response) => {
        if (!response?.success || !response?.data) {
          throw new Error(response?.message || 'Employee details are unavailable.');
        }
        if (active) setEmployee(response.data);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError?.response?.data?.message ||
              requestError?.message ||
              'Unable to load employee details.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, retryCount]);

  const handleBack = useCallback(() => {
    navigate(`${ROUTES.SETTINGS}?tab=employee`);
  }, [navigate]);

  const closePreview = useCallback(() => {
    setPreview((previous) => {
      if (previous?.url) URL.revokeObjectURL(previous.url);
      return null;
    });
  }, []);

  // Free the preview's object URL when leaving the page with it open.
  useEffect(() => () => {
    if (previewRef.current?.url) URL.revokeObjectURL(previewRef.current.url);
  }, []);
  previewRef.current = preview;

  // Opens the document in DocumentPreviewModal (PDF, image, Word .docx, Excel / CSV, text).
  // Other types (e.g. old .doc) can't be previewed in the browser, so they are downloaded.
  const handleViewDocument = async (document, index) => {
    try {
      setViewingDocumentId(document.id ?? index);
      let documentData = document;
      if (!getDocumentSource(document) && document.id) {
        documentData = { ...document, ...(await AuthService.getEmployeeDocumentById(document.id)) };
      }

      const blob = await getEmployeeDocumentBlob(documentData);
      const nextPreview = buildDocumentPreview(
        blob,
        documentData.fileName || documentData.name || `employee-document-${index + 1}`
      );

      if (nextPreview.kind === 'download') {
        downloadBlob(nextPreview.blob, nextPreview.fileName);
        dispatch(
          showToast({
            type: 'success',
            message: "This file type can't be previewed, so it was downloaded.",
          })
        );
        return;
      }

      closePreview();
      setPreview(nextPreview);
    } catch (viewError) {
      console.error('Employee document viewing error:', viewError);
      dispatch(
        showToast({
          type: 'error',
          message:
            viewError?.response?.data?.message ||
            viewError?.message ||
            'Unable to open the document.',
        })
      );
    } finally {
      setViewingDocumentId(null);
    }
  };

  const handleDeleteDocument = async () => {
    if (!documentToDelete?.id || isDeletingDocument) return;

    try {
      setIsDeletingDocument(true);
      const result = await AuthService.deleteEmployeeDocument(
        documentToDelete.id
      );
      dispatch(
        showToast({
          type: 'success',
          message: result?.message || 'Employee document deleted successfully.',
        })
      );
      setDocumentToDelete(null);
      setRetryCount((count) => count + 1);
    } catch (deleteError) {
      dispatch(
        showToast({
          type: 'error',
          message:
            deleteError?.response?.data?.message ||
            deleteError?.message ||
            'Unable to delete employee document.',
        })
      );
    } finally {
      setIsDeletingDocument(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl animate-pulse rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="h-5 w-48 rounded bg-slate-200" />
        <div className="mt-4 h-4 w-full max-w-md rounded bg-slate-100" />
        <div className="mt-8 h-40 rounded-xl bg-slate-100" />
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">
          Employee details not available
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {error || `No employee data was found for ID: ${id || '—'}.`}
        </p>
        {error && (
          <button
            type="button"
            onClick={() => setRetryCount((count) => count + 1)}
            className="mt-4 font-semibold text-brand-700 underline underline-offset-2"
          >
            Retry
          </button>
        )}
        <button
          type="button"
          onClick={handleBack}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <ArrowLeft size={16} />
          Back to employees
        </button>
      </div>
    );
  }

  const documents = Array.isArray(employee.documents) ? employee.documents : [];
  const profile = typeof employee.profile === 'string' ? employee.profile : '';
  const name = employee.name || 'Employee';
  const role = employee.roleDetails?.name || employee.role;

  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-6">
      <button
        type="button"
        onClick={handleBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 transition hover:text-brand-800"
      >
        <ArrowLeft size={17} />
        Back to employees
      </button>

      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:p-5">
        {profile ? (
          <img
            src={profile}
            alt={`${name} profile`}
            className="h-16 w-16 shrink-0 rounded-2xl border border-slate-200 object-cover"
          />
        ) : (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
            <UserRound size={28} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-600">
            Employee Profile
          </p>
          <h1 className="mt-1 break-words text-xl font-semibold text-slate-900">
            {name}
          </h1>
          <p className="mt-1 break-words text-sm text-slate-500">
            {formatValue(role)}
            {employee.department ? ` · ${employee.department}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
          <span
            className={cn(
              'inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold',
              employee.active
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-600'
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                employee.active ? 'bg-emerald-600' : 'bg-slate-400'
              )}
            />
            {employee.active ? 'Active' : 'Inactive'}
          </span>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsChangePasswordOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-700 transition hover:bg-brand-100"
            >
              <KeyRound size={14} />
              Change password
            </button>
          )}
        </div>
      </section>

      <DetailSection
        title="Personal Details"
        description="Personal and emergency contact information."
        fields={[
          { label: 'Employee ID', value: employee.employeeId || employee.id },
          { label: 'Full Name', value: employee.name },
          { label: 'Gender', value: employee.gender },
          { label: 'Date of Birth', value: formatDate(employee.dateOfBirth) },
          { label: 'Mobile Number', value: employee.mobileNumber },
          { label: 'Email Address', value: employee.email },
          { label: 'Aadhaar Number', value: employee.aadhaarNumber },
          { label: 'Emergency Contact Name', value: employee.emergencyContactName },
          { label: 'Emergency Contact Number', value: employee.emergencyContactNumber },
          { label: 'Current Address', value: employee.currentAddress, multiline: true },
          { label: 'Permanent Address', value: employee.permanentAddress, multiline: true },
        ]}
      />

      <DetailSection
        title="Employment Details"
        description="Role, department, and employment information."
        fields={[
          { label: 'Date of Joining', value: formatDate(employee.dateOfJoining) },
          { label: 'Employee Type', value: employee.employeeType },
          { label: 'Department', value: employee.department },
          { label: 'Designation', value: employee.designation },
          { label: 'Work Email', value: employee.workEmail },
          { label: 'Role', value: role },
          { label: 'Account Status', value: employee.active ? 'Active' : 'Inactive' },
          { label: 'Created On', value: formatDate(employee.createdAt || employee.createdOn) },
        ]}
      />

      <DetailSection
        title="Banking Details"
        description="Bank account and tax identification information."
        fields={[
          { label: 'Bank Name', value: employee.bankName },
          { label: 'Account Holder Name', value: employee.accountHolderName },
          { label: 'Bank Account Number', value: employee.bankAccountNumber },
          { label: 'IFSC Code', value: employee.ifscCode },
          { label: 'PAN Number', value: employee.panNumber },
        ]}
      />

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">Employee Documents</h2>
            <p className="mt-1 text-xs text-slate-500">
              {documents.length} document{documents.length === 1 ? '' : 's'} on file.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsUploadModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-700"
          >
            <UploadCloud size={15} />
            Add Documents
          </button>
        </div>
        {documents.length ? (
          <div className="divide-y divide-slate-100">
            {documents.map((document, index) => {
              const canView = Boolean(getDocumentSource(document) || document.id);
              return (
                <div
                  key={document.id || `${document.fileName || document.name || 'document'}-${index}`}
                  className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                      <FileText size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium text-slate-800">
                        {document.fileName || document.name || `Document ${index + 1}`}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {document.documentContentType || 'Uploaded document'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 sm:shrink-0">
                    <button
                      type="button"
                      onClick={() => handleViewDocument(document, index)}
                      disabled={!canView || viewingDocumentId === (document.id ?? index)}
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
                    >
                      <Eye size={14} />
                      {viewingDocumentId === (document.id ?? index) ? 'Opening...' : 'View'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocumentToDelete(document)}
                      disabled={!document.id || isDeletingDocument}
                      aria-label={`Delete ${document.fileName || 'employee document'}`}
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Trash2 size={14} />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-4 py-8 text-center text-sm text-slate-500">
            No employee documents are available.
          </div>
        )}
      </section>

      <UploadEmployeeDocumentsModal
        open={isUploadModalOpen}
        employeeId={employee.id || id}
        onClose={() => setIsUploadModalOpen(false)}
        onUploaded={() => setRetryCount((count) => count + 1)}
      />

      {isAdmin && (
        <ChangeEmployeePasswordModal
          open={isChangePasswordOpen}
          employeeId={employee.id || id}
          employeeName={name}
          onClose={() => setIsChangePasswordOpen(false)}
          onSuccess={(response) => {
            dispatch(
              showToast({
                type: 'success',
                message: response.message || 'Employee password reset successfully.',
              })
            );
            setIsChangePasswordOpen(false);
          }}
        />
      )}

      <DocumentPreviewModal
        preview={preview}
        onClose={closePreview}
        onDownload={() => preview && downloadBlob(preview.blob, preview.fileName)}
      />

      <ConfirmationModal
        open={Boolean(documentToDelete)}
        onClose={() => {
          if (!isDeletingDocument) setDocumentToDelete(null);
        }}
        onConfirm={handleDeleteDocument}
        title="Delete Employee Document"
        message={`Are you sure you want to delete ${
          documentToDelete?.fileName || 'this document'
        }? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        isLoading={isDeletingDocument}
      />
    </div>
  );
}
