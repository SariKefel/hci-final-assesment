import type { ColumnDef } from "@tanstack/react-table"
import { Truck } from "lucide-react"
import { useMemo } from "react"
import { DataTable } from "@/components/data-table/data-table"
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header"
import { DataTableToolbar } from "@/components/data-table/data-table-toolbar"
import type { TankerRecord } from "@/domain/scenario"
import { useDataTable } from "@/hooks/use-data-table"
import { createDataTableConfig } from "@/lib/data-table-config"
import type { DataTableFeatures } from "@/lib/data-table-features"
import { clock, litres } from "@/lib/format"
import { TripLink } from "./delivery"
import { Badge, EmptyRecords } from "./record-ui"

const fleetTableConfig = createDataTableConfig({
  id: "fleet",
  columns: {
    id: {},
    status: { variant: "select" },
    position: {},
    trip: {},
    capacity: {},
    travelMinutes: {},
    eta: {},
  },
})

const fleetStatusOptions = [
  { label: "Available", value: "available" },
  { label: "Assigned", value: "assigned" },
  { label: "Out of service", value: "out of service" },
]

function FleetTable({ tankers, selected }: { tankers: TankerRecord[]; selected: string | null }) {
  const columns = useMemo<ColumnDef<DataTableFeatures, TankerRecord>[]>(
    () => [
      {
        accessorKey: "id",
        size: 100,
        enableHiding: false,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        meta: { label: "Tanker", isRowHeader: true },
      },
      {
        accessorKey: "status",
        size: 148,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => <Badge state={row.original.status} />,
        meta: {
          label: "Status",
          variant: "select",
          options: fleetStatusOptions,
        },
      },
      {
        accessorKey: "position",
        size: 204,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        meta: { label: "Simulated position" },
      },
      {
        id: "trip",
        accessorFn: (row) => row.trip?.id ?? "",
        size: 104,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => (row.original.trip ? <TripLink id={row.original.trip.id} /> : "-"),
        meta: { label: "Trip" },
      },
      {
        accessorKey: "capacity",
        size: 118,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => litres(row.original.capacity),
        meta: { label: "Capacity", align: "right" },
      },
      {
        id: "travelMinutes",
        accessorFn: (row) => row.travelMinutes ?? Number.POSITIVE_INFINITY,
        size: 124,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => (row.original.travelMinutes === null ? "-" : `${row.original.travelMinutes} min`),
        meta: { label: "Travel time", align: "right" },
      },
      {
        id: "eta",
        accessorFn: (row) => row.eta ?? Number.POSITIVE_INFINITY,
        size: 140,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => (row.original.eta === null ? "-" : clock(row.original.eta)),
        meta: { label: "Simulated ETA", align: "right" },
      },
    ],
    [],
  )

  const { table } = useDataTable({
    mode: "client",
    data: tankers,
    columns,
    config: fleetTableConfig,
    getRowId: (row) => row.id,
  })

  return (
    <DataTable
      table={table}
      regionLabel="Tankers"
      className="dispatch-data-table"
      getRowProps={(row) => ({
        "aria-current": selected === row.original.id ? "true" : undefined,
      })}
    >
      <DataTableToolbar table={table} globalFilterPlaceholder="Search tankers..." />
    </DataTable>
  )
}

export function Fleet({ tankers, selected }: { tankers: TankerRecord[]; selected: string | null }) {
  if (!tankers.length) {
    return (
      <EmptyRecords
        icon={<Truck size={22} strokeWidth={1.7} />}
        title="No available tankers"
        description="Every tanker is currently assigned or out of service."
      />
    )
  }

  return <FleetTable tankers={tankers} selected={selected} />
}
