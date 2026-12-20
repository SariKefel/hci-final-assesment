import {
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Layers,
  ListFilter,
  MapPin,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Truck,
  X,
} from "lucide-react"
import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from "react"
import { Alert } from "@/components/arc/alert/alert"
import { Button } from "@/components/arc/button/button"
import { SearchField } from "@/components/arc/search-field/search-field"
import {
  Map as MapCanvas,
  MapControls,
  MapMarker,
  MapPopup,
  MapRoute,
  MarkerContent,
  MarkerTooltip,
  type MapRef,
} from "@/components/ui/map"
import {
  mapDefaultBounds,
  mapDefaultCenter,
  resolveMapSelectedTrip,
  selectOperationsMap,
  type Coordinates,
  type MapLayerFilter,
  type MapSelection,
  type MapStatusFilter,
  type OperationsMapFilters,
  type RouteMapSegment,
  type SiteMapMarker,
  type TankerMapItem,
} from "@/domain/operations-map"
import {
  sites,
  type Operations,
  type RequestRecord,
  type Site,
  type SiteId,
  type TankerRecord,
} from "@/domain/scenario"
import { age, clock, litres } from "@/lib/format"
import { Badge, EmptyRecords, FilterSelect, recordStates } from "./record-ui"

const districts = [...new Set(sites.map(({ district }) => district))].sort()
const desktopLegendQuery = "(min-width: 60.01rem)"

type MarkerVisualKey = keyof typeof recordStates

function siteVisualKey(marker: SiteMapMarker): MarkerVisualKey {
  if (marker.status === "blocked") return "blocked"
  if (marker.hasCritical) return "critical"
  return marker.status
}

function tankerVisualKey(item: TankerMapItem): MarkerVisualKey {
  if (item.tanker.status === "out of service") return "out of service"
  if (item.tanker.trip?.state === "blocked") return "blocked"
  if (item.tanker.trip?.state === "awaiting receipt") return "awaiting receipt"
  return item.tanker.status
}

function readTokenColor(token: string, fallback: string) {
  if (typeof window === "undefined") return fallback
  const value = getComputedStyle(document.documentElement).getPropertyValue(token).trim()
  return value || fallback
}

function routeStyle(state: RouteMapSegment["state"]) {
  if (state === "blocked") {
    return { color: readTokenColor("--destructive", "#a32d3c"), dashArray: [6, 4] as [number, number] }
  }
  if (state === "awaiting receipt") {
    return { color: readTokenColor("--success", "#176151"), dashArray: [2, 2] as [number, number] }
  }
  return { color: readTokenColor("--primary", "#174fba"), dashArray: undefined }
}

const legendSiteEntries: { key: MarkerVisualKey; label: string }[] = [
  { key: "critical", label: "Critical (queued)" },
  { key: "blocked", label: "Blocked" },
  { key: "queued", label: "Queued" },
  { key: "en route", label: "En route" },
  { key: "awaiting receipt", label: "Awaiting receipt" },
  { key: "fulfilled", label: "Fulfilled" },
]

const legendTankerEntries: { key: MarkerVisualKey; label: string }[] = [
  { key: "available", label: "Available" },
  { key: "assigned", label: "Assigned" },
  { key: "awaiting receipt", label: "At destination" },
  { key: "out of service", label: "Out of service" },
]

class MapErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    this.props.onError()
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function tankerOffsets(items: readonly TankerMapItem[]): Map<string, [number, number]> {
  const groups = new Map<string, TankerMapItem[]>()
  for (const item of items) {
    const key = `${item.coordinates[0].toFixed(5)},${item.coordinates[1].toFixed(5)}`
    const existing = groups.get(key)
    if (existing) existing.push(item)
    else groups.set(key, [item])
  }

  const offsets = new Map<string, [number, number]>()
  for (const group of groups.values()) {
    group.forEach((item, index) => {
      const spreadX = group.length > 1 ? (index - (group.length - 1) / 2) * 82 : 0
      const baseX = item.tanker.trip?.state === "awaiting receipt" ? 36 : 0
      const baseY = item.tanker.trip?.state === "awaiting receipt" ? -28 : 0
      offsets.set(item.tanker.id, [baseX + spreadX, baseY])
    })
  }
  return offsets
}

function projectToPercent([lng, lat]: Coordinates) {
  const [[minLng, minLat], [maxLng, maxLat]] = mapDefaultBounds
  const x = ((lng - minLng) / (maxLng - minLng)) * 100
  const y = (1 - (lat - minLat) / (maxLat - minLat)) * 100
  return { x: Math.min(92, Math.max(8, x)), y: Math.min(90, Math.max(12, y)) }
}

function SitePinButton({
  marker,
  selected,
  onClick,
}: {
  marker: SiteMapMarker
  selected: boolean
  onClick: (marker: SiteMapMarker, trigger: HTMLElement) => void
}) {
  const visual = recordStates[siteVisualKey(marker)]
  const Icon = visual.Icon
  const statusLabel = recordStates[marker.status].label
  const label = marker.extraCount > 0
    ? `${marker.site.name} (${marker.requests.length} requests, ${litres(marker.outstanding)} remaining)`
    : `${marker.site.name} · ${marker.primaryRequest.id} · ${statusLabel} · ${litres(marker.outstanding)}`
  return (
    <button
      type="button"
      className="map-pin map-pin-site"
      data-tone={visual.tone}
      data-selected={selected ? "true" : undefined}
      aria-label={label}
      aria-pressed={selected}
      onClick={(event) => {
        event.stopPropagation()
        onClick(marker, event.currentTarget)
      }}
    >
      <span className="map-pin-icon">
        <Icon size={13} strokeWidth={2.2} aria-hidden="true" />
      </span>
      <span className="map-pin-label">{marker.site.name}</span>
      {marker.extraCount > 0 && (
        <span className="map-pin-count" aria-hidden="true">+{marker.extraCount}</span>
      )}
    </button>
  )
}

function TankerPinButton({
  item,
  selected,
  onClick,
}: {
  item: TankerMapItem
  selected: boolean
  onClick: (item: TankerMapItem, trigger: HTMLElement) => void
}) {
  const visual = recordStates[tankerVisualKey(item)]
  const Icon = visual.Icon
  const statusLabel = recordStates[item.tanker.status].label
  const label = item.tanker.trip
    ? `Tanker ${item.tanker.id} · ${statusLabel} · ${item.tanker.trip.id} · ${item.tanker.position}`
    : `Tanker ${item.tanker.id} · ${statusLabel} · ${litres(item.tanker.capacity)}`
  return (
    <button
      type="button"
      className="map-pin map-pin-tanker"
      data-tone={visual.tone}
      data-selected={selected ? "true" : undefined}
      aria-label={label}
      aria-pressed={selected}
      onClick={(event) => {
        event.stopPropagation()
        onClick(item, event.currentTarget)
      }}
    >
      <span className="map-pin-icon">
        <Icon size={13} strokeWidth={2.1} aria-hidden="true" />
      </span>
      <span className="map-pin-label">{item.tanker.id}</span>
      <span className="map-pin-status">{visual.label}</span>
    </button>
  )
}

function MultiRequestPickerContent({
  site,
  onSelect,
  onDismiss,
}: {
  site: SiteMapMarker
  onSelect: (request: RequestRecord, trigger: HTMLElement) => void
  onDismiss: () => void
}) {
  const firstButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const frame = requestAnimationFrame(() => firstButton.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [site.site.id])

  return (
    <div
      role="dialog"
      aria-label={`${site.site.name} requests`}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation()
          onDismiss()
        }
      }}
    >
      <div className="map-popup-head">
        <strong>{site.site.name}</strong>
        <span className="subtle">{site.requests.length} requests</span>
      </div>
      <ul className="map-popup-list">
        {site.requests.map((request, index) => (
          <li key={request.id}>
            <button
              ref={index === 0 ? firstButton : undefined}
              type="button"
              className="map-popup-item"
              onClick={(event) => onSelect(request, event.currentTarget)}
            >
              <div className="map-popup-item-top">
                <strong>{request.id}</strong>
                <Badge state={request.status} />
              </div>
              <span className="subtle">
                {litres(request.outstanding)} remaining · {age(request.ageMinutes)} wait
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function FallbackMapCanvas({
  siteMarkers,
  tankers,
  routes,
  selected,
  popupSite,
  onSiteClick,
  onTankerClick,
  onPopupSelect,
  onPopupDismiss,
}: {
  siteMarkers: readonly SiteMapMarker[]
  tankers: readonly TankerMapItem[]
  routes: readonly RouteMapSegment[]
  selected?: MapSelection
  popupSite?: SiteMapMarker
  onSiteClick: (marker: SiteMapMarker, trigger: HTMLElement) => void
  onTankerClick: (item: TankerMapItem, trigger: HTMLElement) => void
  onPopupSelect: (request: RequestRecord, trigger: HTMLElement) => void
  onPopupDismiss: () => void
}) {
  const offsets = useMemo(() => tankerOffsets(tankers), [tankers])
  const popupPos = popupSite ? projectToPercent(popupSite.coordinates) : undefined

  return (
    <div className="map-fallback-canvas map-fallback-grid" role="region" aria-label="Synthetic Klang Valley operations map fallback">
      <svg className="map-fallback-routes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {routes.map((segment) => {
          const from = projectToPercent(segment.from)
          const to = projectToPercent(segment.to)
          const style = routeStyle(segment.state)
          return (
            <line
              key={segment.tripId}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke={style.color}
              strokeWidth={0.75}
              strokeDasharray={segment.state === "blocked" ? "2 1.5" : segment.state === "awaiting receipt" ? "0.8 0.9" : undefined}
            />
          )
        })}
      </svg>
      {siteMarkers.map((marker) => {
        const pos = projectToPercent(marker.coordinates)
        const isSelected = selected?.kind === "request" && marker.requests.some(({ id }) => id === selected.id)
        return (
          <div
            key={marker.site.id}
            className="map-fallback-pin"
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
          >
            <SitePinButton marker={marker} selected={isSelected} onClick={onSiteClick} />
          </div>
        )
      })}
      {tankers.map((item) => {
        const pos = projectToPercent(item.coordinates)
        const [dx, dy] = offsets.get(item.tanker.id) ?? [0, 0]
        const isSelected = selected?.kind === "tanker" && selected.id === item.tanker.id
        return (
          <div
            key={item.tanker.id}
            className="map-fallback-pin"
            style={{ left: `${pos.x}%`, top: `${pos.y}%`, transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))` }}
          >
            <TankerPinButton item={item} selected={isSelected} onClick={onTankerClick} />
          </div>
        )
      })}
      {popupSite && popupPos && (
        <div
          className="map-fallback-popup"
          style={{ left: `${popupPos.x}%`, top: `${popupPos.y}%` }}
        >
          <button
            type="button"
            className="map-fallback-popup-close"
            aria-label="Close popup"
            onClick={onPopupDismiss}
          >
            <X size={14} aria-hidden="true" />
          </button>
          <MultiRequestPickerContent
            site={popupSite}
            onSelect={onPopupSelect}
            onDismiss={onPopupDismiss}
          />
        </div>
      )}
    </div>
  )
}

export function OperationsMap({
  view,
  filters,
  selected,
  onFiltersChange,
  onOpenRequest,
  onOpenTanker,
}: {
  view: Operations
  filters: OperationsMapFilters
  selected?: MapSelection
  onFiltersChange: (next: OperationsMapFilters) => void
  onOpenRequest: (request: RequestRecord, trigger: HTMLElement) => void
  onOpenTanker: (tanker: TankerRecord, trigger: HTMLElement) => void
}) {
  const projection = useMemo(() => selectOperationsMap(view, filters), [view, filters])
  const offsets = useMemo(() => tankerOffsets(projection.tankers), [projection.tankers])
  const [listOpen, setListOpen] = useState(true)
  const [legendOpen, setLegendOpen] = useState(() =>
    typeof window === "undefined" ? true : window.matchMedia(desktopLegendQuery).matches,
  )
  const [tilesFailed, setTilesFailed] = useState(false)
  const [popupSiteId, setPopupSiteId] = useState<SiteId | null>(null)
  const mapRef = useRef<MapRef>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const collapseButton = useRef<HTMLButtonElement>(null)
  const reopenButton = useRef<HTMLButtonElement>(null)
  const popupOrigin = useRef<HTMLElement | null>(null)

  const handleTileError = useCallback(() => {
    setTilesFailed(true)
    setListOpen(true)
  }, [])

  useEffect(() => {
    const onOffline = () => handleTileError()
    window.addEventListener("offline", onOffline)
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      handleTileError()
    }
    return () => window.removeEventListener("offline", onOffline)
  }, [handleTileError])

  useEffect(() => {
    if (typeof window === "undefined") return
    const media = window.matchMedia(desktopLegendQuery)
    const onChange = (event: MediaQueryListEvent) => setLegendOpen(event.matches)
    media.addEventListener("change", onChange)
    return () => media.removeEventListener("change", onChange)
  }, [])

  const popupSite = useMemo(
    () => (popupSiteId ? projection.siteMarkers.find((marker) => marker.site.id === popupSiteId && marker.requests.length > 1) : undefined),
    [popupSiteId, projection.siteMarkers],
  )

  useEffect(() => {
    if (popupSiteId && !popupSite) setPopupSiteId(null)
  }, [popupSiteId, popupSite])

  const dismissPopup = useCallback(() => {
    setPopupSiteId(null)
    requestAnimationFrame(() => {
      const origin = popupOrigin.current
      if (origin?.isConnected) origin.focus()
    })
  }, [])

  const selectFromPopup = useCallback((request: RequestRecord, fallbackTrigger: HTMLElement) => {
    const origin = popupOrigin.current?.isConnected ? popupOrigin.current : fallbackTrigger
    setPopupSiteId(null)
    onOpenRequest(request, origin)
  }, [onOpenRequest])

  const collapseList = useCallback(() => {
    setListOpen(false)
    requestAnimationFrame(() => reopenButton.current?.focus())
  }, [])

  const expandList = useCallback(() => {
    setListOpen(true)
    requestAnimationFrame(() => collapseButton.current?.focus())
  }, [])

  const fitAll = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    const points: Coordinates[] = [
      ...projection.siteMarkers.map(({ coordinates }) => coordinates),
      ...projection.tankers.map(({ coordinates }) => coordinates),
    ]
    const padding = { top: 68, right: 64, bottom: 72, left: listOpen ? 372 : 64 }
    if (points.length >= 2) {
      const lngs = points.map(([lng]) => lng)
      const lats = points.map(([, lat]) => lat)
      map.fitBounds(
        [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
        { padding, maxZoom: 12.2, duration: 350 },
      )
      return
    }
    map.fitBounds(
      [[mapDefaultBounds[0][0], mapDefaultBounds[0][1]], [mapDefaultBounds[1][0], mapDefaultBounds[1][1]]],
      { padding, duration: 350 },
    )
  }, [projection.siteMarkers, projection.tankers, listOpen])

  function updateFilter<Key extends keyof OperationsMapFilters>(key: Key, value: OperationsMapFilters[Key]) {
    onFiltersChange({ ...filters, [key]: value })
  }

  function clearFilters() {
    onFiltersChange({})
    searchInput.current?.focus()
  }

  const handleSiteClick = useCallback((marker: SiteMapMarker, trigger: HTMLElement) => {
    if (marker.requests.length > 1) {
      popupOrigin.current = trigger
      setPopupSiteId(marker.site.id)
      return
    }
    setPopupSiteId(null)
    onOpenRequest(marker.primaryRequest, trigger)
  }, [onOpenRequest])

  const handleTankerClick = useCallback((item: TankerMapItem, trigger: HTMLElement) => {
    setPopupSiteId(null)
    onOpenTanker(item.tanker, trigger)
  }, [onOpenTanker])

  const locationValue = filters.siteId
    ? `site:${filters.siteId}`
    : filters.district
      ? `district:${filters.district}`
      : ""

  const kind: MapLayerFilter = filters.kind ?? "all"
  const selectedTripId = resolveMapSelectedTrip(view, selected)?.id

  return (
    <div className="ops-map-page">
      <div className="ops-map-header">
        <div>
          <h1 id="page-title" tabIndex={-1}>Operations map</h1>
          <p>Locate fictional sites, active deliveries and tankers across Petaling and Klang.</p>
        </div>
      </div>

      <div className="ops-map-stage" data-tile-fallback={tilesFailed ? "true" : undefined}>
        <div className="ops-map-canvas-wrap">
          <MapErrorBoundary
            onError={handleTileError}
            fallback={
              <FallbackMapCanvas
                siteMarkers={projection.siteMarkers}
                tankers={projection.tankers}
                routes={projection.routes}
                selected={selected}
                popupSite={popupSite}
                onSiteClick={handleSiteClick}
                onTankerClick={handleTankerClick}
                onPopupSelect={selectFromPopup}
                onPopupDismiss={dismissPopup}
              />
            }
          >
            <MapCanvas
              ref={mapRef}
              theme="light"
              center={[mapDefaultCenter[0], mapDefaultCenter[1]]}
              zoom={11.1}
              onTileError={handleTileError}
              className="ops-map-gl"
            >
              {projection.routes.map((segment) => {
                const isSelected = selectedTripId === segment.tripId
                const style = routeStyle(segment.state)
                return (
                  <MapRoute
                    key={segment.tripId}
                    id={`route-${segment.tripId}`}
                    coordinates={[
                      [segment.from[0], segment.from[1]],
                      [segment.to[0], segment.to[1]],
                    ]}
                    color={style.color}
                    width={isSelected ? 4.5 : 3}
                    opacity={isSelected ? 0.95 : 0.8}
                    dashArray={style.dashArray}
                    active={isSelected}
                  />
                )
              })}

              {projection.siteMarkers.map((marker) => {
                const isSelected = selected?.kind === "request" && marker.requests.some(({ id }) => id === selected.id)
                const statusLabel = recordStates[marker.status].label
                return (
                  <MapMarker
                    key={marker.site.id}
                    longitude={marker.coordinates[0]}
                    latitude={marker.coordinates[1]}
                  >
                    <MarkerContent>
                      <SitePinButton marker={marker} selected={isSelected} onClick={handleSiteClick} />
                    </MarkerContent>
                    <MarkerTooltip>
                      <div className="map-tooltip-body">
                        <strong>{marker.site.name}</strong>
                        <span>
                          {marker.extraCount > 0
                            ? `${marker.requests.length} requests · ${statusLabel} · ${litres(marker.outstanding)}`
                            : `${marker.primaryRequest.id} · ${statusLabel} · ${litres(marker.outstanding)}`}
                        </span>
                      </div>
                    </MarkerTooltip>
                  </MapMarker>
                )
              })}

              {projection.tankers.map((item) => {
                const isSelected = selected?.kind === "tanker" && selected.id === item.tanker.id
                const offset = offsets.get(item.tanker.id) ?? [0, 0]
                const statusLabel = recordStates[item.tanker.status].label
                return (
                  <MapMarker
                    key={item.tanker.id}
                    longitude={item.coordinates[0]}
                    latitude={item.coordinates[1]}
                    offset={offset}
                  >
                    <MarkerContent>
                      <TankerPinButton item={item} selected={isSelected} onClick={handleTankerClick} />
                    </MarkerContent>
                    <MarkerTooltip>
                      <div className="map-tooltip-body">
                        <strong>{item.tanker.id} · {statusLabel} · {litres(item.tanker.capacity)}</strong>
                        <span>
                          {item.tanker.position}
                          {item.tanker.eta !== null ? ` · ETA ${clock(item.tanker.eta)}` : ""}
                        </span>
                      </div>
                    </MarkerTooltip>
                  </MapMarker>
                )
              })}

              {popupSite && (
                <MapPopup
                  longitude={popupSite.coordinates[0]}
                  latitude={popupSite.coordinates[1]}
                  closeButton
                  onClose={dismissPopup}
                  className="map-multi-popup"
                >
                  <MultiRequestPickerContent
                    site={popupSite}
                    onSelect={selectFromPopup}
                    onDismiss={dismissPopup}
                  />
                </MapPopup>
              )}

              <MapControls position="bottom-right" showZoom className="ops-map-controls" />
            </MapCanvas>
          </MapErrorBoundary>

          {!listOpen && (
            <button
              ref={reopenButton}
              type="button"
              className="map-list-reopen"
              aria-expanded={false}
              aria-controls="map-list-panel"
              onClick={expandList}
            >
              <PanelLeftOpen size={16} aria-hidden="true" />
              <span>Show list</span>
              {projection.hasActiveFilters && <span className="map-filter-dot">Filtered</span>}
            </button>
          )}

          <div className="map-overlay-top-right">
            <span className="map-sim-pill" aria-label="Simulation: synthetic Klang Valley locations">
              <FlaskConical size={14} aria-hidden="true" />
              <span>Simulation · Synthetic Klang Valley locations</span>
            </span>
            {tilesFailed && (
              <div className="map-tile-alert">
                <Alert tone="warning" title="Map tiles unavailable — continue dispatching from the list">
                  Markers stay interactive over the fallback surface while basemap tiles are offline.
                </Alert>
              </div>
            )}
          </div>

          <div className="map-overlay-bottom-right">
            <button
              type="button"
              className="map-fit-button"
              aria-label="Fit all locations"
              onClick={fitAll}
            >
              <Maximize2 size={15} aria-hidden="true" />
              <span>Fit all</span>
            </button>

            <section className="map-legend" aria-label="Map legend">
              <button
                type="button"
                className="map-legend-toggle"
                aria-expanded={legendOpen}
                aria-controls="map-legend-body"
                onClick={() => setLegendOpen((open) => !open)}
              >
                <span className="map-legend-title">
                  <Layers size={14} aria-hidden="true" /> Legend
                </span>
                {legendOpen ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronUp size={15} aria-hidden="true" />}
              </button>
              {legendOpen && (
                <div id="map-legend-body" className="map-legend-body">
                  <div className="map-legend-group">
                    <span className="map-legend-heading">Sites</span>
                    <ul>
                      {legendSiteEntries.map(({ key, label }) => {
                        const { tone, Icon } = recordStates[key]
                        return (
                          <li key={key}>
                            <span className="legend-chip" data-tone={tone}>
                              <Icon size={12} aria-hidden="true" />
                            </span>
                            {label}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                  <div className="map-legend-group">
                    <span className="map-legend-heading">Tankers</span>
                    <ul>
                      {legendTankerEntries.map(({ key, label }) => {
                        const { tone, Icon } = recordStates[key]
                        return (
                          <li key={key}>
                            <span className="legend-chip" data-tone={tone}>
                              <Icon size={12} aria-hidden="true" />
                            </span>
                            {label}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                  <div className="map-legend-group">
                    <span className="map-legend-heading">Routes</span>
                    <ul>
                      <li><span className="legend-line" data-state="en route" aria-hidden="true" /> En route (solid)</li>
                      <li><span className="legend-line" data-state="blocked" aria-hidden="true" /> Blocked (dashed)</li>
                      <li><span className="legend-line" data-state="awaiting receipt" aria-hidden="true" /> Awaiting receipt (dotted)</li>
                    </ul>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>

        <aside
          id="map-list-panel"
          aria-label="Map records list"
          className="ops-map-panel"
          data-open={listOpen ? "true" : "false"}
        >
          <div className="ops-map-panel-head">
            <div>
              <h2>Sites &amp; fleet</h2>
              <p className="subtle" role="status" aria-live="polite">
                {projection.requests.length} {projection.requests.length === 1 ? "request" : "requests"} · {projection.tankers.length} {projection.tankers.length === 1 ? "tanker" : "tankers"}
              </p>
            </div>
            <button
              ref={collapseButton}
              type="button"
              className="row-action map-collapse-button"
              aria-label="Collapse list panel"
              aria-expanded={listOpen}
              aria-controls="map-list-panel"
              onClick={collapseList}
            >
              <PanelLeftClose size={17} aria-hidden="true" />
            </button>
          </div>

          <div className="ops-map-filters">
            <SearchField
              ref={searchInput}
              label="Search"
              placeholder="Site, request ID or tanker"
              value={filters.search ?? ""}
              onValueChange={(value) => updateFilter("search", value)}
            />

            <div className="map-layer-toggle" role="group" aria-label="Filter map layer">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "sites", label: "Sites" },
                  { id: "tankers", label: "Tankers" },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={kind === option.id}
                  className="map-layer-button"
                  onClick={() => updateFilter("kind", option.id === "all" ? undefined : option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="map-filter-row">
              <FilterSelect
                label="Site or district"
                value={locationValue}
                onChange={(event) => {
                  const value = event.currentTarget.value
                  const districtMatch = districts.find((district) => `district:${district}` === value)
                  const siteMatch = sites.find(({ id }) => `site:${id}` === value)
                  onFiltersChange({
                    ...filters,
                    district: districtMatch as Site["district"] | undefined,
                    siteId: siteMatch?.id,
                  })
                }}
              >
                <option value="">All locations</option>
                <optgroup label="Districts">
                  {districts.map((district) => (
                    <option key={district} value={`district:${district}`}>{district}</option>
                  ))}
                </optgroup>
                <optgroup label="Sites">
                  {sites.map((site) => (
                    <option key={site.id} value={`site:${site.id}`}>{site.name} ({site.district})</option>
                  ))}
                </optgroup>
              </FilterSelect>

              <FilterSelect
                label="Status"
                value={filters.status ?? ""}
                onChange={(event) =>
                  updateFilter("status", (event.currentTarget.value || undefined) as MapStatusFilter | undefined)
                }
              >
                <option value="">All statuses</option>
                <optgroup label="Requests">
                  <option value="queued">Queued</option>
                  <option value="outstanding">Outstanding</option>
                  <option value="en route">En route</option>
                  <option value="blocked">Blocked</option>
                  <option value="awaiting receipt">Awaiting receipt</option>
                  <option value="fulfilled">Fulfilled</option>
                </optgroup>
                <optgroup label="Tankers">
                  <option value="available">Available</option>
                  <option value="assigned">Assigned</option>
                  <option value="out of service">Out of service</option>
                </optgroup>
              </FilterSelect>
            </div>

            {projection.hasActiveFilters && (
              <div className="map-clear-row">
                <Button variant="ghost" size="sm" type="button" onClick={clearFilters}>
                  <ListFilter size={15} aria-hidden="true" /> Clear filters
                </Button>
              </div>
            )}
          </div>

          <div className="ops-map-list-scroll">
            {projection.emptyQueue ? (
              <EmptyRecords
                title="The queue is empty"
                description="No water requests are waiting for assignment."
              />
            ) : projection.noMatches ? (
              <EmptyRecords
                icon={<Search size={22} strokeWidth={1.7} />}
                title="No matching records"
                description="Try another search or clear the filters to see sites and tankers."
                action={
                  <Button variant="secondary" size="sm" type="button" onClick={clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <>
                {projection.requests.length > 0 && (
                  <section className="map-list-section" aria-labelledby="map-sites-heading">
                    <h3 id="map-sites-heading">
                      <MapPin size={14} aria-hidden="true" /> Sites &amp; requests ({projection.requests.length})
                    </h3>
                    <ul className="map-list-items">
                      {projection.requests.map((request) => {
                        const isSelected = selected?.kind === "request" && selected.id === request.id
                        return (
                          <li key={request.id}>
                            <button
                              type="button"
                              className="map-list-row"
                              aria-current={isSelected ? "true" : undefined}
                              onClick={(event) => onOpenRequest(request, event.currentTarget)}
                            >
                              <div className="map-list-row-top">
                                <span className="map-list-row-title">
                                  <strong>{request.site.name}</strong>
                                  <span className="row-id">{request.id}</span>
                                </span>
                                <span className="map-list-row-volume">{litres(request.outstanding)}</span>
                              </div>
                              <div className="map-list-row-meta">
                                <span className="subtle">{request.site.district} · {age(request.ageMinutes)} wait</span>
                                <div className="map-list-row-badges">
                                  {request.priority === "critical" && <Badge state="critical" />}
                                  <Badge state={request.status} />
                                </div>
                              </div>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                )}

                {projection.tankers.length > 0 && (
                  <section className="map-list-section" aria-labelledby="map-tankers-heading">
                    <h3 id="map-tankers-heading">
                      <Truck size={14} aria-hidden="true" /> Tankers ({projection.tankers.length})
                    </h3>
                    <ul className="map-list-items">
                      {projection.tankers.map((item) => {
                        const { tanker } = item
                        const isSelected = selected?.kind === "tanker" && selected.id === tanker.id
                        return (
                          <li key={tanker.id}>
                            <button
                              type="button"
                              className="map-list-row"
                              aria-current={isSelected ? "true" : undefined}
                              onClick={(event) => onOpenTanker(tanker, event.currentTarget)}
                            >
                              <div className="map-list-row-top">
                                <span className="map-list-row-title">
                                  <strong>{tanker.id}</strong>
                                  <span className="row-id">{litres(tanker.capacity)}</span>
                                </span>
                                <div className="map-list-row-badges">
                                  <Badge state={tanker.status} />
                                  {tanker.trip?.state === "blocked" && <Badge state="blocked" />}
                                </div>
                              </div>
                              <div className="map-list-row-meta">
                                <span className="subtle">{tanker.position}</span>
                                <span className="map-list-row-eta">
                                  {tanker.trip
                                    ? `${tanker.trip.id}${tanker.trip.eta !== null ? ` · ${clock(tanker.trip.eta)}` : ""}`
                                    : tanker.eta !== null
                                      ? `ETA ${clock(tanker.eta)}`
                                      : "Unavailable"}
                                </span>
                              </div>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
