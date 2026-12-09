// Data builders and calculations for the Internal Estimation tab.
// Towers, floors, flats and rooms come from the prospect. Items use the local
// demo catalog until the estimation flow is integrated with Item Master.

let uid = 0;
export const nextId = (prefix = 'id') => `${prefix}-${(uid += 1)}`;

// ─── Item Master catalog ────────────────────────────────────────────────────
// Item lines store the selected catalog id as `itemId`; the save payload maps it
// to `masterListId` for the eventual backend integration.
const itemCatalog = new Map();

export const MOCK_ESTIMATION_ITEMS = [
  {
    id: 'mock-fire-alarm-panel',
    itemCode: 'FA-001',
    productName: 'Addressable Fire Alarm Control Panel',
    modelNumber: 'FACP-8L',
    brand: 'SafeGuard',
    productCategory: 'Fire Alarm',
    unit: 'Nos',
    gstRate: 18,
    rate: 28500,
  },
  {
    id: 'mock-smoke-detector',
    itemCode: 'FA-002',
    productName: 'Addressable Smoke Detector',
    modelNumber: 'SD-200',
    brand: 'SafeGuard',
    productCategory: 'Fire Alarm',
    unit: 'Nos',
    gstRate: 18,
    rate: 1850,
  },
  {
    id: 'mock-heat-detector',
    itemCode: 'FA-003',
    productName: 'Addressable Heat Detector',
    modelNumber: 'HD-200',
    brand: 'SafeGuard',
    productCategory: 'Fire Alarm',
    unit: 'Nos',
    gstRate: 18,
    rate: 1650,
  },
  {
    id: 'mock-manual-call-point',
    itemCode: 'FA-004',
    productName: 'Manual Call Point',
    modelNumber: 'MCP-01',
    brand: 'AlertPro',
    productCategory: 'Fire Alarm',
    unit: 'Nos',
    gstRate: 18,
    rate: 950,
  },
  {
    id: 'mock-sounder',
    itemCode: 'FA-005',
    productName: 'Electronic Sounder with Strobe',
    modelNumber: 'SS-24',
    brand: 'AlertPro',
    productCategory: 'Fire Alarm',
    unit: 'Nos',
    gstRate: 18,
    rate: 1250,
  },
  {
    id: 'mock-fire-cable',
    itemCode: 'FA-006',
    productName: 'Fire Alarm Cable 2 Core',
    modelNumber: 'FRC-2C',
    brand: 'CableSafe',
    productCategory: 'Cables',
    unit: 'Mtr',
    gstRate: 18,
    rate: 42,
  },
];

const normalizeMasterItem = (raw) => ({
  id: raw.id,
  masterListId: raw.id,
  itemCode: raw.itemCode || '',
  productName: raw.productName || `Item ${raw.id}`,
  modelNumber: raw.modelNumber || '',
  brand: raw.brand || '',
  productCategory: raw.productCategory || '',
  unit: raw.unit || '',
  gstRate: Number(raw.gstRate) || 0,
  // master_list has no price yet; the amount is entered in the Quantities step.
  rate: Number(raw.rate ?? raw.price ?? 0) || 0,
});

export const rememberItems = (rawItems = []) => {
  rawItems.forEach((raw) => raw?.id != null && itemCatalog.set(raw.id, normalizeMasterItem(raw)));
};

rememberItems(MOCK_ESTIMATION_ITEMS);

export const getItem = (id) =>
  itemCatalog.get(id) || {
    id,
    masterListId: id,
    productName: `Item ${id}`,
    modelNumber: '',
    brand: '',
    unit: '',
    gstRate: 0,
    rate: 0,
  };

export const getCatalogItems = () => [...itemCatalog.values()];

const isNosUnit = (unit) => /^nos?\.?$/i.test(String(unit || '').trim());

export const cloneItems = (items) => items.map((line) => ({ ...line }));

// ─── Rooms ──────────────────────────────────────────────────────────────────
// Fallback rooms for a flat type when the prospect has no rooms list.
// [room name, how many]. Each room becomes its own card (Bedroom 1, Bedroom 2…).
export const FLAT_ROOM_PRESETS = {
  '1RK': [
    ['Room', 1],
    ['Kitchen', 1],
    ['Toilet', 1],
  ],
  '1BHK': [
    ['Hall', 1],
    ['Bedroom', 1],
    ['Kitchen', 1],
    ['Toilet', 1],
  ],
  '2BHK': [
    ['Hall', 1],
    ['Bedroom', 2],
    ['Kitchen', 1],
    ['Toilet', 2],
  ],
  '3BHK': [
    ['Hall', 1],
    ['Bedroom', 3],
    ['Kitchen', 1],
    ['Toilet', 3],
  ],
  '4BHK': [
    ['Hall', 1],
    ['Bedroom', 4],
    ['Kitchen', 1],
    ['Toilet', 4],
  ],
};

// Flat counts stored on a prospect floor record (older prospects only).
const UNIT_FIELDS = [
  ['units1Rk', '1RK'],
  ['units1Bhk', '1BHK'],
  ['units2Bhk', '2BHK'],
  ['units3Bhk', '3BHK'],
  ['units4Bhk', '4BHK'],
];

const FLOOR_TYPES = ['TERRACE', 'REFUGE', 'TYPICAL', 'GROUND', 'PODIUM', 'BASEMENT', 'SERVICE'];

// Turns [{ name, sourceId }] into room cards. Repeated names get a number
// (Bedroom 1, Bedroom 2), and `matchKey` pairs rooms between flats when copying:
// Bedroom 2 → Bedroom 2, Hall → Hall. Rooms one flat has and the other doesn't
// (a Balcony or Lobby) simply don't match.
const toRoomCards = (entries) => {
  const totals = new Map();
  entries.forEach(({ name }) => {
    const key = name.trim().toLowerCase();
    totals.set(key, (totals.get(key) || 0) + 1);
  });

  const seen = new Map();
  return entries.map(({ name, sourceId }) => {
    const base = name.trim();
    const key = base.toLowerCase();
    const occurrence = (seen.get(key) || 0) + 1;
    seen.set(key, occurrence);
    return {
      id: nextId('room'),
      sourceId: sourceId ?? null, // roomId sent to the estimation API
      name: totals.get(key) > 1 ? `${base} ${occurrence}` : base,
      matchKey: `${key}#${occurrence}`,
      items: [],
    };
  });
};

const expandCounts = (pairs) =>
  pairs.flatMap(([name, count]) =>
    Array.from({ length: Number(count) || 0 }, () => ({
      name,
      sourceId: null,
    })),
  );

// Rooms of one flat: the prospect's rooms list (each with its own id), else
// roomSummary ({ Bedroom: 3, Hall: 1 }), else the preset for the flat type.
// Only the rooms list carries room ids, so only it can be saved.
const buildRoomsFromUnit = (unit, typeKey) => {
  if (Array.isArray(unit.rooms) && unit.rooms.length) {
    return toRoomCards(
      [...unit.rooms]
        .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0))
        .map((room) => ({
          name: room.name || room.roomType?.name || 'Room',
          sourceId: room.id,
        })),
    );
  }
  if (unit.roomSummary && typeof unit.roomSummary === 'object') {
    const cards = toRoomCards(expandCounts(Object.entries(unit.roomSummary)));
    if (cards.length) return cards;
  }
  return toRoomCards(expandCounts(FLAT_ROOM_PRESETS[typeKey] || FLAT_ROOM_PRESETS['1BHK']));
};

// Common areas only when the prospect has them on the floor; otherwise none and
// the Common areas tab is hidden.
const buildCommonAreas = (floor) => {
  const records = [floor.commonAreas, floor.commonSpaces, floor.commonRooms].find(Array.isArray) || [];
  return records.map((area, index) => ({
    id: nextId('area'),
    sourceId: area.id ?? null,
    name: area.name || area.areaName || area.roomType?.name || `Common area ${index + 1}`,
    count: Number(area.count ?? area.quantity ?? 1) || 1,
    items: [],
  }));
};

// ─── Building the estimation from the prospect ──────────────────────────────
const normalizeUnitType = (value) => {
  const match = String(value || '')
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .match(/([1-4](?:\.5)?)(RK|BHK)/);
  return match ? `${match[1]}${match[2]}` : '';
};

const normalizeFloorType = (floor, label) => {
  const type = String(floor.floorType || floor.type || '').toUpperCase();
  if (FLOOR_TYPES.includes(type)) return type;
  // lower floors (stilt, user-added types ...) keep their own type, so they are grouped
  // with each other and not with the typical floors
  if (floor.floorZone === 'LOWER' && type) return type;
  if (/^B\d*/i.test(label)) return 'BASEMENT';
  if (/^P\d*/i.test(label)) return 'PODIUM';
  if (/^G$/i.test(label)) return 'GROUND';
  if (/terrace/i.test(label)) return 'TERRACE';
  return 'TYPICAL';
};

const flatNumber = (label, floorNo, index) => (floorNo > 0 ? `${floorNo}${String(index).padStart(2, '0')}` : `${label}-${index}`);

const buildFlats = (floor, label, floorNo) => {
  // Flats saved on the floor in Project Details (floor.units), or an older `flats` list.
  const records = Array.isArray(floor.units) ? floor.units : Array.isArray(floor.flats) ? floor.flats : [];

  if (records.length) {
    return records
      .filter((unit) => unit.mergedIntoUnitId == null) // skip units merged into another
      .sort((a, b) => Number(a.positionNo ?? 0) - Number(b.positionNo ?? 0))
      .map((unit, index) => {
        const typeObject = unit.unitType && typeof unit.unitType === 'object' ? unit.unitType : null;
        const typeKey =
          normalizeUnitType(typeObject?.code || typeObject?.name || unit.unitType || unit.flatType || unit.type) ||
          String(typeObject?.code || typeObject?.name || 'OTHER').toUpperCase();
        const typeName = typeObject?.name || typeKey;

        return {
          id: nextId('flat'),
          sourceId: unit.id ?? null,
          number: String(unit.unitNo ?? unit.flatNo ?? unit.flatNumber ?? unit.name ?? flatNumber(label, floorNo, index + 1)),
          typeKey,
          typeName,
          rooms: buildRoomsFromUnit(unit, typeKey),
        };
      });
  }

  // Otherwise, flats from unit counts (units1Bhk, units2Bhk, …).
  let index = 0;
  return UNIT_FIELDS.flatMap(([field, type]) => {
    const count = Number(floor[field] ?? 0) || 0;
    return Array.from({ length: count }, () => {
      index += 1;
      return {
        id: nextId('flat'),
        sourceId: null,
        number: flatNumber(label, floorNo, index),
        typeKey: type,
        typeName: type,
        rooms: buildRoomsFromUnit({}, type),
      };
    });
  });
};

export const getProspectProject = (prospect) => (Array.isArray(prospect?.project) ? prospect.project[0] : prospect?.project);

export const getProspectTowers = (prospect) => {
  const project = getProspectProject(prospect);
  const towers = project?.towers || project?.towerBuildings || prospect?.towerBuildings || prospect?.towers || [];
  return Array.isArray(towers) ? towers : [];
};

// A short key that changes when the prospect's towers, floors, flats or rooms change.
export const prospectStructureKey = (prospect) =>
  JSON.stringify(
    getProspectTowers(prospect).map((tower) => [
      tower.id,
      (tower.floorRecords || tower.floors || tower.floorConfig || []).map((floor) => [
        floor.id ?? floor.floorLabel,
        floor.floorType,
        (floor.units || floor.flats || []).map((unit) => [unit.id, unit.unitNo, (unit.rooms || []).map((room) => room.id)]),
        ([floor.commonAreas, floor.commonSpaces, floor.commonRooms].find(Array.isArray) || []).length,
      ]),
    ]),
  );

export const defaultRemarks = (tower) => `Fire safety estimation for ${tower.name}`;

export const buildEstimationFromProspect = (prospect) => {
  const towers = getProspectTowers(prospect).map((tower, towerIndex) => {
    const records = tower.floorRecords || tower.floors || tower.floorConfig || [];

    return {
      id: `tower-${tower.id ?? towerIndex}`,
      sourceId: tower.id ?? null,
      name: tower.towerName || tower.name || `Tower ${towerIndex + 1}`,
      occupancy: tower.occupancy || tower.usageOccupancy || '',
      floors: records.map((floor, floorIndex) => {
        const label = floor.floorLabel || floor.floorName || floor.label || `Floor ${floorIndex + 1}`;
        const floorNo = Number(floor.floorNo ?? 0) || 0;

        return {
          id: `floor-${floor.id ?? `${towerIndex}-${floorIndex}`}`,
          sourceId: floor.id ?? null,
          label,
          floorNo,
          type: normalizeFloorType(floor, label),
          flats: buildFlats(floor, label, floorNo),
          commonAreas: buildCommonAreas(floor),
          // Items for the floor itself, used when it has no flats (Ground, Podium,
          // Basement…). Saved against the floor id.
          items: [],
        };
      }),
    };
  });

  const prospectId = prospect?.id;

  return {
    id: prospectId ? `EST-PR-${String(prospectId).padStart(3, '0')}-R01` : 'EST-DRAFT',
    prospectProjectId: getProspectProject(prospect)?.id ?? null,
    revision: 'Rev 01',
    prospectName: prospect?.companyName || prospect?.prospectName || 'Prospect',
    system: 'Fire Alarm System',
    status: 'Draft',
    towers,
    // Remarks sent with each tower's save, keyed by tower id.
    remarks: Object.fromEntries(towers.map((tower) => [tower.id, defaultRemarks(tower)])),
    // Building-wide items: risers, links between towers, panel, modules.
    routes: [],
    projectItems: [],
    // Rate per unit for each material, edited in the Quantities step.
    // Missing entries fall back to the item's rate (0 until master_list has prices).
    rates: {},
    // Saved payload JSON per tower id (see markTowerSaved).
    savedTowers: {},
    // Extra charges (labour, transport…) per tower id or PROJECT_COMMON_KEY.
    additionalCharges: {},
  };
};

// ─── Progress ───────────────────────────────────────────────────────────────
// A room is configured once it has at least one saved item.
export const isRoomConfigured = (room) => room.items.length > 0;

export const isFlatConfigured = (flat) => flat.rooms.length > 0 && flat.rooms.every(isRoomConfigured);

// Floors without flats (Ground, Podium, Basement…) take items on the floor itself.
export const isFloorLevel = (floor) => floor.flats.length === 0;

// A "space" is a flat room, a floor without flats, or a common area.
export const floorSpaces = (floor) => [
  ...(isFloorLevel(floor) ? [floor] : floor.flats.flatMap((flat) => flat.rooms)),
  ...floor.commonAreas,
];

export const floorHasItems = (floor) =>
  isFloorLevel(floor) ? isRoomConfigured(floor) : floor.flats.some((flat) => flat.rooms.some(isRoomConfigured));

export const towerHasItems = (tower) => tower.floors.some(floorHasItems);

// A flat with some rooms filled but not all.
const isFlatPartial = (flat) => !isFlatConfigured(flat) && flat.rooms.some(isRoomConfigured);

// Copy floor is allowed once the floor's items are saved (no flats), or once at
// least one flat is fully configured and no flat is half done.
export const floorReadyToCopy = (floor) =>
  isFloorLevel(floor)
    ? isRoomConfigured(floor)
    : floor.flats.some(isFlatConfigured) && !floor.flats.some(isFlatPartial);

// Copy tower: something is ready to copy and no flat in the tower is half done.
export const towerReadyToCopy = (tower) =>
  tower.floors.some(floorReadyToCopy) && !tower.floors.some((floor) => floor.flats.some(isFlatPartial));

export const floorProgress = (floor) => {
  const spaces = floorSpaces(floor);
  return { total: spaces.length, done: spaces.filter(isRoomConfigured).length };
};

export const progressStatus = ({ total, done }) => {
  if (!total || done === 0) return 'empty';
  return done === total ? 'done' : 'progress';
};

export const towerProgress = (tower) =>
  tower.floors.reduce(
    (sum, floor) => {
      const progress = floorProgress(floor);
      return {
        total: sum.total + progress.total,
        done: sum.done + progress.done,
      };
    },
    { total: 0, done: 0 },
  );

// ─── Copying configurations ────────────────────────────────────────────────
// Flats only ever receive items from flats of the same type (1BHK → 1BHK), and
// rooms match by name (Bedroom 2 → Bedroom 2). Floors without flats receive
// items from floors without flats of the same floor type (Podium → Podium).
// The screen copies with mode 'replace' (overwrites the target's items);
// 'fill' (empty rooms/floors only) is used by the automatic same-floor copy.

const newReport = () => ({
  flats: 0,
  rooms: 0,
  floors: 0,
  noSource: new Set(),
  leftEmpty: new Set(),
});

const finishReport = (report) => ({
  ...report,
  noSource: [...report.noSource],
  leftEmpty: [...report.leftEmpty],
});

const flatHasItems = (flat) => flat.rooms.some(isRoomConfigured);

// Fully configured flats, grouped by flat type: Map(typeKey -> [flat]).
const flatsByType = (flats) => {
  const map = new Map();
  flats.filter(isFlatConfigured).forEach((flat) => map.set(flat.typeKey, [...(map.get(flat.typeKey) || []), flat]));
  return map;
};

const fillFlat = (target, source, mode, report) => {
  const sourceRooms = new Map(source.rooms.filter(isRoomConfigured).map((room) => [room.matchKey, room]));
  let changed = false;
  const rooms = target.rooms.map((room) => {
    const match = sourceRooms.get(room.matchKey);
    if (!match) {
      if (!isRoomConfigured(room)) report.leftEmpty.add(room.name);
      return room;
    }
    if (mode === 'fill' && isRoomConfigured(room)) return room;
    changed = true;
    report.rooms += 1;
    return { ...room, items: cloneItems(match.items) };
  });
  if (changed) report.flats += 1;
  return changed ? { ...target, rooms } : target;
};

// Copies into one target floor. `source` is the matching floor (may be null);
// `fallback` holds tower-wide sources ({ types, floorsByType }) for tower copy.
const fillFloor = (target, source, fallback, mode, report) => {
  if (isFloorLevel(target)) {
    const candidate =
      source && source.id !== target.id && isFloorLevel(source) && isRoomConfigured(source)
        ? source
        : fallback?.floorsByType.get(target.type);
    if (!candidate || candidate.id === target.id) return target;
    if (mode === 'fill' && isRoomConfigured(target)) return target;
    report.floors += 1;
    return { ...target, items: cloneItems(candidate.items) };
  }

  const local = source && !isFloorLevel(source) ? flatsByType(source.flats) : new Map();
  const used = new Map();
  const flats = target.flats.map((flat) => {
    const pool = (local.get(flat.typeKey) || fallback?.types.get(flat.typeKey) || []).filter((f) => f.id !== flat.id);
    if (!pool.length) {
      if (!flatHasItems(flat)) report.noSource.add(`${flat.number} · ${flat.typeName}`);
      return flat;
    }
    const index = used.get(flat.typeKey) || 0;
    used.set(flat.typeKey, index + 1);
    return fillFlat(flat, pool[index % pool.length], mode, report);
  });

  // Common areas (when the prospect has them) match by name.
  const areas = new Map((source?.commonAreas || []).filter(isRoomConfigured).map((area) => [area.name.toLowerCase(), area]));
  const commonAreas = target.commonAreas.map((area) => {
    const match = areas.get(area.name.toLowerCase());
    if (!match || (mode === 'fill' && isRoomConfigured(area))) return area;
    return { ...area, items: cloneItems(match.items) };
  });

  return { ...target, flats, commonAreas };
};

const mapTower = (estimation, towerId, updater) => ({
  ...estimation,
  towers: estimation.towers.map((tower) => (tower.id === towerId ? updater(tower) : tower)),
});

// 1) Flat-wise, automatic: once a flat is fully configured, other flats of the
//    same type on the same floor get its items (empty rooms only).
export const autoFillSameFloor = (estimation, towerId, floorId, sourceFlat) => {
  const report = newReport();
  const next = mapTower(estimation, towerId, (tower) => ({
    ...tower,
    floors: tower.floors.map((floor) =>
      floor.id !== floorId
        ? floor
        : {
            ...floor,
            flats: floor.flats.map((flat) =>
              flat.id !== sourceFlat.id && flat.typeKey === sourceFlat.typeKey ? fillFlat(flat, sourceFlat, 'fill', report) : flat,
            ),
          },
    ),
  }));
  return { estimation: next, report: finishReport(report) };
};

// 2) Floor-wise: preview of what each other floor in the tower would receive.
export const floorCopyOptions = (tower, sourceFloor) =>
  tower.floors
    .filter((floor) => floor.id !== sourceFloor.id)
    .map((floor) => {
      const report = newReport();
      fillFloor(floor, sourceFloor, null, 'replace', report);
      return {
        floor,
        report: finishReport(report),
        filled: report.flats + report.floors,
      };
    })
    .filter((option) => option.filled > 0);

export const copyFloorToFloors = (estimation, towerId, sourceFloorId, targetFloorIds, mode = 'replace') => {
  const targets = new Set(targetFloorIds);
  const report = newReport();
  const next = mapTower(estimation, towerId, (tower) => {
    const source = tower.floors.find((floor) => floor.id === sourceFloorId);
    return {
      ...tower,
      floors: tower.floors.map((floor) => (targets.has(floor.id) ? fillFloor(floor, source, null, mode, report) : floor)),
    };
  });
  return { estimation: next, report: finishReport(report) };
};

// 3) Tower-wise: each target floor uses the source tower's floor with the same
//    label (P1 → P1, 5 → 5); flat types or floor types it lacks fall back to any
//    configured flat / floor of that type in the source tower.
const towerFallback = (tower) => {
  const types = new Map();
  const floorsByType = new Map();
  tower.floors.forEach((floor) => {
    if (isFloorLevel(floor)) {
      if (isRoomConfigured(floor) && !floorsByType.has(floor.type)) floorsByType.set(floor.type, floor);
      return;
    }
    flatsByType(floor.flats).forEach((list, type) => types.set(type, [...(types.get(type) || []), ...list]));
  });
  return { types, floorsByType };
};

const fillTower = (target, source, mode, report) => {
  const fallback = towerFallback(source);
  const byLabel = new Map(source.floors.map((floor) => [String(floor.label).toLowerCase(), floor]));
  return {
    ...target,
    floors: target.floors.map((floor) => fillFloor(floor, byLabel.get(String(floor.label).toLowerCase()) || null, fallback, mode, report)),
  };
};

export const towerCopyOptions = (estimation, sourceTower) =>
  estimation.towers
    .filter((tower) => tower.id !== sourceTower.id)
    .map((tower) => {
      const report = newReport();
      fillTower(tower, sourceTower, 'replace', report);
      return {
        tower,
        report: finishReport(report),
        filled: report.flats + report.floors,
      };
    });

export const copyTowerToTowers = (estimation, sourceTowerId, targetTowerIds, mode = 'replace') =>
  copyFromTower(estimation, estimation.towers.find((tower) => tower.id === sourceTowerId), targetTowerIds, mode);

// Same as copyTowerToTowers, but the source tower may come from outside the workspace
// (an already estimated tower rebuilt with towerFromSavedEstimation).
export const copyFromTower = (estimation, source, targetTowerIds, mode = 'replace') => {
  const targets = new Set(targetTowerIds);
  const report = newReport();
  const next = {
    ...estimation,
    towers: estimation.towers.map((tower) => (targets.has(tower.id) ? fillTower(tower, source, mode, report) : tower)),
  };
  return { estimation: next, report: finishReport(report) };
};

// Saved estimation (GET /getById) → workspace tower, so an estimated tower can be the
// source of a copy. `structureTower` is that tower built from the prospect
// (buildEstimationFromProspect); its rooms / floors carry the backend ids (sourceId)
// the saved items are placed on.
export const towerFromSavedEstimation = (structureTower, savedEstimation) => {
  const roomItems = new Map();
  const floorItems = new Map();
  const seen = [];
  const toLines = (items = []) =>
    items
      .filter((item) => Number(item.quantity) > 0 && item.masterListId != null)
      .map((item) => {
        if (item.masterListItem) seen.push({ id: Number(item.masterListId), ...item.masterListItem });
        return { itemId: Number(item.masterListId), qty: Number(item.quantity) };
      });

  (savedEstimation?.tower?.towerFloors || []).forEach((floor) => {
    floorItems.set(String(floor.id), toLines(floor.floorItems));
    (floor.units || []).forEach((unit) =>
      (unit.rooms || []).forEach((room) => roomItems.set(String(room.id), toLines(room.items)))
    );
  });
  // Item names / units for the copied lines.
  rememberItems(seen);

  const linesFor = (map, sourceId) => (sourceId != null ? map.get(String(sourceId)) || [] : []);
  return {
    ...structureTower,
    floors: structureTower.floors.map((floor) =>
      isFloorLevel(floor)
        ? { ...floor, items: linesFor(floorItems, floor.sourceId) }
        : {
            ...floor,
            flats: floor.flats.map((flat) => ({
              ...flat,
              rooms: flat.rooms.map((room) => ({ ...room, items: linesFor(roomItems, room.sourceId) })),
            })),
          }
    ),
  };
};

// ─── Verification and save payload ──────────────────────────────────────────
// Every flat room, and every floor without flats, needs items and an id before
// saving. Common areas are not part of the save payload yet, so they aren't checked.
const towerSpaces = (tower) => tower.floors.flatMap((floor) => (isFloorLevel(floor) ? [floor] : floor.flats.flatMap((flat) => flat.rooms)));

export const estimationReadiness = (estimation) => {
  const towers = estimation.towers.map((tower) => {
    const spaces = towerSpaces(tower);
    return {
      tower,
      total: spaces.length,
      done: spaces.filter(isRoomConfigured).length,
      missingIds: spaces.filter((space) => space.sourceId == null).length,
    };
  });

  return {
    towers,
    ready: towers.every((t) => t.done === t.total && t.missingIds === 0),
  };
};

const toPayloadItems = (items) =>
  items.map((line) => ({
    masterListId: getItem(line.itemId).masterListId,
    quantity: Number(line.qty),
  }));

// One payload per tower, in the shape the backend shared, plus `floors` for
// floors without flats (Ground, Podium, Basement), which are saved by floor id:
// { prospectProjectId, towerId, remarks,
//   rooms:  [{ roomId,  items: [{ masterListId, quantity }] }],
//   floors: [{ floorId, items: [{ masterListId, quantity }] }] }
export const buildTowerPayload = (estimation, tower) => ({
  prospectProjectId: estimation.prospectProjectId,
  towerId: tower.sourceId,
  remarks: (estimation.remarks?.[tower.id] ?? '').trim() || defaultRemarks(tower),
  rooms: tower.floors
    .filter((floor) => !isFloorLevel(floor))
    .flatMap((floor) =>
      floor.flats.flatMap((flat) =>
        flat.rooms
          .filter((room) => room.sourceId != null && isRoomConfigured(room))
          .map((room) => ({ roomId: room.sourceId, items: toPayloadItems(room.items) }))
      )
    ),
  floors: tower.floors
    .filter((floor) => isFloorLevel(floor) && floor.sourceId != null && isRoomConfigured(floor))
    .map((floor) => ({ floorId: floor.sourceId, items: toPayloadItems(floor.items) })),
});

export const buildTowerPayloads = (estimation) =>
  estimation.towers
    .map((tower) => buildTowerPayload(estimation, tower))
    .filter((payload) => payload.rooms.length || payload.floors.length);

// ─── Saving tower by tower ──────────────────────────────────────────────────
// A tower can be saved once every room / floor in it has items and an id.
export const isTowerComplete = (tower) => {
  const spaces = towerSpaces(tower);
  return spaces.length > 0 && spaces.every((space) => isRoomConfigured(space) && space.sourceId != null);
};

// What was saved is kept as the payload's JSON, so any later edit shows as "changed".
export const markTowerSaved = (estimation, tower) => ({
  ...estimation,
  savedTowers: { ...estimation.savedTowers, [tower.id]: JSON.stringify(buildTowerPayload(estimation, tower)) },
});

// 'saved' | 'changed' (saved, then edited) | 'unsaved'
export const towerSaveState = (estimation, tower) => {
  const saved = estimation.savedTowers?.[tower.id];
  if (!saved) return 'unsaved';
  return saved === JSON.stringify(buildTowerPayload(estimation, tower)) ? 'saved' : 'changed';
};

export const allTowersSaved = (estimation) =>
  estimation.towers.length > 0 && estimation.towers.every((tower) => towerSaveState(estimation, tower) === 'saved');

// ─── Quantities ─────────────────────────────────────────────────────────────
const add = (map, itemId, qty) => map.set(itemId, (map.get(itemId) || 0) + qty);

const addItemsTo = (map, items, multiplier = 1) => {
  items.forEach((line) => add(map, line.itemId, Number(line.qty || 0) * multiplier));
  return map;
};

export const floorMaterials = (floor) => {
  const map = new Map();
  if (isFloorLevel(floor)) addItemsTo(map, floor.items);
  floor.flats.forEach((flat) => flat.rooms.forEach((room) => addItemsTo(map, room.items)));
  floor.commonAreas.forEach((area) => addItemsTo(map, area.items, area.count));
  return map;
};

export const towerMaterials = (tower) => {
  const map = new Map();
  tower.floors.forEach((floor) => floorMaterials(floor).forEach((qty, id) => add(map, id, qty)));
  return map;
};

export const routeLength = (route) =>
  Math.ceil(Number(route.measured || 0) * Number(route.runs || 0) * (1 + Number(route.allowance || 0) / 100));

export const projectCommonMaterials = (estimation) => {
  const map = new Map();
  estimation.routes.forEach((route) => route.itemId && add(map, route.itemId, routeLength(route)));
  addItemsTo(map, estimation.projectItems);
  return map;
};

// Sum of quantities whose unit is "Nos" (devices), for compact displays.
export const countNos = (map) => [...map.entries()].reduce((sum, [id, qty]) => (isNosUnit(getItem(id).unit) ? sum + qty : sum), 0);

// Priced rows: Qty × Amount = Total price; + GST % = Final amount.
export const buildPricedRows = (map, rates) =>
  [...map.entries()]
    .map(([id, defaultQty]) => {
      const qty = Number(defaultQty);
      const material = getItem(id);
      const rate = Number(rates[id] ?? material.rate ?? 0) || 0;
      const totalPrice = qty * rate;
      const gstAmount = (totalPrice * material.gstRate) / 100;
      return {
        material,
        qty,
        rate,
        totalPrice,
        gstRate: material.gstRate,
        gstAmount,
        finalAmount: totalPrice + gstAmount,
      };
    })
    .filter((row) => row.qty > 0);

export const sumRows = (rows, field) => rows.reduce((sum, row) => sum + row[field], 0);

// ─── Additional charges ─────────────────────────────────────────────────────
// Key used for charges that belong to "Project common" instead of a tower.
export const PROJECT_COMMON_KEY = 'project-common';

// Additional charges start at 0 % GST (same default as the backend); the user can enter a rate.
export const DEFAULT_CHARGE_GST = 0;

export const createCharge = () => ({
  id: nextId('charge'),
  name: '',
  amount: '',
  gstRate: DEFAULT_CHARGE_GST,
});

// Charge lines priced like material rows: Amount = Total price; + GST = Final amount.
export const buildChargeRows = (charges = []) =>
  charges.map((charge) => {
    const totalPrice = Number(charge.amount) || 0;
    const gstRate = Number(charge.gstRate) || 0;
    const gstAmount = (totalPrice * gstRate) / 100;
    return {
      charge,
      totalPrice,
      gstRate,
      gstAmount,
      finalAmount: totalPrice + gstAmount,
    };
  });

export const buildEstimateTotals = (estimation) => {
  const chargesFor = (key) => buildChargeRows(estimation.additionalCharges?.[key]);

  const towers = estimation.towers.map((tower) => {
    const towerMap = towerMaterials(tower);
    const quantities = estimation.quantities?.[tower.id] || {};
    const rows = buildPricedRows(
      new Map([...towerMap].map(([id, qty]) => [id, quantities[id] ?? qty])),
      estimation.rates
    );
    const chargeRows = chargesFor(tower.id);
    return {
      tower,
      rows,
      chargeRows,
      total: sumRows(rows, 'finalAmount') + sumRows(chargeRows, 'finalAmount'),
    };
  });

  const commonMap = projectCommonMaterials(estimation);
  const commonQuantities = estimation.quantities?.[PROJECT_COMMON_KEY] || {};
  const commonRows = buildPricedRows(
    new Map([...commonMap].map(([id, qty]) => [id, commonQuantities[id] ?? qty])),
    estimation.rates
  );
  const commonChargeRows = chargesFor(PROJECT_COMMON_KEY);

  const projectMap = new Map();
  estimation.towers.forEach((tower) => {
    const quantities = estimation.quantities?.[tower.id] || {};
    towerMaterials(tower).forEach((qty, id) => add(projectMap, id, Number(quantities[id] ?? qty)));
  });
  commonMap.forEach((qty, id) => add(projectMap, id, Number(commonQuantities[id] ?? qty)));
  const projectRows = buildPricedRows(projectMap, estimation.rates);

  // Every charge with the tower (or Project common) it belongs to, for Internal costing.
  const projectChargeRows = [
    ...towers.flatMap(({ tower, chargeRows }) => chargeRows.map((row) => ({ ...row, scopeName: tower.name }))),
    ...commonChargeRows.map((row) => ({ ...row, scopeName: 'Project common' })),
  ];

  return {
    towers,
    common: {
      rows: commonRows,
      chargeRows: commonChargeRows,
      total: sumRows(commonRows, 'finalAmount') + sumRows(commonChargeRows, 'finalAmount'),
    },
    projectRows,
    projectChargeRows,
    grandTotal: sumRows(projectRows, 'finalAmount') + sumRows(projectChargeRows, 'finalAmount'),
  };
};

// ─── Formatting ─────────────────────────────────────────────────────────────
export const formatINR = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value || 0);

export const formatLakh = (value) => `₹${((value || 0) / 100000).toFixed(1)} L`;

export const formatQty = (value) => new Intl.NumberFormat('en-IN').format(Math.round(value || 0));