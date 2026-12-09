// Join class names, skipping falsy values.
export const cn = (...classes) => classes.filter(Boolean).join(' ');

/**
 * Format currency in Indian Rupees with Indian numbering system (1,00,000.00).
 */
export const formatINR = (value, { decimals = 2, symbol = true } = {}) => {
  const num = Number(value) || 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
  return symbol ? `₹${formatted}` : formatted;
};

/**
 * Format quantities as whole numbers (no decimals).
 */
export const formatQty = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(num));
};

/**
 * Normalize a numeric/decimal quantity (e.g. "20.000" from DB) into a whole-number input string.
 */
export const toWholeQtyString = (value, fallback = '') => {
  if (value === '' || value === null || value === undefined) return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return String(Math.round(num));
};

/**
 * Check whether an input value represents a valid whole number (integer).
 */
export const isWholeNumber = (value) => {
  if (value === '' || value === null || value === undefined) return false;
  const num = Number(value);
  return Number.isFinite(num) && Number.isInteger(num);
};

export const formatDateIN = (value) => {
  if (!value) return '—';
  const raw = String(value);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00`) : new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const formatDateTimeIN = (value) => {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const getApiErrorMessage = (error, fallback = 'Request failed.') => {
  const data = error?.response?.data;
  const firstValidation = Array.isArray(data?.errors)
    ? data.errors.map((e) => e?.msg || e?.message || (typeof e === 'string' ? e : '')).find(Boolean)
    : '';
  return firstValidation || data?.message || error?.message || fallback;
};
