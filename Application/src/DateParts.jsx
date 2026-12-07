export default function DateParts({ date, long = false, year = false }) {
  const value = typeof date === 'string' ? new Date(`${date}T12:00:00`) : date;
  const parts = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: long ? 'long' : 'short', ...(year ? { year: 'numeric' } : {})
  }).formatToParts(value);
  return <span className="date-parts">{parts.map((part, index) =>
    <span key={index} className={part.type === 'day' || part.type === 'year' ? 'numeric-accent' : undefined}>{part.value}</span>
  )}</span>;
}
