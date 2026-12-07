import { ShieldCheck, UtensilsCrossed } from 'lucide-react';

export function AuthLayout({ children, title, subtitle }) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Left Brand Panel (Desktop) */}
      <div className="hidden w-5/12 flex-col justify-between bg-slate-900 p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 shadow-md">
            <UtensilsCrossed className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="font-display text-xl font-bold tracking-tight">RestaurantOS</span>
            <p className="text-xs text-slate-400">Smart Restaurant Operations</p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-medium text-indigo-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Phase 1 — Multi-Tenant SaaS Foundation
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight text-white">
            Run your entire dining room, kitchen, and team from one unified platform.
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Built with strict restaurant-level data isolation, role-based access control, and an
            architecture designed to scale from a single bistro to multi-branch operations.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-slate-800 pt-6 text-xs text-slate-400">
          <div>
            <p className="font-semibold text-slate-200">7 Built-In Roles</p>
            <p className="mt-1">Granular permissions for owners, managers, and floor/kitchen staff.</p>
          </div>
          <div>
            <p className="font-semibold text-slate-200">Tenant Isolation</p>
            <p className="mt-1">Every restaurant profile and staff record stays strictly isolated.</p>
          </div>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex flex-1 flex-col justify-center px-4 py-12 sm:px-6 lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600">
              <UtensilsCrossed className="h-5 w-5 text-white" />
            </div>
            <span className="font-display text-xl font-bold text-slate-900">RestaurantOS</span>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-7 shadow-sm sm:p-8">
            <div className="mb-6">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                {title}
              </h2>
              {subtitle && <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>}
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
