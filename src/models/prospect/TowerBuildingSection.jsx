import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  ChevronRight,
  Copy,
  DoorOpen,
  Info,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import MasterDropdownService, {
  MASTER_TYPE_CODES,
} from '@/services/masterDropdownService';
import UnitTypeService from '@/services/unitTypeService';
import { useDispatch } from 'react-redux';
import { showToast } from '@/store/slices/uiSlice';
import AddOptionModal from '../AddOptionModal';
import AddUnitTypeModal from './AddUnitTypeModal';
import CopyUnitRowModal from './CopyUnitRowModal';
import AddMoreButton from '@/components/common/AddMoreButton';
import FormManagedSelect from '@/components/common/FormManagedSelect';
import ConfirmationModal from '@/components/common/ConfirmationModal';
import deleteMasterOption from '@/utils/deleteMasterOption';
import renameMasterOption from '@/utils/renameMasterOption';
import {
  MAX_UNITS_PER_ROW,
  MAX_LOWER_FLOORS,
  createLowerFloorRow,
  isStructuralFloorType,
  copyUnitRows,
  applyUnitTypeToRow,
  countFloorUnits,
  createRoom,
  roomsFromTemplate,
  summarizeRooms,
  isMultiLevelRow,
  upperLevelsOnFloor,
  createFloorConfig,
  createMetaPair,
  createUnitRow,
  fillBlankUnitNos,
  floorLabelsFor,
  floorNumbersFor,
} from '@/utils/towerFloors';

const unitTypeLabel = (type) => {
  if (!type) return '';
  const extra =
    type.layoutKind === 'COMBINED'
      ? ` · Jodi ×${type.combinesCount || 2}`
      : type.layoutKind === 'MULTI_LEVEL'
        ? ` · ${type.levels || 2} levels`
        : '';
  return `${type.name || type.code}${type.category ? ` (${type.category})` : ''}${extra}`;
};

const createTower = (index) => ({
  id: `tower-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
  towerName: `Tower ${String.fromCharCode(65 + index)}`,
  usageOccupancy: '',
  occupancyId: '',
  status: '',
  statusId: '',
  height: '',
  floorsAboveGround: '',
  basements: '',
  // lower floors between Ground and the upper floors: [{ key, floorTypeId, floorType, count }]
  lowerFloors: [],
  builtUpArea: '',
  floorConfig: [],
  floorsOpen: false,
});

const inputClass =
  'w-full rounded-md border border-slate-300 px-3 py-2.5 text-xs outline-none focus:border-brand-500';
const selectClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-xs outline-none focus:border-brand-500';
const labelClass = 'mb-1 block text-[10px] font-medium text-slate-600';

export default function TowerBuildingSection({
  towerBuildings = [],
  setTowerBuildings,
  showAddTowerButton = true,
  autoAddInitialTower = false,
  prospectProjectId,
  // Edit Prospect: a unit type row added in this edit can be copied to other floors.
  isEdit = false,
}) {
  const dispatch = useDispatch();
  const [configured, setConfigured] = useState(towerBuildings.length > 0);
  const [occupancyOptions, setOccupancyOptions] = useState([]);
  const [statusOptions, setStatusOptions] = useState([]);
  const [roomTypeOptions, setRoomTypeOptions] = useState([]);
  const [floorTypeOptions, setFloorTypeOptions] = useState([]);
  const [lowerFloorTypeOptions, setLowerFloorTypeOptions] = useState([]);
  const [unitTypes, setUnitTypes] = useState([]);
  const [unitTypesError, setUnitTypesError] = useState('');

  // Unit types from the unit_types table: global ones + this project's own.
  useEffect(() => {
    let isMounted = true;

    UnitTypeService.getAll(prospectProjectId)
      .then((types) => {
        if (!isMounted) return;
        setUnitTypes(types);
        setUnitTypesError('');
      })
      .catch((error) => {
        console.error('Failed to load unit types:', error);
        if (isMounted) setUnitTypesError('Unable to load unit types.');
      });

    return () => {
      isMounted = false;
    };
  }, [prospectProjectId]);

  const selectableUnitTypes = unitTypes;
  const unitTypeById = new Map(unitTypes.map((type) => [String(type.id), type]));
  const roomTypeName = (roomTypeId) =>
    roomTypeOptions.find((option) => String(option.id) === String(roomTypeId))?.name || '';

  // Collapsed floor header text, e.g. "4 units · 2× 2BHK, 2× 3BHK".
  const floorUnitSummary = (floor) => {
    const total = countFloorUnits(floor);
    if (!total) return 'No units';
    const parts = (floor.unitRows || [])
      .filter((row) => Number(row.count) > 0)
      .map((row) => {
        const type = unitTypeById.get(String(row.unitTypeId));
        return `${Number(row.count)}× ${type?.code || type?.name || 'Unit'}`;
      });
    return `${total} unit${total > 1 ? 's' : ''} · ${parts.join(', ')}`;
  };

  
  useEffect(() => {
    let isMounted = true;

    const load = async (typeCode, setOptions) => {
      try {
        const values = await MasterDropdownService.getAllByTypeCode(typeCode);
        if (isMounted) setOptions(values);
      } catch (error) {
        console.error(`Failed to load ${typeCode} values:`, error);
      }
    };

    load(MASTER_TYPE_CODES.TOWER_OCCUPANCY, setOccupancyOptions);
    load(MASTER_TYPE_CODES.TOWER_STATUS, setStatusOptions);
    load(MASTER_TYPE_CODES.ROOM_TYPE, setRoomTypeOptions);
    load(MASTER_TYPE_CODES.FLOOR_TYPE, setFloorTypeOptions);
    load(MASTER_TYPE_CODES.LOWER_FLOOR_TYPE, setLowerFloorTypeOptions);

    return () => {
      isMounted = false;
    };
  }, []);

  // Older towers may only have the text saved; match it to a master id.
  useEffect(() => {
    if (!occupancyOptions.length && !statusOptions.length) return;

    const findIdByName = (options, name) =>
      options.find(
        (option) =>
          String(option.name).toLowerCase() === String(name || '').toLowerCase()
      )?.id;

    setTowerBuildings((previous) => {
      let changed = false;
      const next = previous.map((tower) => {
        const updates = {};
        if (!tower.occupancyId && tower.usageOccupancy) {
          const id = findIdByName(occupancyOptions, tower.usageOccupancy);
          if (id) updates.occupancyId = id;
        }
        if (!tower.statusId && tower.status) {
          const id = findIdByName(statusOptions, tower.status);
          if (id) updates.statusId = id;
        }
        if (!Object.keys(updates).length) return tower;
        changed = true;
        return { ...tower, ...updates };
      });
      return changed ? next : previous;
    });
  }, [occupancyOptions, statusOptions, towerBuildings.length, setTowerBuildings]);

  // ---- Add / delete tower master values (same flow as Add Company) ----
  const TOWER_OPTION_CONFIG = {
    occupancy: {
      typeCode: MASTER_TYPE_CODES.TOWER_OCCUPANCY,
      title: 'Add Usage / Occupancy',
      label: 'Usage / Occupancy',
      idField: 'occupancyId',
      textField: 'usageOccupancy',
      options: occupancyOptions,
      setOptions: setOccupancyOptions,
    },
    status: {
      typeCode: MASTER_TYPE_CODES.TOWER_STATUS,
      title: 'Add Tower Status',
      label: 'Tower Status',
      idField: 'statusId',
      textField: 'status',
      options: statusOptions,
      setOptions: setStatusOptions,
    },
    // Room types of a unit row's rooms (selected per room, not per tower).
    roomType: {
      typeCode: MASTER_TYPE_CODES.ROOM_TYPE,
      title: 'Add Room Type',
      label: 'Room Type',
      options: roomTypeOptions,
      setOptions: setRoomTypeOptions,
    },
    // Lower floor types (PODIUM, STILT ...), selected per lower floor row of a tower.
    lowerFloorType: {
      typeCode: MASTER_TYPE_CODES.LOWER_FLOOR_TYPE,
      title: 'Add Lower Floor Type',
      label: 'Lower Floor Type',
      options: lowerFloorTypeOptions,
      setOptions: setLowerFloorTypeOptions,
    },
  };

  // { kind: 'occupancy' | 'status' | 'roomType' | 'lowerFloorType', towerId, room? } of the
  // "Add more" that was clicked. For roomType, room = { floorIndex, rowId, roomKey } of the room
  // to select the new value on; for lowerFloorType, room = { lowerRowKey } of the row.
  const [towerOptionToAdd, setTowerOptionToAdd] = useState(null);
  const [towerOptionToDelete, setTowerOptionToDelete] = useState(null);
  const [isDeletingTowerOption, setIsDeletingTowerOption] = useState(false);

  const handleAddTowerOption = (kind, towerId, room = null) =>
    setTowerOptionToAdd({ kind, towerId, room });

  // New value: add it to the list and select it where it was added from.
  const handleTowerOptionSaved = (record) => {
    const { kind, towerId, room } = towerOptionToAdd;
    const config = TOWER_OPTION_CONFIG[kind];

    config.setOptions((previous) =>
      [...previous, { id: record.id, name: record.name }].sort((a, b) =>
        String(a.name).localeCompare(String(b.name))
      )
    );

    if (kind === 'roomType') {
      if (room) {
        changeRoomType(
          towerId,
          room.floorIndex,
          room.rowId,
          room.roomKey,
          Number(record.id),
          record.name
        );
      }
    } else if (kind === 'lowerFloorType') {
      if (room?.lowerRowKey) setLowerFloorType(towerId, room.lowerRowKey, record.id, [record]);
    } else {
      setTowerBuildings((previous) =>
        previous.map((tower) =>
          tower.id === towerId
            ? { ...tower, [config.idField]: record.id, [config.textField]: record.name }
            : tower
        )
      );
    }
    setTowerOptionToAdd(null);
    dispatch(showToast({ type: 'success', message: `${config.label} added successfully.` }));
  };

  // { kind, id, name } of the value whose pencil icon was clicked.
  const [towerOptionToEdit, setTowerOptionToEdit] = useState(null);

  const handleEditTowerOption = (kind, option) => {
    const config = TOWER_OPTION_CONFIG[kind];
    const record = config.options.find((value) => String(value.id) === String(option?.value));

    if (!record) {
      dispatch(showToast({ type: 'error', message: 'Unable to find this option. Please reopen the form.' }));
      return;
    }
    setTowerOptionToEdit({ kind, id: record.id, name: record.name });
  };

  // Renamed value: update the list and the copied name on towers that use it.
  // (Room names are the user's own text, e.g. "Bedroom 2", so they stay as they are.)
  const handleTowerOptionRenamed = (record) => {
    const { kind } = towerOptionToEdit;
    const config = TOWER_OPTION_CONFIG[kind];

    config.setOptions((previous) => renameMasterOption(previous, record));

    if (kind === 'lowerFloorType') {
      // the copied type name on every lower floor row that uses it
      setTowerBuildings((previous) =>
        previous.map((tower) => ({
          ...tower,
          lowerFloors: (tower.lowerFloors || []).map((row) =>
            String(row.floorTypeId) === String(record.id) ? { ...row, floorType: record.name } : row
          ),
        }))
      );
    } else if (kind !== 'roomType') {
      setTowerBuildings((previous) =>
        previous.map((tower) =>
          String(tower[config.idField]) === String(record.id)
            ? { ...tower, [config.textField]: record.name }
            : tower
        )
      );
    }
    setTowerOptionToEdit(null);
    dispatch(showToast({ type: 'success', message: `${config.label} updated successfully.` }));
  };

  const handleDeleteTowerOption = (kind, option) => {
    const config = TOWER_OPTION_CONFIG[kind];
    const record = config.options.find((value) => String(value.id) === String(option?.value));

    if (!record) {
      dispatch(showToast({ type: 'error', message: 'Unable to find this option. Please reopen the form.' }));
      return;
    }
    setTowerOptionToDelete({ kind, id: record.id, name: record.name });
  };

  // Deleted value: remove it from the list and clear it wherever the form uses it
  // (a tower field, or for room types every room of every unit row).
  const confirmDeleteTowerOption = async () => {
    if (!towerOptionToDelete) return;
    const { kind, id } = towerOptionToDelete;
    const config = TOWER_OPTION_CONFIG[kind];

    await deleteMasterOption({
      id,
      label: config.label,
      dispatch,
      setLoading: setIsDeletingTowerOption,
      onSuccess: () => {
        config.setOptions((previous) => previous.filter((value) => value.id !== id));

        if (kind === 'roomType') {
          setTowerBuildings((previous) =>
            previous.map((tower) => ({
              ...tower,
              floorConfig: (tower.floorConfig || []).map((floor) => ({
                ...floor,
                unitRows: (floor.unitRows || []).map((row) => ({
                  ...row,
                  rooms: (row.rooms || []).map((room) =>
                    String(room.roomTypeId) === String(id)
                      ? { ...room, roomTypeId: '', name: '' }
                      : room
                  ),
                })),
              })),
            }))
          );
          return;
        }

        if (kind === 'lowerFloorType') {
          // rows that used it keep their count; the user picks another type
          setTowerBuildings((previous) =>
            previous.map((tower) => ({
              ...tower,
              lowerFloors: (tower.lowerFloors || []).map((row) =>
                String(row.floorTypeId) === String(id) ? { ...row, floorTypeId: '', floorType: '' } : row
              ),
            }))
          );
          return;
        }

        setTowerBuildings((previous) =>
          previous.map((tower) =>
            String(tower[config.idField]) === String(id)
              ? { ...tower, [config.idField]: '', [config.textField]: '' }
              : tower
          )
        );
      },
    });

    setTowerOptionToDelete(null);
  };

  // ---- Floor types (FLOOR_TYPE master values) ----
  // Upper floors can't be BASEMENT / GROUND / PODIUM: the backend makes those
  // from the tower's basements / podiums counts.
  const selectableFloorTypes = floorTypeOptions.filter(
    (type) => !isStructuralFloorType(type.name)
  );

  // Keep both the id (sent to the API) and the name (labels, summaries).
  const setFloorType = (towerId, floorIndex, floorTypeId) => {
    const type = floorTypeOptions.find((option) => String(option.id) === String(floorTypeId));
    changeFloor(towerId, floorIndex, (floor) => ({
      ...floor,
      floorTypeId: type ? type.id : '',
      floorType: type ? type.name : '',
    }));
  };

  // Floors loaded with only a type name get its id once the values are loaded.
  useEffect(() => {
    if (!floorTypeOptions.length) return;
    const idByName = new Map(
      floorTypeOptions.map((type) => [String(type.name).toUpperCase(), type.id])
    );

    setTowerBuildings((previous) => {
      let changed = false;
      const next = previous.map((tower) => {
        let towerChanged = false;
        const floorConfig = (tower.floorConfig || []).map((floor) => {
          if (floor.floorTypeId || !floor.floorType) return floor;
          const id = idByName.get(String(floor.floorType).toUpperCase());
          if (!id) return floor;
          towerChanged = true;
          return { ...floor, floorTypeId: id };
        });
        if (!towerChanged) return tower;
        changed = true;
        return { ...tower, floorConfig };
      });
      return changed ? next : previous;
    });
  }, [floorTypeOptions, towerBuildings.length, setTowerBuildings]);

  // { towerId, floorIndex } of the floor whose "Add more" was clicked.
  const [floorTypeToAdd, setFloorTypeToAdd] = useState(null);
  const [floorTypeToDelete, setFloorTypeToDelete] = useState(null);
  const [isDeletingFloorType, setIsDeletingFloorType] = useState(false);

  // New value: add it to the list and select it on that floor.
  const handleFloorTypeSaved = (record) => {
    const target = floorTypeToAdd;
    setFloorTypeOptions((previous) =>
      [...previous, { id: record.id, name: record.name, isSystem: false }].sort((a, b) =>
        String(a.name).localeCompare(String(b.name))
      )
    );
    if (target) {
      changeFloor(target.towerId, target.floorIndex, (floor) => ({
        ...floor,
        floorTypeId: record.id,
        floorType: record.name,
      }));
    }
    setFloorTypeToAdd(null);
    dispatch(showToast({ type: 'success', message: 'Floor type added successfully.' }));
  };

  // { id, name } of the floor type whose pencil icon was clicked.
  const [floorTypeToEdit, setFloorTypeToEdit] = useState(null);

  const handleEditFloorType = (option) => {
    const type = floorTypeOptions.find((value) => String(value.id) === String(option?.value));
    if (!type) {
      dispatch(showToast({ type: 'error', message: 'Unable to find this floor type. Please reopen the form.' }));
      return;
    }
    setFloorTypeToEdit({ id: type.id, name: type.name });
  };

  // Renamed value: update the list and the copied name on floors that use it.
  // System values (TYPICAL, REFUGE, ...) can't be renamed; the backend answers 403
  // and the dialog shows its message.
  const handleFloorTypeRenamed = (record) => {
    setFloorTypeOptions((previous) => renameMasterOption(previous, record));
    setTowerBuildings((previous) =>
      previous.map((tower) => ({
        ...tower,
        floorConfig: (tower.floorConfig || []).map((floor) =>
          String(floor.floorTypeId) === String(record.id)
            ? { ...floor, floorType: record.name }
            : floor
        ),
      }))
    );
    setFloorTypeToEdit(null);
    dispatch(showToast({ type: 'success', message: 'Floor type updated successfully.' }));
  };

  const handleDeleteFloorType = (option) => {
    const type = floorTypeOptions.find((value) => String(value.id) === String(option?.value));
    if (!type) {
      dispatch(showToast({ type: 'error', message: 'Unable to find this floor type. Please reopen the form.' }));
      return;
    }
    setFloorTypeToDelete({ id: type.id, name: type.name });
  };

  // Deleted value: remove it and clear it on floors using it (they become TYPICAL).
  const confirmDeleteFloorType = async () => {
    if (!floorTypeToDelete) return;
    const { id } = floorTypeToDelete;

    await deleteMasterOption({
      id,
      label: 'Floor Type',
      dispatch,
      setLoading: setIsDeletingFloorType,
      onSuccess: () => {
        setFloorTypeOptions((previous) => previous.filter((type) => type.id !== id));
        setTowerBuildings((previous) =>
          previous.map((tower) => ({
            ...tower,
            floorConfig: (tower.floorConfig || []).map((floor) =>
              String(floor.floorTypeId) === String(id)
                ? { ...floor, floorTypeId: '', floorType: '' }
                : floor
            ),
          }))
        );
      },
    });

    setFloorTypeToDelete(null);
  };

  // ---- Add / delete unit types (POST / DELETE /prospect/unitTypes) ----
  // { towerId, floorIndex, rowId } of the unit row whose "Add more" was clicked.
  const [unitTypeToAdd, setUnitTypeToAdd] = useState(null);
  const [unitTypeToDelete, setUnitTypeToDelete] = useState(null);
  const [isDeletingUnitType, setIsDeletingUnitType] = useState(false);

  // New type: add it to the list and select it (with its default rooms) on that row.
  const handleUnitTypeSaved = (savedType) => {
    const target = unitTypeToAdd;
    setUnitTypes((previous) => [...previous, savedType]);
    if (target) {
      changeUnitRow(target.towerId, target.floorIndex, target.rowId, (current) =>
        applyUnitTypeToRow(current, savedType, roomTypeOptions)
      );
    }
    setUnitTypeToAdd(null);
    dispatch(showToast({ type: 'success', message: 'Unit type added successfully.' }));
  };

  // The saved unit type whose pencil icon was clicked.
  const [unitTypeToEdit, setUnitTypeToEdit] = useState(null);

  const handleEditUnitType = (option) => {
    const type = unitTypeById.get(String(option?.value));
    if (!type) {
      dispatch(showToast({ type: 'error', message: 'Unable to find this unit type. Please reopen the form.' }));
      return;
    }
    setUnitTypeToEdit(type);
  };

  // Updated type: replace it in the list. Labels and summaries read from the list,
  // so they update by themselves; rows already on the form keep their rooms.
  const handleUnitTypeUpdated = (savedType) => {
    setUnitTypes((previous) =>
      previous.map((type) => (String(type.id) === String(savedType.id) ? savedType : type))
    );
    setUnitTypeToEdit(null);
    dispatch(showToast({ type: 'success', message: 'Unit type updated successfully.' }));
  };

  const handleDeleteUnitType = (option) => {
    const type = unitTypeById.get(String(option?.value));
    if (!type) {
      dispatch(showToast({ type: 'error', message: 'Unable to find this unit type. Please reopen the form.' }));
      return;
    }
    setUnitTypeToDelete({ id: type.id, name: type.name || type.code });
  };

  // Deleted type: remove it from the list and clear it on unsaved rows using it.
  // The backend refuses (409) when saved units use it.
  const confirmDeleteUnitType = async () => {
    if (!unitTypeToDelete) return;
    const { id } = unitTypeToDelete;

    try {
      setIsDeletingUnitType(true);
      await UnitTypeService.delete(id);

      setUnitTypes((previous) => previous.filter((type) => type.id !== id));
      setTowerBuildings((previous) =>
        previous.map((tower) => ({
          ...tower,
          floorConfig: (tower.floorConfig || []).map((floor) => ({
            ...floor,
            unitRows: (floor.unitRows || []).map((row) =>
              String(row.unitTypeId) === String(id)
                ? applyUnitTypeToRow(row, null, roomTypeOptions)
                : row
            ),
          })),
        }))
      );
      dispatch(showToast({ type: 'success', message: 'Unit type deleted successfully.' }));
    } catch (requestError) {
      dispatch(showToast({
        type: 'error',
        message:
          requestError.response?.data?.message ||
          requestError.message ||
          'Unable to delete unit type.',
      }));
    } finally {
      setIsDeletingUnitType(false);
      setUnitTypeToDelete(null);
    }
  };

  // Store both the master id (sent to API) and its name (shown in UI).
  const updateTowerMaster = (towerId, idField, textField, options, value) => {
    const selected = options.find((option) => String(option.id) === value);
    setTowerBuildings((previous) =>
      previous.map((tower) =>
        tower.id === towerId
          ? {
              ...tower,
              [idField]: selected ? selected.id : '',
              [textField]: selected ? selected.name : '',
            }
          : tower
      )
    );
  };

  useEffect(() => {
  if (autoAddInitialTower && towerBuildings.length === 0) {
    setConfigured(true);

    setTowerBuildings((previous) =>
      previous.length ? previous : [createTower(previous.length)]
    );
  }
}, [
  autoAddInitialTower,
  towerBuildings.length,
  setTowerBuildings,
]);

  const updateTower = (towerId, field, value) => {
    setTowerBuildings((previous) =>
      previous.map((tower) =>
        tower.id === towerId ? { ...tower, [field]: value } : tower
      )
    );
  };

  // ---- Lower floors (LOWER_FLOOR_TYPE rows: type + count, bottom to top) ----
  // A tower loaded without lower floor rows (older data) starts from its podium count
  // once the types are loaded, so editing it doesn't lose its podiums.
  const lowerRowsOf = (tower) => {
    if (Array.isArray(tower.lowerFloors)) return tower.lowerFloors;
    const podiums = Number(tower.podiums) || 0;
    const podium = lowerFloorTypeOptions.find((type) => String(type.name).toUpperCase() === 'PODIUM');
    return podiums && podium
      ? [createLowerFloorRow({ floorTypeId: podium.id, floorType: podium.name, count: String(podiums) })]
      : [];
  };

  const changeLowerFloors = (towerId, update) =>
    setTowerBuildings((previous) =>
      previous.map((tower) =>
        tower.id === towerId ? { ...tower, lowerFloors: update(lowerRowsOf(tower)) } : tower
      )
    );

  const addLowerFloor = (towerId) =>
    changeLowerFloors(towerId, (rows) => [...rows, createLowerFloorRow()]);

  const removeLowerFloor = (towerId, key) =>
    changeLowerFloors(towerId, (rows) => rows.filter((row) => row.key !== key));

  // direction -1 = down (towards Ground), +1 = up
  const moveLowerFloor = (towerId, key, direction) =>
    changeLowerFloors(towerId, (rows) => {
      const index = rows.findIndex((row) => row.key === key);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= rows.length) return rows;
      const next = [...rows];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  // Keep both the id (sent to the API) and the name (labels, summaries).
  // extraOptions: a value just added, which isn't in the state list yet.
  const setLowerFloorType = (towerId, key, floorTypeId, extraOptions = []) => {
    const type = [...extraOptions, ...lowerFloorTypeOptions].find(
      (option) => String(option.id) === String(floorTypeId)
    );
    changeLowerFloors(towerId, (rows) =>
      rows.map((row) =>
        row.key === key
          ? { ...row, floorTypeId: type ? type.id : '', floorType: type ? type.name : '' }
          : row
      )
    );
  };

  const setLowerFloorCount = (towerId, key, count) =>
    changeLowerFloors(towerId, (rows) =>
      rows.map((row) => (row.key === key ? { ...row, count } : row))
    );

  const addTower = () => {
    setTowerBuildings((previous) => [...previous, createTower(previous.length)]);
  };

  const copyTower = (towerId) => {
    setTowerBuildings((previous) => {
      const source = previous.find((tower) => tower.id === towerId);
      if (!source) return previous;

      const copyId = `tower-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      // Flat numbers keep their design; they follow the copy's own floor numbers.
      const sourceFloorNos = floorNumbersFor(source);
      const copyFloorNos = floorNumbersFor({ ...source, id: copyId });

      const copy = {
        ...source,
        id: copyId,
        towerName: `${source.towerName || 'Tower'} Copy`,
        // the copy is a new tower, not the source's project
        convertedProject: null,
        // same lower floors (podium, stilt ...), as new rows
        lowerFloors: lowerRowsOf(source).map(({ floorTypeId, floorType, count }) =>
          createLowerFloorRow({ floorTypeId, floorType, count })
        ),
        // New tower: same floors and unit rows, without saved ids.
        floorConfig: (source.floorConfig || []).map((floor, index) =>
          createFloorConfig(index + 1, {
            floorName: floor.floorName,
            floorTypeId: floor.floorTypeId,
            floorType: floor.floorType,
            remarks: floor.remarks,
            preserveUnits: false,
            unitRows: copyUnitRows(floor.unitRows, {
              fromFloorNo: sourceFloorNos[index],
              toFloorNo: copyFloorNos[index],
            }),
          })
        ),
        floorsOpen: false,
      };

      const sourceIndex = previous.findIndex((tower) => tower.id === towerId);
      return [
        ...previous.slice(0, sourceIndex + 1),
        copy,
        ...previous.slice(sourceIndex + 1),
      ];
    });
  };

  const deleteTower = (towerId) => {
    setTowerBuildings((previous) =>
      previous.filter((tower) => tower.id !== towerId)
    );
  };

  // Configure opens one floor form only. Floors Above Ground is the copy limit.
  const toggleTowerFloors = (towerId) => {
    setTowerBuildings((previous) =>
      previous.map((tower) => {
        if (tower.id !== towerId) return tower;
        if (tower.floorsOpen) return { ...tower, floorsOpen: false };

        const existing = Array.isArray(tower.floorConfig)
          ? tower.floorConfig
          : [];

        return {
          ...tower,
          floorsOpen: true,
          floorConfig: existing.length
            ? existing.map((floor, index) =>
                createFloorConfig(index + 1, floor)
              )
            : [{ ...createFloorConfig(1), expanded: true }],
        };
      })
    );
  };

  const addFloor = (towerId) => {
    setTowerBuildings((previous) =>
      previous.map((tower) => {
        if (tower.id !== towerId) return tower;

        const floorConfig = Array.isArray(tower.floorConfig)
          ? tower.floorConfig
          : [];

        const floorsAboveGround = Number(tower.floorsAboveGround) || 0;

        return {
          ...tower,
          floorsOpen: true,

          floorsAboveGround:
            floorsAboveGround === floorConfig.length
              ? floorsAboveGround + 1
              : floorsAboveGround,

          floorConfig: [
            ...floorConfig,
            { ...createFloorConfig(floorConfig.length + 1), expanded: true },
          ],
        };
      })
    );
  };

  const deleteFloor = (towerId, floorIndex) => {
    setTowerBuildings((previous) =>
      previous.map((tower) =>
        tower.id === towerId
          ? {
              ...tower,
              floorConfig: (tower.floorConfig || []).filter(
                (_, index) => index !== floorIndex
              ),
            }
          : tower
      )
    );
  };

  // Applies `change(floor)` to one floor of one tower.
  const changeFloor = (towerId, floorIndex, change) => {
    setTowerBuildings((previous) =>
      previous.map((tower) => {
        if (tower.id !== towerId) return tower;

        const floorConfig = [...(tower.floorConfig || [])];
        const floor = createFloorConfig(
          floorIndex + 1,
          floorConfig[floorIndex] || {}
        );

        floorConfig[floorIndex] = change(floor);
        return { ...tower, floorConfig };
      })
    );
  };

  // UI-only flags on a floor: `expanded` (floor details), `unitsExpanded`
  // (units list, open by default). The API serializer ignores them.
  const toggleFloorSection = (towerId, floorIndex, field) =>
    changeFloor(towerId, floorIndex, (floor) => ({
      ...floor,
      [field]: field === 'unitsExpanded' ? floor[field] === false : !floor[field],
    }));

  const setAllFloorsExpanded = (towerId, expanded) =>
    setTowerBuildings((previous) =>
      previous.map((tower) =>
        tower.id === towerId
          ? {
              ...tower,
              floorConfig: (tower.floorConfig || []).map((floor) => ({
                ...floor,
                expanded,
              })),
            }
          : tower
      )
    );

  const updateTowerFloor = (towerId, floorIndex, field, value) =>
    changeFloor(towerId, floorIndex, (floor) => ({ ...floor, [field]: value }));

  const changeUnitRow = (towerId, floorIndex, rowId, change) =>
    changeFloor(towerId, floorIndex, (floor) => ({
      ...floor,
      unitRows: floor.unitRows.map((row) =>
        row.rowId === rowId ? change(row) : row
      ),
    }));

  const addUnitRow = (towerId, floorIndex) =>
    changeFloor(towerId, floorIndex, (floor) => ({
      ...floor,
      unitsExpanded: true,
      unitRows: [...floor.unitRows, createUnitRow()],
    }));

  const removeUnitRow = (towerId, floorIndex, rowId) =>
    changeFloor(towerId, floorIndex, (floor) => ({
      ...floor,
      unitRows: floor.unitRows.filter((row) => row.rowId !== rowId),
    }));

  const updateUnitRow = (towerId, floorIndex, rowId, field, value) =>
    changeUnitRow(towerId, floorIndex, rowId, (row) => ({ ...row, [field]: value }));

  // Flat number of the row's i-th unit. '' = the backend numbers it.
  const updateUnitNo = (towerId, floorIndex, rowId, unitIndex, value) =>
    changeUnitRow(towerId, floorIndex, rowId, (row) => {
      const unitNos = [...(row.unitNos || [])];
      unitNos[unitIndex] = value;
      return { ...row, unitNos };
    });

  // Positions one unit of the row takes on the floor (a Jodi takes 2 or more).
  const unitSpanOf = (row) => {
    const type = unitTypeById.get(String(row.unitTypeId));
    return type?.layoutKind === 'COMBINED' ? Number(type.combinesCount) || 2 : 1;
  };

  // Common-area types (lobby, corridor ...) are numbered by the backend:
  // COMMON-1, COMMON-2 ... across the tower. Their flat numbers can't be typed.
  const isCommonAreaRow = (row) =>
    Boolean(unitTypeById.get(String(row.unitTypeId))?.isCommonArea);

  // Fills the floor's blank flat numbers with the defaults (301, 302 ...).
  const fillFloorUnitNos = (towerId, floorIndex, floorLabel) =>
    changeFloor(towerId, floorIndex, (floor) => ({
      ...floor,
      unitRows: fillBlankUnitNos(floor.unitRows, floorLabel, unitSpanOf, isCommonAreaRow),
    }));

  const addMetaPair = (towerId, floorIndex, rowId) =>
    changeUnitRow(towerId, floorIndex, rowId, (row) => ({
      ...row,
      meta: [...row.meta, createMetaPair()],
    }));

  const updateMetaPair = (towerId, floorIndex, rowId, pairId, field, value) =>
    changeUnitRow(towerId, floorIndex, rowId, (row) => ({
      ...row,
      meta: row.meta.map((pair) =>
        pair.id === pairId ? { ...pair, [field]: value } : pair
      ),
    }));

  // ---- rooms of a unit row (applied to every unit of the row) ----
  const changeRooms = (towerId, floorIndex, rowId, change) =>
    changeUnitRow(towerId, floorIndex, rowId, (row) => ({
      ...row,
      rooms: change(row.rooms || []),
    }));

  const addRoom = (towerId, floorIndex, rowId) =>
    changeUnitRow(towerId, floorIndex, rowId, (row) => ({
      ...row,
      roomsOpen: true,
      rooms: [...(row.rooms || []), createRoom()],
    }));

  const removeRoom = (towerId, floorIndex, rowId, roomKey) =>
    changeRooms(towerId, floorIndex, rowId, (rooms) =>
      rooms.filter((room) => room.key !== roomKey)
    );

  const updateRoom = (towerId, floorIndex, rowId, roomKey, field, value) =>
    changeRooms(towerId, floorIndex, rowId, (rooms) =>
      rooms.map((room) => (room.key === roomKey ? { ...room, [field]: value } : room))
    );

  // Room type change:
  // - cleared ("Select room type") -> the name is cleared too
  // - picked for an unnamed room, or one whose name was filled in automatically
  //   from its previous type ("Study", "Bedroom 3") -> named after the new type
  // - a name the user typed is kept
  // newTypeName: name of a just-added room type that is not in roomTypeOptions yet.
  const changeRoomType = (towerId, floorIndex, rowId, roomKey, roomTypeId, newTypeName) =>
    changeRooms(towerId, floorIndex, rowId, (rooms) => {
      const current = rooms.find((item) => item.key === roomKey);
      if (!current) return rooms;

      if (!roomTypeId) {
        return rooms.map((item) =>
          item.key === roomKey ? { ...item, roomTypeId: '', name: '' } : item
        );
      }

      const name = String(current.name || '').trim();
      const previousTypeName = roomTypeName(current.roomTypeId);
      const autoNamed =
        !name ||
        (previousTypeName &&
          new RegExp(`^${previousTypeName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\d+)?$`, 'i').test(name));

      const next = rooms.map((item) =>
        item.key === roomKey ? { ...item, roomTypeId } : item
      );
      if (!autoNamed) return next;

      const sameType = next.filter((item) => String(item.roomTypeId) === String(roomTypeId));
      const typeName = newTypeName || roomTypeName(roomTypeId) || 'Room';
      const position = sameType.findIndex((item) => item.key === roomKey) + 1;
      return next.map((item) =>
        item.key === roomKey
          ? { ...item, name: sameType.length > 1 ? `${typeName} ${position}` : typeName }
          : item
      );
    });

  // Back to the unit type's default rooms (saved room ids are reused in order).
  const resetRooms = (towerId, floorIndex, rowId) =>
    changeRooms(towerId, floorIndex, rowId, (rooms) => {
      const row = towerBuildings
        .find((tower) => tower.id === towerId)
        ?.floorConfig?.[floorIndex]?.unitRows?.find((item) => item.rowId === rowId);
      const defaults = roomsFromTemplate(
        unitTypeById.get(String(row?.unitTypeId)),
        roomTypeOptions
      );
      return defaults.map((room, index) => ({
        ...room,
        savedIds: rooms[index]?.savedIds || [],
      }));
    });

  const removeMetaPair = (towerId, floorIndex, rowId, pairId) =>
    changeUnitRow(towerId, floorIndex, rowId, (row) => ({
      ...row,
      meta: row.meta.filter((pair) => pair.id !== pairId),
    }));

  // ---- copy one unit type row to other floors of the same tower ----
  // Only in Edit Prospect, and only for a row added in this edit: saved rows carry
  // the ids of their saved units (unitIds), new rows have none.
  const canCopyUnitRow = (row) =>
    isEdit && !(row.unitIds || []).some((id) => id != null && id !== '');

  // { towerId, floorIndex, rowId } while the floor picker is open.
  const [unitRowCopy, setUnitRowCopy] = useState(null);

  const unitRowCopyRequest = (() => {
    if (!unitRowCopy) return null;
    const tower = towerBuildings.find((item) => item.id === unitRowCopy.towerId);
    const row = tower?.floorConfig?.[unitRowCopy.floorIndex]?.unitRows?.find(
      (item) => item.rowId === unitRowCopy.rowId
    );
    return tower && row ? { tower, floorIndex: unitRowCopy.floorIndex, row } : null;
  })();

  // Adds a copy of the row to each target floor (existing rows stay). Flat numbers
  // follow the target floor (A-101 on Floor 1 -> A-501 on Floor 5); a number that
  // is already used on the target floor is left blank so it is numbered automatically.
  const copyUnitRowToFloors = (towerId, sourceFloorIndex, rowId, targetIndexes) => {
    const targets = new Set(targetIndexes);

    setTowerBuildings((previous) =>
      previous.map((tower) => {
        if (tower.id !== towerId) return tower;
        const floors = tower.floorConfig || [];
        const source = floors[sourceFloorIndex]?.unitRows?.find((row) => row.rowId === rowId);
        if (!source) return tower;
        const floorNos = floorNumbersFor(tower, floors);

        return {
          ...tower,
          floorConfig: floors.map((floor, index) => {
            if (!targets.has(index) || index === sourceFloorIndex || floor.preserveUnits) return floor;

            const usedNos = new Set(
              (floor.unitRows || []).flatMap((row) =>
                (row.unitNos || []).slice(0, Number(row.count) || 0).map((no) => String(no || '').trim()).filter(Boolean)
              )
            );
            const [copy] = copyUnitRows([source], {
              fromFloorNo: floorNos[sourceFloorIndex],
              toFloorNo: floorNos[index],
            });
            copy.unitNos = (copy.unitNos || []).map((no) => (no && usedNos.has(String(no).trim()) ? '' : no));

            return {
              ...floor,
              unitsExpanded: true,
              unitRows: [...(floor.unitRows || []), copy],
            };
          }),
        };
      })
    );

    setUnitRowCopy(null);
    // Floors that take the copy (the source floor and read-only floors are skipped).
    const tower = towerBuildings.find((item) => item.id === towerId);
    const count = targetIndexes.filter(
      (index) => index !== sourceFloorIndex && !tower?.floorConfig?.[index]?.preserveUnits
    ).length;
    if (count) {
      dispatch(
        showToast({
          type: 'success',
          message: `Unit type copied to ${count} floor${count === 1 ? '' : 's'}.`,
        })
      );
    }
  };

  const copyFloorToRemaining = (towerId) => {
    setTowerBuildings((previous) =>
      previous.map((tower) => {
        if (tower.id !== towerId) return tower;

        const limit = Math.min(
          200,
          Math.max(1, Number(tower.floorsAboveGround) || 1)
        );
        const source = createFloorConfig(1, tower.floorConfig?.[0] || {});

        // Copy the first floor's type and unit rows into all remaining floor
        // forms. Floors whose saved units must be kept are left as they are.
        const floors = Array.from({ length: limit }, (_, index) =>
          index === 0
            ? source
            : createFloorConfig(index + 1, tower.floorConfig?.[index] || {})
        );
        // Floor numbers decide the copied flat numbers: A-101 on floor 1 -> A-501 on floor 5.
        const floorNos = floorNumbersFor(tower, floors);

        const floorConfig = floors.map((target, index) => {
          if (index === 0 || target.preserveUnits) return target;
          return {
            ...target,
            floorTypeId: source.floorTypeId,
            floorType: source.floorType,
            unitRows: copyUnitRows(source.unitRows, {
              fromFloorNo: floorNos[0],
              toFloorNo: floorNos[index],
            }),
          };
        });

        return { ...tower, floorConfig };
      })
    );
  };

  return (
    <div className="overflow-hidden rounded-xl border border-blue-200 bg-white sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">
            Towers / Buildings
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Add and configure each tower or building separately.
          </p>
        </div>
       {showAddTowerButton && (
          <button
            type="button"
            onClick={() => {
              setConfigured(true);
              addTower();
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-700"
          >
            <Plus size={15} />
            Add Tower / Building
          </button>
        )}
      </div>

      {!configured && !towerBuildings.length && (
        <div className="p-4 text-xs text-slate-500">
          Tower / building details are optional.
        </div>
      )}

      {towerBuildings.length > 0 && (
        <div className="space-y-4 p-3 sm:p-4">
          {towerBuildings.map((tower, index) => (
            <article
              key={tower.id}
              className="overflow-hidden rounded-lg border border-slate-200"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-3 py-3 sm:px-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <Building2 size={18} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {tower.towerName || `Tower / Building ${index + 1}`}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Tower / Building {index + 1}
                    </p>
                  </div>
                  {tower.convertedProject && (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                      <Lock size={11} />
                      Project {tower.convertedProject.code} · read-only
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyTower(tower.id)}
                    title="Copy tower / building"
                    className="rounded-md border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
                  >
                    <Copy size={15} />
                  </button>
                  {!tower.convertedProject && (
                    <button
                      type="button"
                      onClick={() => deleteTower(tower.id)}
                      title="Delete tower / building"
                      className="rounded-md border border-slate-200 p-2 text-red-500 transition hover:bg-red-50"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>

              {/* A tower converted to a project can't be changed: every field below is disabled. */}
              <fieldset disabled={Boolean(tower.convertedProject)} className="m-0 min-w-0 border-0 p-0 disabled:opacity-70">

              <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-4">
                <div>
                  <label className={labelClass}>Tower Name *</label>
                  <input
                    value={tower.towerName}
                    onChange={(event) =>
                      updateTower(tower.id, 'towerName', event.target.value)
                    }
                    placeholder="Enter tower name"
                    className={inputClass}
                  />
                </div>
                <div>
                  <FormManagedSelect
                    label="Usage / Occupancy"
                    value={tower.occupancyId ? String(tower.occupancyId) : ''}
                    options={occupancyOptions.map((option) => ({
                      value: String(option.id),
                      label: option.name,
                    }))}
                    placeholder="Select usage / occupancy"
                    onChange={(event) =>
                      updateTowerMaster(
                        tower.id,
                        'occupancyId',
                        'usageOccupancy',
                        occupancyOptions,
                        event.target.value
                      )
                    }
                    onEdit={(option) => handleEditTowerOption('occupancy', option)}
                    onDelete={(option) => handleDeleteTowerOption('occupancy', option)}
                  />
                  <AddMoreButton onClick={() => handleAddTowerOption('occupancy', tower.id)} />
                </div>
                <div>
                  <FormManagedSelect
                    label="Status"
                    value={tower.statusId ? String(tower.statusId) : ''}
                    options={statusOptions.map((option) => ({
                      value: String(option.id),
                      label: option.name,
                    }))}
                    placeholder="Select status"
                    onChange={(event) =>
                      updateTowerMaster(
                        tower.id,
                        'statusId',
                        'status',
                        statusOptions,
                        event.target.value
                      )
                    }
                    onEdit={(option) => handleEditTowerOption('status', option)}
                    onDelete={(option) => handleDeleteTowerOption('status', option)}
                  />
                  <AddMoreButton onClick={() => handleAddTowerOption('status', tower.id)} />
                </div>
                <div>
                  <label className={labelClass}>Height (m)</label>
                  <input
                    type="number"
                    min="0"
                    value={tower.height}
                    onChange={(event) =>
                      updateTower(tower.id, 'height', event.target.value)
                    }
                    placeholder="Enter height"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Floors Above Ground</label>
                  <input
                    type="number"
                    min="0"
                    value={tower.floorsAboveGround}
                    onChange={(event) =>
                      updateTower(
                        tower.id,
                        'floorsAboveGround',
                        event.target.value
                      )
                    }
                    placeholder="Enter floors"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Basements</label>
                  <input
                    type="number"
                    min="0"
                    value={tower.basements}
                    onChange={(event) =>
                      updateTower(tower.id, 'basements', event.target.value)
                    }
                    placeholder="Enter basements"
                    className={inputClass}
                  />
                </div>
                {/* <div>
                  <label className={labelClass}>Built-up Area</label>
                  <input
                    type="number"
                    min="0"
                    value={tower.builtUpArea ?? ''}
                    onChange={(event) =>
                      updateTower(tower.id, 'builtUpArea', event.target.value)
                    }
                    placeholder="Enter built-up area"
                    className={inputClass}
                  />
                </div> */}
              </div>

              {/* Lower floors: between Ground and the first upper floor (podium, stilt ...) */}
              {(() => {
                const lowerRows = lowerRowsOf(tower);
                const lowerTotal = lowerRows.reduce((sum, row) => sum + (Number(row.count) || 0), 0);

                return (
                  <div className="border-t border-slate-200 px-3 py-3 sm:px-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-700">
                          Lower Floors
                          {lowerTotal > 0 && (
                            <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              {lowerTotal} floor{lowerTotal > 1 ? 's' : ''}
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Floors between Ground and the first upper floor (Podium, Stilt …), listed
                          from the bottom up. Upper floors start above them.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => addLowerFloor(tower.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-600 transition hover:bg-blue-50"
                      >
                        <Plus size={13} /> Add Lower Floor
                      </button>
                    </div>

                    {lowerRows.length === 0 ? (
                      <p className="rounded-md border border-dashed border-slate-200 px-3 py-2 text-[11px] text-slate-500">
                        No lower floors. Upper floors start directly above Ground.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {lowerRows.map((row, rowIndex) => {
                          // a type can be used once per tower; its own row keeps it
                          const usedElsewhere = new Set(
                            lowerRows
                              .filter((other) => other.key !== row.key && other.floorTypeId)
                              .map((other) => String(other.floorTypeId))
                          );
                          const typeOptions = lowerFloorTypeOptions
                            .filter((type) => !usedElsewhere.has(String(type.id)))
                            .map((type) => ({
                              value: String(type.id),
                              label: type.name,
                              id: type.id,
                              name: type.name,
                              isSystem: type.isSystem,
                            }));

                          return (
                            <div
                              key={row.key}
                              className="grid grid-cols-1 items-start gap-2 rounded-md border border-slate-200 bg-slate-50 p-2 sm:grid-cols-[minmax(0,1fr)_110px_auto]"
                            >
                              <div>
                                <FormManagedSelect
                                  ariaLabel={`Lower floor ${rowIndex + 1} type`}
                                  value={row.floorTypeId ? String(row.floorTypeId) : ''}
                                  options={typeOptions}
                                  placeholder="Select floor type"
                                  onChange={(event) =>
                                    setLowerFloorType(tower.id, row.key, event.target.value)
                                  }
                                  // system values (PODIUM) can't be renamed or deleted
                                  canEdit={(option) => !option?.isSystem}
                                  canDelete={(option) => !option?.isSystem}
                                  onEdit={(option) => handleEditTowerOption('lowerFloorType', option)}
                                  onDelete={(option) => handleDeleteTowerOption('lowerFloorType', option)}
                                />
                                <AddMoreButton
                                  onClick={() =>
                                    handleAddTowerOption('lowerFloorType', tower.id, { lowerRowKey: row.key })
                                  }
                                />
                              </div>
                              <input
                                type="number"
                                min="0"
                                max={MAX_LOWER_FLOORS}
                                step="1"
                                aria-label={`Lower floor ${rowIndex + 1} count`}
                                value={row.count}
                                onChange={(event) =>
                                  setLowerFloorCount(tower.id, row.key, event.target.value)
                                }
                                placeholder="Count"
                                className={inputClass}
                              />
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  title="Move down (towards Ground)"
                                  disabled={rowIndex === 0}
                                  onClick={() => moveLowerFloor(tower.id, row.key, -1)}
                                  className="rounded-md border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <ArrowDown size={14} />
                                </button>
                                <button
                                  type="button"
                                  title="Move up"
                                  disabled={rowIndex === lowerRows.length - 1}
                                  onClick={() => moveLowerFloor(tower.id, row.key, 1)}
                                  className="rounded-md border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <ArrowUp size={14} />
                                </button>
                                <button
                                  type="button"
                                  title="Remove lower floor"
                                  onClick={() => removeLowerFloor(tower.id, row.key)}
                                  className="rounded-md border border-slate-200 bg-white p-2 text-red-500 transition hover:bg-red-50"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="border-t border-slate-200 px-3 py-3 sm:px-4">
                <button
                  type="button"
                  onClick={() => toggleTowerFloors(tower.id)}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-blue-600 transition hover:text-blue-700"
                >
                  <span className="text-base leading-none">↕</span>
                  {tower.floorsOpen ? 'Close Floor Configuration' : 'Configure Floors'}
                </button>

                {tower.floorsOpen && (
                  <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {tower.floorConfig.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setAllFloorsExpanded(tower.id, true)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-50"
                          >
                            Expand all
                          </button>
                          <button
                            type="button"
                            onClick={() => setAllFloorsExpanded(tower.id, false)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-50"
                          >
                            Collapse all
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => addFloor(tower.id)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-brand-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-brand-700"
                      >
                        <Plus size={13} />
                        Add Floor
                      </button>
                    </div>
                    {tower.floorConfig.map((floor, floorIndex) => (
                      <div
                        key={`${tower.id}-floor-${floorIndex}`}
                        className={`rounded-lg border bg-white transition ${
                          floor.expanded ? 'border-brand-300 shadow-sm' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => toggleFloorSection(tower.id, floorIndex, 'expanded')}
                            aria-expanded={Boolean(floor.expanded)}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <ChevronRight
                              size={16}
                              className={`shrink-0 text-slate-500 transition-transform ${
                                floor.expanded ? 'rotate-90' : ''
                              }`}
                            />
                            <span className="text-xs font-semibold text-slate-800">
                              Floor {floorIndex + 1}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              {floor.floorType || 'TYPICAL'}
                            </span>
                            <span className="truncate text-[11px] text-slate-500">
                              {floorUnitSummary(floor)}
                            </span>
                            {floor.preserveUnits && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                Read-only units
                              </span>
                            )}
                          </button>
                          <div className="flex items-center gap-2">
                            {floorIndex === 0 && (
                              <button
                                type="button"
                                onClick={() => copyFloorToRemaining(tower.id)}
                                
                                disabled={
                                  !Number(tower.floorsAboveGround) ||
                                  Number(tower.floorsAboveGround) <= 1 ||
                                  Number(tower.floorsAboveGround) <= (tower.floorConfig?.length || 0)
                                }
                                className="rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                Copy Remaining Floors
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteFloor(tower.id, floorIndex)}
                              title={`Delete Floor ${floorIndex + 1}`}
                              aria-label={`Delete Floor ${floorIndex + 1}`}
                              className="rounded-md border border-red-200 p-1.5 text-red-500 transition hover:bg-red-50"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {floor.expanded && (
                        <div className="border-t border-slate-200 p-3">
                        {floor.preserveUnits && (
                          <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                            This floor has cancelled units. Its saved units are kept as they
                            are, so the unit rows below can't be changed here.
                          </p>
                        )}

                        {upperLevelsOnFloor(tower.floorConfig, floorIndex).length > 0 && (
                          <div className="mb-3 rounded-md border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-[11px] text-emerald-800">
                            <p className="font-semibold">Upper levels from floors below</p>
                            <ul className="mt-1 list-disc pl-4">
                              {upperLevelsOnFloor(tower.floorConfig, floorIndex).map(
                                ({ row, fromFloorIndex, levelNo }) => {
                                  const type = unitTypeById.get(String(row.unitTypeId));
                                  return (
                                    <li key={`${row.rowId}-${levelNo}`}>
                                      {Number(row.count)}× {type?.name || type?.code || 'Unit'} from
                                      Floor {fromFloorIndex + 1} (level {levelNo}): these take
                                      space on this floor.
                                    </li>
                                  );
                                }
                              )}
                            </ul>
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div>
                            <FormManagedSelect
                              label="Floor Type"
                              value={floor.floorTypeId ? String(floor.floorTypeId) : ''}
                              options={selectableFloorTypes.map((type) => ({
                                value: String(type.id),
                                label: type.name,
                              }))}
                              placeholder="Select floor type (default TYPICAL)"
                              onChange={(event) =>
                                setFloorType(tower.id, floorIndex, event.target.value)
                              }
                              // Every option can be deleted; the backend refuses (403)
                              // system values like TYPICAL / REFUGE and shows why.
                              onEdit={(option) => handleEditFloorType(option)}
                              onDelete={(option) => handleDeleteFloorType(option)}
                            />
                            <AddMoreButton
                              onClick={() => setFloorTypeToAdd({ towerId: tower.id, floorIndex })}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className={labelClass}>Remarks</label>
                            <input
                              value={floor.remarks || ''}
                              maxLength={255}
                              onChange={(event) =>
                                updateTowerFloor(
                                  tower.id,
                                  floorIndex,
                                  'remarks',
                                  event.target.value
                                )
                              }
                              placeholder="Optional note for this floor"
                              className={inputClass}
                            />
                          </div>
                        </div>

                        {/* Unit rows: unit type + count + extra info (meta) */}
                        <div className="mt-3 rounded-md border border-slate-200">
                          <div
                            className={`flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2 ${
                              floor.unitsExpanded !== false ? 'border-b border-slate-200' : 'rounded-md'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                toggleFloorSection(tower.id, floorIndex, 'unitsExpanded')
                              }
                              aria-expanded={floor.unitsExpanded !== false}
                              className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px] font-semibold text-slate-700"
                            >
                              <ChevronRight
                                size={14}
                                className={`shrink-0 text-slate-500 transition-transform ${
                                  floor.unitsExpanded !== false ? 'rotate-90' : ''
                                }`}
                              />
                              Units on this floor
                              <span className="font-normal text-slate-500">
                                · {countFloorUnits(floor)} total
                                {floor.unitRows.length > 0 &&
                                  ` in ${floor.unitRows.length} type${floor.unitRows.length > 1 ? 's' : ''}`}
                              </span>
                            </button>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  fillFloorUnitNos(
                                    tower.id,
                                    floorIndex,
                                    floorLabelsFor(tower)[floorIndex]
                                  )
                                }
                                disabled={floor.preserveUnits || !countFloorUnits(floor)}
                                title="Fill empty flat numbers with the default numbers of this floor"
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <DoorOpen size={12} />
                                Fill flat numbers
                              </button>
                              <button
                                type="button"
                                onClick={() => addUnitRow(tower.id, floorIndex)}
                                disabled={floor.preserveUnits}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-brand-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Plus size={12} />
                                Add unit type
                              </button>
                            </div>
                          </div>

                          {floor.unitsExpanded !== false && (
                          <>
                          {unitTypesError && (
                            <p className="px-3 py-2 text-[11px] text-red-600">
                              {unitTypesError}
                            </p>
                          )}

                          {!floor.unitRows.length && (
                            <p className="px-3 py-3 text-[11px] text-slate-500">
                              No units yet. Use “Add unit type” to pick a type and set how
                              many units of it are on this floor.
                            </p>
                          )}

                          <div className="divide-y-2 divide-gray-300">
                            {floor.unitRows.map((row) => {
                              const options = selectableUnitTypes;
                              const multiLevel = isMultiLevelRow(row);
                              const levelCount = Number(row.levels) || 1;
                              const missingFloors = Math.max(
                                0,
                                floorIndex + levelCount - tower.floorConfig.length
                              );

                              return (
                                <div key={row.rowId} className="space-y-2 px-3 py-3 lg:py-5">
                                  {/* Top-aligned: the Unit type column is taller because of
                                      "Add more" under it. Count and the buttons start where the
                                      dropdown box starts (22px = label + gap) and are as tall (42px). */}
                                  <div
                                    className={`grid grid-cols-1 items-start gap-2 ${
                                      canCopyUnitRow(row)
                                        ? 'sm:grid-cols-[minmax(0,1fr)_110px_auto_auto_auto]'
                                        : 'sm:grid-cols-[minmax(0,1fr)_110px_auto_auto]'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <FormManagedSelect
                                        label="Unit type"
                                        value={row.unitTypeId ? String(row.unitTypeId) : ''}
                                        disabled={floor.preserveUnits}
                                        options={options.map((type) => ({
                                          value: String(type.id),
                                          label: unitTypeLabel(type),
                                        }))}
                                        placeholder="Select unit type"
                                        emptyText="No unit types. Use “Add more”."
                                        onChange={(event) =>
                                          changeUnitRow(tower.id, floorIndex, row.rowId, (current) =>
                                            applyUnitTypeToRow(
                                              current,
                                              unitTypeById.get(event.target.value),
                                              roomTypeOptions
                                            )
                                          )
                                        }
                                        onEdit={(option) => handleEditUnitType(option)}
                                        onDelete={(option) => handleDeleteUnitType(option)}
                                      />

                                      {!floor.preserveUnits && (
                                        <AddMoreButton
                                          onClick={() =>
                                            setUnitTypeToAdd({
                                              towerId: tower.id,
                                              floorIndex,
                                              rowId: row.rowId,
                                            })
                                          }
                                        />
                                      )}
                                    </div>
                                    <div>
                                      <label
                                        htmlFor={`unit-count-${row.rowId}`}
                                        className="block text-xs font-medium text-slate-700"
                                      >
                                        Count
                                      </label>
                                      <input
                                        id={`unit-count-${row.rowId}`}
                                        type="number"
                                        min="0"
                                        max={MAX_UNITS_PER_ROW}
                                        step="1"
                                        disabled={floor.preserveUnits}
                                        value={row.count}
                                        onChange={(event) =>
                                          updateUnitRow(
                                            tower.id,
                                            floorIndex,
                                            row.rowId,
                                            'count',
                                            event.target.value
                                          )
                                        }
                                        className="mt-1.5 h-[42px] w-full rounded-lg border border-slate-400 bg-white px-3 text-sm text-slate-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => addMetaPair(tower.id, floorIndex, row.rowId)}
                                      disabled={floor.preserveUnits}
                                      className="inline-flex h-[42px] items-center justify-center gap-1 rounded-lg border border-slate-300 px-2.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:mt-[22px]"
                                    >
                                      <Info size={13} />
                                      Add extra info
                                    </button>
                                    {canCopyUnitRow(row) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setUnitRowCopy({ towerId: tower.id, floorIndex, rowId: row.rowId })
                                      }
                                      disabled={
                                        !row.unitTypeId ||
                                        !(Number(row.count) > 0) ||
                                        (tower.floorConfig?.length || 0) < 2
                                      }
                                      title={
                                        !row.unitTypeId || !(Number(row.count) > 0)
                                          ? 'Pick a unit type and count first'
                                          : (tower.floorConfig?.length || 0) < 2
                                            ? 'Add more floors first'
                                            : 'Copy this unit type to other floors'
                                      }
                                      className="inline-flex h-[42px] items-center justify-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2.5 text-[11px] font-semibold text-brand-700 transition hover:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-40 sm:mt-[22px]"
                                    >
                                      <Copy size={13} />
                                      Copy to floors
                                    </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => removeUnitRow(tower.id, floorIndex, row.rowId)}
                                      disabled={floor.preserveUnits}
                                      aria-label="Remove unit type row"
                                      title="Remove unit type row"
                                      className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-lg border border-red-200 text-red-500 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 sm:mt-[22px]"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>

                                   {/* One flat number per unit of this row. Blank = numbered
                                      automatically from the floor (301, 302 ...). */}
                                  {/*{Number(row.count) > 0 && isCommonAreaRow(row) && (
                                    <p className="text-xs text-slate-600">
                                      <span className="font-medium text-slate-700">Flat numbers: </span>
                                      {(row.unitNos || []).slice(0, Number(row.count)).filter(Boolean).length
                                        ? `${(row.unitNos || []).slice(0, Number(row.count)).filter(Boolean).join(', ')} · `
                                        : ''}
                                      numbered automatically for common areas (COMMON-1, COMMON-2 …) with one Common Area room each.
                                    </p>
                                  )} */}

                                  {Number(row.count) > 0 &&
                                    Number(row.count) <= MAX_UNITS_PER_ROW &&
                                    !isCommonAreaRow(row) && (
                                    <div>
                                      <p className="text-xs font-medium text-slate-700">
                                        Flat numbers
                                        <span className="ml-1 font-normal text-slate-500">
                                          (leave blank to number automatically)
                                        </span>
                                      </p>
                                      <div className="mt-1.5 flex flex-wrap gap-2">
                                        {Array.from({ length: Number(row.count) }, (_, unitIndex) => (
                                          <input
                                            key={unitIndex}
                                            value={row.unitNos?.[unitIndex] || ''}
                                            maxLength={20}
                                            placeholder="Auto"
                                            disabled={floor.preserveUnits}
                                            aria-label={`Flat number ${unitIndex + 1}`}
                                            onChange={(event) =>
                                              updateUnitNo(
                                                tower.id,
                                                floorIndex,
                                                row.rowId,
                                                unitIndex,
                                                event.target.value
                                              )
                                            }
                                            className="h-8 w-24 rounded-md border border-slate-300 px-2 text-xs text-slate-800 outline-none focus:border-brand-500 disabled:cursor-not-allowed disabled:bg-slate-50"
                                          />
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {multiLevel && (
                                    <div
                                      className={`space-y-2 rounded-md border p-2 ${
                                        missingFloors
                                          ? 'border-red-200 bg-red-50'
                                          : 'border-emerald-200 bg-emerald-50/60'
                                      }`}
                                    >
                                      <p
                                        className={`text-[10px] ${
                                          missingFloors ? 'text-red-700' : 'text-emerald-800'
                                        }`}
                                      >
                                        {missingFloors
                                          ? `This ${levelCount}-level unit needs ${missingFloors} more floor${missingFloors > 1 ? 's' : ''} above Floor ${floorIndex + 1}. Add the floor${missingFloors > 1 ? 's' : ''} first.`
                                          : `Each unit spans ${levelCount} floors: it starts here and continues on the floor${levelCount > 2 ? 's' : ''} directly above. Carpet area per level is optional.`}
                                      </p>
                                      <div
                                        className="grid gap-2"
                                        style={{
                                          gridTemplateColumns: `repeat(${Math.min(levelCount, 4)}, minmax(0, 1fr))`,
                                        }}
                                      >
                                        {Array.from({ length: levelCount }, (_, levelIndex) => {
                                          const levelFloor = tower.floorConfig[floorIndex + levelIndex];
                                          return (
                                            <div key={levelIndex}>
                                              <label className={labelClass}>
                                                Level {levelIndex + 1} ·{' '}
                                                {levelFloor
                                                  ? `Floor ${floorIndex + levelIndex + 1}`
                                                  : 'floor missing'}
                                              </label>
                                              <input
                                                type="number"
                                                min="0"
                                                disabled={floor.preserveUnits}
                                                value={row.levelAreas?.[levelIndex] ?? ''}
                                                onChange={(event) =>
                                                  changeUnitRow(
                                                    tower.id,
                                                    floorIndex,
                                                    row.rowId,
                                                    (current) => {
                                                      const levelAreas = [...(current.levelAreas || [])];
                                                      levelAreas[levelIndex] = event.target.value;
                                                      return { ...current, levelAreas };
                                                    }
                                                  )
                                                }
                                                placeholder="Carpet area (sq.ft)"
                                                className={inputClass}
                                              />
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}

                                  {row.unitTypeId && (
                                    <div className="rounded-md border border-slate-200">
                                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-2 py-1.5">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateUnitRow(
                                              tower.id,
                                              floorIndex,
                                              row.rowId,
                                              'roomsOpen',
                                              !row.roomsOpen
                                            )
                                          }
                                          aria-expanded={Boolean(row.roomsOpen)}
                                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px] font-semibold text-slate-700"
                                        >
                                          <ChevronRight
                                            size={13}
                                            className={`shrink-0 text-slate-500 transition-transform ${
                                              row.roomsOpen ? 'rotate-90' : ''
                                            }`}
                                          />
                                          <DoorOpen size={13} className="shrink-0 text-slate-500" />
                                          Rooms ({row.rooms.length})
                                          <span className="truncate font-normal text-slate-500">
                                            {row.rooms.length
                                              ? `· ${summarizeRooms(row.rooms, roomTypeName)}`
                                              : '· no rooms'}
                                          </span>
                                        </button>
                                        <div className="flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => resetRooms(tower.id, floorIndex, row.rowId)}
                                            disabled={floor.preserveUnits}
                                            title="Reset to the unit type's default rooms"
                                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                          >
                                            <RotateCcw size={11} />
                                            Default
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => addRoom(tower.id, floorIndex, row.rowId)}
                                            disabled={floor.preserveUnits || row.rooms.length >= 50}
                                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-brand-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                          >
                                            <Plus size={11} />
                                            Add room
                                          </button>
                                        </div>
                                      </div>

                                      {row.roomsOpen && (
                                        <div className="space-y-1.5 p-2">
                                          <p className="text-[10px] text-slate-500">
                                            Each room is listed separately and is given to each of
                                            these {Number(row.count) || 0} units.
                                          </p>
                                          {!row.rooms.length && (
                                            <p className="text-[11px] text-slate-500">
                                              No rooms. Use “Add room” or “Default”.
                                            </p>
                                          )}
                                          {row.rooms.map((room, roomIndex) => (
                                            <div
                                              key={room.key}
                                              className={`grid items-start gap-2 ${
                                                multiLevel
                                                  ? 'grid-cols-[24px_minmax(0,1fr)_minmax(0,1.2fr)_90px_auto]'
                                                  : 'grid-cols-[24px_minmax(0,1fr)_minmax(0,1.2fr)_auto]'
                                              }`}
                                            >
                                              <span className="pt-3.5 text-center text-[10px] text-slate-400">
                                                {roomIndex + 1}
                                              </span>
                                              <div className="min-w-0">
                                              <FormManagedSelect
                                                ariaLabel="Room type"
                                                value={room.roomTypeId ? String(room.roomTypeId) : ''}
                                                disabled={floor.preserveUnits}
                                                options={roomTypeOptions.map((option) => ({
                                                  value: String(option.id),
                                                  label: option.name,
                                                }))}
                                                placeholder="Select room type"
                                                emptyText="No room types. Use “Add more”."
                                                onChange={(event) =>
                                                  changeRoomType(
                                                    tower.id,
                                                    floorIndex,
                                                    row.rowId,
                                                    room.key,
                                                    event.target.value ? Number(event.target.value) : ''
                                                  )
                                                }
                                                onEdit={(option) =>
                                                  handleEditTowerOption('roomType', option)
                                                }
                                                onDelete={(option) =>
                                                  handleDeleteTowerOption('roomType', option)
                                                }
                                                // The empty ".5" room stays highlighted until a type is picked.
                                                triggerClassName={
                                                  room.roomTypeId ? '' : '!border-amber-400 !bg-amber-50'
                                                }
                                              />
                                              {!floor.preserveUnits && (
                                                <AddMoreButton
                                                  onClick={() =>
                                                    handleAddTowerOption('roomType', tower.id, {
                                                      floorIndex,
                                                      rowId: row.rowId,
                                                      roomKey: room.key,
                                                    })
                                                  }
                                                />
                                              )}
                                              </div>
                                              <input
                                                value={room.name}
                                                maxLength={100}
                                                disabled={floor.preserveUnits}
                                                onChange={(event) =>
                                                  updateRoom(
                                                    tower.id,
                                                    floorIndex,
                                                    row.rowId,
                                                    room.key,
                                                    'name',
                                                    event.target.value
                                                  )
                                                }
                                                placeholder={
                                                  room.roomTypeId
                                                    ? 'Room name (e.g. Master Bedroom)'
                                                    : 'Extra room name (e.g. Study)'
                                                }
                                                aria-label="Room name"
                                                className={`${inputClass} h-[42px]`}
                                              />
                                              {multiLevel && (
                                                <select
                                                  value={room.levelNo}
                                                  disabled={floor.preserveUnits}
                                                  onChange={(event) =>
                                                    updateRoom(
                                                      tower.id,
                                                      floorIndex,
                                                      row.rowId,
                                                      room.key,
                                                      'levelNo',
                                                      Number(event.target.value)
                                                    )
                                                  }
                                                  aria-label="Room level"
                                                  className={`${selectClass} h-[42px]`}
                                                >
                                                  {Array.from({ length: levelCount }, (_, levelIndex) => (
                                                    <option key={levelIndex} value={levelIndex + 1}>
                                                      Level {levelIndex + 1}
                                                    </option>
                                                  ))}
                                                </select>
                                              )}
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  removeRoom(tower.id, floorIndex, row.rowId, room.key)
                                                }
                                                disabled={floor.preserveUnits}
                                                aria-label={`Remove ${room.name || 'room'}`}
                                                title="Remove room"
                                                className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-md border border-slate-200 text-slate-500 transition hover:bg-red-50 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-40"
                                              >
                                                <X size={13} />
                                              </button>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {row.meta.length > 0 && (
                                    <div className="space-y-2 rounded-md bg-slate-50 p-2">
                                      <p className="text-[10px] text-slate-500">
                                        Extra info, saved on each of these {Number(row.count) || 0} units (for example lobby = 1, balcony = 2, terraceArea = 200m)
                                      </p>
                                      {row.meta.map((pair) => (
                                        <div
                                          key={pair.id}
                                          className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2"
                                        >
                                          <input
                                            value={pair.key}
                                            disabled={floor.preserveUnits}
                                            onChange={(event) =>
                                              updateMetaPair(
                                                tower.id,
                                                floorIndex,
                                                row.rowId,
                                                pair.id,
                                                'key',
                                                event.target.value
                                              )
                                            }
                                            placeholder="Name (e.g. balcony)"
                                            aria-label="Extra info name"
                                            className={inputClass}
                                          />
                                          <input
                                            value={pair.value}
                                            disabled={floor.preserveUnits}
                                            onChange={(event) =>
                                              updateMetaPair(
                                                tower.id,
                                                floorIndex,
                                                row.rowId,
                                                pair.id,
                                                'value',
                                                event.target.value
                                              )
                                            }
                                            placeholder="Value (e.g. 2 or 200m)"
                                            aria-label="Extra info value"
                                            className={inputClass}
                                          />
                                          <button
                                            type="button"
                                            onClick={() =>
                                              removeMetaPair(tower.id, floorIndex, row.rowId, pair.id)
                                            }
                                            disabled={floor.preserveUnits}
                                            aria-label="Remove extra info"
                                            title="Remove extra info"
                                            className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-md border border-slate-200 text-slate-500 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                                          >
                                            <X size={14} />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          </>
                          )}
                        </div>
                        </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              </fieldset>
            </article>
          ))}
        </div>
      )}

      <AddOptionModal
        open={Boolean(towerOptionToAdd)}
        typeCode={towerOptionToAdd && TOWER_OPTION_CONFIG[towerOptionToAdd.kind].typeCode}
        title={towerOptionToAdd && TOWER_OPTION_CONFIG[towerOptionToAdd.kind].title}
        label={towerOptionToAdd ? TOWER_OPTION_CONFIG[towerOptionToAdd.kind].label : undefined}
        placeholder={
          towerOptionToAdd
            ? `Enter ${TOWER_OPTION_CONFIG[towerOptionToAdd.kind].label.toLowerCase()}`
            : 'Enter value'
        }
        existingOptions={
          towerOptionToAdd
            ? TOWER_OPTION_CONFIG[towerOptionToAdd.kind].options.map((value) => value.name)
            : []
        }
        onSaved={handleTowerOptionSaved}
        onClose={() => setTowerOptionToAdd(null)}
      />

      <AddOptionModal
        open={Boolean(floorTypeToAdd)}
        typeCode={MASTER_TYPE_CODES.FLOOR_TYPE}
        title="Add Floor Type"
        label="Floor Type"
        placeholder="Enter floor type"
        existingOptions={floorTypeOptions.map((type) => type.name)}
        onSaved={handleFloorTypeSaved}
        onClose={() => setFloorTypeToAdd(null)}
      />

      <AddOptionModal
        open={Boolean(towerOptionToEdit)}
        editOption={towerOptionToEdit}
        label={towerOptionToEdit ? TOWER_OPTION_CONFIG[towerOptionToEdit.kind].label : undefined}
        placeholder={
          towerOptionToEdit
            ? `Enter ${TOWER_OPTION_CONFIG[towerOptionToEdit.kind].label.toLowerCase()}`
            : 'Enter value'
        }
        existingOptions={
          towerOptionToEdit
            ? TOWER_OPTION_CONFIG[towerOptionToEdit.kind].options.map((value) => value.name)
            : []
        }
        onSaved={handleTowerOptionRenamed}
        onClose={() => setTowerOptionToEdit(null)}
      />

      <AddOptionModal
        open={Boolean(floorTypeToEdit)}
        editOption={floorTypeToEdit}
        label="Floor Type"
        placeholder="Enter floor type"
        existingOptions={floorTypeOptions.map((type) => type.name)}
        onSaved={handleFloorTypeRenamed}
        onClose={() => setFloorTypeToEdit(null)}
      />

      <ConfirmationModal
        open={Boolean(floorTypeToDelete)}
        title="Delete Floor Type"
        message={
          floorTypeToDelete
            ? `Are you sure you want to delete "${floorTypeToDelete.name}"? This can't be undone. Floor types already used by saved floors can't be deleted.`
            : ''
        }
        confirmText="Delete"
        isLoading={isDeletingFloorType}
        onConfirm={confirmDeleteFloorType}
        onClose={() => {
          if (!isDeletingFloorType) setFloorTypeToDelete(null);
        }}
      />

      <AddUnitTypeModal
        open={Boolean(unitTypeToAdd)}
        roomTypes={roomTypeOptions}
        existingUnitTypes={unitTypes}
        prospectProjectId={prospectProjectId}
        onSaved={handleUnitTypeSaved}
        onClose={() => setUnitTypeToAdd(null)}
      />

      <AddUnitTypeModal
        open={Boolean(unitTypeToEdit)}
        editUnitType={unitTypeToEdit}
        roomTypes={roomTypeOptions}
        existingUnitTypes={unitTypes}
        prospectProjectId={prospectProjectId}
        onSaved={handleUnitTypeUpdated}
        onClose={() => setUnitTypeToEdit(null)}
      />

      <ConfirmationModal
        open={Boolean(unitTypeToDelete)}
        title="Delete Unit Type"
        message={
          unitTypeToDelete
            ? `Are you sure you want to delete "${unitTypeToDelete.name}"? This can't be undone. Unit types already used by saved flats can't be deleted.`
            : ''
        }
        confirmText="Delete"
        isLoading={isDeletingUnitType}
        onConfirm={confirmDeleteUnitType}
        onClose={() => {
          if (!isDeletingUnitType) setUnitTypeToDelete(null);
        }}
      />

      <CopyUnitRowModal
        request={unitRowCopyRequest}
        unitTypeName={
          unitRowCopyRequest
            ? unitTypeLabel(unitTypeById.get(String(unitRowCopyRequest.row.unitTypeId)))
            : ''
        }
        floorSummary={floorUnitSummary}
        onClose={() => setUnitRowCopy(null)}
        onConfirm={(targetIndexes) =>
          copyUnitRowToFloors(unitRowCopy.towerId, unitRowCopy.floorIndex, unitRowCopy.rowId, targetIndexes)
        }
      />

      <ConfirmationModal
        open={Boolean(towerOptionToDelete)}
        title={`Delete ${
          towerOptionToDelete ? TOWER_OPTION_CONFIG[towerOptionToDelete.kind].label : 'option'
        }`}
        message={
          towerOptionToDelete
            ? `Are you sure you want to delete "${towerOptionToDelete.name}"? This can't be undone. Values already used by saved records can't be deleted.`
            : ''
        }
        confirmText="Delete"
        isLoading={isDeletingTowerOption}
        onConfirm={confirmDeleteTowerOption}
        onClose={() => {
          if (!isDeletingTowerOption) setTowerOptionToDelete(null);
        }}
      />
    </div>
  );
}
