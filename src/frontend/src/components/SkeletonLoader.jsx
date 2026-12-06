/**
 * Неблокуюча скелетон-анімація на час очікування відповіді ШІ (NFR-2, GG-8).
 */
export default function SkeletonLoader() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true">
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 animate-pulse"
        >
          <div className="flex justify-between items-center">
            <div className="h-5 w-24 bg-slate-200 rounded-full" />
            <div className="h-6 w-20 bg-slate-200 rounded-lg" />
          </div>
          <div className="h-6 w-3/4 bg-slate-200 rounded" />
          <div className="space-y-2">
            <div className="h-4 w-full bg-slate-100 rounded" />
            <div className="h-4 w-5/6 bg-slate-100 rounded" />
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2">
            <div className="h-9 bg-slate-200 rounded-lg" />
            <div className="h-9 bg-slate-200 rounded-lg" />
            <div className="h-9 bg-slate-200 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}