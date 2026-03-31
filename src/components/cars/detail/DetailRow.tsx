import type React from 'react';

export const DetailRow = ({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
}) => {
  if (value == null || value === '' || value === '-' || value === '—') return null;
  return (
    <div className="flex items-start justify-between py-1.5">
      <div className="flex items-center gap-2 text-muted-foreground">
        {Icon && <Icon className="h-4 w-4" />}
        <span className="text-sm">{label}</span>
      </div>
      <span className="text-sm font-medium text-right max-w-[60%]">{value}</span>
    </div>
  );
};
