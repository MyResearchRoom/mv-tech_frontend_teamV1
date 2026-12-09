import { masterListService } from '@/services/masterListService';

export const ITEM_MASTER_TEMPLATE_FILE_NAME = 'master-list-template.xlsx';

export const ITEM_MASTER_EXCEL_COLUMNS = [
  { header: 'Product Name *', key: 'productName', required: true },
  { header: 'HSN Code *', key: 'hsnCode', required: true },
  { header: 'Product Category', key: 'productCategory' },
  { header: 'GST Rate (%) *', key: 'gstRate', required: true },
  { header: 'Unit *', key: 'unit', required: true },
  { header: 'Brand', key: 'brand', required: true },
  { header: 'Item Group', key: 'itemGroup' },
  { header: 'Item Type', key: 'itemType' },
  { header: 'Model Number', key: 'modelNumber' },
  // optional: older templates without these columns still upload; empty -> 0
  { header: 'Labour & Installation Charges', key: 'labourAndInstallationCharges', optional: true },
  { header: 'GST for Labour & Installation (%)', key: 'gstForLabourAndInstallationCharges', optional: true },
];


// File name from the Content-Disposition header, if the server exposes it.
const getFileName = (headers) => {
  const disposition = headers?.['content-disposition'] || '';
  const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  return match ? decodeURIComponent(match[1]) : ITEM_MASTER_TEMPLATE_FILE_NAME;
};

// With responseType 'blob', API errors arrive as a Blob too: read the JSON message out of it.
const getDownloadErrorMessage = async (error) => {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      const parsed = JSON.parse(await data.text());
      if (parsed?.message) return parsed.message;
    } catch {
      // not JSON
    }
  }
  return data?.message || error?.message || 'Unable to download the Excel template.';
};

// Downloads the Item Master Excel template from /masterList/downloadTemplate.
export const downloadItemMasterExcel = async () => {
  let response;
  try {
    response = await masterListService.downloadTemplate();
  } catch (error) {
    throw new Error(await getDownloadErrorMessage(error));
  }

  const blob =
    response.data instanceof Blob
      ? response.data
      : new Blob([response.data], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = getFileName(response.headers);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export default downloadItemMasterExcel;