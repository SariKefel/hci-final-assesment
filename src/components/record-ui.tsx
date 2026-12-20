import { AlertTriangle, CheckCircle2, ChevronDown, Circle, Clock3, Droplet, OctagonX, Truck, Zap } from "lucide-react"
import type { ComponentProps, ReactNode } from "react"
import { Badge as ArcBadge, type BadgeTone } from "@/components/arc/badge/badge"
import { EmptyState } from "@/components/arc/empty-state/empty-state"
import type { FleetStatus, Priority, RequestStatus, TripStatus } from "@/domain/scenario"

export const recordStates = {
  critical: { label: "Critical", tone: "danger", Icon: Zap },
  standard: { label: "Standard", tone: "neutral", Icon: Circle },
  queued: { label: "Queued", tone: "warning", Icon: Clock3 },
  "en route": { label: "En route", tone: "info", Icon: Truck },
  blocked: { label: "Blocked", tone: "danger", Icon: AlertTriangle },
  "awaiting receipt": { label: "Awaiting receipt", tone: "warning", Icon: Droplet },
  fulfilled: { label: "Fulfilled", tone: "success", Icon: CheckCircle2 },
  completed: { label: "Completed", tone: "success", Icon: CheckCircle2 },
  available: { label: "Available", tone: "success", Icon: CheckCircle2 },
  assigned: { label: "Assigned", tone: "info", Icon: Truck },
  "out of service": { label: "Out of service", tone: "neutral", Icon: OctagonX },
  open: { label: "Open", tone: "danger", Icon: AlertTriangle },
  resolved: { label: "Resolved", tone: "success", Icon: CheckCircle2 },
} as const satisfies Record<string, { label: string; tone: BadgeTone; Icon: typeof Circle }>

export function Badge({ state }: { state: Priority | RequestStatus | TripStatus | FleetStatus | "open" | "resolved" }) {
  const { label, tone, Icon } = recordStates[state]
  return (
    <ArcBadge tone={tone} size="md" icon={<Icon size={13} strokeWidth={2} />}>
      {label}
    </ArcBadge>
  )
}

export function FilterSelect({
  label,
  leadingIcon,
  children,
  ...props
}: ComponentProps<"select"> & {
  label: string
  leadingIcon?: ReactNode
}) {
  return (
    <label className="filter-field">
      <span>{label}</span>
      <span className="filter-select" data-leading-icon={leadingIcon ? "" : undefined}>
        {leadingIcon && <span className="filter-select-icon">{leadingIcon}</span>}
        <select {...props}>{children}</select>
        <ChevronDown className="filter-select-chevron" size={16} aria-hidden="true" />
      </span>
    </label>
  )
}

export function EmptyRecords({
  title,
  description = "",
  action,
  icon,
}: {
  title: string
  description?: string
  action?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="empty-records-wrap">
      <EmptyState
        title={title}
        description={description}
        action={action}
        icon={icon ?? <Droplet size={22} strokeWidth={1.7} />}
      />
    </div>
  )
}
