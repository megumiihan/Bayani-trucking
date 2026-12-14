import { Skeleton } from "@/components/ui/Skeleton";

export default function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>

      <div className="card-surface flex flex-col gap-2 rounded-2xl p-2 lg:flex-row">
        <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-11 rounded-xl sm:h-[3.25rem]" />
          ))}
        </div>
        <div className="flex flex-col justify-center gap-1.5 px-4 py-2 lg:min-w-[15rem] lg:items-end">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>

      <div className="card-surface rounded-2xl p-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-10 lg:col-span-4" />
          <Skeleton className="h-10 lg:col-span-2" />
          <Skeleton className="h-10 lg:col-span-2" />
          <Skeleton className="h-10 lg:col-span-2" />
          <Skeleton className="h-10 lg:col-span-2" />
        </div>
      </div>

      <div className="card-surface overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
          <Skeleton className="h-10 w-36 rounded-lg" />
        </div>
        <div className="space-y-0 divide-y divide-slate-100 px-2 py-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="flex items-center gap-4 px-4 py-4">
              <Skeleton className="h-5 w-5 rounded" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 flex-1" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
