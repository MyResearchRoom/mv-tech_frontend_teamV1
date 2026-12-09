import { Fragment, useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  DoorOpen,
  IndianRupee,
  Layers,
  Loader2,
  Package,
  Pencil,
  Plus,
  Save,
  Send,
  X,
} from 'lucide-react';

import { showToast } from '@/store/slices/uiSlice';
import { cn } from '@/utils/helpers';
import ProspectEstimationService, {
  getEstimationErrorMessage,
} from '@/services/prospectEstimationService';
import { Card, MetricCard, StatusPill, inputClass } from './EstimationShared';
import { ItemPickerModal } from './FloorMappingStep';
import InternalCostingStep from './InternalCostingStep';
import ChargeModal from './ChargeModal';
import MarkAsSentModal from './MarkAsSentModal';
import { buildChargeRows, formatINR } from '../../../../data/estimationData';

const TABS = [
  { key: 'floors', label: 'Floor configuration' },
  { key: 'quantities', label: 'Total quantities' },
  { key: 'costing', label: 'Additional charges' },
  { key: 'review', label: 'Estimation review' },
];

const STATUS_LABELS = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SUPERSEDED: 'Superseded',
};

const EDITABLE_STATUSES = ['DRAFT', 'SENT', 'REJECTED'];

const num = (value) => Number(value) || 0;
const formatQty = (value) => {
  const n = num(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};

const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
};

const itemName = (item) => item?.masterListItem?.productName || item?.name || `Item #${item?.masterListId ?? ''}`;
const itemCode = (item) => item?.masterListItem?.itemCode || item?.itemCode || '';
const itemUnit = (item) => item?.masterListItem?.unit || item?.unit || '';
// GST rate (%) on labour & installation: saved on the estimation item (copied from the item master).
const labourGstRate = (item) =>
  num(item?.labourInstallationGstPercent ?? item?.masterListItem?.gstForLabourAndInstallationCharges);
// Labour & installation GST amount of a line (saved, else worked out).
const labourGstAmount = (item) =>
  item?.labourInstallationGstAmount != null
    ? num(item.labourInstallationGstAmount)
    : (num(item?.labourInstallationAmount) * labourGstRate(item)) / 100;


const roomKey = (room) => `room:${room.id}`;
const floorKey = (floor) => `floor:${floor.id}`;

const toLines = (items = []) =>
  items.map((item) => ({
    masterListId: Number(item.masterListId),
    quantity: formatQty(item.quantity),
    name: itemName(item),
    code: itemCode(item),
    unit: itemUnit(item),
  }));

const buildDraft = (estimation) => {
  const draft = {};
  (estimation?.tower?.towerFloors || []).forEach((floor) => {
    draft[floorKey(floor)] = toLines(floor.floorItems);
    (floor.units || []).forEach((unit) =>
      (unit.rooms || []).forEach((room) => {
        draft[roomKey(room)] = toLines(room.items);
      })
    );
  });
  return draft;
};

// Only what changed, in the PUT /edit/:id shape (quantity 0 removes an item).
const buildEditPayload = (original, draft) => {
  const rooms = [];
  const floors = [];
  Object.entries(draft).forEach(([key, lines]) => {
    const before = new Map((original[key] || []).map((line) => [line.masterListId, num(line.quantity)]));
    const items = [];
    lines.forEach((line) => {
      const quantity = num(line.quantity);
      if (before.get(line.masterListId) !== quantity) items.push({ masterListId: line.masterListId, quantity });
    });
    before.forEach((_, masterListId) => {
      if (!lines.some((line) => line.masterListId === masterListId)) items.push({ masterListId, quantity: 0 });
    });
    if (!items.length) return;
    const [scope, id] = key.split(':');
    if (scope === 'room') rooms.push({ roomId: Number(id), items });
    else floors.push({ floorId: Number(id), items });
  });
  return { rooms, floors };
};

// ─── Internal costing ───────────────────────────────────────────────────────
// Saved estimation → the { estimation, totals } shape InternalCostingStep reads
// (same as buildEstimateTotals in estimationData.js). One tower per estimation.
const buildCostingData = (estimation) => {
  const tower = { id: `tower-${estimation.towerId}`, name: estimation.tower?.towerName || 'Tower' };

  const rows = (estimation.items || [])
    .filter((item) => num(item.quantity) > 0)
    .map((item) => {
      const qty = num(item.quantity);
      const rate = num(item.unitPrice);
      const totalPrice = qty * rate;
      const gstRate = num(item.gstRate);
      const gstAmount = (totalPrice * gstRate) / 100;
      return {
        material: {
          id: item.masterListId ?? `line-${item.id}`,
          productName: itemName(item),
          modelNumber: item.modelNumber || item.masterListItem?.modelNumber || '',
          brand: item.brand || item.masterListItem?.brand || '',
          unit: itemUnit(item),
        },
        qty,
        rate,
        totalPrice,
        gstRate,
        gstAmount,
        finalAmount: totalPrice + gstAmount,
      };
    });

  // Saved other charges; serverId is the backend charge id (PUT / DELETE /:id/charges/:chargeId).
  const charges = (estimation.otherCharges || []).map((charge) => ({
    id: `charge-${charge.id}`,
    serverId: charge.id,
    name: charge.name,
    amount: num(charge.taxableAmount) || num(charge.unitPrice) * (num(charge.quantity) || 1),
    gstRate: num(charge.gstRate),
  }));

  return {
    towers: [tower],
    materialRows: rows,
    labourRates: Object.fromEntries(
      (estimation.items || []).map((item) => [item.masterListId ?? `line-${item.id}`, num(item.labourInstallationCharge)])
    ),
    additionalCharges: { [tower.id]: charges },
  };
};

// Totals for InternalCostingStep. A charge being added (not saved yet) may sit under any key,
// so every charge list counts for the single tower.
const buildCostingTotals = (costing) => {
  const tower = costing.towers[0];
  const chargeRows = buildChargeRows(Object.values(costing.additionalCharges || {}).flat());
  return {
    towers: [{ tower, rows: costing.materialRows, chargeRows }],
    projectRows: costing.materialRows,
    projectChargeRows: chargeRows.map((row) => ({ ...row, scopeName: tower.name })),
  };
};

// ─── Items of one floor / room ──────────────────────────────────────────────
function PlacedItems({ items }) {
  if (!items?.length) return <p className="text-xs italic text-slate-400">No items</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((item) => (
        <li key={item.id} className="flex items-center justify-between gap-3 py-1.5 first:pt-0 last:pb-0">
          <p className="min-w-0 break-words">
            <span className=" text-xs font-medium text-slate-900">{itemName(item)}</span>
            {itemCode(item) && <span className="pl-1 text-xs text-slate-500">({itemCode(item)})</span>}
          </p>
          <span className="shrink-0 rounded-md bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700 ring-1 ring-brand-100">
            {formatQty(item.quantity)} <span className="text-xs font-semibold text-brand-600">{itemUnit(item)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function EditableItems({ lines, onChange, onAdd }) {
  const update = (masterListId, quantity) =>
    onChange(lines.map((line) => (line.masterListId === masterListId ? { ...line, quantity } : line)));
  const remove = (masterListId) => onChange(lines.filter((line) => line.masterListId !== masterListId));

  return (
    <div className="space-y-1.5">
      {!lines.length && <p className="text-[11px] italic text-slate-400">No items</p>}
      {lines.map((line) => {
        const invalid = num(line.quantity) <= 0;
        return (
          <div key={line.masterListId} className="flex items-center gap-2 text-base">
            <span className="min-w-0 flex-1 truncate text-slate-900" title={line.name}>
              {line.name}
              {line.code && <span className="ml-1 text-slate-700">({line.code})</span>}
            </span>
            <input
              type="number"
              min="0"
              step="any"
              value={line.quantity}
              onChange={(event) => update(line.masterListId, event.target.value)}
              aria-label={`Quantity of ${line.name}`}
              className={cn(inputClass, 'w-16 text-right', invalid && 'border-red-400')}
            />
            <span className="w-8 shrink-0 text-slate-700">{line.unit}</span>
            <button
              type="button"
              onClick={() => remove(line.masterListId)}
              aria-label={`Remove ${line.name}`}
              className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
            >
              <X size={12} />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={onAdd}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600 hover:underline"
      >
        <Plus size={12} /> Add items
      </button>
    </div>
  );
}

// edit: null (read only) or { lines(key), setLines(key, lines), openPicker(key) }
function ItemsBlock({ placementKey, items, edit }) {
  if (!edit) return <PlacedItems items={items} />;
  return (
    <EditableItems
      lines={edit.lines(placementKey)}
      onChange={(lines) => edit.setLines(placementKey, lines)}
      onAdd={() => edit.openPicker(placementKey)}
    />
  );
}

// Expand / collapse keys for flats and rooms (the set holds expanded keys).
const unitNodeKey = (unit) => `unit:${unit.id}-${unit.levelNo}`;
const roomNodeKey = (room) => `room:${room.id}`;
const unitNodeKeys = (unit) => [unitNodeKey(unit), ...(unit.rooms || []).map(roomNodeKey)];
const floorNodeKeys = (floor) => (floor.units || []).flatMap(unitNodeKeys);

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const roomLabel = (room) => room.name || room.roomType || 'Room';

function StatChip({ children, tone = 'slate' }) {
  const tones = {
    slate: 'bg-white text-slate-600 ring-slate-200',
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  };
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-medium ring-1', tones[tone])}>
      {children}
    </span>
  );
}

// One room of a flat, one per row: header with an arrow; its items (editable while editing) when expanded.
function RoomRow({ room, open, onToggle, edit }) {
  const lines = edit ? edit.lines(roomKey(room)) : room.items || [];
  const itemCount = lines.length;
  const roomQty = lines.reduce((sum, line) => sum + num(line.quantity), 0);
  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg border bg-white',
        open ? 'border-brand-200' : itemCount ? 'border-slate-200' : 'border-dashed border-slate-200'
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(
          'flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition',
          open ? 'bg-blue-50/50' : 'hover:bg-slate-50'
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-slate-700">
          {open ? <ChevronDown size={14} className="shrink-0 text-brand-600" /> : <ChevronRight size={14} className="shrink-0 text-brand-600" />}
          <DoorOpen size={12} className="shrink-0 text-slate-400" />
          <span className="truncate">{roomLabel(room)}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <StatChip>{plural(itemCount, 'item')}</StatChip>
          <StatChip tone={roomQty > 0 ? 'green' : 'slate'}>{formatQty(roomQty)} qty</StatChip>
        </span>
      </button>
      {open && (
        <div className="border-t border-slate-100 px-3 py-2 sm:pl-9">
          <ItemsBlock placementKey={roomKey(room)} items={room.items} edit={edit} />
        </div>
      )}
    </div>
  );
}

// One flat per row: header with its details; its rooms (one per row) when expanded.
function FlatRow({ unit, open, onToggle, edit, nodes }) {
  const rooms = unit.rooms || [];
  const itemCount = rooms.reduce(
    (sum, room) => sum + (edit ? edit.lines(roomKey(room)).length : room.items?.length || 0),
    0
  );
  const roomsWithItems = rooms.filter((room) => (edit ? edit.lines(roomKey(room)).length : room.items?.length)).length;
  const mapped = num(unit.assignedQuantity) > 0;

  return (
    <div className={cn('overflow-hidden rounded-lg border bg-white', open ? 'border-brand-200 shadow-sm' : 'border-slate-200')}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(
          'flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3 py-2.5 text-left transition',
          open ? 'bg-brand-50/50' : 'hover:bg-slate-50'
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {open ? <ChevronDown size={15} className="shrink-0 text-brand-600" /> : <ChevronRight size={15} className="shrink-0 text-brand-600" />}
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-500">
            <Building2 size={14} />
          </span>
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-800">
              Flat {unit.unitNo || unit.id}
              {unit.unitType?.name && (
                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                  {unit.unitType.code || unit.unitType.name}
                </span>
              )}
              {unit.levelNo > 1 && <span className="text-[10px] font-normal text-slate-400">Level {unit.levelNo}</span>}
            </span>
            <span className="block text-[10px] text-slate-400">
              {roomsWithItems} of {plural(rooms.length, 'room')} mapped
            </span>
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          <StatChip>{plural(rooms.length, 'room')}</StatChip>
          <StatChip>{plural(itemCount, 'item')}</StatChip>
          <StatChip tone={mapped ? 'green' : 'slate'}>{formatQty(unit.assignedQuantity)} qty</StatChip>
        </span>
      </button>

      {open && (
        <div className="border-t border-slate-100 bg-slate-50/50 p-2 sm:p-3">
          {rooms.length ? (
            <>
              <div className="mb-2 flex justify-end gap-3 text-[11px] font-semibold text-brand-600">
                <button type="button" onClick={() => nodes.setMany(rooms.map(roomNodeKey), false)} className="hover:underline">
                  Expand rooms
                </button>
                <button type="button" onClick={() => nodes.setMany(rooms.map(roomNodeKey), true)} className="hover:underline">
                  Collapse rooms
                </button>
              </div>
              <div className="space-y-1.5">
                {rooms.map((room) => {
                  const key = roomNodeKey(room);
                  return (
                    <RoomRow key={room.id} room={room} open={!nodes.isCollapsed(key)} onToggle={() => nodes.toggle(key)} edit={edit} />
                  );
                })}
              </div>
            </>
          ) : (
            <p className="text-[11px] italic text-slate-400">No rooms</p>
          )}
        </div>
      )}
    </div>
  );
}

// nodes: { isCollapsed(key), toggle(key), setMany(keys, collapsed) }
function FloorBlock({ floor, open, onToggle, edit, nodes }) {
  const units = floor.units || [];
  const floorItems = floor.floorItems || [];
  const hasItems = num(floor.assignedQuantity) > 0;
  const roomCount = units.reduce((sum, unit) => sum + (unit.rooms?.length || 0), 0);
  const label = floor.floorLabel || `Floor ${floor.floorNo}`;

  return (
    <div className={cn('overflow-hidden rounded-xl border bg-white', open ? 'border-brand-300 shadow-sm' : 'border-slate-200')}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(
          'flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-3 text-left transition sm:px-4',
          open ? 'bg-brand-50/60' : 'bg-white hover:bg-slate-50'
        )}
      >
        <span className="flex min-w-0 items-center gap-3">
          {open ? <ChevronDown size={16} className="shrink-0 text-brand-600" /> : <ChevronRight size={16} className="shrink-0 text-brand-600" />}
          <span
            className={cn(
              'flex h-9 min-w-[2.25rem] shrink-0 items-center justify-center rounded-lg px-1.5 text-xs font-bold',
              hasItems ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'
            )}
          >
            {floor.floorLabel || floor.floorNo}
          </span>
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800">
              {label}
              {floor.floorType && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">{floor.floorType}</span>
              )}
            </span>
            <span className="block text-[11px] text-slate-400">
              {units.length ? `${plural(units.length, 'flat')} · ${plural(roomCount, 'room')}` : 'Floor-level items'}
              {floorItems.length > 0 && units.length > 0 ? ` · ${plural(floorItems.length, 'floor item')}` : ''}
            </span>
          </span>
        </span>
        <span className="flex items-center gap-2">
          <span className="text-right">
            <span className="text-[10px] uppercase tracking-wide text-slate-800">Quantity</span>
            <span className={cn('pl-1 text-sm font-semibold', hasItems ? 'text-slate-900' : 'text-slate-400')}>
              {formatQty(floor.assignedQuantity)}
            </span>
          </span>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[10px] font-semibold',
              hasItems ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
            )}
          >
            {hasItems ? 'Mapped' : 'No items'}
          </span>
        </span>
      </button>

      {open && (
        <div className="space-y-3 border-t border-slate-100 p-3 sm:p-4">
          {(edit || floorItems.length > 0 || units.length === 0) && (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Layers size={12} /> Floor items
              </p>
              <ItemsBlock placementKey={floorKey(floor)} items={floorItems} edit={edit} />
            </div>
          )}

          {units.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Flats on {label}</p>
                <div className="flex gap-3 text-[11px] font-semibold text-brand-600">
                  <button type="button" onClick={() => nodes.setMany(floorNodeKeys(floor), false)} className="hover:underline">
                    Expand flats
                  </button>
                  <button type="button" onClick={() => nodes.setMany(floorNodeKeys(floor), true)} className="hover:underline">
                    Collapse flats
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                {units.map((unit) => {
                  const key = unitNodeKey(unit);
                  return (
                    <FlatRow
                      key={key}
                      unit={unit}
                      open={!nodes.isCollapsed(key)}
                      onToggle={() => nodes.toggle(key)}
                      edit={edit}
                      nodes={nodes}
                    />
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function FloorConfiguration({ estimation, edit, toolbar }) {
  const floors = useMemo(() => estimation.tower?.towerFloors || [], [estimation]);
  // Everything starts collapsed: open floors and expanded flats / rooms are tracked by key.
  const [openIds, setOpenIds] = useState(() => new Set());
  const [expanded, setExpanded] = useState(() => new Set());
  const removed = estimation.removedPlacements || [];

  const toggle = (id) =>
    setOpenIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const nodes = {
    isCollapsed: (key) => !expanded.has(key),
    toggle: (key) =>
      setExpanded((current) => {
        const next = new Set(current);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      }),
    setMany: (keys, collapse) =>
      setExpanded((current) => {
        const next = new Set(current);
        keys.forEach((key) => (collapse ? next.delete(key) : next.add(key)));
        return next;
      }),
  };

  // Expand all: every floor, flat and room. Collapse all: everything closed.
  const expandAll = () => {
    setOpenIds(new Set(floors.map((floor) => floor.id)));
    setExpanded(new Set(floors.flatMap(floorNodeKeys)));
  };
  const collapseAll = () => {
    setOpenIds(new Set());
    setExpanded(new Set());
  };

  if (!floors.length) return <p className="py-6 text-center text-xs text-slate-500">This tower has no floors.</p>;

  // Tower-wide summary of the mapping.
  const units = floors.flatMap((floor) => floor.units || []);
  const summary = [
    ['Floors', floors.length, `${floors.filter((floor) => num(floor.assignedQuantity) > 0).length} mapped`],
    ['Flats', units.length, `${units.filter((unit) => num(unit.assignedQuantity) > 0).length} mapped`],
    ['Rooms', units.reduce((sum, unit) => sum + (unit.rooms?.length || 0), 0), 'across all flats'],
    ['Total quantity', formatQty(floors.reduce((sum, floor) => sum + num(floor.assignedQuantity), 0)), 'placed on floors & rooms'],
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {summary.map(([label, value, hint]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
            <p className="text-base font-bold text-slate-900">{value}</p>
            <p className="text-[10px] text-slate-400">{hint}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-3 text-[11px] font-semibold text-brand-600">
          <button type="button" onClick={expandAll} className="hover:underline">
            Expand all
          </button>
          <button type="button" onClick={collapseAll} className="hover:underline">
            Collapse all
          </button>
        </div>
        {toolbar}
      </div>
      {floors.map((floor) => (
        <FloorBlock
          key={floor.id}
          floor={floor}
          open={openIds.has(floor.id)}
          onToggle={() => toggle(floor.id)}
          edit={edit}
          nodes={nodes}
        />
      ))}

      {removed.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="mb-1.5 text-xs font-semibold text-amber-800">Items on removed floors / rooms</p>
          <ul className="space-y-1 text-[11px] text-amber-900">
            {removed.map((row) => (
              <li key={row.id} className="flex justify-between gap-3">
                <span>
                  {[row.floorLabel, row.unitNo, row.roomName].filter(Boolean).join(' · ')} — {itemName(row)}
                </span>
                <span className="font-semibold">{formatQty(row.quantity)} {itemUnit(row)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ─── Where each item is used: tower → floors ───────────────────────────────
// masterListId → { tower: { name, qty }, floors: [{ id, label, type, qty, floorQty, roomQty, flats, rooms }], removed }
// (an estimation covers one tower; floors are in tower order).
const buildItemUsage = (estimation) => {
  const usage = new Map();
  const entryFor = (masterListId) => {
    const key = Number(masterListId);
    if (!usage.has(key)) usage.set(key, { floors: new Map(), removed: [] });
    return usage.get(key);
  };
  const floorFor = (entry, floor) => {
    if (!entry.floors.has(floor.id)) {
      entry.floors.set(floor.id, {
        id: floor.id,
        label: floor.floorLabel || `Floor ${floor.floorNo}`,
        type: floor.floorType || '',
        floorQty: 0,
        roomQty: 0,
        flats: new Set(),
        rooms: 0,
      });
    }
    return entry.floors.get(floor.id);
  };

  (estimation?.tower?.towerFloors || []).forEach((floor) => {
    (floor.floorItems || []).forEach((item) => {
      floorFor(entryFor(item.masterListId), floor).floorQty += num(item.quantity);
    });
    (floor.units || []).forEach((unit) =>
      (unit.rooms || []).forEach((room) =>
        (room.items || []).forEach((item) => {
          const f = floorFor(entryFor(item.masterListId), floor);
          f.roomQty += num(item.quantity);
          f.flats.add(unitNodeKey(unit));
          f.rooms += 1;
        })
      )
    );
  });
  (estimation?.removedPlacements || []).forEach((row) => {
    entryFor(row.masterListId).removed.push(row);
  });

  const towerName = estimation?.tower?.towerName || 'Tower';
  return new Map(
    [...usage.entries()].map(([key, entry]) => {
      const floors = [...entry.floors.values()].map((f) => ({ ...f, qty: f.floorQty + f.roomQty, flats: f.flats.size }));
      return [key, { tower: { name: towerName, qty: floors.reduce((sum, f) => sum + f.qty, 0) }, floors, removed: entry.removed }];
    })
  );
};

// Expanded item: tower row (click → floor-wise quantities).
function ItemUsage({ item, usage, towerOpen, onToggleTower }) {
  const unit = itemUnit(item);
  const floors = usage?.floors || [];
  const removed = usage?.removed || [];
  const towerQty = usage?.tower.qty || 0;

  if (!floors.length && !removed.length) {
    return <p className="text-[11px] italic text-slate-400">No floor or room placement found for this item.</p>;
  }

  return (
    <div className="overflow-hidden rounded-lg border border-blue-100 bg-white">
      <button
        type="button"
        onClick={onToggleTower}
        aria-expanded={towerOpen}
        className={cn(
          'flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition',
          towerOpen ? 'bg-blue-50/70' : 'hover:bg-slate-50'
        )}
      >
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          {towerOpen ? <ChevronDown size={15} className="text-brand-600" /> : <ChevronRight size={15} className="text-brand-600" />}
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-600 text-white">
            <Building2 size={13} />
          </span>
          <span className="text-xs font-semibold text-slate-800">{usage?.tower.name || 'Tower'}</span>
          <span className="text-[11px] text-slate-500">
            {floors.length} floor{floors.length === 1 ? '' : 's'}
          </span>
        </span>
        <span className="text-sm font-bold text-slate-900">
          {formatQty(towerQty)} <span className="text-xs font-medium text-slate-500">{unit}</span>
        </span>
      </button>

      {towerOpen && (
        <div className="border-t border-slate-100">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-3 py-1.5 pl-3 sm:pl-11 text-left font-semibold">Floor</th>
                <th className="px-3 py-1.5 text-left font-semibold">Used in</th>
                <th className="px-3 py-1.5 text-right font-semibold">Quantity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {floors.map((f) => (
                <tr key={f.id} className="hover:bg-slate-50">
                  <td className="px-3 py-1.5 pl-3 sm:pl-11">
                    <span className="flex items-center gap-1.5">
                      <Layers size={12} className="shrink-0 text-slate-400" />
                      <span className="font-medium text-slate-800">{f.label}</span>
                      {f.type && <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">{f.type}</span>}
                    </span>
                  </td>
                  <td className="px-3 py-1.5 text-slate-500">
                    {[
                      f.flats ? `${f.flats} flat${f.flats === 1 ? '' : 's'} · ${f.rooms} room${f.rooms === 1 ? '' : 's'}` : '',
                      f.floorQty ? `floor items ${formatQty(f.floorQty)}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5 text-right font-semibold text-slate-900">
                    {formatQty(f.qty)} <span className="font-normal text-slate-500">{unit}</span>
                  </td>
                </tr>
              ))}
              {removed.map((row) => (
                <tr key={`removed-${row.id}`} className="bg-amber-50/60">
                  <td className="px-3 py-1.5 pl-3 sm:pl-11 text-amber-800" colSpan={2}>
                    {[row.floorLabel, row.unitNo, row.roomName].filter(Boolean).join(' · ')}
                    <span className="ml-1.5 text-[10px] font-semibold uppercase">removed</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5 text-right font-semibold text-amber-900">
                    {formatQty(row.quantity)} <span className="font-normal">{unit}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// pricing: null (read only) or { values: { [masterListId]: { unitPrice, labourInstallationCharge } }, setValue }
function TotalQuantities({ estimation, pricing, toolbar }) {
  const items = estimation.items || [];
  const charges = estimation.otherCharges || [];
  const totalQty = items.reduce((sum, item) => sum + num(item.quantity), 0);
  const usage = useMemo(() => buildItemUsage(estimation), [estimation]);
  // Expanded items (tower shown) and expanded towers (floors shown), by item id.
  const [openItems, setOpenItems] = useState(() => new Set());
  const [openTowers, setOpenTowers] = useState(() => new Set());
  const toggle = (setter, key) =>
    setter((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const allOpen = items.length > 0 && items.every((item) => openItems.has(item.id) && openTowers.has(item.id));
  const setAll = (open) => {
    const ids = open ? new Set(items.map((item) => item.id)) : new Set();
    setOpenItems(ids);
    setOpenTowers(new Set(ids));
  };

  if (!items.length) return <p className="py-6 text-center text-xs text-slate-500">No items in this estimation.</p>;

  const PRICE_LABELS = {
    unitPrice: 'Unit price',
    labourInstallationCharge: 'Labour & installation charge',
    labourInstallationGstPercent: 'Labour & installation GST %',
  };
  const priceInput = (item, field, className = 'w-24') => {
    const value = pricing.values[item.masterListId]?.[field] ?? '';
    const invalid =
      value !== '' && (num(value) < 0 || (field === 'labourInstallationGstPercent' && num(value) > 100));
    return (
      <input
        type="number"
        min="0"
        max={field === 'labourInstallationGstPercent' ? 100 : undefined}
        step="any"
        value={value}
        onChange={(event) => pricing.setValue(item.masterListId, field, event.target.value)}
        aria-label={`${PRICE_LABELS[field]} of ${itemName(item)}`}
        className={cn(inputClass, className, 'text-right', invalid && 'border-red-400')}
      />
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500">
          Click an item to see the tower, then the tower for floor-wise quantities.
          <button type="button" onClick={() => setAll(!allOpen)} className="ml-2 font-semibold text-brand-600 hover:underline">
            {allOpen ? 'Collapse all' : 'Expand all'}
          </button>
        </p>
        {toolbar && <div className="flex flex-wrap items-center justify-end gap-2">{toolbar}</div>}
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full min-w-[900px] text-left text-xs">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
            <tr className="border-b border-slate-200">
              <th className="px-3 py-2.5">#</th>
              <th className="px-2 py-2.5">Item</th>
              <th className="px-2 py-2.5">Brand / Model</th>
              <th className="px-2 py-2.5 text-right">Quantity</th>
              <th className="px-2 py-2.5 text-right">Unit price</th>
              <th className="px-2 py-2.5 text-right">GST</th>
              <th className="px-2 py-2.5 text-right">Labour &amp; installation</th>
              <th className="px-3 py-2.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item, index) => {
              const open = openItems.has(item.id);
              return (
              <Fragment key={item.id}>
              <tr
                onClick={(event) => {
                  // Price inputs stay usable: clicks on inputs / buttons don't toggle the row.
                  if (event.target.closest('input, button, select')) return;
                  toggle(setOpenItems, item.id);
                }}
                aria-expanded={open}
                className={cn('cursor-pointer transition', open ? 'bg-blue-50/60' : 'hover:bg-slate-50')}
              >
                <td className="px-3 py-2 text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    {open ? <ChevronDown size={14} className="text-brand-600" /> : <ChevronRight size={14} className="text-slate-400" />}
                    {index + 1}
                  </span>
                </td>
                <td className="px-2 py-2">
                  <p className="font-medium text-slate-800">{itemName(item)}</p>
                  {itemCode(item) && <p className="text-[10px] text-slate-400">{itemCode(item)}</p>}
                </td>
                <td className="px-2 py-2 text-slate-600">
                  {[item.brand || item.masterListItem?.brand, item.modelNumber || item.masterListItem?.modelNumber]
                    .filter(Boolean)
                    .join(' / ') || '—'}
                </td>
                <td className="px-2 py-2 text-right font-semibold text-slate-800">
                  {formatQty(item.quantity)} {itemUnit(item)}
                </td>
                <td className="px-2 py-2 text-right text-slate-700">
                  {pricing ? priceInput(item, 'unitPrice') : formatINR(num(item.unitPrice))}
                </td>
                <td className="px-2 py-2 text-right text-slate-600">{formatQty(item.gstRate)}%</td>
                <td className="px-2 py-2 text-right text-slate-700">
                  {pricing ? (
                    <>
                      {priceInput(item, 'labourInstallationCharge')}
                      <span className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-500">
                        GST {priceInput(item, 'labourInstallationGstPercent', 'w-14 py-0.5 text-[11px]')} %
                      </span>
                      {item.masterListItem?.labourAndInstallationCharges != null &&
                        num(pricing.values[item.masterListId]?.labourInstallationCharge) !==
                          num(item.masterListItem.labourAndInstallationCharges) && (
                          <p className="text-[10px] text-slate-400">
                            Item master: {formatINR(num(item.masterListItem.labourAndInstallationCharges))}
                          </p>
                        )}
                    </>
                  ) : (
                    <>
                      <p>{formatINR(num(item.labourInstallationAmount))}</p>
                      {num(item.labourInstallationCharge) > 0 && (
                        <p className="text-[10px] text-slate-400">
                          {formatINR(num(item.labourInstallationCharge))} / {itemUnit(item) || 'unit'}
                        </p>
                      )}
                      <p className="text-[10px] text-slate-500">
                        GST {formatQty(labourGstRate(item))}%
                        {labourGstAmount(item) > 0 && ` · ${formatINR(labourGstAmount(item))}`}
                      </p>
                    </>
                  )}
                </td>
                <td className="px-3 py-2 text-right font-medium text-slate-800">{formatINR(num(item.totalPrice))}</td>
              </tr>
              {open && (
                <tr className="bg-blue-50/30">
                  <td colSpan={8} className="px-3 pb-3 pt-1 sm:pl-9">
                    <ItemUsage
                      item={item}
                      usage={usage.get(Number(item.masterListId))}
                      towerOpen={openTowers.has(item.id)}
                      onToggleTower={() => toggle(setOpenTowers, item.id)}
                    />
                  </td>
                </tr>
              )}
              </Fragment>
              );
            })}
          </tbody>
          <tfoot className="border-t border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800">
            <tr>
              <td className="px-3 py-2.5" colSpan={3}>
                {items.length} item{items.length === 1 ? '' : 's'}
              </td>
              <td className="px-2 py-2.5 text-right">{formatQty(totalQty)}</td>
              <td colSpan={2} />
              <td className="px-2 py-2.5 text-right">
                {formatINR(items.reduce((sum, item) => sum + num(item.labourInstallationAmount), 0))}
              </td>
              <td className="px-3 py-2.5 text-right">
                {formatINR(items.reduce((sum, item) => sum + num(item.totalPrice), 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {charges.length > 0 && (
        <div className="rounded-lg border border-slate-200 p-3">
          <p className="mb-2 text-xs font-semibold text-slate-700">Other charges</p>
          <ul className="space-y-1 text-[11px]">
            {charges.map((charge) => (
              <li key={charge.id} className="flex justify-between gap-3 text-slate-700">
                <span>{charge.name}</span>
                <span className="font-semibold">{formatINR(num(charge.totalPrice))}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="ml-auto max-w-xs space-y-1 rounded-lg border border-slate-200 p-3 text-xs">
        {[
          ['Sub total', estimation.subTotal],
          ['GST', estimation.gstTotal],
          ['Labour & installation', estimation.labourTotal],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between text-slate-600">
            <span>{label}</span>
            <span>{formatINR(num(value))}</span>
          </div>
        ))}
        <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold text-slate-900">
          <span>Grand total</span>
          <span>{formatINR(num(estimation.grandTotal))}</span>
        </div>
      </div>
    </div>
  );
}

const lineAmounts = (line) => {
  const qty = num(line.quantity);
  const taxable = line.taxableAmount != null ? num(line.taxableAmount) : qty * num(line.unitPrice);
  const gst = line.gstAmount != null ? num(line.gstAmount) : (taxable * num(line.gstRate)) / 100;
  const labour =
    line.labourInstallationAmount != null
      ? num(line.labourInstallationAmount)
      : qty * num(line.labourInstallationCharge);
  const labourGst =
    line.labourInstallationGstAmount != null
      ? num(line.labourInstallationGstAmount)
      : (labour * num(line.labourInstallationGstPercent)) / 100;
  const total = line.totalPrice != null ? num(line.totalPrice) : taxable + gst + labour + labourGst;
  return { taxable, gst, labour, labourGst, total };
};

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const belowHundred = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim());
const belowThousand = (n) =>
  [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : '', belowHundred(n % 100)].filter(Boolean).join(' ');
const integerWords = (value) => {
  if (value === 0) return 'Zero';
  const parts = [];
  let n = value;
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  if (crore) parts.push(`${integerWords(crore)} Crore`);
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (n) parts.push(belowThousand(n));
  return parts.join(' ');
};
const amountInWords = (amount) => {
  const paiseTotal = Math.round(Math.abs(amount) * 100);
  const rupees = Math.floor(paiseTotal / 100);
  const paise = paiseTotal % 100;
  return `${integerWords(rupees)} Rupees${paise ? ` and ${belowHundred(paise)} Paise` : ''} Only`;
};

function SectionCard({ letter, title, note, count, countLabel, total, open, onToggle, children }) {
  return (
    <div className={cn('overflow-hidden rounded-lg border bg-white', open ? 'border-brand-200 shadow-sm' : 'border-slate-200')}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(
          'flex w-full items-center justify-between gap-3 px-3 py-3 text-left transition sm:px-4',
          open ? 'border-b border-slate-200 bg-brand-50/60' : 'hover:bg-slate-50'
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {open ? (
            <ChevronDown size={16} className="shrink-0 text-brand-600" />
          ) : (
            <ChevronRight size={16} className="shrink-0 text-brand-600" />
          )}
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-brand-600 text-[11px] font-bold text-white">
            {letter}
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-slate-800">{title}</span>
            <span className="block text-[10px] text-slate-400">
              {count} {countLabel}
              {count === 1 ? '' : 's'}
              {note ? ` · ${note}` : ''}
            </span>
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[10px] uppercase tracking-wide text-slate-400">Total ({letter})</span>
          <span className="block text-sm font-semibold text-slate-900">{formatINR(total)}</span>
        </span>
      </button>
      {open && <div className="max-h-[340px] overflow-auto">{children}</div>}
    </div>
  );
}

const th = 'sticky top-0 z-10 bg-slate-50 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500 shadow-[inset_0_-1px_0_#e2e8f0]';
const td = 'px-3 py-2 align-top';

function EstimationReview({ estimation, action, statusNote }) {
  // Sections start collapsed so the totals are reachable without scrolling.
  const [openSections, setOpenSections] = useState(() => new Set());
  const toggleSection = (key) =>
    setOpenSections((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const items = estimation.items || [];
  const charges = estimation.otherCharges || [];

  const itemRows = items.map((item) => ({ item, ...lineAmounts(item) }));
  const labourRows = itemRows.filter((row) => row.labour > 0);
  const chargeRows = charges.map((charge) => ({ charge, ...lineAmounts(charge) }));
  const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

  const materialTotal = sum(itemRows, 'taxable');
  const labourTotal = sum(itemRows, 'labour');
  const chargesTaxable = sum(chargeRows, 'taxable');

  // GST breakup by rate (materials, labour & installation, and any charge carrying GST)
  const gstByRate = new Map();
  const addGst = (rate, taxable, gst) => {
    if (!rate) return;
    const entry = gstByRate.get(rate) || { rate, taxable: 0, gst: 0 };
    entry.taxable += taxable;
    entry.gst += gst;
    gstByRate.set(rate, entry);
  };
  [...itemRows.map((row) => [row.item, row]), ...chargeRows.map((row) => [row.charge, row])].forEach(([line, row]) =>
    addGst(num(line.gstRate), row.taxable, row.gst)
  );
  itemRows.forEach((row) => addGst(labourGstRate(row.item), row.labour, row.labourGst));
  const gstRows = [...gstByRate.values()].sort((a, b) => a.rate - b.rate);
  const gstTotal = sum(gstRows, 'gst');

  const computedGrand = materialTotal + gstTotal + labourTotal + chargesTaxable;
  const grandTotal = estimation.grandTotal != null ? num(estimation.grandTotal) : computedGrand;
  const unpriced = items.filter((item) => num(item.unitPrice) <= 0);

  if (!items.length) return <p className="py-6 text-center text-xs text-slate-500">No items in this estimation.</p>;

  const brandModel = (item) =>
    [item.brand || item.masterListItem?.brand, item.modelNumber || item.masterListItem?.modelNumber].filter(Boolean).join(' / ');
  const hsn = (item) => item.hsnCode || item.masterListItem?.hsnCode || '';

  return (
    <div className="space-y-4">
      {/* Action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 text-[11px] text-slate-500">
          {statusNote || 'Review the estimate below before marking it as sent to the client.'}
          {unpriced.length > 0 && (
            <span className="ml-1 text-amber-700">
              {unpriced.length} item{unpriced.length === 1 ? ' has' : 's have'} no unit price yet — set prices in Total quantities.
            </span>
          )}
        </div>
        {action && (
          <div className="flex w-full flex-col items-stretch gap-1 sm:w-auto sm:items-end">
            <button
              type="button"
              onClick={action.onClick}
              disabled={action.busy || Boolean(action.disabledReason)}
              title={action.disabledReason}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {action.busy ? <Loader2 size={14} className="animate-spin" /> : <action.icon size={14} />} {action.label}
            </button>
            {action.disabledReason && <p className="text-[11px] text-amber-700 sm:max-w-xs sm:text-right">{action.disabledReason}</p>}
          </div>
        )}
      </div>

      {/* Estimate document */}
      <div className="mx-auto max-w-5xl overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand-600 px-4 py-4 sm:px-6 sm:py-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-600">Estimate</p>
            <h3 className="mt-1 text-lg font-bold text-slate-900">{estimation.tower?.towerName || 'Tower'}</h3>
            <p className="text-xs text-slate-500">Internal estimation · supply, installation &amp; other charges</p>
          </div>
          <div className="sm:text-right">
            <StatusPill status={STATUS_LABELS[estimation.status] || estimation.status} />
            <p className="mt-2 text-[10px] uppercase tracking-wide text-slate-400">Grand total</p>
            <p className="text-xl font-bold text-slate-900">{formatINR(grandTotal)}</p>
          </div>
        </div>

        {/* Meta */}
        <dl className="grid grid-cols-2 gap-px border-b border-slate-200 bg-slate-200 text-xs sm:grid-cols-4">
          {[
            ['Estimate no.', estimation.estimationCode || '—'],
            ['Version', `v${estimation.version ?? 1}`],
            ['Date', formatDate(estimation.createdAt)],
            [
              estimation.approvedAt ? 'Approved on' : 'Shared on',
              formatDate(estimation.approvedAt || estimation.sentAt),
            ],
          ].map(([label, value]) => (
            <div key={label} className="bg-white px-3 py-2.5 sm:px-4">
              <dt className="text-[10px] uppercase tracking-wide text-slate-400">{label}</dt>
              <dd className="mt-0.5 font-semibold text-slate-800">{value}</dd>
            </div>
          ))}
        </dl>

        {/* Sections A / B / C — collapsible cards */}
        <div className="space-y-3 bg-slate-50/60 px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Estimate breakdown</p>
            <div className="flex gap-3 text-[11px] font-semibold text-brand-600">
              <button type="button" onClick={() => setOpenSections(new Set(['A', 'B', 'C']))} className="hover:underline">
                Expand all
              </button>
              <button type="button" onClick={() => setOpenSections(new Set())} className="hover:underline">
                Collapse all
              </button>
            </div>
          </div>

          {/* A. Material supply */}
          <SectionCard
            letter="A"
            title="Material supply"
            note="excluding GST"
            count={itemRows.length}
            countLabel="item"
            total={materialTotal}
            open={openSections.has('A')}
            onToggle={() => toggleSection('A')}
          >
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr>
                  <th className={cn(th, 'w-10')}>Sr.</th>
                  <th className={th}>Description</th>
                  <th className={cn(th, 'text-right')}>Qty</th>
                  <th className={th}>Unit</th>
                  <th className={cn(th, 'text-right')}>Rate</th>
                  <th className={cn(th, 'text-right')}>GST %</th>
                  <th className={cn(th, 'text-right')}>Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {itemRows.map(({ item, taxable }, index) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className={cn(td, 'text-slate-400')}>{index + 1}</td>
                    <td className={td}>
                      <p className="font-medium text-slate-800">{itemName(item)}</p>
                      <p className="text-[10px] text-slate-400">
                        {[itemCode(item), brandModel(item), hsn(item) && `HSN ${hsn(item)}`].filter(Boolean).join(' · ')}
                      </p>
                    </td>
                    <td className={cn(td, 'text-right font-semibold text-slate-800')}>{formatQty(item.quantity)}</td>
                    <td className={cn(td, 'text-slate-500')}>{itemUnit(item) || '—'}</td>
                    <td className={cn(td, 'text-right', num(item.unitPrice) > 0 ? 'text-slate-700' : 'text-amber-700')}>
                      {formatINR(num(item.unitPrice))}
                    </td>
                    <td className={cn(td, 'text-right text-slate-500')}>{formatQty(item.gstRate)}%</td>
                    <td className={cn(td, 'text-right font-medium text-slate-900')}>{formatINR(taxable)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SectionCard>

          {/* B. Labour & installation */}
          <SectionCard
            letter="B"
            title="Labour & installation"
            note="excluding GST"
            count={labourRows.length}
            countLabel="line"
            total={labourTotal}
            open={openSections.has('B')}
            onToggle={() => toggleSection('B')}
          >
            {labourRows.length ? (
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead>
                  <tr>
                    <th className={cn(th, 'w-10')}>Sr.</th>
                    <th className={th}>Description</th>
                    <th className={cn(th, 'text-right')}>Qty</th>
                    <th className={th}>Unit</th>
                    <th className={cn(th, 'text-right')}>Rate</th>
                    <th className={cn(th, 'text-right')}>GST %</th>
                    <th className={cn(th, 'text-right')}>Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {labourRows.map(({ item, labour }, index) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className={cn(td, 'text-slate-400')}>{index + 1}</td>
                      <td className={cn(td, 'text-slate-800')}>Installation of {itemName(item)}</td>
                      <td className={cn(td, 'text-right font-semibold text-slate-800')}>{formatQty(item.quantity)}</td>
                      <td className={cn(td, 'text-slate-500')}>{itemUnit(item) || '—'}</td>
                      <td className={cn(td, 'text-right text-slate-700')}>{formatINR(num(item.labourInstallationCharge))}</td>
                      <td className={cn(td, 'text-right text-slate-500')}>{formatQty(labourGstRate(item))}%</td>
                      <td className={cn(td, 'text-right font-medium text-slate-900')}>{formatINR(labour)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="px-4 py-3 text-[11px] italic text-slate-400">No labour &amp; installation charges.</p>
            )}
          </SectionCard>

          {/* C. Additional charges */}
          <SectionCard
            letter="C"
            title="Additional charges"
            note="excluding GST"
            count={chargeRows.length}
            countLabel="charge"
            total={chargesTaxable}
            open={openSections.has('C')}
            onToggle={() => toggleSection('C')}
          >
            {chargeRows.length ? (
              <table className="w-full min-w-[360px] text-left text-xs">
                <thead>
                  <tr>
                    <th className={cn(th, 'w-10')}>Sr.</th>
                    <th className={th}>Description</th>
                    <th className={cn(th, 'text-right')}>Amount</th>
                    <th className={cn(th, 'text-right')}>GST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {chargeRows.map(({ charge, taxable, gst }, index) => (
                    <tr key={charge.id} className="hover:bg-slate-50">
                      <td className={cn(td, 'text-slate-400')}>{index + 1}</td>
                      <td className={cn(td, 'text-slate-800')}>{charge.name}</td>
                      <td className={cn(td, 'text-right font-medium text-slate-900')}>{formatINR(taxable)}</td>
                      <td className={cn(td, 'text-right text-slate-600')}>
                        {formatINR(gst)}
                        <span className="block text-[10px] text-slate-400">{formatQty(charge.gstRate)}%</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="px-4 py-3 text-[11px] italic text-slate-400">No additional charges.</p>
            )}
          </SectionCard>
        </div>

        {/* Tax breakup + summary */}
        <div className="grid gap-6 border-t border-slate-200 px-4 py-4 sm:px-6 sm:py-5 md:grid-cols-2">
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">GST breakup</p>
              {gstRows.length ? (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200">
                    <tr>
                      <th className="py-1.5 text-[10px] font-semibold uppercase text-slate-400">Rate</th>
                      <th className="py-1.5 text-right text-[10px] font-semibold uppercase text-slate-400">Taxable value</th>
                      <th className="py-1.5 text-right text-[10px] font-semibold uppercase text-slate-400">GST amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {gstRows.map((row) => (
                      <tr key={row.rate}>
                        <td className="py-1.5 text-slate-700">GST @ {formatQty(row.rate)}%</td>
                        <td className="py-1.5 text-right text-slate-700">{formatINR(row.taxable)}</td>
                        <td className="py-1.5 text-right text-slate-800">{formatINR(row.gst)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-[11px] italic text-slate-400">No GST applicable.</p>
              )}
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Amount in words</p>
              <p className="mt-0.5 text-xs font-medium text-slate-800">{amountInWords(grandTotal)}</p>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            {[
              ['Material supply (A)', materialTotal],
              ['GST (materials, labour & charges)', gstTotal],
              ['Labour & installation (B)', labourTotal],
              ['Additional charges (C)', chargesTaxable],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between text-slate-600">
                <span>{label}</span>
                <span className="font-medium text-slate-800">{formatINR(value)}</span>
              </div>
            ))}
            <div className="mt-2 flex items-center justify-between rounded-lg bg-brand-600 px-3 py-2.5 text-white">
              <span className="text-xs font-semibold uppercase tracking-wide">Grand total</span>
              <span className="text-base font-bold">{formatINR(grandTotal)}</span>
            </div>
            {Math.abs(computedGrand - grandTotal) >= 1 && (
              <p className="text-right text-[10px] text-slate-400">Grand total as saved on the estimation.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


// loadEstimation(id) → { estimation }: another loader than GET /prospectEstimation/getById
// (e.g. the project-scoped one). readOnly: view only, no edit / price / charge / send / approve.
export default function EstimationDetailsView({ estimationId, onBack, loadEstimation, readOnly = false }) {
  const dispatch = useDispatch();
  const notify = (message, type = 'success') => dispatch(showToast({ type, message }));

  const [currentId, setCurrentId] = useState(estimationId);
  const [estimation, setEstimation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [tab, setTab] = useState('floors');

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({});
  const [pickerKey, setPickerKey] = useState(null);
  const [saving, setSaving] = useState(false);
  // Price mode in Total quantities: { [masterListId]: { unitPrice, labourInstallationCharge } } (strings)
  const [priceDraft, setPriceDraft] = useState(null);
  const [addChargeOpen, setAddChargeOpen] = useState(false);

  useEffect(() => setCurrentId(estimationId), [estimationId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    (loadEstimation || ProspectEstimationService.getById)(currentId)
      .then((data) => {
        if (active) setEstimation(data?.estimation || null);
      })
      .catch((loadError) => {
        if (active) setError(getEstimationErrorMessage(loadError, 'Unable to load the estimation.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the loader is fixed for this view
  }, [currentId, reload]);

  const original = useMemo(() => buildDraft(estimation), [estimation]);
  // Internal costing data; local so a charge being added shows before it is saved.
  const [costing, setCosting] = useState(null);
  useEffect(() => setCosting(estimation ? buildCostingData(estimation) : null), [estimation]);
  const costingTotals = useMemo(() => (costing ? buildCostingTotals(costing) : null), [costing]);
  const changes = useMemo(() => (editing ? buildEditPayload(original, draft) : { rooms: [], floors: [] }), [editing, original, draft]);
  const changeCount = changes.rooms.length + changes.floors.length;

  const canEdit =
    !readOnly && Boolean(estimation) && estimation.isLatest !== false && EDITABLE_STATUSES.includes(estimation.status);

  const startEdit = () => {
    setDraft(buildDraft(estimation));
    setTab('floors');
    setEditing(true);
  };

  const cancelEdit = () => {
    if (changeCount && !window.confirm('Discard your changes?')) return;
    setEditing(false);
    setDraft({});
  };

  const saveEdit = async () => {
    const invalid = Object.values(draft).some((lines) => lines.some((line) => num(line.quantity) <= 0));
    if (invalid) {
      notify('Every item needs a quantity greater than 0. Use × to remove an item.', 'error');
      return;
    }
    if (!changeCount) {
      setEditing(false);
      return;
    }

    const payload = {};
    if (changes.rooms.length) payload.rooms = changes.rooms;
    if (changes.floors.length) payload.floors = changes.floors;

    setSaving(true);
    try {
      const result = await ProspectEstimationService.update(estimation.id, payload);
      const saved = result.data?.estimation;
      if (saved) {
        setEstimation(saved);
        if (saved.id !== currentId) setCurrentId(saved.id);
      } else {
        setReload((n) => n + 1);
      }
      setEditing(false);
      setDraft({});
      notify(result.message || 'Estimation updated.');
    } catch (saveError) {
      console.error('Update estimation error:', saveError);
      notify(getEstimationErrorMessage(saveError, 'Unable to update the estimation.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  // ── Prices (PUT /:id/prices) ──
  const priceItems = useMemo(() => (estimation?.items || []).filter((item) => item.masterListId), [estimation]);
  const priceChanges = useMemo(() => {
    if (!priceDraft) return [];
    return priceItems
      .map((item) => {
        const values = priceDraft[item.masterListId] || {};
        const row = { masterListId: Number(item.masterListId) };
        if (values.unitPrice !== '' && num(values.unitPrice) !== num(item.unitPrice)) {
          row.unitPrice = num(values.unitPrice);
        }
        // empty labour charge = 0 (clears the charge copied from the item master)
        if (num(values.labourInstallationCharge) !== num(item.labourInstallationCharge)) {
          row.labourInstallationCharge = num(values.labourInstallationCharge);
        }
        if (num(values.labourInstallationGstPercent) !== labourGstRate(item)) {
          row.labourInstallationGstPercent = num(values.labourInstallationGstPercent);
        }
        return Object.keys(row).length > 1 ? row : null;
      })
      .filter(Boolean);
  }, [priceDraft, priceItems]);

  const startPricing = () => {
    setPriceDraft(
      Object.fromEntries(
        priceItems.map((item) => [
          item.masterListId,
          {
            unitPrice: num(item.unitPrice) ? String(num(item.unitPrice)) : '',
            // Saved charge, else the item master's labour & installation charge by default (user can change it).
            labourInstallationCharge: num(item.labourInstallationCharge)
              ? String(num(item.labourInstallationCharge))
              : num(item.masterListItem?.labourAndInstallationCharges)
                ? String(num(item.masterListItem.labourAndInstallationCharges))
                : '',
            labourInstallationGstPercent: String(labourGstRate(item)),
          },
        ])
      )
    );
  };

  const cancelPricing = () => {
    if (priceChanges.length && !window.confirm('Discard the price changes?')) return;
    setPriceDraft(null);
  };

  const savePrices = async () => {
    const negative = Object.values(priceDraft).some(
      (values) => num(values.unitPrice) < 0 || num(values.labourInstallationCharge) < 0
    );
    if (negative) {
      notify('Prices cannot be negative.', 'error');
      return;
    }
    const badGst = Object.values(priceDraft).some(
      (values) => num(values.labourInstallationGstPercent) < 0 || num(values.labourInstallationGstPercent) > 100
    );
    if (badGst) {
      notify('Labour & installation GST must be between 0 and 100%.', 'error');
      return;
    }
    if (!priceChanges.length) {
      setPriceDraft(null);
      return;
    }

    setSaving(true);
    try {
      const result = await ProspectEstimationService.updatePrices(estimation.id, priceChanges);
      const saved = result.data?.estimation;
      if (saved) {
        setEstimation(saved);
        if (saved.id !== currentId) setCurrentId(saved.id);
      } else {
        setReload((n) => n + 1);
      }
      setPriceDraft(null);
      notify(result.message || 'Prices saved.');
    } catch (saveError) {
      console.error('Save estimation prices error:', saveError);
      notify(getEstimationErrorMessage(saveError, 'Unable to save prices.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const pricing = priceDraft
    ? {
        values: priceDraft,
        setValue: (masterListId, field, value) =>
          setPriceDraft((current) => ({
            ...current,
            [masterListId]: { ...(current[masterListId] || {}), [field]: value },
          })),
      }
    : null;

  const priceToolbar = priceDraft ? (
    <>
      <span className="text-[11px] text-slate-500">
        {priceChanges.length ? `${priceChanges.length} item${priceChanges.length === 1 ? '' : 's'} changed` : 'Unit price and labour & installation charge per unit'}
      </span>
      <button
        type="button"
        onClick={cancelPricing}
        disabled={saving}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={savePrices}
        disabled={saving || !priceChanges.length}
        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Save prices
      </button>
    </>
  ) : canEdit ? (
    <>
      {priceItems.length > 0 && (
        <button
          type="button"
          onClick={startPricing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
        >
          <IndianRupee size={13} /> Price
        </button>
      )}
      <button
        type="button"
        onClick={() => setAddChargeOpen(true)}
        className="inline-flex items-center gap-1 rounded-lg border border-dashed border-brand-400 px-3 py-1.5 text-xs font-semibold text-brand-600 hover:bg-blue-50"
      >
        <Plus size={13} /> Additional charge
      </button>
    </>
  ) : null;

  // ── Other charges (POST / PUT / DELETE /:id/charges) ──
  // Each call returns the whole estimation; errors are re-thrown for InternalCostingStep to show.
  const applySaved = (result) => {
    const saved = result.data?.estimation;
    if (saved) {
      setEstimation(saved);
      if (saved.id !== currentId) setCurrentId(saved.id);
    } else {
      setReload((n) => n + 1);
    }
    notify(result.message || 'Saved.');
  };

  const chargeApi = {
    save: async (charge, isNew) => {
      // GST % is optional (0 by default); the backend adds it to the GST and grand totals.
      const body = { name: charge.name, unitPrice: num(charge.amount), quantity: 1, gstRate: num(charge.gstRate) };
      try {
        const result = isNew || !charge.serverId
          ? await ProspectEstimationService.addCharges(estimation.id, [body])
          : await ProspectEstimationService.updateCharge(estimation.id, charge.serverId, body);
        applySaved(result);
      } catch (error) {
        throw new Error(getEstimationErrorMessage(error, 'Unable to save the charge.'));
      }
    },
    remove: async (charge) => {
      try {
        applySaved(await ProspectEstimationService.deleteCharge(estimation.id, charge.serverId));
      } catch (error) {
        throw new Error(getEstimationErrorMessage(error, 'Unable to delete the charge.'));
      }
    },
  };

  // ── Mark as sent to client (DRAFT → SENT) / Approve (SENT → APPROVED) ──
  const [statusSaving, setStatusSaving] = useState(false);
  // Mark as sent opens a confirmation modal that also lists items still missing a price.
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const confirmSend = async () => {
    const result = await ProspectEstimationService.send(estimation.id);
    applySaved(result);
    notify('Estimation marked as sent to the client.');
  };
  const changeStatus = async (kind) => {
    if (kind === 'send') {
      setSendModalOpen(true);
      return;
    }
    if (!window.confirm('Approve this estimation? Approved estimations cannot be changed.')) return;
    setStatusSaving(true);
    try {
      const result = await ProspectEstimationService.approve(estimation.id);
      applySaved(result);
    } catch (statusError) {
      console.error(`Estimation ${kind} error:`, statusError);
      notify(
        getEstimationErrorMessage(
          statusError,
          kind === 'send' ? 'Unable to mark the estimation as sent.' : 'Unable to approve the estimation.'
        ),
        'error'
      );
    } finally {
      setStatusSaving(false);
    }
  };

  const isLatest = estimation?.isLatest !== false;
  const unpricedCount = (estimation?.items || []).filter((item) => num(item.unitPrice) <= 0).length;
  const finalAction = !estimation || !isLatest || readOnly
    ? null
    : estimation.status === 'DRAFT'
      ? {
          label: 'Mark as sent to client',
          icon: Send,
          busy: statusSaving,
          onClick: () => changeStatus('send'),
        }
      : estimation.status === 'SENT'
        ? { label: 'Approve estimation', icon: CheckCircle2, busy: statusSaving, onClick: () => changeStatus('approve') }
        : null;
  const finalStatusNote = !estimation
    ? ''
    : readOnly
      ? `${STATUS_LABELS[estimation.status] || estimation.status} estimation, shown read-only.`
    : !isLatest
      ? 'This is an older version. Open the latest version to mark it as sent or approve it.'
      : estimation.status === 'APPROVED'
        ? 'This estimation is approved.'
        : estimation.status === 'REJECTED'
          ? `This estimation was rejected${estimation.rejectedReason ? `: ${estimation.rejectedReason}` : ''}. Editing it creates a new version you can send again.`
          : estimation.status === 'SENT'
            ? 'Sent to the client and waiting for approval.'
            : unpricedCount
              ? `${unpricedCount} item${unpricedCount === 1 ? '' : 's'} still need a unit price before this can be marked as sent.`
              : '';

  const handleBack = () => {
    if (editing && changeCount && !window.confirm('Discard your changes?')) return;
    if (priceDraft && priceChanges.length && !window.confirm('Discard the price changes?')) return;
    onBack();
  };

  const edit = editing
    ? {
        lines: (key) => draft[key] || [],
        setLines: (key, lines) => setDraft((current) => ({ ...current, [key]: lines })),
        openPicker: setPickerKey,
      }
    : null;

  const addPickedItems = (picked) => {
    setDraft((current) => {
      const lines = current[pickerKey] || [];
      const added = picked
        .filter((item) => !lines.some((line) => line.masterListId === Number(item.id)))
        .map((item) => ({
          masterListId: Number(item.id),
          quantity: '1',
          name: item.productName || `Item #${item.id}`,
          code: item.itemCode || '',
          unit: item.unit || '',
        }));
      return { ...current, [pickerKey]: [...lines, ...added] };
    });
    setPickerKey(null);
  };

  const toolbar = editing ? (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[11px] text-slate-500">
        {changeCount ? `${changeCount} room/floor${changeCount === 1 ? '' : 's'} changed` : 'No changes yet'}
      </span>
      <button
        type="button"
        onClick={cancelEdit}
        disabled={saving}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={saveEdit}
        disabled={saving || !changeCount}
        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Save changes
      </button>
    </div>
  ) : canEdit ? (
    <button
      type="button"
      onClick={startEdit}
      className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
    >
      <Pencil size={13} /> Edit
    </button>
  ) : (
    <span className="text-[11px] text-slate-400">
      {readOnly
        ? 'Read-only'
        : estimation?.status === 'APPROVED'
          ? 'Approved estimations cannot be edited'
          : 'Only the latest version can be edited'}
    </span>
  );

  const floors = estimation?.tower?.towerFloors || [];
  const totalQty = (estimation?.items || []).reduce((sum, item) => sum + num(item.quantity), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-2">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Back to estimations"
          className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50"
        >
          <ArrowLeft size={16} />
        </button>
        {estimation ? (
          <div className="flex min-w-0 flex-col md:flex-row flex-wrap items-center gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">{estimation.estimationCode}</h2>
              <span className="text-xs text-slate-500">
                v{estimation.version} · {formatDate(estimation.createdAt)}
              </span>
              <StatusPill status={STATUS_LABELS[estimation.status] || estimation.status} />
              {!readOnly && (estimation.status === 'SENT' || estimation.status === 'REJECTED') ? (
                <span className="text-[11px] text-slate-400">Saving changes creates a new version</span>
              ) : null}
            </div>
            {/* Tower of this estimation, highlighted on the right */}
            <div className="ml-auto inline-flex items-center gap-2.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand-600 text-white">
                <Building2 size={16} />
              </span>
              <span className="leading-tight">
                <span className="block text-sm font-bold text-slate-900">{estimation.tower?.towerName || 'Tower'}</span>
              </span>
            </div>
          </div>
        ) : (
          <h2 className="text-base font-semibold text-slate-900">Estimation</h2>
        )}
      </div>

      {loading && !estimation ? (
        <p className="py-10 text-center text-xs text-slate-500">Loading estimation…</p>
      ) : error ? (
        <div className="py-10 text-center text-xs text-red-600">
          {error}
          <button type="button" onClick={() => setReload((n) => n + 1)} className="ml-2 font-semibold text-brand-600 hover:underline">
            Try again
          </button>
        </div>
      ) 
      : estimation ? (
        <>

          <Card
            bodyClassName="p-3 sm:p-4"
            title={
              <span className=" flex max-w-full gap-1 overflow-x-auto px-1 pb-0.5">
                {TABS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    disabled={(editing && item.key !== 'floors') || (Boolean(priceDraft) && item.key !== 'quantities')}
                    title={
                      (editing && item.key !== 'floors') || (priceDraft && item.key !== 'quantities')
                        ? 'Save or cancel your changes first'
                        : undefined
                    }
                    className={cn(
                      'shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
                      tab === item.key ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-white'
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </span>
            }
          >
            {tab === 'floors' && (
              <FloorConfiguration key={estimation.id} estimation={estimation} edit={edit} toolbar={toolbar} />
            )}
            {tab === 'quantities' && <TotalQuantities estimation={estimation} pricing={pricing} toolbar={priceToolbar} />}
            {tab === 'costing' && costing && costingTotals && (
              <>
                {!canEdit && (
                  <p className="mb-3 text-[11px] text-slate-400">
                    {readOnly
                      ? 'Read-only.'
                      : estimation.status === 'APPROVED'
                      ? 'Approved estimations cannot be changed.'
                      : 'Only the latest version can be changed.'}
                  </p>
                )}
                <InternalCostingStep
                  key={estimation.id}
                  estimation={costing}
                  totals={costingTotals}
                  gstOnLabour={false}
                  chargesOnly
                  onChange={canEdit ? setCosting : undefined}
                  notify={notify}
                  chargeApi={canEdit ? chargeApi : undefined}
                />
              </>
            )}
            {tab === 'review' && (
              <EstimationReview estimation={estimation} action={finalAction} statusNote={finalStatusNote} />
            )}
          </Card>
        </>
      ) 
      : null}

      <ChargeModal
        open={addChargeOpen}
        onSave={(charge) => chargeApi.save(charge, true)}
        onClose={() => setAddChargeOpen(false)}
      />
      <MarkAsSentModal
        open={sendModalOpen}
        estimation={estimation}
        onConfirm={confirmSend}
        onClose={() => setSendModalOpen(false)}
      />

      <ItemPickerModal
        open={Boolean(pickerKey)}
        existingIds={(draft[pickerKey] || []).map((line) => line.masterListId)}
        onAdd={addPickedItems}
        onClose={() => setPickerKey(null)}
      />
    </div>
  );
}
