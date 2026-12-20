import { BarChart3, ClipboardList, Droplets, FlaskConical, LayoutGrid, Map as MapIcon, ShieldAlert, Truck, Waypoints } from "lucide-react"
import type { ReactNode } from "react"
import { NavRail, useNavRail } from "panelui-web/nav-rail"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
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

export type PageId = (typeof pages)[number]["id"]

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

export function TopbarNavControl() {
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
        <a className="topbar-brand" href="#overview">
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

export function WorkspaceShell({
  pageId,
  view,
  children,
}: {
  pageId: PageId
  view: Operations
  children: ReactNode
}) {
  const counts: Partial<Record<PageId, { count: number; urgent?: boolean }>> = {
    requests: { count: view.summary.queued },
    deliveries: { count: view.summary.active },
    incidents: { count: view.openIncidents.length, urgent: view.openIncidents.length > 0 },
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
        aria-label="Dispatch workspace"
        expandedWidth="14.5rem"
        collapsedWidth="3.75rem"
        variant="tonal"
        className="app-rail"
      >
        <NavRail.Header className="app-rail-header">
          <NavRail.Brand
            href="#overview"
            label="AquaDispatch"
            icon={<Droplets size={18} strokeWidth={2.15} aria-hidden="true" />}
          >
            <span className="brand-copy">
              <strong>AquaDispatch</strong>
              <small>Water distribution</small>
            </span>
          </NavRail.Brand>
          <NavRail.Trigger />
        </NavRail.Header>

        <NavRail.Content>
          <NavRail.Group label="Dispatch">
            {pages.map(({ id, label, Icon }) => {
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
