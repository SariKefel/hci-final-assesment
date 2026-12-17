import { oldestFirst, type Priority, type RequestRecord, type RequestStatus, type Site } from "./scenario"

export interface RequestFilters {
  search?: string
  priority?: Priority
  district?: Site["district"]
  status?: RequestStatus | "outstanding"
  sort?: "priority" | "oldest"
}

export function queryRequests(requests: readonly RequestRecord[], filters: RequestFilters = {}) {
  const search = filters.search?.trim().toLowerCase()
  const rank = (request: RequestRecord) => request.priorityRank ?? Infinity
  return requests.filter((request) => {
    const matchesStatus = filters.status === "outstanding" ? request.outstanding > 0 :
      !filters.status || request.status === filters.status
    return matchesStatus &&
      (!filters.priority || request.priority === filters.priority) &&
      (!filters.district || request.site.district === filters.district) &&
      (!search || [request.id, request.site.name, request.site.district].some((text) => text.toLowerCase().includes(search)))
  }).sort(filters.sort === "oldest" ? oldestFirst : (a, b) => rank(a) - rank(b) || oldestFirst(a, b))
}
