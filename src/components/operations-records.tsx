import type { ColumnDef } from "@tanstack/react-table"
import { ShieldCheck, Waypoints } from "lucide-react"
import { useMemo } from "react"
import { DataTable } from "@/components/data-table/data-table"
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header"
import { DataTableToolbar } from "@/components/data-table/data-table-toolbar"
import type { ReplacementResult, ReplacementReview } from "@/domain/incidents"
import type { ReceiptResult, ReceiptReview } from "@/domain/receipts"
import type { Incident, Operations, Receipt, RequestRecord, Scenario, Trip } from "@/domain/scenario"
import { useDataTable } from "@/hooks/use-data-table"
import { createDataTableConfig } from "@/lib/data-table-config"
import type { DataTableFeatures } from "@/lib/data-table-features"
import { clock, litres, timestamp } from "@/lib/format"
import { Delivery, deliveryHref, TankerLink } from "./delivery"
import { Fleet } from "./fleet"
import { IncidentDetails, incidentHref } from "./incident-details"
import type { OpenRequest } from "./overview"
import { Badge, EmptyRecords } from "./record-ui"

type RecordPage = "fleet" | "deliveries" | "incidents"

interface DeliveryRow {
  trip: Trip
  request?: RequestRecord
  receipt?: Receipt
}

const labels = {
  fleet: { title: "Fleet", description: "Available tankers show estimated arrival if dispatched now. Choose a queued water request to assign one." },
  deliveries: { title: "Deliveries", description: "Trip status, destination and estimated arrival." },
  incidents: { title: "Incidents", description: "Tanker disruptions and the trips they affect." },
}

const deliveriesTableConfig = createDataTableConfig({
  id: "deliveries",
  columns: {
    id: {},
    destination: {},
    tankerId: {},
    state: { variant: "select" },
    plannedLitres: {},
    deliveredLitres: {},
    eta: {},
  },
})

const deliveryStatusOptions = [
  { label: "En route", value: "en route" },
  { label: "Blocked", value: "blocked" },
  { label: "Awaiting receipt", value: "awaiting receipt" },
  { label: "Completed", value: "completed" },
]

const incidentsTableConfig = createDataTableConfig({
  id: "incidents",
  columns: {
    id: {},
    reason: {},
    tripId: {},
    failedTankerId: {},
    status: { variant: "select" },
    openedAt: {},
  },
})

const incidentStatusOptions = [
  { label: "Open", value: "open" },
  { label: "Resolved", value: "resolved" },
]

function DeliveryTripsTable({
  trips,
  requests,
  receipts,
  selectedTripId,
  activeOnly,
  onOpenRequest,
}: {
  trips: readonly Trip[]
  requests: readonly RequestRecord[]
  receipts: readonly Receipt[]
  selectedTripId?: string
  activeOnly: boolean
  onOpenRequest: OpenRequest
}) {
  const rows = useMemo<DeliveryRow[]>(
    () => {
      const receiptsByTrip = new Map(receipts.map((receipt) => [receipt.tripId, receipt]))
      return trips.map((trip) => ({
        trip,
        request: requests.find(({ id }) => id === trip.requestId),
        receipt: receiptsByTrip.get(trip.id),
      }))
    },
    [trips, requests, receipts],
  )

  const columns = useMemo<ColumnDef<DataTableFeatures, DeliveryRow>[]>(
    () => [
      {
        id: "id",
        accessorFn: (row) => row.trip.id,
        size: 100,
        enableHiding: false,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => (
          <a
            className="text-link"
            id={`trip-${row.original.trip.id}`}
            href={deliveryHref(row.original.trip.id, activeOnly)}
          >
            {row.original.trip.id}
          </a>
        ),
        meta: { label: "Trip", isRowHeader: true },
      },
      {
        id: "destination",
        accessorFn: (row) =>
          row.request ? `${row.request.site.name} ${row.request.id}` : row.trip.requestId,
        size: 196,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => {
          const { request, trip } = row.original
          return request ? (
            <button
              className="site-button"
              type="button"
              onClick={(event) => onOpenRequest(request, event.currentTarget)}
            >
              <span className="row-name">{request.site.name}</span>
              <span className="row-id">{request.id}</span>
            </button>
          ) : (
            trip.requestId
          )
        },
        meta: { label: "Destination" },
      },
      {
        id: "tankerId",
        accessorFn: (row) => row.trip.tankerId,
        size: 104,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => <TankerLink id={row.original.trip.tankerId} />,
        meta: { label: "Tanker" },
      },
      {
        id: "state",
        accessorFn: (row) => row.trip.state,
        size: 164,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => <Badge state={row.original.trip.state} />,
        meta: {
          label: "Status",
          variant: "select",
          options: deliveryStatusOptions,
        },
      },
      {
        id: "plannedLitres",
        accessorFn: (row) => row.trip.plannedLitres,
        size: 140,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => litres(row.original.trip.plannedLitres),
        meta: { label: "Planned volume", align: "right" },
      },
      {
        id: "deliveredLitres",
        accessorFn: (row) => row.receipt?.litres ?? -1,
        size: 128,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => (row.original.receipt ? litres(row.original.receipt.litres) : "-"),
        meta: { label: "Receipt", align: "right" },
      },
      {
        id: "eta",
        accessorFn: (row) => row.trip.eta ?? Number.POSITIVE_INFINITY,
        size: 120,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => (row.original.trip.eta !== null ? clock(row.original.trip.eta) : "-"),
        meta: { label: "ETA", align: "right" },
      },
    ],
    [activeOnly, onOpenRequest],
  )

  const { table } = useDataTable({
    mode: "client",
    data: rows,
    columns,
    config: deliveriesTableConfig,
    getRowId: (row) => row.trip.id,
  })

  return (
    <DataTable
      table={table}
      regionLabel="Delivery trips"
      className="dispatch-data-table"
      getRowProps={(row) => ({
        "aria-current": selectedTripId === row.original.trip.id ? "true" : undefined,
      })}
    >
      <DataTableToolbar table={table} globalFilterPlaceholder="Search trips..." />
    </DataTable>
  )
}

function IncidentRecordsTable({
  incidents,
  selectedIncidentId,
  openOnly,
}: {
  incidents: readonly Incident[]
  selectedIncidentId?: string
  openOnly: boolean
}) {
  const data = useMemo(() => [...incidents], [incidents])

  const columns = useMemo<ColumnDef<DataTableFeatures, Incident>[]>(
    () => [
      {
        accessorKey: "id",
        size: 112,
        enableHiding: false,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => (
          <a
            className="text-link"
            id={`incident-${row.original.id}`}
            href={incidentHref(row.original.id, openOnly)}
          >
            {row.original.id}
          </a>
        ),
        meta: { label: "Incident", isRowHeader: true },
      },
      {
        accessorKey: "reason",
        size: 208,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        meta: { label: "Reason" },
      },
      {
        accessorKey: "tripId",
        size: 104,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        meta: { label: "Trip" },
      },
      {
        accessorKey: "failedTankerId",
        size: 108,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        meta: { label: "Tanker" },
      },
      {
        id: "status",
        accessorFn: (row) => (row.resolvedAt === null ? "open" : "resolved"),
        size: 136,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => <Badge state={row.original.resolvedAt === null ? "open" : "resolved"} />,
        meta: {
          label: "Status",
          variant: "select",
          options: incidentStatusOptions,
        },
      },
      {
        accessorKey: "openedAt",
        size: 164,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => timestamp(row.original.openedAt),
        meta: { label: "Opened", align: "right" },
      },
    ],
    [openOnly],
  )

  const { table } = useDataTable({
    mode: "client",
    data,
    columns,
    config: incidentsTableConfig,
    getRowId: (row) => row.id,
  })

  return (
    <DataTable
      table={table}
      regionLabel="Incident records"
      className="dispatch-data-table"
      getRowProps={(row) => ({
        "aria-current": selectedIncidentId === row.original.id ? "true" : undefined,
      })}
    >
      <DataTableToolbar table={table} globalFilterPlaceholder="Search incidents..." />
    </DataTable>
  )
}

export function OperationsRecords({ page, filter, selectedTrip, selectedTanker, selectedIncidentId, view, scenario, onOpenRequest, onReplace, onConfirmReceipt }: {
  selectedTrip?: Trip
  selectedTanker: string | null
  selectedIncidentId: string | null
  page: RecordPage
  filter: string | null
  view: Operations
  scenario: Scenario
  onOpenRequest: OpenRequest
  onReplace: (review: ReplacementReview) => Promise<ReplacementResult>
  onConfirmReceipt: (review: ReceiptReview) => Promise<ReceiptResult>
}) {
  const { title, description } = labels[page]
  const tankers = filter === "available" ? view.tankers.filter(({ status }) => status === "available") : view.tankers
  const destination = view.requests.find(({ id }) => id === selectedTrip?.requestId)
  const listHref = filter === "active" ? "#deliveries?status=active" : "#deliveries"
  const trips = filter === "active" ? view.activeTrips : scenario.trips
  const incidents = filter === "open" ? view.openIncidents : scenario.incidents
  const selectedIncident = page === "incidents" ? scenario.incidents.find(({ id }) => id === selectedIncidentId) : undefined
  const incidentTrip = scenario.trips.find(({ id }) => id === selectedIncident?.tripId)
  const incidentRequest = view.requests.find(({ id }) => id === incidentTrip?.requestId)
  const deliveryIncident = view.openIncidents.find(({ tripId }) => tripId === selectedTrip?.id)
  const filterLabel = { available: "Available tankers", active: "Active trips", open: "Open incidents" }[filter ?? ""]

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>{title}</h1>
          <p>{description}</p>
        </div>
      </div>
      {selectedTrip && destination && (
        <Delivery
          key={selectedTrip.instanceId ?? selectedTrip.id}
          trip={selectedTrip}
          request={destination}
          receipt={scenario.receipts.find(({ tripId }) => tripId === selectedTrip.id)}
          listHref={listHref}
          onOpenRequest={onOpenRequest}
          onConfirmReceipt={onConfirmReceipt}
          incidentLink={deliveryIncident && incidentHref(deliveryIncident.id)}
        />
      )}
      {selectedIncident && incidentRequest && (
        <IncidentDetails
          key={selectedIncident.instanceId ?? selectedIncident.id}
          incident={selectedIncident}
          request={incidentRequest}
          view={view}
          listHref={filter === "open" ? "#incidents?status=open" : "#incidents"}
          onConfirm={onReplace}
        />
      )}
      <section className="records-panel" aria-labelledby="records-title">
        <div className="section-heading">
          <h2 id="records-title">{filterLabel ?? { fleet: "All tankers", deliveries: "All trips", incidents: "All incidents" }[page]}</h2>
          {filterLabel && (
            <a className="text-link" href={selectedTrip ? deliveryHref(selectedTrip.id) : selectedIncident ? incidentHref(selectedIncident.id) : `#${page}`}>
              Clear filter
            </a>
          )}
        </div>
        {page === "fleet" && <Fleet tankers={tankers} selected={selectedTanker} />}
        {page === "deliveries" && (trips.length ? (
          <DeliveryTripsTable
            trips={trips}
            requests={view.requests}
            receipts={scenario.receipts}
            selectedTripId={selectedTrip?.id}
            activeOnly={filter === "active"}
            onOpenRequest={onOpenRequest}
          />
        ) : (
          <EmptyRecords
            icon={<Waypoints size={22} strokeWidth={1.7} />}
            title={filter === "active" ? "No active trips" : "No delivery trips"}
            description="Assigned tankers and delivery timelines will appear here."
          />
        ))}
        {page === "incidents" && (incidents.length ? (
          <IncidentRecordsTable
            incidents={incidents}
            selectedIncidentId={selectedIncident?.id}
            openOnly={filter === "open"}
          />
        ) : (
          <EmptyRecords
            icon={<ShieldCheck size={22} strokeWidth={1.7} />}
            title={filter === "open" ? "No open incidents" : "No incidents recorded"}
            description="Disruptions will appear here when recorded in the simulation."
          />
        ))}
      </section>
    </>
  )
}
