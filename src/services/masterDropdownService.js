import API from './api';

export const MASTER_TYPE_CODES = {
  PROSPECT_TYPE: 'PROSPECT_TYPE',
  BUILDER_PROJECT_TYPE: 'BUILDER_PROJECT_TYPE',
  PROJECT_TYPE: 'PROJECT_TYPE',
  PROJECT_STATUS: 'PROJECT_STATUS',
  FIRE_AUTHORITY: 'FIRE_AUTHORITY',
  ROOM_TYPE: 'ROOM_TYPE',
  FLOOR_TYPE: 'FLOOR_TYPE',
  // lower floors between Ground and the upper floors (PODIUM, STILT ...)
  LOWER_FLOOR_TYPE: 'LOWER_FLOOR_TYPE',
  TOWER_OCCUPANCY: 'TOWER_OCCUPANCY',
  TOWER_STATUS: 'TOWER_STATUS',
  EMPLOYEE_TYPE: 'EMPLOYEE_TYPE',
  DEPARTMENT: 'DEPARTMENT',
  DESIGNATION: 'DESIGNATION',
  WARRANTY_STARTS_FROM: 'WARRANTY_STARTS_FROM',
};

const getPayloadError = (payload, fallback) => {
  const validationMessage = Array.isArray(payload?.errors)
    ? payload.errors.map((item) => item?.msg || item?.message || item).find(Boolean)
    : '';
  return new Error(validationMessage || payload?.message || fallback);
};

const MasterDropdownService = {
  // Returns every value saved for one typeCode, e.g. [{ id, name, ... }]
  getAllByTypeCode: async (typeCode) => {
    const response = await API.get('/masterDropdown/getAll', {
      params: { typeCode, limit: 'all' },
    });
    const payload = response.data;

    if (payload?.success === false || !Array.isArray(payload?.data)) {
      throw getPayloadError(payload, `Unable to load ${typeCode} values.`);
    }

    return payload.data;
  },

  // Values of several typeCodes, grouped:
  // { COMPANY_TYPE: [{ id, name }], GST_REGISTRATION_TYPE: [...] }
  // Every requested typeCode is a key, even when it has no values.
  getGroupedByType: async (typeCodes = []) => {
    const uniqueCodes = [...new Set(typeCodes.filter(Boolean))];
    const lists = await Promise.all(
      uniqueCodes.map((typeCode) => MasterDropdownService.getAllByTypeCode(typeCode))
    );

    return Object.fromEntries(
      uniqueCodes.map((typeCode, index) => [
        typeCode,
        lists[index]
          .map((value) => ({ id: value.id, name: value.name }))
          .sort((a, b) => String(a.name).localeCompare(String(b.name))),
      ])
    );
  },

  // POST /masterDropdown/add → the saved record { id, typeCode, name, ... }
  addValue: async ({ typeCode, name, description }) => {
    const response = await API.post('/masterDropdown/add', {
      typeCode,
      name,
      ...(description ? { description } : {}),
    });
    const payload = response.data;

    if (payload?.success === false || !payload?.data) {
      throw getPayloadError(payload, 'Unable to save option.');
    }

    return payload.data;
  },

  // PUT /masterDropdown/edit/:id → the updated record { id, typeCode, name, ... }
  // 403 for system values, 409 when the new name already exists for the type.
  editValue: async (id, { name, description } = {}) => {
    const response = await API.put(`/masterDropdown/edit/${encodeURIComponent(id)}`, {
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
    });
    const payload = response.data;

    if (payload?.success === false || !payload?.data) {
      throw getPayloadError(payload, 'Unable to update option.');
    }

    return payload.data;
  },

  // DELETE /masterDropdown/delete/:id (409 when the value is used by records)
  deleteValue: async (id) => {
    const response = await API.delete(
      `/masterDropdown/delete/${encodeURIComponent(id)}`
    );
    const payload = response.data;

    if (payload?.success === false) {
      throw getPayloadError(payload, 'Unable to delete option.');
    }

    return payload;
  },
};

export default MasterDropdownService;
