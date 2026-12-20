import { BarChart3, Building2, ClipboardCheck, ClipboardList, Droplets, FlaskConical, LayoutGrid, Map as MapIcon, ShieldAlert, Truck, Waypoints } from "lucide-react"
import type { ReactNode } from "react"
import { NavRail, useNavRail } from "panelui-web/nav-rail"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
import type { DriverView, SiteView, WorkspaceRole } from "@/domain/roles"
import type { Operations } from "@/domain/scenario"

export const pages = [
  { id: "overview", label: "Overview", Icon: LayoutGrid },
  { id: "map", label: "Operations map", Icon: MapIcon },
  { id: "requests", label: "Water requests", Icon: ClipboardList },
  { id: "fleet", label: "Fleet", Icon: Truck },
  { id: "deliveries", label: "Deliveries", Icon: Waypoints },
  { id: "incidents", label: "Incidents", Icon: ShieldAlert },
  { id: "analytics", label: "Analytics", Icon: BarChart3 },
] as const

export const driverPages = [
  { id: "driver-assignment", label: "My assignment", Icon: Truck },
  { id: "driver-timeline", label: "Trip timeline", Icon: Waypoints },
] as const

export const sitePages = [
  { id: "site-status", label: "Site status", Icon: Building2 },
  { id: "site-requests", label: "My requests", Icon: ClipboardList },
  { id: "site-verification", label: "Delivery verification", Icon: ClipboardCheck },
] as const

export type PageId = (typeof pages)[number]["id"]
export type DriverPageId = (typeof driverPages)[number]["id"]
export type SitePageId = (typeof sitePages)[number]["id"]
export type WorkspacePageId = PageId | DriverPageId | SitePageId

function SimulationFooter() {
  const { collapsed, mobile } = useNavRail()
  const compact = collapsed && !mobile

  if (compact) {
    return (
      <Tooltip content="Simulation · Fictional sites and fleet" side="top">
        <div className="rail-sim-compact" tabIndex={0} aria-label="Simulation: fictional sites and fleet">
          <FlaskConical size={16} strokeWidth={1.8} aria-hidden="true" />
        </div>
      </Tooltip>
    )
  }

  return (
    <div className="rail-sim-card">
      <FlaskConical size={16} strokeWidth={1.8} aria-hidden="true" />
      <div className="min-w-0">
        <strong>Simulation</strong>
        <p>Fictional sites and fleet</p>
      </div>
    </div>
  )
}

export function TopbarNavControl({ brandHref = "#overview" }: { brandHref?: string }) {
  const { isMobile, collapsed } = useNavRail()

  return (
    <div className="topbar-leading">
      {isMobile && (
        <NavRail.Trigger
          className="mobile-nav-trigger"
          expandLabel="Open navigation"
          collapseLabel="Close navigation"
        />
      )}
      {isMobile && (
        <a className="topbar-brand" href={brandHref}>
          <span className="topbar-brand-mark" aria-hidden="true">
            <Droplets size={16} strokeWidth={2.2} />
          </span>
          <span>AquaDispatch</span>
        </a>
      )}
      {(isMobile || collapsed) && (
        <span className="topbar-sim-pill" aria-label="Fictional simulation">
          <FlaskConical size={13} strokeWidth={1.9} aria-hidden="true" />
          <span>Simulation</span>
        </span>
      )}
    </div>
  )
}

const roleShellMeta: Record<WorkspaceRole, { ariaLabel: string; groupLabel: string; subtitle: string; homeHref: string }> = {
  coordinator: {
    ariaLabel: "Dispatch workspace",
    groupLabel: "Dispatch",
    subtitle: "Water distribution",
    homeHref: "#overview",
  },
  driver: {
    ariaLabel: "Tanker driver workspace",
    groupLabel: "Tanker driver",
    subtitle: "Driver updates",
    homeHref: "#driver-assignment",
  },
  site: {
    ariaLabel: "Site representative workspace",
    groupLabel: "Site representative",
    subtitle: "Site contact",
    homeHref: "#site-status",
  },
}

export function WorkspaceShell({
  role,
  pageId,
  view,
  driverView,
  siteView,
  children,
}: {
  role: WorkspaceRole
  pageId: WorkspacePageId
  view: Operations
  driverView?: DriverView
  siteView?: SiteView
  children: ReactNode
}) {
  const meta = roleShellMeta[role]
  const navItems = role === "coordinator" ? pages : role === "driver" ? driverPages : sitePages

  const counts: Partial<Record<WorkspacePageId, { count: number; urgent?: boolean }>> =
    role === "coordinator"
      ? {
          requests: { count: view.summary.queued },
          deliveries: { count: view.summary.active },
          incidents: { count: view.openIncidents.length, urgent: view.openIncidents.length > 0 },
        }
      : role === "driver"
        ? {
            "driver-assignment": {
              count: driverView?.activeTrip ? 1 : 0,
              urgent: driverView?.activeTrip?.state === "blocked",
            },
            "driver-timeline": {
              count: driverView?.trips.length ?? 0,
            },
          }
        : {
            "site-requests": {
              count: siteView ? siteView.requests.filter(({ request }) => request.status !== "fulfilled").length : 0,
            },
            "site-verification": {
              count: siteView?.summary.awaitingReceiptCount ?? 0,
              urgent: (siteView?.summary.awaitingReceiptCount ?? 0) > 0,
            },
          }

  return (
    <NavRail.Provider
      defaultCollapsed={false}
      shortcutKey="b"
      storageKey="aquadispatch-nav-rail"
      mobileBreakpoint="52rem"
      className="app-shell"
    >
      <NavRail
        aria-label={meta.ariaLabel}
        expandedWidth="14.5rem"
        collapsedWidth="3.75rem"
        variant="tonal"
        className="app-rail"
      >
        <NavRail.Header className="app-rail-header">
          <NavRail.Brand
            href={meta.homeHref}
            label="AquaDispatch"
            icon={<Droplets size={18} strokeWidth={2.15} aria-hidden="true" />}
          >
            <span className="brand-copy">
              <strong>AquaDispatch</strong>
              <small>{meta.subtitle}</small>
            </span>
          </NavRail.Brand>
          <NavRail.Trigger />
        </NavRail.Header>

        <NavRail.Content>
          <NavRail.Group label={meta.groupLabel}>
            {navItems.map(({ id, label, Icon }) => {
              const badge = counts[id]
              return (
                <NavRail.Item
                  key={id}
                  href={`#${id}`}
                  active={pageId === id}
                  label={label}
                  icon={<Icon size={18} strokeWidth={1.8} aria-hidden="true" />}
                >
                  {label}
                  {badge && badge.count > 0 ? (
                    <NavRail.Badge
                      aria-hidden="true"
                      className={badge.urgent ? "nav-badge-urgent" : undefined}
                    >
                      {badge.count}
                    </NavRail.Badge>
                  ) : null}
                </NavRail.Item>
              )
            })}
          </NavRail.Group>
        </NavRail.Content>

        <NavRail.Footer className="app-rail-footer">
          <NavRail.Separator className="mb-2" />
          <SimulationFooter />
        </NavRail.Footer>

        <NavRail.Rail />
      </NavRail>

      <NavRail.Inset render={<div className="workspace" id="workspace" />}>
        {children}
      </NavRail.Inset>
    </NavRail.Provider>
  )
}
