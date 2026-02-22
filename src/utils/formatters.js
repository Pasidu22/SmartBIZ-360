/**
 * Formats a number as a currency string with thousands separators.
 * @param {number|string} amount - The numeric value to format.
 * @param {string} prefix - The currency prefix (default: 'LKR').
 * @returns {string} - The formatted currency string.
 */
export const formatCurrency = (amount, prefix = 'LKR') => {
    const numericValue = typeof amount === 'string' ? parseFloat(amount) : amount;

    if (isNaN(numericValue)) return `${prefix} 0.00`;

    const formatter = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

    return `${prefix} ${formatter.format(numericValue)}`;
};

/**
 * Returns a Tailwind font-size class based on string length for responsive cards.
 * @param {string|number} value - The value to check.
 * @returns {string} - Tailwind class.
 */
export const getDynamicFontSize = (value) => {
    const str = String(value);
    if (str.length > 18) return 'text-base';
    if (str.length > 15) return 'text-lg';
    if (str.length > 12) return 'text-xl';
    return 'text-2xl';
};

/**
 * Strips non-numeric characters and formats with thousands separators.
 * Used for live-typing in input fields.
 * @param {string} value 
 * @returns {string} 
 */
export const formatInputCurrency = (value) => {
    if (!value && value !== 0) return '';

    // Remove everything except numbers and decimal point
    const cleanValue = value.toString().replace(/[^\d.]/g, '');

    // Split into parts to handle decimal separately
    const parts = cleanValue.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');

    // Limit to 2 decimal places in display if user is typing
    if (parts.length > 1) {
        return parts[0] + '.' + parts[1].slice(0, 2);
    }

    return parts[0];
};

/**
 * Removes commas from a formatted string to get a raw numeric string.
 * @param {string} value 
 * @returns {string}
 */
export const unformatCurrency = (value) => {
    return value.toString().replace(/,/g, '');
};
