import { useEffect, useMemo, useState } from 'react';
import { Eye } from 'lucide-react';

import ImageCarousel from '../../components/feature/inventory-grn/ImageCarousel';

const formatGstRate = (rate) =>
  rate === '' || rate === null || rate === undefined ? '—' : `${Number(rate)}%`;

export default function ItemMasterDetails({ item, onClose }) {
  const [isPhotoViewerOpen, setIsPhotoViewerOpen] = useState(false);
  const [fileUrls, setFileUrls] = useState([]);

  const photos = useMemo(
    () => (Array.isArray(item?.photos) ? item.photos : []),
    [item]
  );

  // Make preview URLs for File objects and clean them up afterwards.
  useEffect(() => {
    const urls = photos.map((photo) =>
      photo instanceof File ? URL.createObjectURL(photo) : null
    );
    setFileUrls(urls);

    return () => urls.forEach((url) => url && URL.revokeObjectURL(url));
  }, [photos]);

  useEffect(() => {
    setIsPhotoViewerOpen(false);
  }, [item]);

  if (!item) return null;

  const images = photos
    .map((photo, index) => ({
      id: photo?.id ?? index,
      src: fileUrls[index] || photo?.photo || photo?.url || '',
      alt: `${item.productName || 'Item'} photo ${index + 1}`,
    }))
    .filter((image) => image.src);

  const fields = [
    ['Item Code', item.itemCode],
    ['Product Name', item.productName],
    ['HSN Code', item.hsnCode],
    ['Product Category', item.productCategory],
    ['GST Rate', formatGstRate(item.gstRate)],
    ['Unit', item.unit],
    ['Brand', item.brand],
    ['Item Group', item.itemGroup],
    ['Item Type', item.itemType],
    ['Model Number', item.modelNumber],
    [
      'Labour & Installation Charges',
      `₹${Number(item.labourAndInstallationCharges || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
    ],
    ['GST for Labour & Installation', formatGstRate(item.gstForLabourAndInstallationCharges ?? 0)],
  ];

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose?.();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="item-master-details-title"
          className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="min-w-0">
              <h3
                id="item-master-details-title"
                className="text-sm font-semibold text-slate-800"
              >
                Item Master Details
              </h3>
              <p className="mt-1 truncate text-xs text-slate-500">
                {item.productName || '—'}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1 text-sm text-slate-500 hover:bg-slate-100"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
            {fields.map(([label, value]) => (
              <div key={label} className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                  {label}
                </p>
                <p className="mt-1 break-words text-xs font-semibold text-slate-700">
                  {value === '' || value === null || value === undefined ? '—' : value}
                </p>
              </div>
            ))}

            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                Photos
              </p>

              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700">
                  {images.length
                    ? `${images.length} photo${images.length > 1 ? 's' : ''}`
                    : 'No photos'}
                </p>

                {images.length > 0 && (
                  <button
                    type="button"
                    title="View photos"
                    aria-label="View photos"
                    onClick={() => setIsPhotoViewerOpen(true)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-blue-700 bg-blue-100 text-blue-700 transition hover:border-blue-300 hover:bg-blue-100"
                  >
                    <Eye size={14} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-200 px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      <ImageCarousel
        open={isPhotoViewerOpen}
        images={images}
        title={`${item.productName || 'Item'} — Photos`}
        onClose={() => setIsPhotoViewerOpen(false)}
      />
    </>
  );
}