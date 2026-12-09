import { useEffect, useState } from 'react';
import { ImageIcon, PackagePlus, Pencil, Trash2, UploadCloud, X } from 'lucide-react';
import { useDispatch } from 'react-redux';

import { FormInput } from '@/components/common/FormFields';
import { showToast } from '@/store/slices/uiSlice';

const MAX_PHOTOS = 5;
const MAX_PHOTO_SIZE_MB = 5;
const PHOTO_ACCEPT = '.jpg,.jpeg,.png,.webp';
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function Section({ number, title, subtitle, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200">
      <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-xs font-semibold text-white">
          {number}
        </span>

        <div>
          <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
          {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function Field({ children, span = false }) {
  return <div className={span ? 'sm:col-span-2' : ''}>{children}</div>;
}


function PhotoThumb({ photo, alt }) {
  const [url, setUrl] = useState('');

  useEffect(() => {
    if (photo instanceof File) {
      const objectUrl = URL.createObjectURL(photo);
      setUrl(objectUrl);
      return () => URL.revokeObjectURL(objectUrl);
    }
    setUrl(photo?.photo || photo?.url || '');
    return undefined;
  }, [photo]);

  return url ? (
    <img
      src={url}
      alt={alt}
      className="h-9 w-9 shrink-0 rounded-md border border-slate-200 object-cover"
    />
  ) : (
    <ImageIcon size={17} className="shrink-0 text-brand-600" />
  );
}


export default function AddItemMasterModal({
  open = true,
  initialData = null,
  onSave,
  onClose,
}) {
  const dispatch = useDispatch();
  const isEdit = Boolean(initialData);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [photos, setPhotos] = useState([]);

  useEffect(() => {
    if (!open) return;
    setIsSubmitting(false);
    setPhotos(Array.isArray(initialData?.photos) ? initialData.photos : []);
  }, [open, initialData]);

  if (!open) return null;

  const notifyError = (message) => dispatch(showToast({ type: 'error', message }));

  const photoLimitReached = photos.length >= MAX_PHOTOS;

  const handlePhotoChange = (event) => {
    const newFiles = Array.from(event.target.files || []);
    event.target.value = '';
    if (!newFiles.length) return;

    const remainingSlots = MAX_PHOTOS - photos.length;

    if (remainingSlots <= 0) {
      notifyError(`You can upload a maximum of ${MAX_PHOTOS} photos.`);
      return;
    }

    if (newFiles.length > remainingSlots) {
      notifyError(
        `You can upload only ${remainingSlots} more photo(s). Maximum limit is ${MAX_PHOTOS}.`
      );
      return;
    }

    const invalidType = newFiles.find((file) => !PHOTO_TYPES.includes(file.type));
    if (invalidType) {
      notifyError(`"${invalidType.name}" is not a JPG, PNG or WEBP image.`);
      return;
    }

    const tooLarge = newFiles.find((file) => file.size > MAX_PHOTO_SIZE_MB * 1024 * 1024);
    if (tooLarge) {
      notifyError(`"${tooLarge.name}" is larger than ${MAX_PHOTO_SIZE_MB} MB.`);
      return;
    }

    setPhotos((previous) => [...previous, ...newFiles]);
  };

  const removePhoto = (index) => {
    setPhotos((previous) => previous.filter((_, photoIndex) => photoIndex !== index));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;

    if (!form.checkValidity()) {
      const invalidField = form.querySelector(':invalid');
      notifyError(invalidField?.validationMessage || 'Please correct the highlighted fields.');
      invalidField?.focus();
      return;
    }

    const formData = new FormData(form);
    const text = (name) => formData.get(name)?.trim() || '';
    const gstRateValue = text('gstRate');
    // labour & installation: empty -> 0
    const numberOrZero = (name) => (text(name) === '' ? 0 : Number(text(name)));

    const record = {
      id: initialData?.id,
      productName: text('productName'),
      hsnCode: text('hsnCode'),
      productCategory: text('productCategory'),
      gstRate: gstRateValue === '' ? '' : Number(gstRateValue),
      unit: text('unit'),
      brand: text('brand'),
      itemGroup: text('itemGroup'),
      itemType: text('itemType'),
      modelNumber: text('modelNumber'),
      labourAndInstallationCharges: numberOrZero('labourAndInstallationCharges'),
      gstForLabourAndInstallationCharges: numberOrZero('gstForLabourAndInstallationCharges'),
      photos,
    };

    if (record.productName.length < 2) {
      notifyError('Product name must contain at least 2 characters.');
      return;
    }

    if (!record.brand) {
      notifyError('Brand is required.');
      return;
    }

    if (
      record.gstRate !== '' &&
      (!Number.isFinite(record.gstRate) || record.gstRate < 0 || record.gstRate > 100)
    ) {
      notifyError('GST rate must be a number between 0 and 100.');
      return;
    }

    if (
      !Number.isFinite(record.labourAndInstallationCharges) ||
      record.labourAndInstallationCharges < 0
    ) {
      notifyError('Labour & installation charges must be 0 or more.');
      return;
    }

    if (
      !Number.isFinite(record.gstForLabourAndInstallationCharges) ||
      record.gstForLabourAndInstallationCharges < 0 ||
      record.gstForLabourAndInstallationCharges > 100
    ) {
      notifyError('GST for labour & installation must be a number between 0 and 100.');
      return;
    }

    try {
      setIsSubmitting(true);
      await onSave?.(record);
      onClose?.();
    } catch (saveError) {
      notifyError(
        saveError?.response?.data?.message ||
          saveError?.message ||
          `Unable to ${isEdit ? 'update' : 'add'} item master.`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-master-modal-title"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        {/* Header */}
        <header className="flex shrink-0 items-start justify-between border-b border-slate-200 px-5 py-4 sm:px-7">
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-brand-600">
              ITEM MASTER
            </p>

            <h1
              id="item-master-modal-title"
              className="mt-1 text-xl font-semibold text-slate-900"
            >
              {isEdit ? 'Edit Item Master' : 'Add Item Master'}
            </h1>

            <p className="mt-1 text-xs text-slate-500">
              {isEdit
                ? 'Update product details and photos.'
                : 'Add product details, tax information and photos.'}
            </p>
          </div>

          <button
            type="button"
            aria-label="Close"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </header>

        {/* Form */}
        <form
          key={`${isEdit ? 'edit' : 'add'}-${initialData?.id || 'new'}`}
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="thin-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
            {/* Section 1 */}
            <Section
              number="1"
              title="Product Details"
              subtitle="Name, classification and brand of the product"
            >
              <Field>
                <FormInput
                  label="Product Name"
                  name="productName"
                  placeholder="Enter product name"
                  defaultValue={initialData?.productName || ''}
                  required
                  minLength={2}
                  maxLength={255}
                />
              </Field>

              <Field>
                <FormInput
                  label="Model Number"
                  name="modelNumber"
                  placeholder="Enter model number"
                  defaultValue={initialData?.modelNumber || ''}
                  maxLength={100}
                />
              </Field>

              <Field>
                <FormInput
                  label="Product Category"
                  name="productCategory"
                  placeholder="Enter product category"
                  defaultValue={initialData?.productCategory || ''}
                  maxLength={150}
                />
              </Field>

              <Field>
                <FormInput
                  label="Brand"
                  name="brand"
                  placeholder="Enter brand"
                  defaultValue={initialData?.brand || ''}
                  required
                  maxLength={150}
                />
              </Field>

              <Field>
                <FormInput
                  label="Item Group"
                  name="itemGroup"
                  placeholder="Enter item group"
                  defaultValue={initialData?.itemGroup || ''}
                  maxLength={100}
                />
              </Field>

              <Field>
                <FormInput
                  label="Item Type"
                  name="itemType"
                  placeholder="Enter item type"
                  defaultValue={initialData?.itemType || ''}
                  maxLength={100}
                />
              </Field>
            </Section>

            {/* Section 2 */}
            <Section
              number="2"
              title="Tax & Unit"
              subtitle="HSN code, GST rate and unit of measurement"
            >
              <Field>
                <FormInput
                  label="HSN Code"
                  name="hsnCode"
                  placeholder="Enter HSN code"
                  defaultValue={initialData?.hsnCode || ''}
                  required
                  maxLength={8}
                  inputMode="numeric"
                  pattern="[0-9]{4,8}"
                  title="HSN code must contain 4 to 8 digits."
                />
              </Field>

              <Field>
                <FormInput
                  label="GST Rate (%)"
                  name="gstRate"
                  type="number"
                  placeholder="e.g. 18"
                  defaultValue={initialData?.gstRate ?? ''}
                  required
                  min="0"
                  max="100"
                  step="0.01"
                  title="GST rate must be between 0 and 100."
                />
              </Field>

              <Field>
                <FormInput
                  label="Unit"
                  name="unit"
                  placeholder="e.g. Nos, MTR, KG"
                  defaultValue={initialData?.unit || ''}
                  required
                  maxLength={50}
                />
              </Field>
            </Section>

            {/* Section 3 */}
            <Section
              number="3"
              title="Labour & Installation"
              subtitle="Labour & installation charge per unit and the GST on it. Leave empty for 0."
            >
              <Field>
                <FormInput
                  label="Labour & Installation Charges (₹)"
                  name="labourAndInstallationCharges"
                  type="number"
                  placeholder="0"
                  defaultValue={initialData?.labourAndInstallationCharges ?? 0}
                  min="0"
                  step="0.01"
                  title="Labour & installation charges must be 0 or more."
                />
              </Field>

              <Field>
                <FormInput
                  label="GST for Labour & Installation (%)"
                  name="gstForLabourAndInstallationCharges"
                  type="number"
                  placeholder="0"
                  defaultValue={initialData?.gstForLabourAndInstallationCharges ?? 0}
                  min="0"
                  max="100"
                  step="0.01"
                  title="GST for labour & installation must be between 0 and 100."
                />
              </Field>
            </Section>

            {/* Section 4 */}
            <Section
              number="4"
              title="Photos"
              subtitle="JPG, PNG and WEBP images of the product."
            >
              <Field span>
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5">
                  <div className="flex flex-col items-center justify-center text-center">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                      <UploadCloud size={24} />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-800">
                      Upload product photos
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Supported formats: JPG, PNG and WEBP (up to {MAX_PHOTO_SIZE_MB} MB each)
                    </p>
                    <p className="mt-1 text-xs font-medium text-amber-600">
                      Maximum {MAX_PHOTOS} photos can be uploaded.
                    </p>

                    <label
                      className={`mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white transition ${
                        photoLimitReached
                          ? 'cursor-not-allowed bg-slate-400'
                          : 'cursor-pointer bg-brand-600 hover:bg-brand-700'
                      }`}
                    >
                      <UploadCloud size={15} />
                      {photoLimitReached ? 'Maximum Photos Reached' : 'Choose Photos'}
                      <input
                        type="file"
                        multiple
                        accept={PHOTO_ACCEPT}
                        onChange={handlePhotoChange}
                        disabled={photoLimitReached || isSubmitting}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {photos.length > 0 && (
                    <div className="mt-5 space-y-2 border-t border-slate-200 pt-4">
                      <p className="text-xs font-semibold text-slate-700">
                        Photos ({photos.length})
                      </p>

                      {photos.map((photo, index) => {
                        const name =
                          photo instanceof File
                            ? photo.name
                            : photo?.fileName || `Saved photo ${index + 1}`;

                        return (
                          <div
                            key={photo instanceof File ? `${photo.name}-${index}` : photo?.id ?? index}
                            className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <PhotoThumb photo={photo} alt={name} />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-slate-700">
                                  {name}
                                </p>
                                {photo instanceof File && (
                                  <p className="text-[10px] text-slate-400">
                                    {(photo.size / 1024 / 1024).toFixed(2)} MB
                                  </p>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => removePhoto(index)}
                              disabled={isSubmitting}
                              className="shrink-0 rounded-md p-1.5 text-red-500 transition hover:bg-red-50 disabled:opacity-50"
                              title="Remove photo"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </Field>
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
                disabled={isSubmitting}
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isEdit ? <Pencil size={16} /> : <PackagePlus size={16} />}
                {isSubmitting
                  ? 'Saving...'
                  : isEdit
                    ? 'Update Item Master'
                    : 'Add Item Master'}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}