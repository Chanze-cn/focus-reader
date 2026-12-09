/** IndexedDB uses the reader's local calendar day. */
export function toDateKey(date: Date | number = new Date()): string {
  const local = typeof date === 'number' ? new Date(date) : date;
  const month = String(local.getMonth() + 1).padStart(2, '0');
  const day = String(local.getDate()).padStart(2, '0');
  return `${String(local.getFullYear()).padStart(4, '0')}-${month}-${day}`;
}
