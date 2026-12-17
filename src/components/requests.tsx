import { ArrowDownWideNarrow, ArrowUpRight, ListFilter, Plus, Search } from "lucide-react"
import { useRef, useState } from "react"
import { queryRequests, type RequestFilters } from "@/domain/request-query"
import { sites, type RequestRecord } from "@/domain/scenario"
import { age, litres } from "@/lib/format"
import { Button } from "./arc/button/button"
import type { OpenRequest } from "./overview"
import { Badge, EmptyRecords, TableRegion } from "./record-ui"

const districts = [...new Set(sites.map(({ district }) => district))].sort()

export function Requests({
  requests, initialStatus, onOpenRequest, onAdd,
}: {
  requests: readonly RequestRecord[]
  initialStatus?: RequestFilters["status"]
  onOpenRequest: OpenRequest
  onAdd: (trigger: HTMLElement) => void
}) {
  const [filters, setFilters] = useState<RequestFilters>({ status: initialStatus })
  const searchInput = useRef<HTMLInputElement>(null)
  const rows = queryRequests(requests, filters)
  const filtered = Boolean(filters.search?.trim() || filters.district || filters.priority || filters.status)
  const emptyQueue = !requests.some(({ status }) => status === "queued") && (filters.status === "queued" || !requests.length)

  function setFilter<Key extends keyof RequestFilters>(key: Key, value: RequestFilters[Key]) {
    setFilters((previous) => ({ ...previous, [key]: value }))
  }

  function clearFilters() {
    setFilters(({ sort }) => ({ sort }))
    searchInput.current?.focus()
  }

  return (
    <>
      <div className="page-heading">
        <div><h1 id="page-title" tabIndex={-1}>Water requests</h1><p>Compare priority and waiting time. Correct demand before dispatch.</p></div>
        <Button type="button" className="app-button" onClick={(event) => onAdd(event.currentTarget)}><Plus size={17} aria-hidden="true" /> Add request</Button>
      </div>
      <section className="records-panel" aria-labelledby="requests-title">
        <div className="section-heading">
          <div><h2 id="requests-title">Request list</h2><p>Queue rank follows priority, receipt time, then request ID.</p></div>
          <span className="record-count" role="status">{rows.length} of {requests.length} requests</span>
        </div>
        <div className="request-filters">
          <label className="filter-field search-field">
            <span>Search</span>
            <span className="field-icon"><Search size={17} aria-hidden="true" />
              <input ref={searchInput} type="search" placeholder="Site, district or request ID" value={filters.search ?? ""} onChange={(event) => setFilter("search", event.currentTarget.value)} />
            </span>
          </label>
          <label className="filter-field">
            <span>Priority</span>
            <select value={filters.priority ?? ""} onChange={(event) => setFilter("priority", (event.currentTarget.value || undefined) as RequestFilters["priority"])}>
              <option value="">All priorities</option><option value="critical">Critical</option><option value="standard">Standard</option>
            </select>
          </label>
          <label className="filter-field">
            <span>District</span>
            <select value={filters.district ?? ""} onChange={(event) => setFilter("district", (event.currentTarget.value || undefined) as RequestFilters["district"])}>
              <option value="">All districts</option>{districts.map((district) => <option key={district}>{district}</option>)}
            </select>
          </label>
          <label className="filter-field">
            <span>Status</span>
            <select value={filters.status ?? ""} onChange={(event) => setFilter("status", (event.currentTarget.value || undefined) as RequestFilters["status"])}>
              <option value="">All statuses</option><option value="queued">Queued only</option><option value="outstanding">Outstanding only</option>
              <option value="en route">En route</option><option value="blocked">Blocked</option><option value="awaiting receipt">Awaiting receipt</option><option value="fulfilled">Fulfilled</option>
            </select>
          </label>
          <label className="filter-field">
            <span>Sort by</span>
            <span className="field-icon"><ArrowDownWideNarrow size={17} aria-hidden="true" />
              <select value={filters.sort ?? "priority"} onChange={(event) => setFilter("sort", event.currentTarget.value === "oldest" ? "oldest" : "priority")}>
                <option value="priority">Priority order</option><option value="oldest">Oldest first</option>
              </select>
            </span>
          </label>
        </div>
        {(rows.length > 0 || emptyQueue) && filtered && (
          <div className="filter-actions"><button className="text-link" type="button" onClick={clearFilters}><ListFilter size={15} aria-hidden="true" /> Clear filters</button></div>
        )}
        {rows.length ? (
          <TableRegion label="Water requests">
            <table className="record-table request-table">
              <thead><tr>
                <th scope="col">Rank</th><th scope="col">Site</th><th scope="col">District</th><th scope="col">Priority</th>
                <th scope="col" className="numeric">Age</th><th scope="col" className="numeric">Requested</th>
                <th scope="col" className="numeric">Outstanding</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Details</span></th>
              </tr></thead>
              <tbody>
                {rows.map((request) => (
                  <tr key={request.id}>
                    <td>{request.priorityRank === null ? <span className="subtle">-</span> : <span className="rank-number">{request.priorityRank}</span>}</td>
                    <th scope="row">
                      <button className="site-button" type="button" onClick={(event) => onOpenRequest(request, event.currentTarget)}>
                        <span className="row-name">{request.site.name}</span><span className="row-id">{request.id}</span>
                      </button>
                    </th>
                    <td>{request.site.district}</td><td><Badge state={request.priority} /></td>
                    <td className="numeric">{age(request.ageMinutes)}</td><td className="numeric">{litres(request.requestedLitres)}</td>
                    <td className="numeric weight-semibold">{litres(request.outstanding)}</td><td><Badge state={request.status} /></td>
                    <td className="numeric"><button className="row-action" type="button" aria-label={`View ${request.id} ${request.site.name}`} onClick={(event) => onOpenRequest(request, event.currentTarget)}><ArrowUpRight size={17} aria-hidden="true" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableRegion>
        ) : emptyQueue ? (
          <EmptyRecords title="The queue is empty"><p>No requests are waiting for assignment.</p></EmptyRecords>
        ) : (
          <EmptyRecords title="No matching requests">
            <p>Try another search or clear the filters to see more requests.</p>
            <Button variant="secondary" size="sm" type="button" onClick={clearFilters}>Clear filters</Button>
          </EmptyRecords>
        )}
      </section>
    </>
  )
}
