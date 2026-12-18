const COLORS = ['bg-indigo-500', 'bg-amber-500', 'bg-emerald-500', 'bg-rose-500', 'bg-violet-500', 'bg-cyan-500'];

export default function Avatar({ name, id = 0, size = 'w-10 h-10' }) {
  const initials = name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <div className={`${size} ${COLORS[id % COLORS.length]} rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0`}>
      {initials}
    </div>
  );
}
