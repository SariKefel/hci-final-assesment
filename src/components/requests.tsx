import type { ColumnDef } from "@tanstack/react-table"
import { ArrowDownWideNarrow, ArrowUpRight, ChevronDown, ListFilter, Plus, Search } from "lucide-react"
import { useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react"
import { Button } from "@/components/arc/button/button"
import { SearchField } from "@/components/arc/search-field/search-field"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
import { DataTable } from "@/components/data-table/data-table"
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header"
import { DataTableViewOptions } from "@/components/data-table/data-table-view-options"
import { queryRequests, type RequestFilters } from "@/domain/request-query"
import { sites, type RequestRecord } from "@/domain/scenario"
import { useDataTable } from "@/hooks/use-data-table"
import { createDataTableConfig } from "@/lib/data-table-config"
import type { DataTableFeatures } from "@/lib/data-table-features"
import { age, litres } from "@/lib/format"
import type { OpenRequest } from "./overview"
import { Badge, EmptyRecords } from "./record-ui"

const districts = [...new Set(sites.map(({ district }) => district))].sort()

const requestsTableConfig = createDataTableConfig({
  id: "requests",
  columns: {
    priorityRank: {},
    site: {},
    district: {},
    priority: {},
    ageMinutes: {},
    requestedLitres: {},
    outstanding: {},
    status: {},
  },
  enableGlobalFilter: false,
})

export function Requests({
  requests,
  initialStatus,
  onOpenRequest,
  onAdd,
}: {
  requests: readonly RequestRecord[]
  initialStatus?: RequestFilters["status"]
  onOpenRequest: OpenRequest
  onAdd: (trigger: HTMLElement) => void
}) {
  const [filters, setFilters] = useState<RequestFilters>({ status: initialStatus })
  const searchInput = useRef<HTMLInputElement>(null)
  const rows = useMemo(() => queryRequests(requests, filters), [requests, filters])
  const filtered = Boolean(filters.search?.trim() || filters.district || filters.priority || filters.status)
  const emptyQueue = !requests.some(({ status }) => status === "queued") && (filters.status === "queued" || !requests.length)

  const columns = useMemo<ColumnDef<DataTableFeatures, RequestRecord>[]>(
    () => [
      {
        id: "priorityRank",
        accessorFn: (row) => row.priorityRank ?? Number.POSITIVE_INFINITY,
        size: 100,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => (
          row.original.priorityRank === null
            ? <span className="subtle">-</span>
            : <span className="rank-number">{row.original.priorityRank}</span>
        ),
        meta: { label: "Rank" },
      },
      {
        id: "site",
        accessorFn: (row) => `${row.site.name} ${row.id}`,
        size: 178,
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
        size: 112,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        meta: { label: "District" },
      },
      {
        accessorKey: "priority",
        size: 120,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => <Badge state={row.original.priority} />,
        meta: { label: "Priority" },
      },
      {
        accessorKey: "ageMinutes",
        size: 108,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => age(row.original.ageMinutes),
        meta: { label: "Age", align: "right" },
      },
      {
        accessorKey: "requestedLitres",
        size: 124,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => litres(row.original.requestedLitres),
        meta: { label: "Requested", align: "right" },
      },
      {
        accessorKey: "outstanding",
        size: 128,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => litres(row.original.outstanding),
        meta: { label: "Outstanding", align: "right", cellClassName: "weight-semibold" },
      },
      {
        accessorKey: "status",
        size: 152,
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => <Badge state={row.original.status} />,
        meta: { label: "Status" },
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
              type="button"
              aria-label={`View ${row.original.id} ${row.original.site.name}`}
              onClick={(event) => onOpenRequest(row.original, event.currentTarget)}
            >
              <ArrowUpRight size={17} aria-hidden="true" />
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
    config: requestsTableConfig,
    getRowId: (row) => row.id,
  })

  function setFilter<Key extends keyof RequestFilters>(key: Key, value: RequestFilters[Key]) {
    if (key === "sort") table.resetSorting()
    setFilters((previous) => ({ ...previous, [key]: value }))
  }

  function clearFilters() {
    setFilters(({ sort }) => ({ sort }))
    searchInput.current?.focus()
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>Water requests</h1>
          <p>Compare priority and waiting time. Correct demand before dispatch.</p>
        </div>
        <Button type="button" className="app-button" onClick={(event) => onAdd(event.currentTarget)}>
          <Plus size={17} aria-hidden="true" /> Add request
        </Button>
      </div>
      <section className="records-panel" aria-labelledby="requests-title">
        <div className="section-heading">
          <div>
            <h2 id="requests-title">Request list</h2>
            <p>Queue rank follows priority, receipt time, then request ID.</p>
          </div>
          <div className="requests-heading-actions">
            <span className="record-count" role="status">{rows.length} of {requests.length} requests</span>
            <DataTableViewOptions table={table} align="end" />
          </div>
        </div>
        <div className="request-filters">
          <div className="search-field">
            <SearchField
              ref={searchInput}
              label="Search"
              placeholder="Site, district or request ID"
              value={filters.search ?? ""}
              onValueChange={(value) => setFilter("search", value)}
            />
          </div>
          <FilterSelect
            label="Priority"
            value={filters.priority ?? ""}
            onChange={(event) => setFilter("priority", (event.currentTarget.value || undefined) as RequestFilters["priority"])}
          >
            <option value="">All priorities</option>
            <option value="critical">Critical</option>
            <option value="standard">Standard</option>
          </FilterSelect>
          <FilterSelect
            label="District"
            value={filters.district ?? ""}
            onChange={(event) => setFilter("district", (event.currentTarget.value || undefined) as RequestFilters["district"])}
          >
            <option value="">All districts</option>
            {districts.map((district) => <option key={district}>{district}</option>)}
          </FilterSelect>
          <FilterSelect
            label="Status"
            value={filters.status ?? ""}
            onChange={(event) => setFilter("status", (event.currentTarget.value || undefined) as RequestFilters["status"])}
          >
            <option value="">All statuses</option>
            <option value="queued">Queued only</option>
            <option value="outstanding">Outstanding only</option>
            <option value="en route">En route</option>
            <option value="blocked">Blocked</option>
            <option value="awaiting receipt">Awaiting receipt</option>
            <option value="fulfilled">Fulfilled</option>
          </FilterSelect>
          <FilterSelect
            label="Sort by"
            leadingIcon={<ArrowDownWideNarrow size={16} aria-hidden="true" />}
            value={filters.sort ?? "priority"}
            onChange={(event) => setFilter("sort", event.currentTarget.value === "oldest" ? "oldest" : "priority")}
          >
            <option value="priority">Priority order</option>
            <option value="oldest">Oldest first</option>
          </FilterSelect>
        </div>
        {(rows.length > 0 || emptyQueue) && filtered && (
          <div className="filter-actions">
            <Button variant="ghost" size="sm" type="button" onClick={clearFilters}>
              <ListFilter size={15} aria-hidden="true" /> Clear filters
            </Button>
          </div>
        )}
        {rows.length ? (
          <DataTable
            table={table}
            regionLabel="Water requests"
            className="dispatch-data-table"
          />
        ) : emptyQueue ? (
          <EmptyRecords
            title="The queue is empty"
            description="No requests are waiting for assignment."
          />
        ) : (
          <EmptyRecords
            icon={<Search size={22} strokeWidth={1.7} />}
            title="No matching requests"
            description="Try another search or clear the filters to see more requests."
            action={
              <Button variant="secondary" size="sm" type="button" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        )}
      </section>
    </>
  )
}

function FilterSelect({ label, leadingIcon, children, ...props }: ComponentProps<"select"> & {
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
