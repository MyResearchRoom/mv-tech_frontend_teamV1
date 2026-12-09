import { useEffect, useMemo, useState } from 'react';
import {
  X,
  UserPlus,
  Pencil,
  Eye,
  EyeOff,
  UploadCloud,
  FileText,
  Trash2,
  Copy,
} from 'lucide-react';

import {
  FormImageUpload,
  FormInput,
  FormSelect,
  FormTextarea,
} from '@/components/common/FormFields';
import FormManagedSelect from '@/components/common/FormManagedSelect';
import AddMoreButton from '@/components/common/AddMoreButton';
import AddOptionModal from '@/models/AddOptionModal';
import MasterDropdownService, { MASTER_TYPE_CODES } from '@/services/masterDropdownService';
import RoleService from '@/services/roleService';
import renameMasterOption from '@/utils/renameMasterOption';

const genders = ['Male', 'Female', 'Other'];
const employeeTypes = ['Full Time', 'Part Time', 'Contract', 'Intern', 'Temporary'];


const dropdownFields = {
  employeeType: {
    typeCode: MASTER_TYPE_CODES.EMPLOYEE_TYPE,
    name: 'employeeType',
    title: 'Add Employee Type',
    label: 'Employee type',
    options: employeeTypes,
  },
  department: {
    typeCode: MASTER_TYPE_CODES.DEPARTMENT,
    name: 'department',
    title: 'Add Department',
    label: 'Department',
    options: [],
  },
  designation: {
    typeCode: MASTER_TYPE_CODES.DESIGNATION,
    name: 'designation',
    title: 'Add Designation',
    label: 'Designation',
    options: [],
  },
};

// "admin", "Admin" and "ADMIN" all count as the admin role.
const isAdminRole = (name) => String(name || '').trim().toUpperCase() === 'ADMIN';

const dropdownTypeCodes =Object.values(dropdownFields).map(({ typeCode }) => typeCode);

// Documents: max 5 per employee, 5 MB each (matches the backend upload limit).
const MAX_FILES = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx'];
const ACCEPT_ATTRIBUTE = ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(',');

const getExtension = (fileName = '') => fileName.split('.').pop()?.toLowerCase() || '';
const isImageFile = (file) => file?.type?.startsWith('image/');
const formatFileSize = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

function Section({ number, title, subtitle, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200">
      <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-xs font-semibold text-white">
          {number}
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
          {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function Field({ children, span = false }) {
  return <div className={`min-w-0 ${span ? 'sm:col-span-2' : ''}`}>{children}</div>;
}

// Add or edit a role directly in the roles table.
function AddRoleModal({ existingNames = [], role = null, onSaved, onClose }) {
  const [name, setName] = useState(role?.name || '');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const isEditing = Boolean(role?.id);

  useEffect(() => {
    setName(role?.name || '');
    setError('');
    setIsSaving(false);
  }, [role?.id, role?.name]);

  const handleSave = async () => {
    if (isSaving) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Role name is required.');
      return;
    }

    // Same conversion the backend does: "site engineer" -> "SITE_ENGINEER"
    const normalized = trimmed.replace(/\s+/g, '_').toUpperCase();
    const currentNormalized = role?.name
      ?.trim()
      .replace(/\s+/g, '_')
      .toUpperCase();
    if (
      existingNames.some(
        (existingName) =>
          existingName
            .trim()
            .replace(/\s+/g, '_')
            .toUpperCase() === normalized &&
          existingName
            .trim()
            .replace(/\s+/g, '_')
            .toUpperCase() !== currentNormalized
      )
    ) {
      setError('This role already exists.');
      return;
    }

    try {
      setIsSaving(true);
      const result = isEditing
        ? await RoleService.editRole(role.id, trimmed)
        : await RoleService.addRole(trimmed);
      if (result?.success === false) {
        throw new Error(result?.message || `Unable to ${isEditing ? 'edit' : 'add'} role.`);
      }

      const savedRole =
        result?.data ||
        (isEditing
          ? {
              ...role,
              name: normalized,
            }
          : null);
      if (!savedRole) {
        throw new Error(result?.message || 'Unable to add role.');
      }

      onSaved?.(savedRole);
    } catch (saveError) {
      setError(
        saveError?.response?.data?.message ||
          saveError?.message ||
          `Unable to ${isEditing ? 'edit' : 'add'} role.`
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSaving) onClose?.();
      }}
    >
      <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
        <h2 className="text-sm font-semibold text-slate-800">
          {isEditing ? 'Edit Employee Role' : 'Add Employee Role'}
        </h2>
        <p className="mt-1 text-xs text-slate-500">Saved in capitals with underscores, e.g. SITE_ENGINEER.</p>
        <input
          autoFocus
          value={name}
          maxLength={50}
          disabled={isSaving}
          onChange={(event) => {
            setName(event.target.value);
            setError('');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              handleSave();
            }
          }}
          placeholder="Enter role name"
          className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {isSaving
              ? isEditing
                ? 'Updating...'
                : 'Saving...'
              : isEditing
                ? 'Update Role'
                : 'Add Role'}
          </button>
        </div>
      </div>
    </div>
  );
}

function DocumentThumbnail({ previewUrl, alt }) {
  if (previewUrl) {
    return (
      <img
        src={previewUrl}
        alt={alt}
        className="h-10 w-10 shrink-0 rounded-md border border-slate-200 object-cover"
      />
    );
  }

  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600">
      <FileText size={18} />
    </div>
  );
}

const valueOf = (formData, name) => formData.get(name)?.toString().trim() || '';

export default function AddEmployeeModal({
  open,
  onClose,
  onSubmit,
  employee = null,
  isEdit = false,
}) {
  const [error, setError] = useState('');
  const [dropdownError, setDropdownError] = useState('');
  const [documentError, setDocumentError] = useState('');
  const [masterOptions, setMasterOptions] = useState({});
  const [activeDropdown, setActiveDropdown] = useState(null);
  // Master value being renamed: { field, id, name } (field = key of dropdownFields)
  const [editOptionTarget, setEditOptionTarget] = useState(null);
  const [roles, setRoles] = useState([]);
  const [showAddRole, setShowAddRole] = useState(false);
  const [roleToEdit, setRoleToEdit] = useState(null);
  const [selectedRoleName, setSelectedRoleName] = useState(
    employee?.roleDetails?.name || ''
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [selectedProfileFile, setSelectedProfileFile] = useState(null);
  const [profilePreviewUrl, setProfilePreviewUrl] = useState('');
  const [currentAddress, setCurrentAddress] = useState(employee?.currentAddress || '');
  const [permanentAddress, setPermanentAddress] = useState(employee?.permanentAddress || '');
  const [selectedFiles, setSelectedFiles] = useState([]);

  const isDocumentLimitReached = selectedFiles.length >= MAX_FILES;

  // Reset the form state every time the modal opens or a different employee is loaded.
  useEffect(() => {
    if (!open) return;
    setError('');
    setDropdownError('');
    setDocumentError('');
    setIsSubmitting(false);
    setShowPassword(false);
    setSelectedProfileFile(null);
    setCurrentAddress(employee?.currentAddress || '');
    setPermanentAddress(employee?.permanentAddress || '');
    setSelectedFiles([]);
    setSelectedRoleName(employee?.roleDetails?.name || '');
    setRoleToEdit(null);
    setActiveDropdown(null);
    setEditOptionTarget(null);
  }, [open, employee?.id]);

  // Load the managed dropdown options.
  useEffect(() => {
    if (!open) return undefined;

    let active = true;
    MasterDropdownService.getGroupedByType(dropdownTypeCodes)
      .then((options) => {
        if (active) setMasterOptions(options);
      })
      .catch((loadError) => {
        if (active) {
          setDropdownError(loadError?.message || 'Unable to load employee dropdown options.');
        }
      });

    RoleService.getAllRoles()
      .then((result) => {
        if (active) setRoles(Array.isArray(result?.data) ? result.data : []);
      })
      .catch((loadError) => {
        if (active) {
          setDropdownError(
            loadError?.response?.data?.message || 'Unable to load employee roles.'
          );
        }
      });

    return () => {
      active = false;
    };
  }, [open]);

  // Employee photo preview.
  useEffect(() => {
    if (!selectedProfileFile) {
      setProfilePreviewUrl(typeof employee?.profile === 'string' ? employee.profile : '');
      return undefined;
    }

    const previewUrl = URL.createObjectURL(selectedProfileFile);
    setProfilePreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [employee?.profile, selectedProfileFile]);

  // Preview URLs for newly selected documents (images get a thumbnail, all files can be opened).
  const selectedFilePreviews = useMemo(
    () => selectedFiles.map((file) => URL.createObjectURL(file)),
    [selectedFiles]
  );

  useEffect(
    () => () => selectedFilePreviews.forEach((url) => URL.revokeObjectURL(url)),
    [selectedFilePreviews]
  );

  if (!open) return null;

  const getDropdownOptions = (field) => {
    const managedOptions = masterOptions[field.typeCode] || [];
    const seen = new Set(managedOptions.map((option) => String(option.name ?? '').toLowerCase()));
    const currentValue = field.name ? employee?.[field.name] : '';
    const legacyOption =
      currentValue && !seen.has(String(currentValue).toLowerCase())
        ? [{ name: currentValue }]
        : [];
    if (legacyOption.length) seen.add(String(currentValue).toLowerCase());
    return [
      ...managedOptions,
      ...legacyOption,
      ...field.options.filter((option) => !seen.has(option.toLowerCase())),
    ];
  };

  // Props that give a master dropdown its edit (pencil) and delete (trash) icons.
  // Only values saved in the backend (they have an id) can be edited or deleted.
  const masterOptionActions = (fieldKey) => ({
    onEdit: (option) => setEditOptionTarget({ field: fieldKey, id: option.id, name: option.name }),
    canEdit: (option) => Boolean(option?.id),
    onDelete: (option) => handleDeleteOption(dropdownFields[fieldKey].typeCode, option),
    canDelete: (option) => Boolean(option?.id),
  });

  const handleOptionRenamed = (record) => {
    const { typeCode } = dropdownFields[editOptionTarget.field];
    setMasterOptions((previous) => ({
      ...previous,
      [typeCode]: renameMasterOption(previous[typeCode], record),
    }));
    setEditOptionTarget(null);
    setDropdownError('');
  };

  const handleDeleteOption = async (typeCode, option) => {
    if (!option?.id) return;

    try {
      await MasterDropdownService.deleteValue(option.id);
      setMasterOptions((previous) => ({
        ...previous,
        [typeCode]: (previous[typeCode] || []).filter((existing) => existing.id !== option.id),
      }));
    } catch (deleteError) {
      setDropdownError(
        deleteError?.response?.data?.message ||
          deleteError?.message ||
          'Unable to delete dropdown option.'
      );
    }
  };

  const handleDeleteRole = async (option) => {
    if (!option?.id) return;

    try {
      await RoleService.deleteRole(option.id);
      setRoles((previous) => previous.filter((role) => role.id !== option.id));
      if (selectedRoleName === option.name) setSelectedRoleName('');
    } catch (deleteError) {
      setDropdownError(
        deleteError?.response?.data?.message ||
          deleteError?.message ||
          'Unable to delete role.'
      );
    }
  };

  const handleEditRole = (option) => {
    if (!option?.id) return;
    setRoleToEdit(option);
    setShowAddRole(true);
  };

  const handleFileChange = (event) => {
    const pickedFiles = Array.from(event.target.files || []);
    // Clear the input so the same file can be picked again after removing it.
    event.target.value = '';
    if (!pickedFiles.length) return;

    const messages = [];
    const accepted = [];
    let slotsLeft = MAX_FILES - selectedFiles.length;

    for (const file of pickedFiles) {
      if (!ALLOWED_EXTENSIONS.includes(getExtension(file.name))) {
        messages.push(`${file.name}: only PDF, JPG, PNG, DOC and DOCX files are allowed.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        messages.push(`${file.name}: file must be 5 MB or smaller.`);
        continue;
      }
      const isDuplicate = [...selectedFiles, ...accepted].some(
        (existing) => existing.name === file.name && existing.size === file.size
      );
      if (isDuplicate) {
        messages.push(`${file.name}: file is already selected.`);
        continue;
      }
      if (slotsLeft <= 0) {
        messages.push(`Only ${MAX_FILES} documents can be uploaded. Extra files were skipped.`);
        break;
      }
      accepted.push(file);
      slotsLeft -= 1;
    }

    if (accepted.length) setSelectedFiles((previous) => [...previous, ...accepted]);
    setDocumentError(messages.join(' '));
  };

  const removeFile = (index) => {
    setSelectedFiles((previous) => previous.filter((_, fileIndex) => fileIndex !== index));
    setDocumentError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    const formData = new FormData(form);

    // The dropdown shows role names; the backend needs the role id
    const selectedRoleName = valueOf(formData, 'role');
    const selectedRole = roles.find((role) => role.name === selectedRoleName);

    const employeePayload = {
      // Personal details
      profile: selectedProfileFile?.size ? selectedProfileFile : null,
      name: valueOf(formData, 'name'),
      gender: valueOf(formData, 'gender') || null,
      dateOfBirth: valueOf(formData, 'dateOfBirth') || null,
      mobileNumber: valueOf(formData, 'mobileNumber'),
      email: valueOf(formData, 'email').toLowerCase(),
      aadhaarNumber: valueOf(formData, 'aadhaarNumber'),
      permanentAddress: valueOf(formData, 'permanentAddress') || null,
      currentAddress: valueOf(formData, 'currentAddress'),
      emergencyContactName: valueOf(formData, 'emergencyContactName') || null,
      emergencyContactNumber: valueOf(formData, 'emergencyContactNumber') || null,

      // Employment details
      dateOfJoining: valueOf(formData, 'dateOfJoining') || null,
      employeeType: valueOf(formData, 'employeeType'),
      department: valueOf(formData, 'department') || null,
      designation: valueOf(formData, 'designation') || null,
      workEmail: valueOf(formData, 'workEmail').toLowerCase(),
      roleId: selectedRole?.id ?? null,

      // Banking details
      bankName: valueOf(formData, 'bankName') || null,
      accountHolderName: valueOf(formData, 'accountHolderName') || null,
      bankAccountNumber: valueOf(formData, 'bankAccountNumber') || null,
      ifscCode: valueOf(formData, 'ifscCode').toUpperCase() || null,
      panNumber: valueOf(formData, 'panNumber').toUpperCase() || null,

    };

    if (!isEdit) {
      employeePayload.documents = selectedFiles;
      employeePayload.password = formData.get('password') || '';
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (employeePayload.dateOfBirth && new Date(employeePayload.dateOfBirth) >= today) {
      setError('Date of birth must be earlier than today.');
      return;
    }

    if (
      employeePayload.dateOfBirth &&
      employeePayload.dateOfJoining &&
      new Date(employeePayload.dateOfJoining) <= new Date(employeePayload.dateOfBirth)
    ) {
      setError('Date of joining must be after date of birth.');
      return;
    }

    if (!employeePayload.roleId) {
      setError('Please select an employee role.');
      return;
    }

    try {
      setIsSubmitting(true);
      const result = await onSubmit?.(employeePayload);
      if (result === false) return;

      form.reset();
      setSelectedProfileFile(null);
      setSelectedFiles([]);
      setError('');
      onClose?.();
    } catch (submitError) {
      setError(submitError?.message || 'Unable to save employee details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const visibleError = error || dropdownError;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-2 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="employee-modal-title"
        className="flex max-h-[95dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between border-b border-slate-200 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[10px] font-bold tracking-[0.2em] text-brand-600">
              EMPLOYEE MANAGEMENT
            </p>
            <h1 id="employee-modal-title" className="mt-1 text-lg font-semibold text-slate-900 sm:text-xl">
              {isEdit ? 'Edit Employee' : 'Add New Employee'}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {isEdit
                ? 'Update employee details and employment information.'
                : 'Add personal, employment, banking and document details.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            disabled={isSubmitting}
            onClick={onClose}
            className="ml-3 rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </header>

        <form
          key={`${isEdit ? 'edit' : 'add'}-${employee?.id || 'new'}`}
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="thin-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-6">
            <Section number="1" title="Personal Details" subtitle="Personal identity and contact information">
              <Field span>
                <FormImageUpload
                  label="Employee Photo"
                  name="profile"
                  accept="image/png,image/jpeg,image/jpg"
                  imageLabel="employee photo"
                  previewUrl={profilePreviewUrl}
                  fileName={selectedProfileFile?.name}
                  onChange={setSelectedProfileFile}
                  hint="Optional. Upload a JPG or PNG image."
                />
              </Field>

              <Field>
                <FormInput
                  label="Name"
                  name="name"
                  required
                  minLength={2}
                  maxLength={100}
                  placeholder="Enter name"
                  defaultValue={employee?.name || ''}
                 pattern="[A-Za-z][A-Za-z .'\-]*"
                  title="Enter a valid name."
                />
              </Field>
              <Field>
                <FormSelect
                  label="Gender"
                  name="gender"
                  required
                  options={genders}
                  defaultValue={employee?.gender || ''}
                />
              </Field>
              <Field>
                <FormInput
                  label="Date of Birth"
                  name="dateOfBirth"
                  type="date"
                  required
                  defaultValue={employee?.dateOfBirth?.slice?.(0, 10) || ''}
                />
              </Field>
              <Field>
                <FormInput
                  label="Mobile Number"
                  name="mobileNumber"
                  type="tel"
                  required
                  inputMode="numeric"
                  pattern="[6-9][0-9]{9}"
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  defaultValue={employee?.mobileNumber || ''}
                  title="Enter a valid 10-digit Indian mobile number."
                />
              </Field>
              <Field>
                <FormInput
                  label="Email Address"
                  name="email"
                  type="email"
                  required
                  maxLength={100}
                  placeholder="employee@example.com"
                  defaultValue={employee?.email || ''}
                />
              </Field>
              <Field>
                <FormInput
                  label="Aadhaar Number"
                  name="aadhaarNumber"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{12}"
                  maxLength={12}
                  placeholder="12-digit Aadhaar number"
                  defaultValue={employee?.aadhaarNumber || ''}
                  title="Aadhaar number must contain exactly 12 digits."
                />
              </Field>
             
              <Field>
                <FormTextarea
                  label="Current Address"
                  name="currentAddress"
                  required
                  rows={2}
                  maxLength={500}
                  placeholder="Enter current address"
                  value={currentAddress}
                  onChange={(event) => setCurrentAddress(event.target.value)}
                />
                {/* One-time copy: permanent address stays editable and does not follow later typing */}
                <button
                  type="button"
                  onClick={() => setPermanentAddress(currentAddress)}
                  disabled={!currentAddress.trim()}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-brand-600 transition hover:text-brand-700 disabled:cursor-not-allowed disabled:text-slate-400"
                >
                  <Copy size={13} />
                  Copy to permanent address
                </button>
              </Field>

              <Field>
                <FormTextarea
                  label="Permanent Address"
                  name="permanentAddress"
                  rows={2}
                  maxLength={500}
                  placeholder="Enter permanent address"
                  value={permanentAddress}
                  onChange={(event) => setPermanentAddress(event.target.value)}
                />
              </Field>

              <Field>
                <FormInput
                  label="Emergency Contact Name"
                  name="emergencyContactName"
                  minLength={2}
                  maxLength={100}
                  placeholder="Contact person name"
                  defaultValue={employee?.emergencyContactName || ''}
                />
              </Field>
              <Field>
                <FormInput
                  label="Emergency Contact Number"
                  name="emergencyContactNumber"
                  type="tel"
                  inputMode="numeric"
                  pattern="[6-9][0-9]{9}"
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  defaultValue={employee?.emergencyContactNumber || ''}
                  title="Enter a valid 10-digit Indian mobile number."
                />
              </Field>
            </Section>

            <Section number="2" title="Employment Details" subtitle="Employment information">
              <Field>
                <FormInput
                  label="Date of Joining"
                  name="dateOfJoining"
                  type="date"
                  required
                  defaultValue={employee?.dateOfJoining?.slice?.(0, 10) || ''}
                />
              </Field>
              <Field>
                <FormManagedSelect
                  label="Employee Type"
                  name="employeeType"
                  required
                  options={getDropdownOptions(dropdownFields.employeeType)}
                  defaultValue={employee?.employeeType || ''}
                  {...masterOptionActions('employeeType')}
                />
                <AddMoreButton onClick={() => setActiveDropdown('employeeType')} />
              </Field>
              <Field>
                <FormManagedSelect
                  label="Department"
                  name="department"
                  options={getDropdownOptions(dropdownFields.department)}
                  defaultValue={employee?.department || ''}
                  {...masterOptionActions('department')}
                />
                <AddMoreButton onClick={() => setActiveDropdown('department')} />
              </Field>
              <Field>
                <FormManagedSelect
                  label="Designation"
                  name="designation"
                  options={getDropdownOptions(dropdownFields.designation)}
                  defaultValue={employee?.designation || ''}
                  {...masterOptionActions('designation')}
                />
                <AddMoreButton onClick={() => setActiveDropdown('designation')} />
              </Field>
            </Section>

            <Section number="3" title="Employee Credentials" subtitle="Login email, role and password">
              <Field>
                <FormInput
                  label="Work Email"
                  name="workEmail"
                  type="email"
                  required
                  maxLength={100}
                  placeholder="name@company.com"
                  defaultValue={employee?.workEmail || ''}
                />
              </Field>

              <Field>
                <FormManagedSelect
                  label="Role"
                  name="role"
                  required
                  options={roles}
                  value={selectedRoleName}
                  onChange={(event) => setSelectedRoleName(event.target.value)}
                  onEdit={handleEditRole}
                  onDelete={handleDeleteRole}
                  // ADMIN can't be edited or deleted: the backend checks admin access by that name.
                  canEdit={(option) => Boolean(option?.id) && !isAdminRole(option.name)}
                  canDelete={(option) => Boolean(option?.id) && !isAdminRole(option.name)}
                />
                <AddMoreButton onClick={() => setShowAddRole(true)} />
              </Field>
              {!isEdit && (
                <Field>
                  <div className="relative">
                    <FormInput
                      label="Password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={64}
                      autoComplete="new-password"
                      placeholder="Create login password"
                      title="Password must contain at least 8 characters."
                      className="pr-10"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((visible) => !visible)}
                      className="absolute right-2 top-[31px] rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100"
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </Field>
              )}
            </Section>

            <Section number="4" title="Banking Details" subtitle="Basic bank account information">
              <Field>
                <FormInput
                  label="Bank Name"
                  name="bankName"
                  maxLength={100}
                  placeholder="Enter bank name"
                  defaultValue={employee?.bankName || ''}
                />
              </Field>
              <Field>
                <FormInput
                  label="Account Holder Name"
                  name="accountHolderName"
                  maxLength={100}
                  placeholder="Name as per bank account"
                  defaultValue={employee?.accountHolderName || ''}
                />
              </Field>
              <Field>
                <FormInput
                  label="Bank Account Number"
                  name="bankAccountNumber"
                  inputMode="numeric"
                  pattern="[0-9]{9,18}"
                  maxLength={18}
                  placeholder="9 to 18 digits"
                  defaultValue={employee?.bankAccountNumber || ''}
                  title="Account number must contain 9 to 18 digits."
                />
              </Field>
              <Field>
                <FormInput
                  label="IFSC Code"
                  name="ifscCode"
                  maxLength={11}
                  pattern="[A-Za-z]{4}0[A-Za-z0-9]{6}"
                  placeholder="ABCD0123456"
                  defaultValue={employee?.ifscCode || ''}
                  title="Enter a valid 11-character IFSC code."
                />
              </Field>
              <Field>
                <FormInput
                  label="PAN Number"
                  name="panNumber"
                  maxLength={10}
                  pattern="[A-Za-z]{5}[0-9]{4}[A-Za-z]"
                  placeholder="ABCDE1234F"
                  defaultValue={employee?.panNumber || ''}
                  title="Enter a valid PAN number."
                />
              </Field>
            </Section>

            {!isEdit && (
            <Section number="5" title="Employee Documents" subtitle="Upload up to 5 employee documents">
              <Field span>
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5">
                  <div className="flex flex-col items-center justify-center text-center">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                      <UploadCloud size={24} />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-800">
                      Upload employee documents
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      PAN card, Aadhaar card, resume, certificates and other documents.
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Supported formats: PDF, JPG, PNG, DOC and DOCX (max 5 MB each)
                    </p>
                    <p className="mt-1 text-xs font-medium text-amber-600">
                      Maximum {MAX_FILES} documents allowed ({selectedFiles.length}/{MAX_FILES} selected).
                    </p>

                    <label
                      className={`mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white transition ${
                        isDocumentLimitReached || isSubmitting
                          ? 'cursor-not-allowed bg-slate-400'
                          : 'cursor-pointer bg-brand-600 hover:bg-brand-700'
                      }`}
                    >
                      <UploadCloud size={15} />
                      {isDocumentLimitReached ? 'Maximum Files Reached' : 'Choose Files'}
                      <input
                        type="file"
                        multiple
                        accept={ACCEPT_ATTRIBUTE}
                        onChange={handleFileChange}
                        disabled={isDocumentLimitReached || isSubmitting}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {documentError && (
                    <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                      {documentError}
                    </p>
                  )}

                  {/* Newly selected documents */}
                  {selectedFiles.length > 0 && (
                    <div className="mt-5 space-y-2 border-t border-slate-200 pt-4">
                      <p className="text-xs font-semibold text-slate-700">
                        Selected Documents ({selectedFiles.length})
                      </p>
                      {selectedFiles.map((file, index) => (
                        <div
                          key={`${file.name}-${file.size}-${index}`}
                          className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <DocumentThumbnail
                              previewUrl={isImageFile(file) ? selectedFilePreviews[index] : ''}
                              alt={file.name}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-slate-700">{file.name}</p>
                              <p className="text-[10px] text-slate-400">{formatFileSize(file.size)}</p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <a
                              href={selectedFilePreviews[index]}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-md p-1.5 text-brand-600 transition hover:bg-brand-50"
                              title="Preview file"
                            >
                              <Eye size={15} />
                            </a>
                            <button
                              type="button"
                              onClick={() => removeFile(index)}
                              disabled={isSubmitting}
                              className="rounded-md p-1.5 text-red-500 transition hover:bg-red-50 disabled:opacity-50"
                              title="Remove file"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Field>
            </Section>
            )}

            {visibleError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {visibleError}
              </p>
            )}
          </div>

          <footer className="flex shrink-0 flex-col gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-[11px] text-slate-500">Fields marked with an asterisk are required.</p>
            <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isEdit ? <Pencil size={16} /> : <UserPlus size={16} />}
                {isSubmitting ? 'Saving...' : isEdit ? 'Update Employee' : 'Add Employee'}
              </button>
            </div>
          </footer>
        </form>
      </div>

      {activeDropdown && (
        <AddOptionModal
          open
          typeCode={dropdownFields[activeDropdown].typeCode}
          title={dropdownFields[activeDropdown].title}
          label={dropdownFields[activeDropdown].label}
          existingOptions={getDropdownOptions(dropdownFields[activeDropdown]).map((option) =>
            typeof option === 'string' ? option : option.name
          )}
          onSaved={(record) => {
            const { typeCode } = dropdownFields[activeDropdown];
            setMasterOptions((previous) => ({
              ...previous,
              [typeCode]: [...(previous[typeCode] || []), record],
            }));
            setActiveDropdown(null);
            setDropdownError('');
          }}
          onClose={() => setActiveDropdown(null)}
        />
      )}

      {editOptionTarget && (
        <AddOptionModal
          open
          editOption={editOptionTarget}
          label={dropdownFields[editOptionTarget.field].label}
          placeholder={`Enter ${dropdownFields[editOptionTarget.field].label.toLowerCase()}`}
          existingOptions={getDropdownOptions(dropdownFields[editOptionTarget.field]).map((option) =>
            typeof option === 'string' ? option : option.name
          )}
          onSaved={handleOptionRenamed}
          onClose={() => setEditOptionTarget(null)}
        />
      )}

      {showAddRole && (
        <AddRoleModal
          role={roleToEdit}
          existingNames={roles.map((role) => role.name)}
          onSaved={(savedRole) => {
            if (roleToEdit) {
              setRoles((previous) =>
                previous.map((role) =>
                  role.id === roleToEdit.id ? savedRole : role
                )
              );
              setSelectedRoleName((current) =>
                current === roleToEdit.name ? savedRole.name : current
              );
            } else {
              setRoles((previous) => [savedRole, ...previous]);
            }
            setShowAddRole(false);
            setRoleToEdit(null);
            setDropdownError('');
          }}
          onClose={() => {
            setShowAddRole(false);
            setRoleToEdit(null);
          }}
        />
      )}
    </div>
  );
}
