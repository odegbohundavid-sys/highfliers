export type ParticipantStatusTone = "green" | "amber" | "red";

export interface StatusBadgeProps {
  status: ParticipantStatusTone;
  label: string;
  className?: string;
}

const statusStyles: Record<
  ParticipantStatusTone,
  { badge: string; dot: string }
> = {
  green: {
    badge: "bg-status-green-bg text-status-green border-status-green",
    dot: "bg-status-green",
  },
  amber: {
    badge: "bg-status-amber-bg text-status-amber border-status-amber",
    dot: "bg-status-amber",
  },
  red: {
    badge: "bg-status-red-bg text-status-red border-status-red",
    dot: "bg-status-red",
  },
};

export function StatusBadge({
  status,
  label,
  className = "",
}: StatusBadgeProps) {
  const style = statusStyles[status];

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-semibold ${style.badge} ${className}`}
    >
      <span
        className={`h-2 w-2 shrink-0 ${style.dot}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}
