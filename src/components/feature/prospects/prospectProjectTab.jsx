
import { Fragment, useState } from "react";
import { ChevronDown, Building2, Layers3, Plus, X } from "lucide-react";
import TowerBuildingSection from "../../../models/prospect/TowerBuildingSection";
import { useDispatch } from "react-redux";
import { showToast } from "@/store/slices/uiSlice";
import ProspectService from "@/services/prospectService";
import { isUpperFloorRecord, lowerFloorsSummary, validateTowerFloors } from "@/utils/towerFloors";

const formatValue = (value) => {
  if (value === undefined || value === null || value === "") {
    return "—";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (typeof File !== "undefined" && value instanceof File) {
    return value.name;
  }

  if (Array.isArray(value)) {
    return value.length
      ? value.map((item) => formatValue(item)).join(", ")
      : "—";
  }

  if (typeof value === "object") {
    return (
      value.name ||
      value.label ||
      value.employeeName ||
      value.originalName ||
      value.fileName ||
      "—"
    );
  }

  return String(value);
};


const DetailCard = ({ title, subtitle, fields }) => {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
      <div className="border-b border-slate-300 bg-slate-100 px-4 py-3.5">
        <h3 className="text-sm font-semibold text-slate-800">
          {title}
        </h3>

        {subtitle && (
          <p className="mt-1 text-[11px] text-slate-500">
            {subtitle}
          </p>
        )}
      </div>
        {/* ${index % 2 === 0 ? "sm:bg-slate-50/60" : "sm:bg-white"} */}
      <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0 
       sm:gap-x-6 sm:px-4">
        {fields.map((field, index) => (
          <div
            key={field.key}
            className={`grid min-w-0 grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] items-start gap-3 px-4 py-3 sm:px-2 
      
            ${field.fullWidth ? "sm:col-span-2" : ""}`}
          >
            <p className="text-[11px] font-semibold text-slate-500 sm:text-xs">
              {field.label}
            </p>

            <p className="break-words text-right text-xs font-semibold leading-relaxed text-slate-800 sm:text-left">
              {formatValue(field.value)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
};

/* ---------------- Floor & flat details ---------------- */


const FLOOR_TYPE_STYLES = {
  BASEMENT: "bg-slate-200 text-slate-700",
  GROUND: "bg-emerald-50 text-emerald-700",
  PODIUM: "bg-slate-100 text-slate-700",
  REFUGE: "bg-amber-50 text-amber-800",
  TERRACE: "bg-sky-50 text-sky-700",
  MEZZANINE: "bg-violet-50 text-violet-700",
  COMMERCIAL: "bg-orange-50 text-orange-700",
};

const LAYOUT_STYLES = {
  COMBINED: { label: "Jodi", className: "bg-amber-50 text-amber-800 border-amber-200" },
  MULTI_LEVEL: { label: "Multi-level", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

const UNIT_STATUS_STYLES = {
  PLANNED: "bg-blue-50 text-blue-700",
  ACTIVE: "bg-green-50 text-green-700",
  CANCELLED: "bg-red-50 text-red-700",
  MERGED: "bg-slate-100 text-slate-500",
};

// "carpetArea" -> "Carpet Area"
const humanizeKey = (key) =>
  String(key)
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (char) => char.toUpperCase());

const parseMeta = (meta) => {
  if (!meta) return {};
  if (typeof meta === "string") {
    try {
      const parsed = JSON.parse(meta);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof meta === "object" && !Array.isArray(meta) ? meta : {};
};

const formatMetaValue = (value) => {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value && typeof value === "object") return JSON.stringify(value);
  return formatValue(value);
};

const floorDisplayName = (floor) => {
  const label = floor.floorLabel ?? floor.floorNo;
  return /^\d+$/.test(String(label)) ? `Floor ${label}` : String(label ?? "—");
};

const unitTypeName = (unitType = {}) => unitType.name || unitType.code || "Unit";

// "2× 2 BHK, 1× Jodi 4 BHK (2+2)" from the backend summary (or the units).
const floorTypeSummary = (floor) => {
  const byType = (floor.unitSummary?.byType || []).filter(
    (item) => item && typeof item === "object"
  );
  if (byType.length) {
    return byType.map((item) => `${item.count}× ${item.name || item.code}`).join(", ");
  }
  const counts = new Map();
  (floor.units || [])
    .filter((unit) => ["PLANNED", "ACTIVE"].includes(unit.status))
    .forEach((unit) => {
      const name = unitTypeName(unit.unitType);
      counts.set(name, (counts.get(name) || 0) + 1);
    });
  return [...counts].map(([name, count]) => `${count}× ${name}`).join(", ");
};

const floorTotalUnits = (floor) =>
  floor.unitSummary?.totalUnits ??
  (floor.units || []).filter((unit) => ["PLANNED", "ACTIVE"].includes(unit.status)).length;

const MetaChips = ({ meta }) => {
  const entries = Object.entries(parseMeta(meta));
  if (!entries.length) return <span className="text-slate-400">—</span>;

  return (
    <div className="flex flex-wrap gap-1">
      {entries.map(([key, value]) => (
        <span
          key={key}
          className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-700"
        >
          <span className="text-slate-500">{humanizeKey(key)}:</span>{" "}
          <span className="font-semibold">{formatMetaValue(value)}</span>
        </span>
      ))}
    </div>
  );
};

const UnitLevels = ({ unit }) => {
  const levels = [...(unit.levels || [])].sort(
    (a, b) => Number(a.levelNo) - Number(b.levelNo)
  );
  if (!levels.length) return null;

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-emerald-800">
      {levels.map((level, index) => (
        <span key={level.id || index} className="inline-flex items-center gap-1">
          {index > 0 && <span className="text-emerald-400">→</span>}
          <span className="rounded bg-emerald-50 px-1.5 py-0.5">
            L{level.levelNo}: {level.floor?.floorLabel ?? "—"}
            {level.carpetArea != null && ` · ${Number(level.carpetArea)} sq.ft`}
          </span>
        </span>
      ))}
    </div>
  );
};

const sortRooms = (rooms = []) =>
  [...rooms].sort(
    (a, b) =>
      (Number(a.levelNo) || 1) - (Number(b.levelNo) || 1) ||
      (a.sortOrder || 0) - (b.sortOrder || 0)
  );

const roomTypeLabel = (room) => room.roomType?.name || "Room";

// "2 Bedroom · 1 Hall · 1 Kitchen" (uses the backend's roomSummary when sent)
const roomCountsText = (unit) => {
  const summary =
    unit.roomSummary && typeof unit.roomSummary === "object"
      ? unit.roomSummary
      : (unit.rooms || []).reduce((counts, room) => {
          const name = roomTypeLabel(room);
          counts[name] = (counts[name] || 0) + 1;
          return counts;
        }, {});
  return Object.entries(summary)
    .map(([name, count]) => `${count} ${name}`)
    .join(" · ");
};

// Rooms of one flat, grouped by level for duplex / triplex flats.
const FlatRooms = ({ unit }) => {
  const rooms = sortRooms(unit.rooms || []);
  const isMultiLevel = (Number(unit.unitType?.levels) || 1) > 1;

  if (!rooms.length) {
    return <p className="text-[11px] text-slate-500">No rooms configured for this flat.</p>;
  }

  const levelFloor = (levelNo) =>
    (unit.levels || []).find((level) => Number(level.levelNo) === Number(levelNo));

  const groups = isMultiLevel
    ? [...new Set(rooms.map((room) => Number(room.levelNo) || 1))].map((levelNo) => ({
        levelNo,
        rooms: rooms.filter((room) => (Number(room.levelNo) || 1) === levelNo),
      }))
    : [{ levelNo: null, rooms }];

  return (
    <div className="space-y-3">
      {groups.map((group) => {
        const level = group.levelNo ? levelFloor(group.levelNo) : null;
        return (
          <div key={group.levelNo ?? "all"}>
            {group.levelNo && (
              <p className="mb-1.5 text-[11px] font-semibold text-emerald-800">
                Level {group.levelNo}
                {level?.floor?.floorLabel != null && ` · Floor ${level.floor.floorLabel}`}
                {level?.carpetArea != null && ` · ${Number(level.carpetArea)} sq.ft`}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {group.rooms.map((room, index) => (
                <div
                  key={room.id ?? index}
                  className="rounded-lg border border-indigo-100 bg-white px-3 py-2"
                >
                  <p className="text-xs font-semibold text-slate-800">
                    {room.name || roomTypeLabel(room)}
                  </p>
                  <p className="text-[10px] text-indigo-600">{roomTypeLabel(room)}</p>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const FlatsTable = ({ units }) => {
  const [openUnitId, setOpenUnitId] = useState(null);

  // MERGED originals are shown under their Jodi ("Merged from").
  const visibleUnits = [...units]
    .filter((unit) => unit.status !== "MERGED")
    .sort((a, b) => Number(a.positionNo) - Number(b.positionNo));

  if (!visibleUnits.length) {
    return <p className="px-4 py-4 text-xs text-slate-500">No flats on this floor.</p>;
  }

  const COLUMN_COUNT = 5;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
            <th className="w-8 px-2 py-2.5" aria-label="Open rooms"></th>
            <th className="px-4 py-2.5 font-semibold">Unit No</th>
            <th className="px-4 py-2.5 font-semibold">Unit Type</th>
            <th className="px-4 py-2.5 font-semibold">Position</th>
            {/* <th className="px-4 py-2.5 font-semibold">Status</th> */}
            <th className="px-4 py-2.5 font-semibold">Rooms</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {visibleUnits.map((unit) => {
            const layout = LAYOUT_STYLES[unit.unitType?.layoutKind];
            const span = Number(unit.positionSpan) || 1;
            const position = Number(unit.positionNo) || 0;
            const isOpen = openUnitId === unit.id;
            const roomCount = (unit.rooms || []).length;
            const toggle = () => setOpenUnitId((current) => (current === unit.id ? null : unit.id));

            return (
              <Fragment key={unit.id}>
                <tr
                  onClick={toggle}
                  className={`cursor-pointer align-top transition-colors ${
                    isOpen ? "bg-indigo-50/60" : "hover:bg-slate-50"
                  }`}
                >
                  <td className="px-2 py-3">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        toggle();
                      }}
                      aria-expanded={isOpen}
                      aria-label={`${isOpen ? "Hide" : "Show"} rooms of ${unit.unitNo || "flat"}`}
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:bg-slate-200"
                    >
                      <ChevronDown
                        size={14}
                        className={`transition-transform duration-200 ${isOpen ? "" : "-rotate-90"}`}
                      />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-sm font-bold text-slate-800">
                    {unit.unitNo || "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-800">
                        {unitTypeName(unit.unitType)}
                      </span>
                      {unit.unitType?.category && (
                        <span className="text-[10px] text-slate-500">
                          {unit.unitType.category}
                        </span>
                      )}
                      {layout && (
                        <span className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${layout.className}`}>
                          {layout.label}
                        </span>
                      )}
                    </div>
                    <UnitLevels unit={unit} />
                    {unit.mergedFrom?.length > 0 && (
                      <p className="mt-1 text-[10px] text-amber-800">
                        Merged from {unit.mergedFrom.map((item) => item.unitNo).join(", ")}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {span > 1 ? `${position}–${position + span - 1}` : position || "—"}
                    {span > 1 && (
                      <span className="ml-1 text-[10px] text-slate-500">(span {span})</span>
                    )}
                  </td>
                  {/* <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        UNIT_STATUS_STYLES[unit.status] || "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {formatValue(unit.status)}
                    </span>
                  </td> */}
                  <td className="px-4 py-3">
                    {roomCount ? (
                      <>
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                          {roomCount} room{roomCount > 1 ? "s" : ""}
                        </span>
                        <p className="mt-1 text-[10px] text-slate-500">{roomCountsText(unit)}</p>
                      </>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>

                {isOpen && (
                  <tr className="bg-indigo-50/40">
                    <td colSpan={COLUMN_COUNT} className="px-4 pb-4 pt-1">
                      <div className="space-y-3 rounded-lg border border-indigo-100 bg-indigo-50/50 p-3">
                        <div>
                          <p className="mb-2 text-[11px] font-semibold text-slate-700">
                            Rooms of {unit.unitNo || "this flat"}
                          </p>
                          <FlatRooms unit={unit} />
                        </div>
                        <div>
                          <p className="mb-1.5 text-[11px] font-semibold text-slate-700">
                            Extra Info
                          </p>
                          <MetaChips meta={unit.meta} />
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

// Upper levels of multi-level units entered on a lower floor (e.g. duplex level 2).
const UpperLevels = ({ unitLevels = [] }) => {
  if (!unitLevels.length) return null;

  return (
    <div className="border-t border-slate-100 bg-emerald-50/40 px-4 py-3">
      <p className="mb-2 text-[11px] font-semibold text-emerald-800">
        Upper levels of units from floors below
      </p>
      <div className="flex flex-wrap gap-2">
        {unitLevels.map((level) => (
          <span
            key={level.id}
            className="rounded-md border border-emerald-200 bg-white px-2 py-1 text-[11px] text-slate-700"
          >
            <span className="font-semibold">{level.unit?.unitNo || "—"}</span>
            {" · "}
            {unitTypeName(level.unit?.unitType)} · Level {level.levelNo}
            {level.carpetArea != null && ` · ${Number(level.carpetArea)} sq.ft`}
          </span>
        ))}
      </div>
    </div>
  );
};

const FloorCard = ({ floor, expanded, onToggle }) => {
  const [flatsOpen, setFlatsOpen] = useState(true);
  const totalUnits = floorTotalUnits(floor);
  const typeSummary = floorTypeSummary(floor);
  const upperLevels = floor.unitLevels || [];
  const flatsCount = (floor.units || []).filter((unit) => unit.status !== "MERGED").length;

  return (
    <div
      className={`overflow-hidden rounded-lg border bg-white transition ${
        expanded ? "border-blue-400 shadow-sm" : "border-slate-200"
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-slate-50"
      >
        <ChevronDown
          size={16}
          className={`shrink-0 text-slate-500 transition-transform duration-200 ${
            expanded ? "" : "-rotate-90"
          }`}
        />
        <span className="text-sm font-semibold text-slate-800">
          {floorDisplayName(floor)}
        </span>
        <span
          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
            FLOOR_TYPE_STYLES[floor.floorType] || "bg-blue-50 text-blue-700"
          }`}
        >
          {formatValue(floor.floorType)}
        </span>
        <span className="min-w-0 flex-1 truncate text-[11px] text-slate-500">
          {totalUnits
            ? `${totalUnits} unit${totalUnits > 1 ? "s" : ""} · ${typeSummary}`
            : "No units"}
          {upperLevels.length > 0 &&
            ` · +${upperLevels.length} upper level${upperLevels.length > 1 ? "s" : ""}`}
        </span>
        {floor.remarks && (
          <span className="hidden max-w-[220px] truncate text-[11px] italic text-slate-500 md:inline">
            {floor.remarks}
          </span>
        )}
      </button>

      {expanded && (
        <div className="border-t border-slate-200">
          <div className="grid grid-cols-2 gap-3 bg-slate-50/60 px-4 py-3 text-[11px] sm:grid-cols-4">
            <div>
              <p className="text-slate-500">Floor Label</p>
              <p className="font-semibold text-slate-800">{formatValue(floor.floorLabel)}</p>
            </div>
            <div>
              <p className="text-slate-500">Floor No</p>
              <p className="font-semibold text-slate-800">{formatValue(floor.floorNo)}</p>
            </div>
            {/* <div>
              <p className="text-slate-500">Entry Mode</p>
              <p className="font-semibold text-slate-800">{formatValue(floor.entryMode)}</p>
            </div> */}
            <div>
              <p className="text-slate-500">Remarks</p>
              <p className="font-semibold text-slate-800">{formatValue(floor.remarks)}</p>
            </div>
          </div>

          <div className="border-t border-slate-200">
            <button
              type="button"
              onClick={() => setFlatsOpen((previous) => !previous)}
              aria-expanded={flatsOpen}
              className="flex w-full items-center gap-2 bg-white px-4 py-2.5 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ChevronDown
                size={14}
                className={`text-slate-500 transition-transform duration-200 ${
                  flatsOpen ? "" : "-rotate-90"
                }`}
              />
              Flats on this floor
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                {flatsCount}
              </span>
            </button>

            {flatsOpen && (
              <div className="border-t border-slate-100">
                <FlatsTable units={floor.units || []} />
                <UpperLevels unitLevels={upperLevels} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const FloorRecords = ({ floors = [] }) => {
  const [openFloors, setOpenFloors] = useState(() => new Set());

  // Top floor first, basements last — like the building itself.
  const sortedFloors = [...floors].sort(
    (a, b) => Number(b.floorNo) - Number(a.floorNo)
  );

  if (!sortedFloors.length) {
    return (
      <p className="py-5 text-center text-xs text-slate-500">
        No floor details available.
      </p>
    );
  }

  const floorKey = (floor, index) => floor.id ?? `floor-${index}`;

  const toggleFloor = (key) =>
    setOpenFloors((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const allOpen = sortedFloors.every((floor, index) => openFloors.has(floorKey(floor, index)));

  return (
    <div className="space-y-2 p-3">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() =>
            setOpenFloors(
              allOpen ? new Set() : new Set(sortedFloors.map((floor, index) => floorKey(floor, index)))
            )
          }
          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-50"
        >
          {allOpen ? "Collapse all" : "Expand all"}
        </button>
      </div>

      {sortedFloors.map((floor, index) => {
        const key = floorKey(floor, index);
        // line between the upper floors and the basement / ground / lower floors (podium, stilt ...)
        const isStructural = !isUpperFloorRecord(floor);
        const nextFloor = sortedFloors[index + 1];
        const groundLine = !isStructural && nextFloor && !isUpperFloorRecord(nextFloor);

        return (
          <div key={key}>
            <FloorCard
              floor={floor}
              expanded={openFloors.has(key)}
              onToggle={() => toggleFloor(key)}
            />
            {groundLine && (
              <div className="my-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                <span className="h-px flex-1 bg-slate-300" />
                Structural floors
                <span className="h-px flex-1 bg-slate-300" />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

// Unit counts by type for the whole tower.
const TowerUnitSummary = ({ summary }) => {
  const byType = (summary?.byType || []).filter((item) => item && typeof item === "object");
  if (!summary?.totalUnits) return null;

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-100 px-4 py-3">
        <h5 className="text-xs font-semibold text-slate-800">Unit Summary</h5>
        <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700">
          {summary.totalUnits} Units
        </span>
        {Object.entries(summary.byCategory || {}).map(([category, count]) => (
          <span
            key={category}
            className="rounded-full bg-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-700"
          >
            {category}: {count}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 p-4">
        {byType.map((item) => (
          <div
            key={item.unitTypeId}
            className="min-w-[120px] rounded-lg border border-slate-200 px-3 py-2"
          >
            <p className="text-lg font-bold leading-tight text-slate-800">{item.count}</p>
            <p className="text-[11px] font-semibold text-slate-700">{item.name || item.code}</p>
            <p className="text-[10px] text-slate-500">
              {[item.category, LAYOUT_STYLES[item.layoutKind]?.label].filter(Boolean).join(" · ")}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
};


const TowerCard = ({ tower, index }) => {
  const [expanded, setExpanded] = useState(false);

  const floorRecords = tower.floorRecords || [];
  const totalUnits = tower.unitSummary?.totalUnits ?? 0;
  const toNumberOrBlank = (value) =>
    value === null || value === undefined || value === "" ? "" : Number(value);

  const towerFields = [
    { key: "towerName", label: "Tower Name", value: tower.towerName },
    { key: "occupancy", label: "Occupancy", value: tower.occupancyMaster?.name || tower.occupancy },
    { key: "status", label: "Tower Status", value: tower.statusMaster?.name || tower.status },
    { key: "heightM", label: "Height (Meters)", value: toNumberOrBlank(tower.heightM) },
    { key: "floors", label: "Floors Above Ground", value: tower.floors },
    { key: "basements", label: "Basements", value: tower.basements },
    // "Stilt × 1, Podium × 3" (older data without lowerFloors: the podium count)
    {
      key: "lowerFloors",
      label: "Lower Floors",
      value: Array.isArray(tower.lowerFloors)
        ? lowerFloorsSummary(tower.lowerFloors)
        : tower.podiums
          ? `Podium × ${tower.podiums}`
          : "",
    },
    { key: "floorCount", label: "Floor Records", value: floorRecords.length },
    { key: "totalUnits", label: "Total Units", value: totalUnits },
  ];

  return (
    <section className={`overflow-hidden rounded-xl border bg-white shadow-sm
    ${expanded  ? "border-blue-500" : "border-slate-200"}`}>


      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
            <Building2 size={18} />
          </div>

          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-slate-800">
              {tower.towerName || `Tower ${index + 1}`}
            </h4>

            <p className="mt-1 text-[11px] text-slate-500">
              {formatValue(tower.occupancyMaster?.name || tower.occupancy)} ·{" "}
              {floorRecords.length} Floors · {totalUnits} Units
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {tower.convertedProject && (
            <span
              title="This tower is converted to a project and is read-only"
              className="inline-flex whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700"
            >
              Project {tower.convertedProject.code}
            </span>
          )}
          <span className="hidden rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-700 sm:inline-flex border border-blue-300">
            {formatValue(tower.statusMaster?.name || tower.status)}
          </span>

          <ChevronDown
            size={18}
            className={`text-slate-500 transition-transform duration-200 ${
              expanded ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>


      {expanded && (
        <div className="space-y-4 border-t border-slate-200 bg-slate-50/50 p-4">

          <DetailCard
            title="Tower Information"
            fields={towerFields}
          />
          <TowerUnitSummary summary={tower.unitSummary} />
          {/* Floor Details */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-100 px-4 py-3">
              <Layers3 size={16} className="text-blue-700" />

              <h5 className="text-xs font-semibold text-slate-800">
                Floor-wise Details
              </h5>

              <span className="ml-auto rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700">
                {floorRecords.length} Floors
              </span>
            </div>

            <FloorRecords floors={floorRecords} />
          </section>
        </div>
      )}
    </section>
  );
};


export default function ProspectProspectTab({ prospect = {} }) {

  const dispatch = useDispatch();
  const [showTowerModal, setShowTowerModal] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [isAddingTower, setIsAddingTower] = useState(false);
  const [towerOverrides, setTowerOverrides] = useState({});
  const [towerBuildings, setTowerBuildings] = useState([]);
  
  const projects = Array.isArray(prospect.project)
    ? prospect.project
    : prospect.project
      ? [prospect.project]
      : prospect.towers
        ? [prospect]
        : [];

  const handleAddTowers = async () => {
    const projectId = selectedProjectId;
    if (!projectId) {
      dispatch(showToast({
        type: "error",
        message: "Project ID is missing. Unable to add towers.",
      }));
      return;
    }

    const floorError = validateTowerFloors(towerBuildings);
    if (floorError) {
      dispatch(showToast({ type: "error", message: floorError }));
      return;
    }

    try {
      setIsAddingTower(true);
      await ProspectService.addTowersToProject(
        projectId,
        towerBuildings
      );

      setShowTowerModal(false);
      setTowerBuildings([]);
      setSelectedProjectId(null);
      dispatch(showToast({
        type: "success",
        message: "Tower added successfully.",
      }));

      if (prospect.id) {
        try {
          const refreshedProspect = await ProspectService.getProspectById(
            prospect.id
          );
          const refreshedProjects = Array.isArray(refreshedProspect.project)
            ? refreshedProspect.project
            : refreshedProspect.project
              ? [refreshedProspect.project]
              : [];
          const refreshedProject = refreshedProjects.find(
            (project) => String(project.id) === String(projectId)
          );

          if (!refreshedProject) {
            throw new Error("The updated project was not returned.");
          }

          setTowerOverrides((previous) => ({
            ...previous,
            [projectId]: refreshedProject.towers || [],
          }));
        } catch (refreshError) {
          dispatch(showToast({
            type: "error",
            message:
              refreshError.response?.data?.message ||
              refreshError.message ||
              "Tower was added, but project details could not be refreshed.",
          }));
        }
      }
    } catch (requestError) {
      dispatch(showToast({
        type: "error",
        message:
          requestError.response?.data?.message ||
          requestError.message ||
          "Unable to add towers.",
      }));
    } finally {
      setIsAddingTower(false);
    }
  };

  return (
    <>
    <div className="space-y-5">

      {projects.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No project details available.
        </div>
      ) : (
        projects.map((project, projectIndex) => {

          const projectFields = [
            {
              key: "projectName",
              label: "Legal Entity Name",
              value: project.projectName,
            },
            {
              key: "projectType",
              label: "Entity Type",
              value: project.projectType,
            },
            {
              key: "projectStatus",
              label: "Project Status",
              value: project.projectStatus,
            },
            {
              key: "contactPerson",
              label: "Contact Person",
              value: project.contactPerson,
            },
            {
              key: "email",
              label: "Email",
              value: project.email,
            },
            {
              key: "mobile",
              label: "Mobile Number",
              value: project.mobile,
            },
            {
              key: "website",
              label: "Website",
              value: project.website,
            },
            {
              key: "gstin",
              label: "GSTIN",
              value: project.gstin,
            },
            {
              key: "pan",
              label: "PAN",
              value: project.pan,
            },
            {
              key: "projectLocation",
              label: "Location",
              value: project.projectLocation,
            },
            {
              key: "city",
              label: "City",
              value: project.city,
            },
            {
              key: "state",
              label: "State",
              value: project.state,
            },
            {
              key: "pincode",
              label: "PIN Code",
              value: project.pincode,
            },
            {
              key: "status",
              label: "Record Status",
              value: project.status,
            },
            {
              key: "towerCount",
              label: "Total Towers",
              value: project.towerCount ?? project.towers?.length,
            },
            {
              key: "expectedTimeline",
              label: "Expected Timeline",
              value: project.expectedTimeline,
            },
            {
              key: "fireAuthority",
              label: "Governing Fire Authority",
              value: project.fireAuthority,
            },
            {
              key: "projectDescription",
              label: "Project Description",
              value: project.projectDescription,
              fullWidth: true,
            },
            {
              key: "fireRequirements",
              label: "Fire Safety Requirements",
              value: project.fireRequirements,
              fullWidth: true,
            },
          ];

          const towers = towerOverrides[project.id] || project.towers || [];

          return (
            <div key={project.id || projectIndex} className="space-y-4">

         
              <DetailCard
                title="Initial Legal Entity / Project Details"
                subtitle="Initial information about the prospect's legal entity / project."
                fields={projectFields}
              />

            
              <section className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">

                <div className="flex flex-col md:flex-row gap-2 items-center justify-between border-b border-slate-300 bg-slate-100 px-4 py-3.5">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-800">
                      Buildings / Towers
                    </h3>

                    <p className="mt-1 text-[11px] text-slate-500">
                      Tower information and floor-wise configuration.
                    </p>
                  </div>

                  <div className="flex items-center flex-wrap gap-2 md:gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProjectId(project.id);
                        setTowerBuildings([]);
                        setShowTowerModal(true);
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-1 md:py-1.5 lg:py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-blue-700 hover:shadow-md active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                    >
                      <Plus size={18} strokeWidth={2.5} />
                      New Tower
                    </button>

                    <span className="rounded-full border border-blue-400 bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
                      {towers.length} Towers
                    </span>
                  </div>
                </div>

                <div className="space-y-3 p-4">

                  {towers.length > 0 ? (
                    towers.map((tower, index) => (
                      <TowerCard
                        key={tower.id || index}
                        tower={tower}
                        index={index}
                      />
                    ))
                  ) : (
                    <p className="py-6 text-center text-xs text-slate-500">
                      No tower details available.
                    </p>
                  )}

                </div>
              </section>

            </div>
          );
        })
      )}

    </div>


    {showTowerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-5">
          <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="text-base font-semibold text-slate-800">
                Add Tower / Building
              </h2>

              <button
                type="button"
                onClick={() => setShowTowerModal(false)}
                disabled={isAddingTower}
                className="rounded-md p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                aria-label="Close tower form"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto p-4">
              <TowerBuildingSection
                towerBuildings={towerBuildings}
                setTowerBuildings={setTowerBuildings}
                prospectProjectId={selectedProjectId}
                showAddTowerButton={false}
                autoAddInitialTower

              />
            </div>

            <div className="flex justify-end border-t border-slate-200 px-4 py-3">
              <button
                type="button"
                onClick={handleAddTowers}
                disabled={isAddingTower}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
              >
                {isAddingTower ? "Saving..." : "Save Tower"}
              </button>
            </div>
          </div>
        </div>
    )}

    </>
  );
}
