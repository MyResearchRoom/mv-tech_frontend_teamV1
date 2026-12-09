import API from './api';

const UnitTypeService = {
  // Global unit types plus the project's own types (when prospectProjectId is given).
  // Each item: { id, code, name, category, layoutKind, levels, combinesCount, prospectProjectId }
  getAll: async (prospectProjectId) => {
    const response = await API.get('/prospect/unitTypes/getAll', {
      params: prospectProjectId ? { prospectProjectId } : {},
    });
    const payload = response.data;

    if (payload?.success === false || !Array.isArray(payload?.data)) {
      throw new Error(payload?.message || 'Unable to load unit types.');
    }

    return payload.data;
  },

  // POST /prospect/unitTypes/add → the saved type, with its default rooms.
  // data: { code, name, category, layoutKind, levels?, combinesCount?,
  //         rooms?: [{ roomTypeId, roomCount, levelNo }], prospectProjectId? }
  // No prospectProjectId = a global type, shown for every project.
  add: async (data) => {
    const response = await API.post('/prospect/unitTypes/add', data);
    const payload = response.data;

    if (payload?.success === false || !payload?.data) {
      throw new Error(payload?.message || 'Unable to add unit type.');
    }

    return payload.data;
  },

  // PUT /prospect/unitTypes/edit/:id → the updated type, with its default rooms.
  // data: any of { code, name, category, layoutKind, levels, combinesCount, rooms }.
  // 409 when the code is taken, or when the layout changes while units use the type.
  update: async (id, data) => {
    const response = await API.put(`/prospect/unitTypes/edit/${encodeURIComponent(id)}`, data);
    const payload = response.data;

    if (payload?.success === false || !payload?.data) {
      throw new Error(payload?.message || 'Unable to update unit type.');
    }

    return payload.data;
  },

  // DELETE /prospect/unitTypes/delete/:id (409 when units use it)
  delete: async (id) => {
    const response = await API.delete(`/prospect/unitTypes/delete/${encodeURIComponent(id)}`);
    const payload = response.data;

    if (payload?.success === false) {
      throw new Error(payload.message || 'Unable to delete unit type.');
    }

    return payload;
  },
};

export default UnitTypeService;
