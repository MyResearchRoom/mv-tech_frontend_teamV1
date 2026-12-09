import MasterDropdownService from '@/services/masterDropdownService';
import { showToast } from '@/store/slices/uiSlice';

/**
 * Deletes a master dropdown value and shows the success / error toast.
 * Call it from the onConfirm of your ConfirmationModal in any modal.
 *
 * @param {Object}   params
 * @param {number}   params.id          Master dropdown value id (DELETE /masterDropdown/delete/:id).
 * @param {string}   [params.label]     Field name for the toasts, e.g. "Company Type".
 * @param {Function} params.dispatch    Redux dispatch (for showToast).
 * @param {Function} [params.setLoading] State setter for the confirm button spinner.
 * @param {Function} [params.onSuccess] Runs after the delete worked, e.g. remove the option from state.
 * @returns {Promise<boolean>} true if deleted, false if it failed.
 *
 * A value used by saved records gets a 409 from the backend. Its message
 * ("...used in N record(s).") is shown as the error toast.
 */
export const deleteMasterOption = async ({
  id,
  label = 'Option',
  dispatch,
  setLoading,
  onSuccess,
}) => {
  if (!id) {
    dispatch(showToast({ type: 'error', message: `Unable to find this ${label.toLowerCase()}.` }));
    return false;
  }

  try {
    setLoading?.(true);
    await MasterDropdownService.deleteValue(id);

    onSuccess?.(id);
    dispatch(showToast({ type: 'success', message: `${label} deleted successfully.` }));
    return true;
  } catch (requestError) {
    dispatch(showToast({
      type: 'error',
      message:
        requestError.response?.data?.message ||
        requestError.message ||
        `Unable to delete ${label.toLowerCase()}.`,
    }));
    return false;
  } finally {
    setLoading?.(false);
  }
};

export default deleteMasterOption;