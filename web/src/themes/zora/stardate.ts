/**
 * The stardate (THM-008 AC4): the year shifted 377 years into the 24th century, counted from
 * 2323, plus the elapsed fraction of the UTC year, times 1000.
 */
export function stardate(date: Date): string {
  const year = date.getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  const fraction = (date.getTime() - start) / (Date.UTC(year + 1, 0, 1) - start);
  return (1000 * (year + 377 - 2323 + fraction)).toFixed(1);
}
