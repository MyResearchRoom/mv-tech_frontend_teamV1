// Shared helpers for tower floor configuration.
//
// A floor in the form keeps its units as rows:
//   unitRows: [{ rowId, unitTypeId, count, meta: [{ id, key, value }], unitIds: [], unitNos: [] }]
// Each row becomes `count` units of that unit type, all with the same meta.
// `unitIds` are the saved unit ids of that row (edit mode), so existing units
// are updated instead of being deleted and created again.
// `unitNos[i]` is the flat number of the row's i-th unit ('' = backend numbers it).

// Floor types are FLOOR_TYPE master values (floorTypeId + floorType name).
// These system values are created by the backend (basements count, ground,
// lower floors), so they can't be picked for an upper floor.
export const STRUCTURAL_FLOOR_TYPES = ['BASEMENT', 'GROUND', 'PODIUM'];

export const isStructuralFloorType = (name) =>
  STRUCTURAL_FLOOR_TYPES.includes(String(name || '').trim().toUpperCase());

// A saved floor (API floorRecords) is an upper floor (1, 2, R5 ...), not a basement,
// ground or lower floor (podium, stilt ...). The backend sends floorZone
// (BASEMENT / GROUND / LOWER / UPPER); older data without it falls back to the type name.
export const isUpperFloorRecord = (floor) =>
  Boolean(floor) &&
  (floor.floorZone ? floor.floorZone === 'UPPER' : !isStructuralFloorType(floor.floorType));

// Same limit as the backend (all lower floor rows of a tower together).
export const MAX_LOWER_FLOORS = 50;

// Lower floors of a tower (between Ground and the upper floors), as form rows:
//   [{ key, floorTypeId, floorType, count }]  (LOWER_FLOOR_TYPE master values, bottom to top)
export const createLowerFloorRow = (values = {}) => ({
  key: `lower-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  floorTypeId: '',
  floorType: '',
  count: '1',
  ...values,
});

// API tower.lowerFloors ([{ floorTypeId, floorType, count }]) -> form rows
export const lowerFloorRowsFromApi = (lowerFloors = []) =>
  (Array.isArray(lowerFloors) ? lowerFloors : []).map((row) =>
    createLowerFloorRow({
      floorTypeId: row.floorTypeId ?? '',
      floorType: row.floorType ?? '',
      count: String(row.count ?? ''),
    })
  );

// "Stilt × 1, Podium × 3"
export const lowerFloorsSummary = (lowerFloors = []) =>
  (Array.isArray(lowerFloors) ? lowerFloors : [])
    .filter((row) => Number(row.count) > 0 && row.floorType)
    .map((row) => `${row.floorType} × ${Number(row.count)}`)
    .join(', ');

// Same as the backend's default label: prefix + floorNo. The backend looks the
// prefix up by the exact type name; TYPICAL and user-added types have none.
const FLOOR_LABEL_PREFIX = {
  REFUGE: 'R',
  TERRACE: 'T',
  SERVICE: 'S',
  MEZZANINE: 'M',
  PARKING: 'PK',
  AMENITY: 'A',
  COMMERCIAL: 'C',
};

export const floorLabelFor = (floorNo, floorType) =>
  `${FLOOR_LABEL_PREFIX[String(floorType || '')] || ''}${floorNo}`;

/* ---------------- Flat numbers ---------------- */

const isSavedId = (id) => id !== '' && id != null && Number.isFinite(Number(id));

// "5" -> 5, "R12" -> 12, "Club" -> null
const labelNumber = (label) => {
  const match = String(label ?? '').match(/(\d+)$/);
  return match ? Number(match[1]) : null;
};

// Upper floors are labelled from 1, after the lower floors (same rule as the backend):
// with 4 lower floors (podium, stilt ...) the first flat floor has floorNo 5 (its place in the stack)
// but label "1". label number = floorNo - offset.
//
// Offset used by a saved tower's top numbered upper floor, from the API
// floorRecords, or null when it has none. Older towers were labelled with
// floorNo itself (offset 0) and keep that numbering.
export const savedLabelOffsetOf = (floorRecords = []) => {
  const upper = floorRecords
    .filter(isUpperFloorRecord)
    .sort((a, b) => Number(b.floorNo) - Number(a.floorNo));
  for (const floor of upper) {
    const number = labelNumber(floor.floorLabel);
    if (number !== null && Number.isFinite(Number(floor.floorNo))) {
      return Number(floor.floorNo) - number;
    }
  }
  return null;
};

// Label number of the tower's first new upper floor (same as the backend):
// 1 for a new tower or one without upper floors yet; otherwise the floor after
// the saved top floor (top floorNo + 1 - its offset). Podium changes don't
// affect it: the backend moves the upper floors, their labels stay.
export const firstNewUpperLabelNo = (tower, isNewTower = !isSavedId(tower?.id)) => {
  if (
    !isNewTower &&
    tower?.savedLabelOffset != null &&
    Number.isFinite(Number(tower.savedLabelOffset))
  ) {
    return (Number(tower.maxSavedFloorNo) || 0) + 1 - Number(tower.savedLabelOffset);
  }
  return 1;
};

// Label number of each upper floor in tower.floorConfig ("1", "2" ... after the
// podiums), the same way the backend labels them: saved floors keep theirs; new
// floors continue after them, in list order. null = saved floor without a number.
export const floorNumbersFor = (tower, floors = tower?.floorConfig || []) => {
  const isNewTower = !isSavedId(tower?.id);
  let nextLabelNo = firstNewUpperLabelNo(tower, isNewTower);

  return floors.map((floor) => {
    if (!isNewTower && isSavedId(floor?.id)) return labelNumber(floor.floorLabel);
    const labelNo = nextLabelNo;
    nextLabelNo += 1;
    return labelNo;
  });
};

// Label of each floor ("3", "R5" ...): saved label, or the one the backend will give.
export const floorLabelsFor = (tower, floors = tower?.floorConfig || []) => {
  const isNewTower = !isSavedId(tower?.id);
  const numbers = floorNumbersFor(tower, floors);
  return floors.map((floor, index) =>
    !isNewTower && isSavedId(floor?.id) && floor.floorLabel
      ? floor.floorLabel
      : floorLabelFor(
          numbers[index],
          Number(floor?.floorTypeId) > 0 && floor.floorType ? floor.floorType : 'TYPICAL'
        )
  );
};

const pad2 = (n) => String(n).padStart(2, '0');

// Same as the backend default: 301, or 302-03 for a unit that takes 2 positions.
export const defaultUnitNo = (floorLabel, positionNo, span = 1) =>
  span > 1
    ? `${floorLabel}${pad2(positionNo)}-${pad2(positionNo + span - 1)}`
    : `${floorLabel}${pad2(positionNo)}`;

// Moves a flat number to another floor, keeping its design:
//   A-101 (floor 1) -> A-501 (floor 5),  101B -> 501B,  T1-101 -> T1-501,  302-03 -> 402-03
// The floor number must come right before the position digits and must not
// follow another digit. Numbers that don't fit return '' (backend numbers them).
export const renumberUnitNo = (unitNo, fromFloorNo, toFloorNo) => {
  const value = String(unitNo ?? '').trim();
  if (!value || fromFloorNo == null || toFloorNo == null ||
    !Number.isFinite(Number(fromFloorNo)) || !Number.isFinite(Number(toFloorNo))) {
    return '';
  }
  const match = value.match(new RegExp(`^(.*\\D)?${Number(fromFloorNo)}(\\d{2,})(.*)$`));
  return match ? `${match[1] || ''}${Number(toFloorNo)}${match[2]}${match[3]}` : '';
};

// Fills the blank flat numbers of a floor with the default numbers (301, 302 ...),
// in row order. Typed numbers are kept, and a default already typed elsewhere
// on the floor is skipped. spanOf(row) = positions one unit takes (Jodi = 2).
// Rows where isBackendNumbered(row) is true (common areas: COMMON-1 ...) are
// left as they are; their units still take their place on the floor.
export const fillBlankUnitNos = (
  unitRows = [],
  floorLabel,
  spanOf = () => 1,
  isBackendNumbered = () => false
) => {
  const used = new Set(
    unitRows
      .flatMap((row) => (row.unitNos || []).slice(0, Number(row.count) || 0))
      .map((no) => String(no || '').trim().toUpperCase())
      .filter(Boolean)
  );
  const totalPositions = unitRows.reduce(
    (total, row) => total + (Number(row.count) || 0) * spanOf(row),
    0
  );
  let position = 1;
  let spare = totalPositions + 1;

  return unitRows.map((row) => {
    const span = spanOf(row);
    if (isBackendNumbered(row)) {
      position += (Number(row.count) || 0) * span;
      return row;
    }
    const unitNos = Array.from({ length: Number(row.count) || 0 }, (_, index) => {
      const current = String(row.unitNos?.[index] || '').trim();
      let auto = defaultUnitNo(floorLabel, position, span);
      position += span;
      if (current) return current;
      while (used.has(auto.toUpperCase())) {
        auto = defaultUnitNo(floorLabel, spare, span);
        spare += span;
      }
      used.add(auto.toUpperCase());
      return auto;
    });
    return { ...row, unitNos };
  });
};

export const isMultiLevelRow = (row) =>
  row?.layoutKind === 'MULTI_LEVEL' && Number(row.levels) > 1;

// Keeps levelAreas in step with the number of levels (one carpet area per level).
const sizeLevelAreas = (levelAreas, levels) =>
  Array.from({ length: Math.max(Number(levels) || 1, 1) }, (_, index) =>
    levelAreas?.[index] ?? ''
  );

export const MAX_UNITS_PER_ROW = 500;

const LIVE_UNIT_STATUSES = ['PLANNED', 'ACTIVE'];

const newId = (prefix) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const parseMeta = (meta) => {
  if (!meta) return {};
  let value = meta;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
};

// { lobby: 1, terraceArea: "200m" } -> [{ id, key, value }]
export const metaToPairs = (meta) =>
  Object.entries(parseMeta(meta)).map(([key, value]) => ({
    id: newId('meta'),
    key,
    value:
      value == null
        ? ''
        : typeof value === 'object'
          ? JSON.stringify(value)
          : String(value),
  }));

// [{ key, value }] -> { lobby: 1, terraceArea: "200m" } (numbers stay numbers), or null
export const pairsToMeta = (pairs = []) => {
  const meta = {};
  pairs.forEach(({ key, value }) => {
    const cleanKey = String(key || '').trim();
    if (!cleanKey) return;
    const cleanValue = String(value ?? '').trim();
    meta[cleanKey] =
      cleanValue !== '' && /^-?\d+(\.\d+)?$/.test(cleanValue)
        ? Number(cleanValue)
        : cleanValue;
  });
  return Object.keys(meta).length ? meta : null;
};

export const createMetaPair = (pair = {}) => ({
  id: pair.id || newId('meta'),
  key: pair.key ?? '',
  value: pair.value ?? '',
});

/* ---------------- Rooms ---------------- */

// One entry per physical room ("Bedroom 1", "Bedroom 2", "Hall" ...).
// savedIds[i] = id of this room in the row's i-th saved unit (edit mode).
export const createRoom = (room = {}) => ({
  key: room.key || newId('room'),
  roomTypeId: room.roomTypeId ?? '',
  name: room.name ?? '',
  levelNo: Number(room.levelNo) || 1,
  savedIds: Array.isArray(room.savedIds) ? room.savedIds : [],
});

// Same naming as the backend: "Bedroom 1", "Bedroom 2", or just "Hall" when
// there is one. Only rooms without a name are named.
export const fillRoomNames = (rooms, roomTypeName) => {
  const unnamed = rooms.filter((room) => !String(room.name || '').trim());
  const totals = {};
  unnamed.forEach((room) => {
    totals[room.roomTypeId] = (totals[room.roomTypeId] || 0) + 1;
  });
  const counters = {};
  return rooms.map((room) => {
    if (String(room.name || '').trim()) return room;
    const typeName = roomTypeName(room.roomTypeId) || 'Room';
    counters[room.roomTypeId] = (counters[room.roomTypeId] || 0) + 1;
    return {
      ...room,
      name: totals[room.roomTypeId] > 1 ? `${typeName} ${counters[room.roomTypeId]}` : typeName,
    };
  });
};

// "1RK" -> { kind: 'RK', count: 1 }, "2BHK" / "2 BHK" -> { kind: 'BHK', count: 2 },
// "2.5BHK" -> { kind: 'BHK', count: 2, half: true }. Anything else -> null.
const parseFlatCode = (unitType) => {
  const source = String(unitType?.code || unitType?.name || '').replace(/\s+/g, '').toUpperCase();
  const match = source.match(/^(\d+)(\.5)?(BHK|RK)$/);
  if (!match) return null;
  return { count: Number(match[1]), half: Boolean(match[2]), kind: match[3] };
};

// Simple flats: N Bedroom + Hall + Kitchen (BHK), or N Room + Kitchen (RK).
// ".5" (1.5 / 2.5 / 3.5 BHK) adds one empty extra room: the user picks its
// room type and enters its name. Uses the ROOM_TYPE master values (by name).
const flatRooms = (unitType, roomTypes = []) => {
  const flat = parseFlatCode(unitType);
  if (!flat || unitType?.layoutKind === 'MULTI_LEVEL' || flat.count < 1) return null;

  const idOf = (name) =>
    roomTypes.find((type) => String(type.name).toLowerCase() === name.toLowerCase())?.id;
  const bedroomId = idOf('Bedroom');
  const kitchenId = idOf('Kitchen');
  const hallId = idOf('Hall');
  if (!bedroomId || !kitchenId || (flat.kind === 'BHK' && !hallId)) return null;

  const numbered = (name, count) =>
    Array.from({ length: count }, (_, index) =>
      createRoom({ roomTypeId: bedroomId, name: count > 1 ? `${name} ${index + 1}` : name })
    );

  if (flat.kind === 'RK') {
    // RK has no separate bedroom type: the room is a Bedroom named "Room".
    return [...numbered('Room', flat.count), createRoom({ roomTypeId: kitchenId, name: 'Kitchen' })];
  }

  return [
    ...numbered('Bedroom', flat.count),
    createRoom({ roomTypeId: hallId, name: 'Hall' }),
    createRoom({ roomTypeId: kitchenId, name: 'Kitchen' }),
    // The ".5": an extra room left blank for the user to fill in.
    ...(flat.half ? [createRoom({ roomTypeId: '', name: '' })] : []),
  ];
};

// Default rooms of a unit type, as separate rooms ("Bedroom 1", "Bedroom 2" ...).
// BHK / RK flats use the simple rule above; other types (shop, duplex ...)
// use the unit type's template from the backend.
export const roomsFromTemplate = (unitType, roomTypes = []) =>
  flatRooms(unitType, roomTypes) || roomsFromUnitTypeTemplate(unitType);

// Unit type's template ({ roomTypeId, roomCount, levelNo, roomType }) ->
// separate rooms, e.g. Bedroom ×2 -> "Bedroom 1", "Bedroom 2".
const roomsFromUnitTypeTemplate = (unitType) => {
  const template = [...(unitType?.rooms || [])].sort(
    (a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)
  );
  const names = new Map(template.map((row) => [String(row.roomTypeId), row.roomType?.name]));
  const rooms = template.flatMap((row) =>
    Array.from({ length: Number(row.roomCount) || 1 }, () =>
      createRoom({ roomTypeId: row.roomTypeId, levelNo: row.levelNo || 1 })
    )
  );
  return fillRoomNames(rooms, (id) => names.get(String(id)));
};

// "2 Bedroom · 1 Hall · 1 Kitchen"
export const summarizeRooms = (rooms = [], roomTypeName) => {
  const counts = new Map();
  rooms.forEach((room) => {
    const name = roomTypeName(room.roomTypeId) || 'Room';
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  return [...counts].map(([name, count]) => `${count} ${name}`).join(' · ');
};

// layoutKind / levels come from the selected unit type. For a MULTI_LEVEL type
// (duplex = 2 levels) the unit starts on this floor and continues on the next
// floor(s) above; levelAreas holds the optional carpet area of each level.
// rooms: the room layout given to every unit of the row.
export const createUnitRow = (row = {}) => ({
  rowId: row.rowId || newId('row'),
  unitTypeId: row.unitTypeId ?? '',
  count: row.count ?? 1,
  layoutKind: row.layoutKind || '',
  levels: Number(row.levels) || 1,
  levelAreas: sizeLevelAreas(row.levelAreas, row.levels),
  meta: Array.isArray(row.meta)
    ? row.meta.map(createMetaPair)
    : metaToPairs(row.meta),
  rooms: Array.isArray(row.rooms) ? row.rooms.map(createRoom) : [],
  roomsOpen: Boolean(row.roomsOpen),
  unitIds: Array.isArray(row.unitIds) ? row.unitIds : [],
  unitNos: Array.isArray(row.unitNos) ? row.unitNos : [],
});

// Applies a selected unit type to a row: its levels and its default rooms.
export const applyUnitTypeToRow = (row, unitType, roomTypes = []) => {
  const rooms = roomsFromTemplate(unitType, roomTypes);
  return createUnitRow({
    ...row,
    unitTypeId: unitType ? unitType.id : '',
    layoutKind: unitType?.layoutKind || '',
    levels: unitType?.layoutKind === 'MULTI_LEVEL' ? Number(unitType.levels) || 2 : 1,
    levelAreas: row.levelAreas,
    rooms,
    // Open the rooms list when a room still needs a type (the ".5" room).
    roomsOpen: row.roomsOpen || rooms.some((room) => !room.roomTypeId),
  });
};

// Rows for another floor or tower: same values, no saved ids.
// With { fromFloorNo, toFloorNo } the flat numbers are moved to the new floor
// in the same design (A-101 -> A-201); without it they are left blank.
export const copyUnitRows = (rows = [], { fromFloorNo, toFloorNo } = {}) =>
  rows.map((row) =>
    createUnitRow({
      unitTypeId: row.unitTypeId,
      count: row.count,
      unitNos:
        fromFloorNo != null && toFloorNo != null
          ? (row.unitNos || [])
              .slice(0, Number(row.count) || 0)
              .map((no) => renumberUnitNo(no, fromFloorNo, toFloorNo))
          : [],
      layoutKind: row.layoutKind,
      levels: row.levels,
      levelAreas: [...(row.levelAreas || [])],
      meta: (row.meta || []).map(({ key, value }) => ({ key, value })),
      rooms: (row.rooms || []).map(({ roomTypeId, name, levelNo }) => ({
        roomTypeId,
        name,
        levelNo,
      })),
    })
  );

const levelAreasOf = (unit) =>
  [...(unit.levels || [])]
    .sort((a, b) => Number(a.levelNo) - Number(b.levelNo))
    .map((level) => (level.carpetArea == null ? '' : String(Number(level.carpetArea))));

const sortedRooms = (unit) =>
  [...(unit.rooms || [])].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

// Saved units from the API -> rows grouped by unit type + meta + level areas
// + rooms, so units with a different room layout get their own row.
export const rowsFromSavedUnits = (units = []) => {
  const groups = new Map();

  units
    .filter((unit) => unit && LIVE_UNIT_STATUSES.includes(unit.status))
    .sort((a, b) => (a.positionNo || 0) - (b.positionNo || 0))
    .forEach((unit) => {
      const meta = parseMeta(unit.meta);
      const levelAreas = levelAreasOf(unit);
      const rooms = sortedRooms(unit);
      const roomsKey = rooms
        .map((room) => `${room.roomTypeId}:${room.name}:${room.levelNo}`)
        .join(',');
      const groupKey = `${unit.unitTypeId}|${JSON.stringify(meta)}|${levelAreas.join(',')}|${roomsKey}`;

      if (!groups.has(groupKey)) {
        const type = unit.unitType || {};
        groups.set(
          groupKey,
          createUnitRow({
            unitTypeId: unit.unitTypeId,
            count: 0,
            meta,
            layoutKind: type.layoutKind,
            levels: type.layoutKind === 'MULTI_LEVEL' ? type.levels || levelAreas.length : 1,
            levelAreas,
            rooms: rooms.map((room) => ({
              roomTypeId: room.roomTypeId,
              name: room.name,
              levelNo: room.levelNo,
            })),
          })
        );
      }

      const row = groups.get(groupKey);
      const unitIndex = row.count;
      row.count += 1;
      row.unitIds.push(unit.id);
      row.unitNos.push(unit.unitNo || '');
      // Same layout in every unit of the group, so rooms line up by position.
      rooms.forEach((room, roomIndex) => {
        if (row.rooms[roomIndex]) row.rooms[roomIndex].savedIds[unitIndex] = room.id;
      });
    });

  return [...groups.values()];
};

// Floors with cancelled units can't be shown as rows without losing them,
// so their saved units are kept as they are.
const mustPreserveUnits = (units = []) =>
  units.some((unit) => !['PLANNED', 'ACTIVE', 'MERGED'].includes(unit?.status));

export const createFloorConfig = (floorNumber, existing = {}) => {
  const floor = existing && typeof existing === 'object' ? existing : {};
  const { units, ...rest } = floor;
  const savedUnits = Array.isArray(units) ? units : null;

  return {
    ...rest,
    floorName: floor.floorName || floor.floorLabel || `Floor ${floorNumber}`,
    // API floors send floorTypeId and floorTypeMaster; floorType is its name.
    floorTypeId: floor.floorTypeId ?? floor.floorTypeMaster?.id ?? '',
    floorType: floor.floorType || floor.floorTypeMaster?.name || '',
    preserveUnits:
      floor.preserveUnits ?? (savedUnits ? mustPreserveUnits(savedUnits) : false),
    unitRows: Array.isArray(floor.unitRows)
      ? floor.unitRows.map(createUnitRow)
      : savedUnits
        ? rowsFromSavedUnits(savedUnits)
        : [],
  };
};

// Multi-level rows from floors below whose upper levels sit on floors[floorIndex].
export const upperLevelsOnFloor = (floors = [], floorIndex) => {
  const result = [];
  floors.slice(0, floorIndex).forEach((floor, lowerIndex) => {
    (floor.unitRows || []).forEach((row) => {
      const levelNo = floorIndex - lowerIndex + 1;
      if (isMultiLevelRow(row) && Number(row.count) > 0 && levelNo <= Number(row.levels)) {
        result.push({ row, fromFloorIndex: lowerIndex, levelNo });
      }
    });
  });
  return result;
};

export const countFloorUnits = (floor) =>
  (floor?.unitRows || []).reduce(
    (total, row) => total + (Number(row.count) || 0),
    0
  );

// Returns an error message for the first invalid row, or ''.
export const validateTowerFloors = (towers = []) => {
  for (const tower of towers) {
    const towerName = tower.towerName || 'Tower';

    // Lower floors (podium, stilt ...): a type and a whole-number count per row, each type once
    const lowerRows = Array.isArray(tower.lowerFloors) ? tower.lowerFloors : [];
    const lowerTypeIds = new Set();
    let lowerTotal = 0;
    for (const row of lowerRows) {
      const count = Number(row.count);
      if (!row.floorTypeId) {
        return `${towerName} › Lower floors: select a floor type for every row, or remove it.`;
      }
      if (lowerTypeIds.has(String(row.floorTypeId))) {
        return `${towerName} › Lower floors: ${row.floorType || 'a floor type'} is added more than once. Use its count instead.`;
      }
      lowerTypeIds.add(String(row.floorTypeId));
      if (!Number.isInteger(count) || count < 0 || count > MAX_LOWER_FLOORS) {
        return `${towerName} › Lower floors: count of ${row.floorType || 'each type'} must be a whole number from 0 to ${MAX_LOWER_FLOORS}.`;
      }
      lowerTotal += count;
    }
    if (lowerTotal > MAX_LOWER_FLOORS) {
      return `${towerName}: a tower can have at most ${MAX_LOWER_FLOORS} lower floors.`;
    }

    const floors = tower.floorConfig || [];
    // flat numbers are unique in a tower: number (upper case) -> floor name
    const usedUnitNos = new Map();

    for (const [floorIndex, floor] of floors.entries()) {
      if (floor.preserveUnits) continue;
      const floorName = floor.floorName || `Floor ${floorIndex + 1}`;

      for (const row of floor.unitRows || []) {
        const count = Number(row.count);

        if (!row.unitTypeId) {
          return `${towerName} › ${floorName}: select a unit type for every row.`;
        }
        if (!Number.isInteger(count) || count < 0 || count > MAX_UNITS_PER_ROW) {
          return `${towerName} › ${floorName}: unit count must be a whole number from 0 to ${MAX_UNITS_PER_ROW}.`;
        }

        for (const unitNo of (row.unitNos || []).slice(0, count)) {
          const value = String(unitNo || '').trim();
          if (!value) continue;
          if (value.length > 20) {
            return `${towerName} › ${floorName}: flat number ${value} must be 20 characters or fewer.`;
          }
          const usedOn = usedUnitNos.get(value.toUpperCase());
          if (usedOn) {
            return usedOn === floorName
              ? `${towerName} › ${floorName}: flat number ${value} is used more than once.`
              : `${towerName}: flat number ${value} is used on both ${usedOn} and ${floorName}.`;
          }
          usedUnitNos.set(value.toUpperCase(), floorName);
        }

        const rooms = row.rooms || [];
        if (rooms.length > 50) {
          return `${towerName} › ${floorName}: a flat can have at most 50 rooms.`;
        }
        if (rooms.some((room) => !room.roomTypeId)) {
          return `${towerName} › ${floorName}: select a room type for every room (for example the extra room of a 1.5 / 2.5 BHK), or remove it.`;
        }
        if (rooms.some((room) => String(room.name || '').trim().length > 100)) {
          return `${towerName} › ${floorName}: room name must be 100 characters or fewer.`;
        }
        if (rooms.some((room) => Number(room.levelNo) > (Number(row.levels) || 1))) {
          return `${towerName} › ${floorName}: a room is on a level this unit type doesn't have.`;
        }

        if (isMultiLevelRow(row) && count > 0) {
          const levels = Number(row.levels);
          if (floorIndex + levels > floors.length) {
            return `${towerName} › ${floorName}: a ${levels}-level unit needs ${levels - 1} more floor${levels > 2 ? 's' : ''} above it. Add the floor${levels > 2 ? 's' : ''} above first.`;
          }
          if ((row.levelAreas || []).some((area) => area !== '' && !(Number(area) >= 0))) {
            return `${towerName} › ${floorName}: level carpet area must be a non-negative number.`;
          }
        }

        const keys = (row.meta || [])
          .map(({ key }) => String(key || '').trim().toLowerCase())
          .filter(Boolean);
        if (new Set(keys).size !== keys.length) {
          return `${towerName} › ${floorName}: extra info names must be unique within a row.`;
        }
        if ((row.meta || []).some(({ key, value }) => !String(key || '').trim() && String(value ?? '').trim())) {
          return `${towerName} › ${floorName}: every extra info value needs a name.`;
        }
      }
    }
  }
  return '';
};
