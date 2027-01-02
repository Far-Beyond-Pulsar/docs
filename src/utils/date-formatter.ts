/**
 * Format a date string to a human-readable format
 */
export function formatDate(
  dateString: string | Date,
  options: Intl.DateTimeFormatOptions = {},
): string {
  if (!dateString) return "";

  try {
    const date = new Date(dateString);

    // Check if date is valid
    if (isNaN(date.getTime())) {
      console.warn(`Invalid date: ${dateString}`);
      return "";
    }

    // Default formatting options
    const defaultOptions: Intl.DateTimeFormatOptions = {
      year: "numeric",
      month: "long",
      day: "numeric",
      ...options,
    };

    return new Intl.DateTimeFormat("en-US", defaultOptions).format(date);
  } catch (error) {
    console.error(`Error formatting date ${dateString}:`, error);
    return "";
  }
}
