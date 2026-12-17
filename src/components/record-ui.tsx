import { AlertTriangle, CheckCircle2, Circle, Clock3, Droplet, OctagonX, Truck, Zap } from "lucide-react"
import type { ReactNode } from "react"
import type { FleetStatus, Priority, RequestStatus, TripStatus } from "@/domain/scenario"

const states = {
  critical: { label: "Critical", tone: "danger", Icon: Zap },
  standard: { label: "Standard", tone: "neutral", Icon: Circle },
  queued: { label: "Queued", tone: "waiting", Icon: Clock3 },
  "en route": { label: "En route", tone: "info", Icon: Truck },
  blocked: { label: "Blocked", tone: "danger", Icon: AlertTriangle },
  "awaiting receipt": { label: "Awaiting receipt", tone: "waiting", Icon: Droplet },
  fulfilled: { label: "Fulfilled", tone: "success", Icon: CheckCircle2 },
  completed: { label: "Completed", tone: "success", Icon: CheckCircle2 },
  available: { label: "Available", tone: "success", Icon: CheckCircle2 },
  assigned: { label: "Assigned", tone: "info", Icon: Truck },
  "out of service": { label: "Out of service", tone: "neutral", Icon: OctagonX },
  open: { label: "Open", tone: "danger", Icon: AlertTriangle },
  resolved: { label: "Resolved", tone: "success", Icon: CheckCircle2 },
} as const

export function Badge({ state }: { state: Priority | RequestStatus | TripStatus | FleetStatus | "open" | "resolved" }) {
  const { label, tone, Icon } = states[state]
  return <span className="status-badge" data-tone={tone}><Icon size={13} aria-hidden="true" />{label}</span>
}

export function TableRegion({ label, children }: { label: string; children: ReactNode }) {
  return <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>{children}</div>
}

export function EmptyRecords({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty-records"><Droplet aria-hidden="true" size={24} /><h3>{title}</h3>{children}</div>
}
