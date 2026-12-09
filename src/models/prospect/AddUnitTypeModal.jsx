import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, X } from 'lucide-react';

import UnitTypeService from '@/services/unitTypeService';

// Same values as the backend's UnitType model.
const CATEGORIES = ['RESIDENTIAL', 'COMMERCIAL', 'AMENITY', 'PARKING', 'OTHER'];
const LAYOUTS = [
  { value: 'SIMPLE', label: 'Simple (one floor)' },
  { value: 'MULTI_LEVEL', label: 'Multi-level (duplex / triplex)' },
  { value: 'COMBINED', label: 'Combined (Jodi)' },
];
const CODE_REGEX = /^[A-Za-z0-9._+-]+$/;

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:bg-slate-50';
const labelClass = 'mb-1 block text-xs font-semibold text-slate-700';

// "2.5 BHK" -> "2.5BHK"
const codeFromName = (name) =>
  String(name || '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9._+-]/g, '')
    .slice(0, 30);

let roomKeySeed = 0;
const newRoomRow = (row = {}) => ({
  key: `room-${Date.now()}-${(roomKeySeed += 1)}`,
  roomTypeId: row.roomTypeId ?? '',
  roomCount: row.roomCount ?? 1,
  levelNo: row.levelNo ?? 1,
});

// Suggested default rooms for "2BHK" / "1RK" style codes:
// N Bedroom + Hall + Kitchen (BHK), or N Bedroom ("Room") + Kitchen (RK).
const suggestRooms = (code, roomTypes) => {
  const match = String(code || '').toUpperCase().match(/^(\d+)(\.5)?(BHK|RK)$/);
  if (!match) return null;
  const idOf = (name) =>
    roomTypes.find((type) => String(type.name).toLowerCase() === name)?.id;
  const bedroom = idOf('bedroom');
  const hall = idOf('hall');
  const kitchen = idOf('kitchen');
  if (!bedroom || !kitchen) return null;

  return [
    newRoomRow({ roomTypeId: bedroom, roomCount: Number(match[1]) || 1 }),
    ...(match[3] === 'BHK' && hall ? [newRoomRow({ roomTypeId: hall })] : []),
    newRoomRow({ roomTypeId: kitchen }),
  ];
};

const getErrorMessage = (error) => {
  const data = error?.response?.data;
  const validationMessage = Array.isArray(data?.errors)
    ? data.errors
        .map((item) => (typeof item === 'string' ? item : item?.msg || item?.message))
        .find(Boolean)
    : '';
  return validationMessage || data?.message || error?.message || 'Unable to add unit type.';
};

const emptyForm = () => ({
  name: '',
  code: '',
  category: 'RESIDENTIAL',
  layoutKind: 'SIMPLE',
  levels: 2,
  combinesCount: 2,
});

// Form values of a saved unit type (edit mode).
const formFromType = (type) => ({
  name: type.name || '',
  code: type.code || '',
  category: type.category || 'RESIDENTIAL',
  layoutKind: type.layoutKind || 'SIMPLE',
  levels: type.levels > 1 ? type.levels : 2,
  combinesCount: type.combinesCount > 1 ? type.combinesCount : 2,
});

const roomsFromType = (type) =>
  [...(type.rooms || [])]
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .map((room) =>
      newRoomRow({ roomTypeId: room.roomTypeId, roomCount: room.roomCount, levelNo: room.levelNo })
    );

/**
 * Popup to add a unit type (POST /prospect/unitTypes/add), or edit one
 * (PUT /prospect/unitTypes/edit/:id) when editUnitType is given.
 * Same look as AddOptionModal; also takes code, category, layout and default rooms.
 *
 * Props:
 *  open, onClose, onSaved(savedType)
 *  roomTypes          ROOM_TYPE master values [{ id, name }]
 *  existingUnitTypes  loaded unit types (duplicate code / name check)
 *  prospectProjectId  optional: makes a new type a type of this project only
 *  editUnitType       optional: the saved type to edit ({ id, code, name, ..., rooms })
 */
export default function AddUnitTypeModal({
  open,
  onClose,
  onSaved,
  roomTypes = [],
  existingUnitTypes = [],
  prospectProjectId,
  editUnitType = null,
}) {
  const isEdit = Boolean(editUnitType?.id);
  const [form, setForm] = useState(emptyForm);
  const [codeTouched, setCodeTouched] = useState(false);
  const [rooms, setRooms] = useState([]);
  const [roomsTouched, setRoomsTouched] = useState(false);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    // In edit mode the code and rooms are already set, so don't auto-fill them from the name.
    setForm(isEdit ? formFromType(editUnitType) : emptyForm());
    setCodeTouched(isEdit);
    setRooms(isEdit ? roomsFromType(editUnitType) : []);
    setRoomsTouched(isEdit);
    setError('');
    setIsSaving(false);
    setTimeout(() => nameRef.current?.focus(), 0);
  }, [open, editUnitType?.id]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSaving) {
        event.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, isSaving, onClose]);

  if (!open) return null;

  const isMultiLevel = form.layoutKind === 'MULTI_LEVEL';
  const isCombined = form.layoutKind === 'COMBINED';
  const levelCount = isMultiLevel ? Math.min(Math.max(Number(form.levels) || 2, 2), 10) : 1;

  const updateForm = (field, value) => {
    setError('');
    const next = { ...form, [field]: value };
    if (field === 'name' && !codeTouched) next.code = codeFromName(value);
    setForm(next);

    // Suggest rooms from the code while the user hasn't edited them.
    if ((field === 'name' || field === 'code') && !roomsTouched) {
      setRooms(suggestRooms(next.code, roomTypes) || []);
    }
  };

  const changeRooms = (change) => {
    setError('');
    setRoomsTouched(true);
    setRooms((previous) => change(previous));
  };

  const validate = () => {
    const name = form.name.trim();
    const code = form.code.trim().toUpperCase();

    if (!name) return 'Please enter unit type name.';
    if (name.length > 100) return 'Name must be 100 characters or fewer.';
    if (!code) return 'Please enter unit type code.';
    if (code.length > 30) return 'Code must be 30 characters or fewer.';
    if (!CODE_REGEX.test(code)) {
      return 'Code can use letters, numbers, dot, dash, plus and underscore only.';
    }
    if (
      existingUnitTypes.some(
        (type) =>
          String(type.code).toUpperCase() === code &&
          !(isEdit && String(type.id) === String(editUnitType.id))
      )
    ) {
      return `Unit type code ${code} already exists.`;
    }
    if (isMultiLevel && !(Number(form.levels) >= 2 && Number(form.levels) <= 10)) {
      return 'Levels must be from 2 to 10.';
    }
    if (isCombined && !(Number(form.combinesCount) >= 2 && Number(form.combinesCount) <= 10)) {
      return 'Combines count must be from 2 to 10.';
    }

    const seen = new Set();
    for (const room of rooms) {
      if (!room.roomTypeId) return 'Select a room type for every default room, or remove it.';
      const count = Number(room.roomCount);
      if (!Number.isInteger(count) || count < 1 || count > 20) {
        return 'Room count must be a whole number from 1 to 20.';
      }
      const key = `${room.roomTypeId}:${isMultiLevel ? room.levelNo : 1}`;
      if (seen.has(key)) {
        return 'A room type is listed twice for the same level. Use its count instead.';
      }
      seen.add(key);
    }
    return '';
  };

  const handleSave = async () => {
    const message = validate();
    if (message) {
      setError(message);
      return;
    }

    const payload = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      category: form.category,
      layoutKind: form.layoutKind,
      ...(isMultiLevel ? { levels: Number(form.levels) } : {}),
      ...(isCombined ? { combinesCount: Number(form.combinesCount) } : {}),
      rooms: rooms.map((room, index) => ({
        roomTypeId: Number(room.roomTypeId),
        roomCount: Number(room.roomCount),
        levelNo: isMultiLevel ? Math.min(Number(room.levelNo) || 1, levelCount) : 1,
        sortOrder: index + 1,
      })),
      // A type's project can't be changed, so it's only sent for a new type.
      ...(!isEdit && prospectProjectId ? { prospectProjectId: Number(prospectProjectId) } : {}),
    };

    try {
      setIsSaving(true);
      const saved = isEdit
        ? await UnitTypeService.update(editUnitType.id, payload)
        : await UnitTypeService.add(payload);
      onSaved?.(saved);
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  // Portal to <body> so it sits above the prospect modal and is never clipped by it.
  return createPortal(
    <div
      style={{ zIndex: 1000 }}
      className="fixed inset-0 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget && !isSaving) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-unit-type-title"
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id="add-unit-type-title" className="text-base font-semibold text-slate-900">
            {isEdit ? 'Edit Unit Type' : 'Add Unit Type'}
          </h2>
          <button
            type="button"
            aria-label="Close"
            disabled={isSaving}
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="unit-type-name" className={labelClass}>
                Name<span className="ml-1 text-red-500">*</span>
              </label>
              <input
                id="unit-type-name"
                ref={nameRef}
                value={form.name}
                maxLength={100}
                disabled={isSaving}
                onChange={(event) => updateForm('name', event.target.value)}
                placeholder="e.g. 2.5 BHK"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="unit-type-code" className={labelClass}>
                Code<span className="ml-1 text-red-500">*</span>
              </label>
              <input
                id="unit-type-code"
                value={form.code}
                maxLength={30}
                disabled={isSaving}
                onChange={(event) => {
                  setCodeTouched(true);
                  updateForm('code', event.target.value.toUpperCase());
                }}
                placeholder="e.g. 2.5BHK"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="unit-type-category" className={labelClass}>Category</label>
              <select
                id="unit-type-category"
                value={form.category}
                disabled={isSaving}
                onChange={(event) => updateForm('category', event.target.value)}
                className={inputClass}
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="unit-type-layout" className={labelClass}>Layout</label>
              <select
                id="unit-type-layout"
                value={form.layoutKind}
                disabled={isSaving}
                onChange={(event) => updateForm('layoutKind', event.target.value)}
                className={inputClass}
              >
                {LAYOUTS.map((layout) => (
                  <option key={layout.value} value={layout.value}>
                    {layout.label}
                  </option>
                ))}
              </select>
            </div>
            {isMultiLevel && (
              <div>
                <label htmlFor="unit-type-levels" className={labelClass}>
                  Levels (floors it spans)
                </label>
                <input
                  id="unit-type-levels"
                  type="number"
                  min="2"
                  max="10"
                  value={form.levels}
                  disabled={isSaving}
                  onChange={(event) => updateForm('levels', event.target.value)}
                  className={inputClass}
                />
              </div>
            )}
            {isCombined && (
              <div>
                <label htmlFor="unit-type-combines" className={labelClass}>
                  Combines (flats joined)
                </label>
                <input
                  id="unit-type-combines"
                  type="number"
                  min="2"
                  max="10"
                  value={form.combinesCount}
                  disabled={isSaving}
                  onChange={(event) => updateForm('combinesCount', event.target.value)}
                  className={inputClass}
                />
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
              <div>
                <p className="text-xs font-semibold text-slate-700">Default rooms</p>
                <p className="text-[10px] text-slate-500">
                  Given to new flats of this type. Optional.
                </p>
              </div>
              <button
                type="button"
                disabled={isSaving || rooms.length >= 30}
                onClick={() => changeRooms((previous) => [...previous, newRoomRow()])}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-brand-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                <Plus size={12} />
                Add room
              </button>
            </div>

            <div className="space-y-2 p-3">
              {!rooms.length && (
                <p className="text-[11px] text-slate-500">
                  No default rooms. Shops and offices usually have none.
                </p>
              )}
              {rooms.map((room) => (
                <div
                  key={room.key}
                  className={`grid items-center gap-2 ${
                    isMultiLevel
                      ? 'grid-cols-[minmax(0,1fr)_70px_100px_auto]'
                      : 'grid-cols-[minmax(0,1fr)_70px_auto]'
                  }`}
                >
                  <select
                    value={room.roomTypeId ? String(room.roomTypeId) : ''}
                    disabled={isSaving}
                    aria-label="Room type"
                    onChange={(event) =>
                      changeRooms((previous) =>
                        previous.map((item) =>
                          item.key === room.key
                            ? { ...item, roomTypeId: event.target.value ? Number(event.target.value) : '' }
                            : item
                        )
                      )
                    }
                    className={inputClass}
                  >
                    <option value="">Select room type</option>
                    {roomTypes.map((type) => (
                      <option key={type.id} value={String(type.id)}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={room.roomCount}
                    disabled={isSaving}
                    aria-label="Room count"
                    onChange={(event) =>
                      changeRooms((previous) =>
                        previous.map((item) =>
                          item.key === room.key ? { ...item, roomCount: event.target.value } : item
                        )
                      )
                    }
                    className={inputClass}
                  />
                  {isMultiLevel && (
                    <select
                      value={Math.min(Number(room.levelNo) || 1, levelCount)}
                      disabled={isSaving}
                      aria-label="Room level"
                      onChange={(event) =>
                        changeRooms((previous) =>
                          previous.map((item) =>
                            item.key === room.key
                              ? { ...item, levelNo: Number(event.target.value) }
                              : item
                          )
                        )
                      }
                      className={inputClass}
                    >
                      {Array.from({ length: levelCount }, (_, index) => (
                        <option key={index} value={index + 1}>
                          Level {index + 1}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    disabled={isSaving}
                    aria-label="Remove room"
                    title="Remove room"
                    onClick={() =>
                      changeRooms((previous) => previous.filter((item) => item.key !== room.key))
                    }
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-red-50 hover:text-red-500 disabled:opacity-40"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {isEdit ? (
            <p className="text-[11px] text-slate-500">
              Changes to default rooms only apply to flats added after this. Flats already on
              the form keep their rooms.
            </p>
          ) : (
            !prospectProjectId && (
              <p className="text-[11px] text-slate-500">
                This unit type will be available for all projects.
              </p>
            )
          )}

          {error && <p className="text-xs text-red-500">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving ? 'Saving...' : isEdit ? 'Update' : 'Save'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
