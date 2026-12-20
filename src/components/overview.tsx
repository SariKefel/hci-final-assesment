import type { ColumnDef } from "@tanstack/react-table"
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, CheckCircle2, ClipboardList, Clock3, Droplets, MapPin, ShieldAlert, ShieldCheck, Truck } from "lucide-react"
import { Kpi } from "panelui-web/kpi"
import { useMemo, type MouseEvent } from "react"
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter"
import { Badge as ArcBadge } from "@/components/arc/badge/badge"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
import { DataTable } from "@/components/data-table/data-table"
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header"
import { queryRequests } from "@/domain/request-query"
import type { Operations, RequestRecord } from "@/domain/scenario"
import { useDataTable } from "@/hooks/use-data-table"
import { createDataTableConfig } from "@/lib/data-table-config"
import type { DataTableFeatures } from "@/lib/data-table-features"
import { age, clock, litres } from "@/lib/format"
import { incidentHref } from "./incident-details"
import { Badge, EmptyRecords } from "./record-ui"

export type OpenRequest = (request: RequestRecord, trigger: HTMLElement) => void

const queuePreviewConfig = createDataTableConfig({
  id: "queue",
  columns: {
    priorityRank: {},
    site: {},
    district: {},
    priority: {},
    ageMinutes: {},
    outstanding: {},
  },
  enableGlobalFilter: false,
})

function PriorityQueuePreview({
  rows,
  onOpenRequest,
}: {
  rows: RequestRecord[]
  onOpenRequest: OpenRequest
}) {
  const columns = useMemo<ColumnDef<DataTableFeatures, RequestRecord>[]>(
    () => [
      {
        id: "priorityRank",
        accessorFn: (row) => row.priorityRank ?? Number.POSITIVE_INFINITY,
        size: 100,
        enableHiding: false,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => <span className="rank-number">{row.original.priorityRank}</span>,
        meta: { label: "Rank" },
      },
      {
        id: "site",
        accessorFn: (row) => `${row.site.name} ${row.id}`,
        size: 196,
        enableHiding: false,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => (
          <button
            className="site-button"
            type="button"
            onClick={(event) => onOpenRequest(row.original, event.currentTarget)}
          >
            <span className="row-name">{row.original.site.name}</span>
            <span className="row-id">{row.original.id}</span>
          </button>
        ),
        meta: { label: "Site", isRowHeader: true },
      },
      {
        id: "district",
        accessorFn: (row) => row.site.district,
        size: 120,
        enableHiding: false,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        meta: { label: "District" },
      },
      {
        accessorKey: "priority",
        size: 124,
        enableHiding: false,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => <Badge state={row.original.priority} />,
        meta: { label: "Priority" },
      },
      {
        accessorKey: "ageMinutes",
        size: 112,
        enableHiding: false,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => age(row.original.ageMinutes),
        meta: { label: "Wait", align: "right" },
      },
      {
        accessorKey: "outstanding",
        size: 128,
        enableHiding: false,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => litres(row.original.outstanding),
        meta: { label: "Outstanding", align: "right", cellClassName: "weight-semibold" },
      },
      {
        id: "details",
        size: 64,
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">Details</span>,
        cell: ({ row }) => (
          <Tooltip content={`Inspect ${row.original.id}`}>
            <button
              className="row-action"
              aria-label={`View ${row.original.id} ${row.original.site.name}`}
              type="button"
              onClick={(event) => onOpenRequest(row.original, event.currentTarget)}
            >
              <ArrowDownRight size={17} aria-hidden="true" />
            </button>
          </Tooltip>
        ),
        meta: { align: "right" },
      },
    ],
    [onOpenRequest],
  )

  const { table } = useDataTable({
    mode: "client",
    data: rows,
    columns,
    config: queuePreviewConfig,
    getRowId: (row) => row.id,
  })

  return (
    <DataTable
      table={table}
      regionLabel="Priority queue preview"
      showPagination={false}
      className="dispatch-data-table queue-preview-table"
    />
  )
}

export function Overview({ view, onOpenRequest }: { view: Operations; onOpenRequest: OpenRequest }) {
  const { oldest, openIncidents, summary } = view
  const urgent = openIncidents[0]
  const urgentTrip = view.activeTrips.find(({ id }) => id === urgent?.tripId)
  const affected = view.requests.find(({ id }) => id === urgentTrip?.requestId)
  const queue = useMemo(() => queryRequests(view.requests, { status: "queued" }), [view.requests])
  const previewRows = useMemo(() => queue.slice(0, 4), [queue])
  const metrics = [
    { title: "Queued requests", value: summary.queued, suffix: "", note: "Awaiting assignment", href: "#requests?status=queued", Icon: ClipboardList, tone: "primary" as const },
    { title: "Active trips", value: summary.active, suffix: "", note: "Dispatched deliveries", href: "#deliveries?status=active", Icon: Activity, tone: "info" as const },
    { title: "Available tankers", value: summary.available, suffix: "", note: "Ready to assign", href: "#fleet?status=available", Icon: Truck, tone: "success" as const },
    { title: "Outstanding water", value: summary.outstanding, suffix: " L", note: "Includes water in transit", href: "#requests?status=outstanding", Icon: Droplets, tone: "primary" as const },
  ]

  function open(event: MouseEvent<HTMLButtonElement>, request: RequestRecord) {
    onOpenRequest(request, event.currentTarget)
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>Overview</h1>
          <p>Water distribution across Petaling and Klang.</p>
        </div>
        <a className="primary-link" href="#requests">
          View water requests <ArrowRight aria-hidden="true" size={17} />
        </a>
      </div>

      <section className="metric-grid" aria-label="Dispatch totals">
        {metrics.map(({ title, value, suffix, note, href, Icon, tone }) => (
          <a className="metric-link" href={href} key={title}>
            <Kpi className="metric" color={tone}>
              <Kpi.Header className="metric-header">
                <span className="metric-icon" data-tone={tone}>
                  <Icon aria-hidden="true" size={18} strokeWidth={1.85} />
                </span>
                <ArrowUpRight className="metric-arrow" aria-hidden="true" size={16} />
              </Kpi.Header>
              <Kpi.Title className="metric-label">{title}</Kpi.Title>
              <Kpi.Value className="metric-value">
                <AnimatedCounter value={value} suffix={suffix} />
              </Kpi.Value>
              <p className="metric-note">{note}</p>
            </Kpi>
          </a>
        ))}
      </section>

      <div className="attention-grid">
        <section className="oldest-panel" aria-labelledby="oldest-title">
          <h2 id="oldest-title">
            <Clock3 aria-hidden="true" size={17} strokeWidth={1.9} /> Longest wait
          </h2>
          {oldest ? (
            <>
              <div className="oldest-reading">
                <div className="min-w-0">
                  <p className="oldest-site">{oldest.site.name}</p>
                  <p className="oldest-meta">
                    <MapPin size={14} aria-hidden="true" /> {oldest.site.district} <span>·</span> {oldest.id}
                  </p>
                </div>
                <div className="oldest-age">
                  <strong>{age(oldest.ageMinutes)}</strong>
                  <span>Since {clock(oldest.createdAt)}</span>
                </div>
              </div>
              <button className="oldest-link" type="button" onClick={(event) => open(event, oldest)}>
                View {oldest.id} <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            </>
          ) : (
            <p className="oldest-site">No requests waiting</p>
          )}
        </section>

        <section className="incident-panel" aria-labelledby="incident-title" data-urgent={Boolean(urgent)}>
          <div className="incident-panel-head">
            <h2 id="incident-title">Incident status</h2>
            {urgent ? (
              <Badge state="open" />
            ) : (
              <ArcBadge tone="success" size="md" icon={<CheckCircle2 size={13} strokeWidth={2} />}>
                Clear
              </ArcBadge>
            )}
          </div>
          <div className="incident-reading">
            <span className="incident-icon">
              {urgent ? <ShieldAlert aria-hidden="true" size={20} strokeWidth={1.85} /> : <ShieldCheck aria-hidden="true" size={20} strokeWidth={1.85} />}
            </span>
            <div className="min-w-0">
              <p className="incident-state">{urgent ? urgent.reason : "No open incidents"}</p>
              {urgent ? (
                <>
                  <p className="subtle">{urgent.failedTankerId} · {clock(urgent.openedAt)}</p>
                  {affected && <p className="subtle">{affected.id} · {affected.site.name} · {litres(affected.outstanding)} remaining</p>}
                </>
              ) : (
                <p className="subtle">No deliveries need incident follow-up.</p>
              )}
            </div>
          </div>
          <a className="text-link" href={urgent ? incidentHref(urgent.id, true) : "#incidents?status=open"}>
            View incidents <ArrowRight size={15} aria-hidden="true" />
          </a>
        </section>
      </div>

      <section className="records-panel" aria-labelledby="queue-title">
        <div className="section-heading">
          <div>
            <h2 id="queue-title">Priority queue</h2>
            <p>Critical requests first, then longest wait.</p>
          </div>
          <a className="text-link" href="#requests?status=queued">
            Open queue <ArrowRight aria-hidden="true" size={16} />
          </a>
        </div>
        {!previewRows.length ? (
          <EmptyRecords
            title="The queue is empty"
            description="No water requests are waiting for assignment."
          />
        ) : (
          <PriorityQueuePreview rows={previewRows} onOpenRequest={onOpenRequest} />
        )}
      </section>
    </>
  )
}
