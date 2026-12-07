import { Loader2 } from 'lucide-react';

export function Spinner({ size = 'md', className = '' }) {
  const SIZES = {
    sm: 'h-4 w-4',
    md: 'h-6 w-6',
    lg: 'h-9 w-9',
  };

  return <Loader2 className={`animate-spin text-indigo-600 ${SIZES[size] || SIZES.md} ${className}`} />;
}

export function PageLoader({ label = 'Loading RestaurantOS...' }) {
  return (
    <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 p-8">
      <Spinner size="lg" />
      <p className="text-sm font-medium text-slate-500">{label}</p>
    </div>
  );
}
