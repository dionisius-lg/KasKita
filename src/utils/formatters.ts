/**
 * Formatting utilities for KasKita application
 */

/**
 * Format numeric value to Indonesian Rupiah representation (e.g. 50000 -> "Rp 50.000")
 */
export const formatRupiah = (value: number | string): string => {
  if (value === '' || value === null || value === undefined) {
    return 'Rp 0';
  }
  const numericString = typeof value === 'number' ? Math.round(value).toString() : value.toString().replace(/\D/g, '');
  if (!numericString) {
    return 'Rp 0';
  }
  const formatted = numericString.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `Rp ${formatted}`;
};

/**
 * Parse string of formatted currency or raw input into raw integer amount
 */
export const parseRupiah = (input: string): number => {
  if (!input) return 0;
  const cleaned = input.replace(/\D/g, '');
  return cleaned ? parseInt(cleaned, 10) : 0;
};

/**
 * Format Date object into Indonesian localized string (e.g. "09 Okt 2026")
 */
export const formatDateIndo = (date: Date): string => {
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
  ];
  const day = String(date.getDate()).padStart(2, '0');
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
};

/**
 * Convert Date to YYYY-MM-DD string
 */
export const toISODateString = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};
