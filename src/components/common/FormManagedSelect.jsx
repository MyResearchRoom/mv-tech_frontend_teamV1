import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Pencil, Trash2 } from 'lucide-react';

// Same label / hint / error wrapper as FieldShell in FormFields, so this field
// looks identical to FormSelect.
// No label → nothing is rendered above the box (use ariaLabel instead).
function FieldShell({ label, required, hint, error, children }) {
  const id = useId();
  return (
    <div className="min-w-0">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-slate-700">
          {label}
          {required && <span className="ml-1 text-red-500">*</span>}
        </label>
      )}
      {children(id)}
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// FormManagedSelect
// A dropdown whose options each have a delete (trash) button and, when onEdit
// is given, an edit (pencil) button. Use it only for dropdowns that also have
// an "Add more" button (master dropdown fields).
//
// • Pass options as { id, name } objects (or { value, label, id }) so a renamed
//   option stays selected: if the selected value disappears from the list and
//   an option with the same id is there, that option gets selected instead.
// • Looks like FormSelect (same FieldShell label and the same box styling).
// • The option list floats over the fields below it (rendered in a portal,
//   positioned under the box), so nothing gets pushed down and the Section's
//   overflow-hidden can't clip it. It opens upward when there isn't room below.
// • A visually hidden native <select name={name}> holds the value, so FormData,
//   form.elements.namedItem(name), required validation, and code that sets
//   field.value (loading a company, Fetch GST Details) all keep working.
// ─────────────────────────────────────────────────────────────────────────────
const nativeSelectValue = Object.getOwnPropertyDescriptor(
  HTMLSelectElement.prototype,
  'value'
);

// Same box as controlClass, laid out as a flex row for the text + chevron.
const managedTriggerClass = 'flex w-full items-center justify-between gap-2 rounded-lg border border-slate-400 bg-white px-3 py-2.5 text-left text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15 disabled:cursor-not-allowed';

const LIST_MAX_HEIGHT = 224; // px
const LIST_GAP = 4; // px between the box and the list

const normalizeOption = (option) => {
  if (typeof option === 'string' || typeof option === 'number') {
    return { value: String(option), label: String(option), raw: option };
  }
  const value = String(option.value ?? option.name ?? option.id ?? '');
  return { value, label: String(option.label ?? option.name ?? value), raw: option };
};

export function FormManagedSelect({
  label,
  name,
  options = [],
  value, // optional: makes it controlled
  defaultValue = '',
  onChange, // called as onChange({ target: { name, value } })
  onDelete, // called as onDelete(option)
  canDelete = () => true, // (option) => boolean; hides the trash for some options
  onEdit, // called as onEdit(option); the pencil only shows when this is given
  canEdit = () => true, // (option) => boolean; hides the pencil for some options
  required = false,
  disabled = false,
  placeholder = 'Select…',
  emptyText = 'No options available',
  hint,
  error,
  ariaLabel, // accessible name when there is no visible label
  triggerClassName = '', // extra classes for the box (e.g. a highlight)
  allowEmpty = true, // first list item = the placeholder, which clears the selection (value '')
}) {
  const isControlled = value !== undefined;
  const isControlledRef = useRef(isControlled);
  isControlledRef.current = isControlled;

  const [internalValue, setInternalValue] = useState(String(defaultValue ?? ''));
  const selectedValue = isControlled ? String(value ?? '') : internalValue;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState(null);

  const selectRef = useRef(null);
  const triggerRef = useRef(null);
  const listRef = useRef(null);

  const baseId = useId();
  const listboxId = `${baseId}-listbox`;

  const items = options.map(normalizeOption);
  const itemsKey = items.map((item) => item.value).join('\u0000');
  const selectedItem = items.find((item) => item.value === selectedValue);

  // What the floating list shows: like a normal <select>, an empty option on top
  // ("Select…") lets the user clear the field. It has no edit / delete icons.
  const listItems = allowEmpty
    ? [{ value: '', label: placeholder, raw: null, isEmpty: true }, ...items]
    : items;

  // When code sets the hidden select's value (field.value = ...), update the UI too.
  useLayoutEffect(() => {
    const select = selectRef.current;
    if (!select) return undefined;

    Object.defineProperty(select, 'value', {
      configurable: true,
      get() {
        return nativeSelectValue.get.call(this);
      },
      set(next) {
        nativeSelectValue.set.call(this, next);
        if (!isControlledRef.current) {
          // Read it back: a value that isn't an option becomes '', like a normal <select>.
          setInternalValue(nativeSelectValue.get.call(this));
        }
      },
    });

    return () => {
      delete select.value;
    };
  }, []);

  // An option was renamed: when the selected value is gone but an option with the
  // same id is still there, select that one (matters when the value is the name).
  const previousItemsRef = useRef(items);
  useEffect(() => {
    const previousItems = previousItemsRef.current;
    previousItemsRef.current = items;

    if (!selectedValue || items.some((item) => item.value === selectedValue)) return;

    const previousId = previousItems.find((item) => item.value === selectedValue)?.raw?.id;
    if (previousId === undefined || previousId === null) return;

    const renamed = items.find((item) => String(item.raw?.id) === String(previousId));
    if (!renamed) return;

    if (!isControlled) setInternalValue(renamed.value);
    onChange?.({ target: { name, value: renamed.value } });
  }, [itemsKey]);

  // Keep the hidden select in step with the shown value.
  useEffect(() => {
    const select = selectRef.current;
    if (select && nativeSelectValue.get.call(select) !== selectedValue) {
      nativeSelectValue.set.call(select, selectedValue);
    }
  }, [selectedValue, itemsKey]);

  // Position the floating list under (or above) the box, and follow it on scroll/resize.
  useLayoutEffect(() => {
    if (!open) return undefined;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - LIST_GAP - 8;
      const spaceAbove = rect.top - LIST_GAP - 8;
      const openUpward = spaceBelow < 160 && spaceAbove > spaceBelow;

      setPosition({
        left: rect.left,
        width: rect.width,
        maxHeight: Math.min(LIST_MAX_HEIGHT, openUpward ? spaceAbove : spaceBelow),
        ...(openUpward
          ? { bottom: window.innerHeight - rect.top + LIST_GAP }
          : { top: rect.bottom + LIST_GAP }),
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true); // capture: catches the modal's inner scroll too
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  // Close when clicking outside the box and the list.
  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      if (
        triggerRef.current?.contains(event.target) ||
        listRef.current?.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  // Keep the highlighted option in view.
  useEffect(() => {
    if (!open || activeIndex < 0 || !listRef.current) return;
    listRef.current
      .querySelector(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open, position]);

  const openList = () => {
    if (disabled) return;
    const index = listItems.findIndex((item) => item.value === selectedValue);
    setActiveIndex(index >= 0 ? index : 0);
    setOpen(true);
  };

  const closeList = () => {
    setOpen(false);
    setPosition(null);
  };

  const selectItem = (item) => {
    if (!isControlled) setInternalValue(item.value);
    onChange?.({ target: { name, value: item.value } });
    closeList();
    triggerRef.current?.focus();
  };

  const handleDelete = (event, item) => {
    event.preventDefault();
    event.stopPropagation(); // don't select the option being deleted
    closeList(); // close the list so the confirmation dialog sits on a clean screen
    onDelete?.(item.raw);
  };

  const handleEdit = (event, item) => {
    event.preventDefault();
    event.stopPropagation(); // don't select the option being edited
    closeList(); // close the list so the edit dialog sits on a clean screen
    onEdit?.(item.raw);
  };

  const handleKeyDown = (event) => {
    if (disabled) return;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!open) openList();
        else setActiveIndex((index) => Math.min(index + 1, listItems.length - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (!open) openList();
        else setActiveIndex((index) => Math.max(index - 1, 0));
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (!open) openList();
        else if (listItems[activeIndex]) selectItem(listItems[activeIndex]);
        break;
      case 'Escape':
        if (open) {
          // Keep the modal's own Escape handler from closing the whole modal.
          event.preventDefault();
          event.stopPropagation();
          closeList();
        }
        break;
      case 'Tab':
        closeList();
        break;
      default:
    }
  };

  const list =
    open && position
      ? createPortal(
          <ul
            ref={listRef}
            id={listboxId}
            role="listbox"
            style={{
              position: 'fixed',
              left: position.left,
              width: position.width,
              top: position.top,
              bottom: position.bottom,
              maxHeight: position.maxHeight,
            }}
            className="thin-scroll z-[80] overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
          >
            {listItems.map((item, index) => {
              const isSelected = item.value === selectedValue;
              const isActive = index === activeIndex;

              return (
                <li
                  key={item.value}
                  id={`${baseId}-option-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(event) => event.preventDefault()} // keep focus on the box
                  onClick={() => selectItem(item)}
                  className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm transition ${
                    isActive ? 'bg-slate-50' : ''
                  } ${
                    item.isEmpty
                      ? 'text-slate-400'
                      : isSelected
                        ? 'font-medium text-brand-600'
                        : 'text-slate-800'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Check
                      size={14}
                      className={`shrink-0 ${isSelected && !item.isEmpty ? 'opacity-100' : 'opacity-0'}`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>

                  {!item.isEmpty && (
                  <span className="flex shrink-0 items-center gap-0.5">
                    {onEdit && canEdit(item.raw) && (
                      <button
                        type="button"
                        tabIndex={-1}
                        title={`Edit "${item.label}"`}
                        aria-label={`Edit ${item.label}`}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={(event) => handleEdit(event, item)}
                        className="shrink-0 rounded-md p-1 text-slate-500 transition hover:text-brand-600"
                      >
                        <Pencil size={14} />
                      </button>
                    )}

                    {canDelete(item.raw) && (
                      <button
                        type="button"
                        tabIndex={-1}
                        title={`Delete "${item.label}"`}
                        aria-label={`Delete ${item.label}`}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={(event) => handleDelete(event, item)}
                        className="shrink-0 rounded-md p-1 text-red-600 transition"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </span>
                  )}
                </li>
              );
            })}

            {items.length === 0 && (
              <li className="px-3 py-2 text-sm text-slate-400">{emptyText}</li>
            )}
          </ul>,
          document.body
        )
      : null;

  return (
    <FieldShell label={label} required={required} hint={hint} error={error}>
      {(id) => (
        <div className={`relative ${label ? 'mt-1.5' : ''}`}>
          {/* Hidden native select: carries the value for FormData and validation. */}
          <select
            ref={selectRef}
            name={name}
            required={required}
            disabled={disabled}
            defaultValue={selectedValue}
            tabIndex={-1}
            aria-hidden="true"
            onFocus={() => triggerRef.current?.focus()}
            className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
          >
            <option value="">{placeholder}</option>
            {items.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          <button
            ref={triggerRef}
            id={id}
            type="button"
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-activedescendant={
              open && activeIndex >= 0 ? `${baseId}-option-${activeIndex}` : undefined
            }
            disabled={disabled}
            aria-label={label ? undefined : ariaLabel}
            onClick={() => (open ? closeList() : openList())}
            onKeyDown={handleKeyDown}
            className={`relative ${managedTriggerClass} ${
              open ? 'border-brand-500 ring-2 ring-brand-500/15' : ''
            } ${triggerClassName}`}
          >
            <span className={`truncate ${selectedItem ? '' : 'text-slate-400'}`}>
              {selectedItem?.label || placeholder}
            </span>
            <ChevronDown
              size={16}
              className={`shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </button>

          {list}
        </div>
      )}
    </FieldShell>
  );
}

export default FormManagedSelect;