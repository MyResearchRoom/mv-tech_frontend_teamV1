/**
 * Returns a copy of a master dropdown list with one value renamed, re-sorted by name.
 * Use it in the onSaved of an AddOptionModal opened in edit mode.
 *
 * @param {Array<{ id: number, name: string }>} list   Current options.
 * @param {{ id: number, name: string }}         record Updated record from the API.
 */
export const renameMasterOption = (list = [], record) =>
  list
    .map((option) =>
      option && typeof option === 'object' && String(option.id) === String(record.id)
        ? { ...option, name: record.name }
        : option
    )
    .sort((a, b) =>
      String(a?.name ?? a).localeCompare(String(b?.name ?? b))
    );

export default renameMasterOption;
