import API from './api';
import {
  MAX_UNITS_PER_ROW,
  STRUCTURAL_FLOOR_TYPES,
  floorLabelFor,
  isMultiLevelRow,
  pairsToMeta,
  firstNewUpperLabelNo,
} from '@/utils/towerFloors';

const normalizeProspect = (prospect) => {
  const project = Array.isArray(prospect.project)
    ? prospect.project[0]
    : prospect.project;

  return {
    ...prospect,
    prospectId: prospect.prospectCode ?? prospect.prospectId ?? '',
    prospectName: prospect.companyName ?? prospect.prospectName ?? '',
    contactPersonName: prospect.contactPerson ?? prospect.contactPersonName ?? '',
    mobileNumber: prospect.mobile ?? prospect.mobileNumber ?? '',
    projectName: prospect.projectName ?? project?.projectName ?? '',
    projectType: prospect.projectType ?? project?.projectType ?? '',
    projectLocation: prospect.projectLocation ?? project?.projectLocation ?? '',
    projectStatus: prospect.projectStatus ?? project?.projectStatus ?? '',
    builtUpArea: prospect.builtUpArea ?? project?.builtUpArea ?? '',
    // buildingsTowers:
    //   prospect.buildingsTowers ?? project?.towers ?? project?.buildingsTowers ?? '',
    // floors: prospect.floors ?? project?.floors ?? '',
    basements: prospect.basements ?? project?.basements ?? '',
    expectedTimeline: prospect.expectedTimeline ?? project?.expectedTimeline ?? '',
    governingFireAuthority:
      prospect.governingFireAuthority ??
      project?.fireAuthority ??
      project?.governingFireAuthority ??
      '',
    siteAddress: prospect.siteAddress ?? project?.siteAddress ?? '',
    fireSafetyRequirements:
      prospect.fireSafetyRequirements ??
      project?.fireRequirements ??
      project?.fireSafetyRequirements ??
      '',
    documents: prospect.documents ?? prospect.prospectDocuments ?? [],
    currentStage: prospect.status ?? prospect.currentStage ?? '',
  };
};

const normalizeTowerId = (id) =>
  id !== '' && id != null && Number.isFinite(Number(id)) ? Number(id) : null;

// Whole number >= 0, or undefined so the key is left out (backend rejects '').
const toOptionalInt = (value) => {
  if (value === '' || value == null) return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.trunc(number) : undefined;
};

const toOptionalDecimal = (value) => {
  if (value === '' || value == null) return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
};

const withoutUndefined = (object) =>
  Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));

// Each row (unit type + count + meta) becomes `count` units with that meta.
// unitNo is sent when the user entered one (row.unitNos[i]); otherwise the
// backend numbers the flat from its floor (301, 302 ...). The backend always
// fills positionNo. Saved unit ids are reused (edit), so
// those units are updated; units of the floor that aren't sent are removed.
// A multi-level row (duplex ...) also sends `levels`: level 1 on this floor,
// level n on the (n-1)th floor above, referenced by floorId or floorLabel.
const buildFloorUnits = (floor, { keepUnitIds, floorRefs, floorIndex }) =>
  (floor.unitRows || []).flatMap((row) => {
    const unitTypeId = toMasterId(row.unitTypeId);
    if (!unitTypeId) return [];

    const count = Math.min(toOptionalInt(row.count) ?? 0, MAX_UNITS_PER_ROW);
    const meta = pairsToMeta(row.meta);
    const savedIds = keepUnitIds ? row.unitIds || [] : [];
    const unitNos = Array.isArray(row.unitNos) ? row.unitNos : [];

    const levels = isMultiLevelRow(row)
      ? Array.from({ length: Number(row.levels) }, (_, levelIndex) =>
          withoutUndefined({
            levelNo: levelIndex + 1,
            ...floorRefs[floorIndex + levelIndex],
            carpetArea: toOptionalDecimal(row.levelAreas?.[levelIndex]),
          })
        )
      : undefined;

    const rowRooms = Array.isArray(row.rooms) ? row.rooms : [];

    return Array.from({ length: count }, (_, index) => {
      const unitId = normalizeTowerId(savedIds[index]);

      // Every room is sent separately. A saved unit reuses its room ids, so
      // those rooms are updated; rooms not sent are removed by the backend.
      // A new unit with no rooms leaves `rooms` out and gets its type's defaults.
      const rooms =
        rowRooms.length || unitId != null
          ? rowRooms
              .filter((room) => toMasterId(room.roomTypeId))
              .map((room) =>
                withoutUndefined({
                  id:
                    unitId != null
                      ? normalizeTowerId(room.savedIds?.[index]) ?? undefined
                      : undefined,
                  roomTypeId: toMasterId(room.roomTypeId),
                  name: String(room.name || '').trim() || undefined,
                  levelNo: Number(room.levelNo) || 1,
                })
              )
          : undefined;

      return withoutUndefined({
        id: unitId ?? undefined,
        unitTypeId,
        // blank -> left out, so the backend keeps the saved number or numbers a new flat
        unitNo: String(unitNos[index] ?? '').trim() || undefined,
        // null clears meta on a saved unit; new units just leave it out.
        meta: meta ?? (unitId != null ? null : undefined),
        levels: levels?.map((level) => ({ ...level })),
        rooms,
      });
    });
  });

const serializeFloor = (floor, { floorId, floorLabel, floorRefs, floorIndex }) => {
  // Floors with cancelled units are kept as they are.
  const keepSavedUnits = floorId != null && floor.preserveUnits;
  const floorTypeId = toMasterId(floor.floorTypeId);

  return withoutUndefined({
    id: floorId ?? undefined,
    // FLOOR_TYPE master value; the backend fills the floorType name from it.
    // None selected → backend default TYPICAL.
    floorTypeId: floorTypeId || undefined,
    // New floors get the same label the backend would generate, sent
    // explicitly so duplex levels can point at them by label.
    floorLabel: floorId == null ? floorLabel : undefined,
    remarks: floor.remarks ? String(floor.remarks).trim() : undefined,
    // DETAILED (flat-wise) is the only mode that stores meta per unit.
    ...(keepSavedUnits
      ? {}
      : {
          entryMode: 'DETAILED',
          units: buildFloorUnits(floor, {
            keepUnitIds: floorId != null,
            floorRefs,
            floorIndex,
          }),
        }),
  });
};

// How each floor is referenced in `levels`: saved floors by id, new floors by
// the label they will get. New floors are created above the current top floor
// (after ground and podiums), numbered in request order. Their labels start
// from 1 after the podiums (4 podiums: floorNo 5 gets label "1"), or continue
// after the saved top floor, as in the backend.
const buildFloorRefs = (floorRecords, { isNewTower, tower }) => {
  let nextLabelNo = firstNewUpperLabelNo(tower, isNewTower);

  return floorRecords.map((floor) => {
    // A new (or copied) tower can't reference floors of another tower.
    const floorId = isNewTower ? null : normalizeTowerId(floor.id);
    if (floorId != null) return { floorId };

    // Label prefix comes from the type name (R5, T12 ...); no type → TYPICAL.
    const floorLabel = floorLabelFor(
      nextLabelNo,
      toMasterId(floor.floorTypeId) && floor.floorType ? floor.floorType : 'TYPICAL'
    );
    nextLabelNo += 1;
    return { floorLabel };
  });
};

// Tower payload for POST /prospect/add, PUT /prospect/edit/:id and
// POST /prospect/towers/:projectId (asNew: never sends ids).
const normalizeTower = (tower, { asNew = false } = {}) => {
  const towerId = asNew ? null : normalizeTowerId(tower.id);
  const isNewTower = towerId == null;
  const sourceFloorRecords = tower.floorRecords || tower.floorConfig;
  const floorRecords = (Array.isArray(sourceFloorRecords) ? sourceFloorRecords : [])
    // only upper floors; basements, ground and lower floors are made by the backend
    .filter(
      (floor) =>
        floor &&
        (floor.floorZone
          ? floor.floorZone === 'UPPER'
          : !STRUCTURAL_FLOOR_TYPES.includes(String(floor.floorType || '').toUpperCase()))
    );
  // Lower floors (podium, stilt ...) as [{ floorTypeId, count }], bottom to top.
  // Left out when the form never loaded them, so the saved lower floors stay.
  const lowerFloors = Array.isArray(tower.lowerFloors)
    ? tower.lowerFloors
        .filter((row) => toMasterId(row.floorTypeId))
        .map((row) => ({
          floorTypeId: toMasterId(row.floorTypeId),
          count: toOptionalInt(row.count) ?? 0,
        }))
    : undefined;
  const floorRefs = buildFloorRefs(floorRecords, { isNewTower, tower });

  return withoutUndefined({
    id: towerId ?? undefined,
    towerName: String(tower.towerName || '').trim(),
    // The backend fills occupancy / status text from these master ids.
    occupancyId: toMasterId(tower.occupancyId),
    occupancy: tower.occupancy || tower.usageOccupancy || '',
    statusId: toMasterId(tower.statusId),
    status: tower.status || '',
    heightM: toOptionalDecimal(tower.heightM ?? tower.height),
    // Left out when blank: the backend then counts the upper floors itself.
    floors: toOptionalInt(tower.floors ?? tower.floorsAboveGround),
    basements: toOptionalInt(tower.basements),
    lowerFloors,
    // old towers without lower floor rows still send their podium count
    podiums: lowerFloors ? undefined : toOptionalInt(tower.podiums),
    builtUpArea: toOptionalDecimal(tower.builtUpArea),
    floorRecords: floorRecords.map((floor, floorIndex) =>
      serializeFloor(floor, {
        floorId: floorRefs[floorIndex].floorId ?? null,
        floorLabel: floorRefs[floorIndex].floorLabel,
        floorRefs,
        floorIndex,
      })
    ),
  });
};

// Master dropdown ids: send a number, or '' to clear.
const toMasterId = (value) => {
  const number = Number(value);
  return value !== '' && value != null && Number.isSafeInteger(number) && number > 0
    ? number
    : '';
};


// POST /prospect/towers/:projectId accepts only new towers, floors and units.
const serializeNewTower = (tower) => normalizeTower(tower, { asNew: true });

const buildProspectFormData = (prospectData) => {
  const formData = new FormData();


  formData.append('companyId', prospectData.companyId ?? '');

  formData.append('prospectTypeId', toMasterId(prospectData.prospectTypeId));
  formData.append('prospectType', prospectData.prospectType || '');
  formData.append('companyName', prospectData.prospectName || '');
  formData.append('builderProjectName', prospectData.builderProjectName || '');
  formData.append('builderProjectTypeId', toMasterId(prospectData.builderProjectTypeId));
  formData.append('builderProjectType', prospectData.builderProjectType || '');
  formData.append('contactPerson', prospectData.contactPersonName || '');
  formData.append('designation', prospectData.designation || '');
  formData.append('mobile', prospectData.mobileNumber || '');
  formData.append('alternateContact', prospectData.alternateContact || '');
  formData.append('email', prospectData.email || '');
  formData.append('website', prospectData.website || '');
  // GSTIN / PAN disabled for prospects
  // formData.append('gstin', prospectData.gstin || '');
  // formData.append('pan', prospectData.pan || '');
  formData.append('registeredAddress', prospectData.registeredAddress || '');
  formData.append('country', prospectData.country || '');
  formData.append('city', prospectData.city || '');
  formData.append('state', prospectData.state || '');
  formData.append('pinCode', prospectData.pinCode || '');
  formData.append('remarks', prospectData.remarks || '');
  // Create only: the existing prospect (same builder) whose details were copied.
  if (prospectData.copiedFromProspectId) {
    formData.append('copiedFromProspectId', String(prospectData.copiedFromProspectId));
  }


  // Towers already converted to projects are read-only on the backend: leave them out
  // (the backend keeps towers that aren't sent).
  const sourceTowers = (
    Array.isArray(prospectData.towerBuildings)
      ? prospectData.towerBuildings
      : Array.isArray(prospectData.towers)
        ? prospectData.towers
        : []
  ).filter((tower) => !tower?.convertedProject);
  const projectId = normalizeTowerId(prospectData.projectId);
  const project = {
    ...(projectId != null ? { id: projectId } : {}),
    projectName: prospectData.projectName || '',
    projectTypeId: toMasterId(prospectData.projectTypeId),
    projectType: prospectData.projectType || '',
    // legal entity GSTIN / PAN
    gstin: prospectData.legalEntityGstin || '',
    pan: prospectData.legalEntityPan || '',
    projectLocation: prospectData.projectLocation || '',
    projectStatusId: toMasterId(prospectData.projectStatusId),
    projectStatus: prospectData.projectStatus || '',
    builtUpArea: prospectData.builtUpArea || '',
    city: prospectData.legalEntityCity || '',
    state: prospectData.legalEntityState || '',
    pincode: prospectData.legalEntityPinCode || '',
    contactPerson:
      prospectData.legalEntityContactPerson ||
      prospectData.contactPersonName ||
      '',
    // legal entity contact details ('' clears a saved value)
    email: prospectData.legalEntityEmail || '',
    mobile: prospectData.legalEntityMobile || '',
    website: prospectData.legalEntityWebsite || '',
    status: prospectData.projectRecordStatus || 'ACTIVE',
    projectDescription: prospectData.siteAddress || '',
    ...(sourceTowers.length > 0
      ? { towers: sourceTowers.map((tower) => normalizeTower(tower)) }
      : {}),
    expectedTimeline: prospectData.expectedTimeline || '',
    fireAuthority: prospectData.governingFireAuthority || '',
    fireRequirements: prospectData.fireSafetyRequirements || '',
  };

  formData.append('project', JSON.stringify(project));

  (prospectData.documents || []).forEach((file) => {
    formData.append('drawings', file);
  });

  return formData;
};

const ProspectService = {
  getAllProspects: async ({
    companyId,
    page = 1,
    limit = 10,
    searchTerm = '',
    prospectType = 'all',
    status = 'all',
    originalsOnly = false, // true: only original prospects (one per builder, not copies)
  } = {}) => {
    const response = await API.get('/prospect/getAllProspect', {
      params: {
        companyId,
        page,
        limit,
        searchTerm,
        prospectType,
        status,
        ...(originalsOnly ? { originalsOnly: 'true' } : {}),
      },
    });
    const payload = response.data;

    if (payload?.success === false) {
      const validationMessages = Array.isArray(payload.errors)
        ? payload.errors
            .map((validationError) => validationError?.msg)
            .filter(Boolean)
        : [];
      throw new Error(
        validationMessages.join(', ') ||
          payload.message ||
          'Unable to load prospects.'
      );
    }

    if (!Array.isArray(payload?.data)) {
      throw new Error(
        payload?.message || 'The prospects endpoint returned an invalid response.'
      );
    }

    const pagination = payload.pagination;
    if (
      !pagination ||
      !Number.isFinite(Number(pagination.totalPages)) ||
      !Number.isFinite(Number(pagination.currentPage)) ||
      !Number.isFinite(Number(pagination.totalRecords)) ||
      !Number.isFinite(Number(pagination.itemsPerPage))
    ) {
      throw new Error('The prospects endpoint returned invalid pagination data.');
    }

    return {
      prospects: payload.data.map((prospect) => {
        if (!prospect || typeof prospect !== 'object') {
          throw new Error('The prospects endpoint returned an invalid prospect record.');
        }

        return normalizeProspect(prospect);
      }),
      pagination: {
        totalRecords: Number(pagination.totalRecords),
        totalPages: Number(pagination.totalPages),
        currentPage: Number(pagination.currentPage),
        itemsPerPage: Number(pagination.itemsPerPage),
        isAll: Boolean(pagination.isAll),
      },
    };
  },

  getProspectById: async (prospectId) => {
    if (!prospectId) {
      throw new Error('A prospect ID is required to load prospect details.');
    }

    const response = await API.get(
      `/prospect/getProspectById/${encodeURIComponent(prospectId)}`
    );
    const payload = response.data;

    if (payload?.success === false) {
      throw new Error(payload.message || 'Unable to load prospect details.');
    }

    if (!payload?.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
      throw new Error(
        payload?.message || 'The prospect endpoint returned an invalid response.'
      );
    }

    return normalizeProspect(payload.data);
  },

  getAllProspectDocuments: async ({
    prospectId,
    page = 1,
    limit = 10,
    searchTerm = '',
    towerId,
  } = {}) => {
    if (!prospectId) {
      throw new Error('A prospect ID is required to load prospect documents.');
    }

    const params = {
      ownerId: prospectId,
      ownerType: 'prospect',
      page,
      limit,
      searchTerm,
    };
    if (towerId) {
      params.towerId = towerId;
    }

    const response = await API.get('/prospect/documents', {
      params,
    });
    const payload = response.data;

    if (payload?.success === false) {
      throw new Error(payload.message || 'Unable to load prospect documents.');
    }

    if (!Array.isArray(payload?.data)) {
      throw new Error(
        payload?.message || 'The prospect documents endpoint returned an invalid response.'
      );
    }

    const pagination = payload.pagination;
    if (
      !pagination ||
      !Number.isFinite(Number(pagination.totalPages)) ||
      !Number.isFinite(Number(pagination.currentPage)) ||
      !Number.isFinite(Number(pagination.totalRecords)) ||
      !Number.isFinite(Number(pagination.itemsPerPage))
    ) {
      throw new Error('The prospect documents endpoint returned invalid pagination data.');
    }

    return {
      documents: payload.data,
      pagination: {
        totalRecords: Number(pagination.totalRecords),
        totalPages: Number(pagination.totalPages),
        currentPage: Number(pagination.currentPage),
        itemsPerPage: Number(pagination.itemsPerPage),
      },
    };
  },

  getProspectDocumentById: async (documentId) => {
    if (!documentId) {
      throw new Error('A document ID is required to view a prospect document.');
    }

    const response = await API.get(
      `/prospect/documents/${encodeURIComponent(documentId)}`
    );
    const payload = response.data;

    if (payload?.success === false) {
      throw new Error(payload.message || 'Unable to load prospect document.');
    }

    if (!payload?.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
      throw new Error(
        payload?.message || 'The prospect document endpoint returned an invalid response.'
      );
    }

    return payload.data;
  },

  deleteProspectDocument: async (documentId) => {
    if (!documentId) {
      throw new Error('A document ID is required to delete a prospect document.');
    }

    const response = await API.delete(
      `/prospect/documents/${encodeURIComponent(documentId)}`
    );
    const payload = response.data;

    if (payload?.success === false) {
      throw new Error(payload.message || 'Unable to delete prospect document.');
    }

    return payload;
  },

  uploadProspectDrawings: async (prospectId, files, { towerId } = {}) => {
    if (!prospectId) {
      throw new Error('A prospect ID is required to upload documents.');
    }

    if (!Array.isArray(files) || files.length === 0 || files.length > 5) {
      throw new Error('Select between 1 and 5 documents to upload.');
    }

    const formData = new FormData();
    if (towerId) {
      formData.append('towerId', String(towerId));
    }
    files.forEach((file) => {
      formData.append('drawings', file, file.name);
    });

    const response = await API.post(
      `/prospect/${encodeURIComponent(prospectId)}/drawings`,
      formData
    );
    const payload = response.data;

    if (payload?.success === false) {
      throw new Error(payload.message || 'Unable to upload prospect documents.');
    }

    return payload;
  },

  // Converting a prospect to clients / projects: ClientService.convertProspect

  deleteProspect: async (prospectId) => {
    if (!prospectId) {
      throw new Error('A prospect ID is required to delete a prospect.');
    }

    // DELETE /prospect/deleteProspect/:id (was wrongly calling /prospect/documents/:id,
    // which deletes the document with that id instead of the prospect)
    const response = await API.delete(
      `/prospect/deleteProspect/${encodeURIComponent(prospectId)}`
    );
    const payload = response.data;

    if (payload?.success === false) {
      throw new Error(payload.message || 'Unable to delete prospect.');
    }

    return payload;
  },

  addProspect: async (prospectData) => {
    const formData = buildProspectFormData(prospectData);
    const response = await API.post('/prospect/add', formData);
    return response.data;
  },

  addTowersToProject: async (prospectProjectId, towers) => {
    if (!prospectProjectId) {
      throw new Error('A prospect project ID is required to add towers.');
    }

    if (!Array.isArray(towers) || towers.length === 0) {
      throw new Error('Add at least one tower before saving.');
    }

    const response = await API.post(
      `/prospect/towers/${encodeURIComponent(prospectProjectId)}`,
      {
        project: {
          towers: towers.map(serializeNewTower),
        },
      }
    );

    if (response.data?.success === false) {
      throw new Error(response.data.message || 'Unable to add towers.');
    }

    return response.data;
  },

  updateProspect: async (id, prospectData) => {
    const formData = buildProspectFormData(prospectData);
    const response = await API.put(`/prospect/edit/${id}`, formData);
    return response.data;
  },

  getProspectByIdForEdit: async (id) => {
    const response = await API.get(`/prospect/getProspectById/${id}`);
    return response.data;
  },

  deleteProspectDocument: async (documentId) => {
    const response = await API.delete(`/prospect/documents/${documentId}`);
    return response.data;
  },
};

export default ProspectService;