import { formatDate } from '@/data/clientsData';

// Newest first.
export default function ClientActivityTab({ client = {} }) {
  const activity = [...(client.activity || [])].sort((a, b) => new Date(b.date) - new Date(a.date));

  if (!activity.length) {
    return <p className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">No activity yet.</p>;
  }

  return (
    <ol className="relative space-y-4 border-l-2 border-slate-200 pl-5">
      {activity.map((item) => (
        <li key={item.id} className="relative">
          <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white bg-brand-600 ring-2 ring-blue-100" />
          <p className="text-xs font-semibold text-slate-800">{item.title}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {formatDate(item.date)}
            {item.by ? ` · ${item.by}` : ''}
          </p>
        </li>
      ))}
    </ol>
  );
}
