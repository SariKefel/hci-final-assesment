import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Droplets,
  Plus,
} from "lucide-react"
import { Kpi } from "panelui-web/kpi"
import { useState } from "react"
import { Alert } from "@/components/arc/alert/alert"
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter"
import { Button } from "@/components/arc/button/button"
import type { ReceiptResult, ReceiptReview } from "@/domain/receipts"
import type { SiteRequestView, SiteView } from "@/domain/roles"
import { sites, type SiteId } from "@/domain/scenario"
import { age, clock, litres, timestamp } from "@/lib/format"
import { ReceiptVerificationForm } from "./receipt-verification"
import { Badge, EmptyRecords, FilterSelect } from "./record-ui"
import type { SitePageId } from "./workspace-nav"

function SiteDeliveryNotice({ item }: { item: SiteRequestView }) {
  const { request, activeTrip, openIncident, resolvedIncidents } = item
  const latestReplacement = activeTrip
    ? resolvedIncidents.find(({ tripId }) => tripId === activeTrip.id)
    : undefined

  if (activeTrip?.state === "blocked") {
    return (
      <Alert tone="danger" title={`Delivery delayed · ${activeTrip.id} blocked`}>
        {openIncident
          ? `${openIncident.failedTankerId} reported a breakdown at ${clock(openIncident.openedAt)}${openIncident.previousEta != null ? ` (previous ETA ${clock(openIncident.previousEta)})` : ""}. Dispatch is arranging a replacement tanker.`
          : "The assigned tanker is delayed while dispatch arranges a replacement tanker."}
      </Alert>
    )
  }

  if (activeTrip?.state === "awaiting receipt") {
    return (
      <div className="site-callout site-callout-action">
        <div>
          <strong>
            {activeTrip.tankerId} arrived on {activeTrip.id}
            {activeTrip.arrivedAt !== undefined ? ` at ${clock(activeTrip.arrivedAt)}` : ""}
          </strong>
          <p className="subtle">
            Planned delivery {litres(activeTrip.plannedLitres)}. Confirm the actual litres received to update your site balance.
          </p>
        </div>
        <a className="primary-link" href="#site-verification">
          Verify delivery <ArrowRight size={15} aria-hidden="true" />
        </a>
      </div>
    )
  }

  if (activeTrip?.state === "en route" && activeTrip.eta !== null) {
    return (
      <div className="site-callout">
        <Clock3 size={17} aria-hidden="true" />
        <div>
          <strong>
            {latestReplacement?.replacement
              ? `Revised ETA ${clock(activeTrip.eta)} · ${activeTrip.tankerId} on ${activeTrip.id}`
              : `ETA ${clock(activeTrip.eta)} · ${activeTrip.tankerId} on ${activeTrip.id}`}
          </strong>
          <p className="subtle">
            {latestReplacement
              ? `Replacement tanker assigned after ${latestReplacement.failedTankerId} breakdown${latestReplacement.previousEta != null ? ` (previous ETA ${clock(latestReplacement.previousEta)})` : ""}. Planned ${litres(activeTrip.plannedLitres)}.`
              : `Tanker en route with ${litres(activeTrip.plannedLitres)} planned for ${request.id}.`}
          </p>
        </div>
      </div>
    )
  }

  if (request.status === "queued") {
    return (
      <p className="subtle">
        Queued since {clock(request.createdAt)} ({age(request.ageMinutes)} wait).
        {request.delivered > 0
          ? ` ${litres(request.delivered)} delivered so far · ${litres(request.outstanding)} still owed.`
          : ` ${litres(request.outstanding)} awaiting tanker assignment.`}
      </p>
    )
  }

  return (
    <p className="subtle">
      Fulfilled · {litres(request.delivered)} delivered in full (0 L remaining).
    </p>
  )
}

export function SiteWorkspace({
  page,
  siteView,
  selectedSiteId,
  onSelectSite,
  onAddRequest,
  onConfirmReceipt,
}: {
  page: SitePageId
  siteView: SiteView
  selectedSiteId: SiteId
  onSelectSite: (siteId: SiteId) => void
  onAddRequest: (origin: HTMLElement) => void
  onConfirmReceipt: (review: ReceiptReview) => Promise<ReceiptResult>
}) {
  const { site, requests, awaitingReceiptTrips, summary } = siteView
  const [notice, setNotice] = useState("")

  const titleByPage: Record<SitePageId, string> = {
    "site-status": "Site status",
    "site-requests": "My requests",
    "site-verification": "Delivery verification",
  }

  const subtitleByPage: Record<SitePageId, string> = {
    "site-status": `Simulated community contact view for ${site.name} (${site.district}). Track your queue, live ETAs and remaining litres owed.`,
    "site-requests": `Water requests submitted for ${site.name} (${site.district}). Only this site's requests are visible here.`,
    "site-verification": `Confirm received litres when tankers arrive at ${site.name}. Recorded receipts update all roles immediately.`,
  }

  const orderedRequests = [...requests].sort((a, b) => {
    const aDone = a.request.status === "fulfilled" ? 1 : 0
    const bDone = b.request.status === "fulfilled" ? 1 : 0
    return aDone - bDone || b.request.createdAt - a.request.createdAt || a.request.id.localeCompare(b.request.id)
  })

  const completedReceipts = requests.flatMap(({ request, trips, receipts }) =>
    receipts.map((receipt) => ({
      receipt,
      request,
      trip: trips.find(({ id }) => id === receipt.tripId),
    })),
  ).sort((a, b) => b.receipt.confirmedAt - a.receipt.confirmedAt)

  const otherActiveTrips = requests.flatMap(({ request, activeTrip, openIncident, resolvedIncidents }) =>
    activeTrip && activeTrip.state !== "awaiting receipt"
      ? [{ request, trip: activeTrip, openIncident, resolvedIncidents }]
      : [],
  )

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>{titleByPage[page]}</h1>
          <p>{subtitleByPage[page]}</p>
        </div>
        <div className="role-selector-bar">
          <FilterSelect
            label="Delivery site"
            leadingIcon={<Building2 size={15} aria-hidden="true" />}
            value={selectedSiteId}
            onChange={(event) => {
              setNotice("")
              onSelectSite(event.currentTarget.value as SiteId)
            }}
          >
            {sites.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.district}
              </option>
            ))}
          </FilterSelect>
          {page !== "site-verification" && (
            <Button
              type="button"
              className="app-button"
              onClick={(event) => onAddRequest(event.currentTarget)}
            >
              <Plus size={16} aria-hidden="true" /> Submit water request
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <div role="status" aria-live="polite" aria-atomic="true" className="role-status-banner">
          <p className="inline-success flex items-center gap-2">
            <CheckCircle2 size={17} aria-hidden="true" />
            {notice}
          </p>
        </div>
      )}

      {page === "site-status" && (
        <>
          <section className="metric-grid" aria-label={`${site.name} delivery summary`}>
            <a className="metric-link" href="#site-requests">
              <Kpi className="metric" color="warning">
                <Kpi.Header className="metric-header">
                  <span className="metric-icon" data-tone="warning">
                    <ClipboardList aria-hidden="true" size={18} strokeWidth={1.85} />
                  </span>
                  <ArrowUpRight className="metric-arrow" aria-hidden="true" size={16} />
                </Kpi.Header>
                <Kpi.Title className="metric-label">Queued requests</Kpi.Title>
                <Kpi.Value className="metric-value">
                  <AnimatedCounter value={summary.queuedCount} />
                </Kpi.Value>
                <p className="metric-note">Waiting for dispatch at {site.name}</p>
              </Kpi>
            </a>

            <a className="metric-link" href="#site-verification">
              <Kpi className="metric" color="info">
                <Kpi.Header className="metric-header">
                  <span className="metric-icon" data-tone="info">
                    <Activity aria-hidden="true" size={18} strokeWidth={1.85} />
                  </span>
                  <ArrowUpRight className="metric-arrow" aria-hidden="true" size={16} />
                </Kpi.Header>
                <Kpi.Title className="metric-label">Active deliveries</Kpi.Title>
                <Kpi.Value className="metric-value">
                  <AnimatedCounter value={summary.activeTripCount} />
                </Kpi.Value>
                <p className="metric-note">
                  {summary.awaitingReceiptCount > 0
                    ? `${summary.awaitingReceiptCount} awaiting verification`
                    : "Trips assigned to this site"}
                </p>
              </Kpi>
            </a>

            <a className="metric-link" href="#site-verification">
              <Kpi className="metric" color="success">
                <Kpi.Header className="metric-header">
                  <span className="metric-icon" data-tone="success">
                    <CheckCircle2 aria-hidden="true" size={18} strokeWidth={1.85} />
                  </span>
                  <ArrowUpRight className="metric-arrow" aria-hidden="true" size={16} />
                </Kpi.Header>
                <Kpi.Title className="metric-label">Delivered water</Kpi.Title>
                <Kpi.Value className="metric-value">
                  <AnimatedCounter value={summary.deliveredLitres} suffix=" L" />
                </Kpi.Value>
                <p className="metric-note">Confirmed receipts for {site.name}</p>
              </Kpi>
            </a>

            <a className="metric-link" href="#site-requests">
              <Kpi className="metric" color="primary">
                <Kpi.Header className="metric-header">
                  <span className="metric-icon" data-tone="primary">
                    <Droplets aria-hidden="true" size={18} strokeWidth={1.85} />
                  </span>
                  <ArrowUpRight className="metric-arrow" aria-hidden="true" size={16} />
                </Kpi.Header>
                <Kpi.Title className="metric-label">Outstanding water</Kpi.Title>
                <Kpi.Value className="metric-value">
                  <AnimatedCounter value={summary.outstandingLitres} suffix=" L" />
                </Kpi.Value>
                <p className="metric-note">Still owed across {site.name} requests</p>
              </Kpi>
            </a>
          </section>

          <section className="records-panel" aria-labelledby="site-status-list-title">
            <div className="section-heading">
              <div>
                <h2 id="site-status-list-title">{site.name} · Live status and ETAs</h2>
                <p>Current delivery progress, breakdown updates and remaining water owed.</p>
              </div>
              <a className="text-link" href="#site-requests">
                All {site.name} requests <ArrowRight size={15} aria-hidden="true" />
              </a>
            </div>

            {orderedRequests.length === 0 ? (
              <EmptyRecords
                title={`No water requests for ${site.name}`}
                description="Submit a water request to place this site in the dispatch queue."
              />
            ) : (
              <div className="role-card-stack">
                {orderedRequests.map((item) => (
                  <article key={item.request.id} className="role-subcard" aria-label={`Request ${item.request.id}`}>
                    <div className="section-heading">
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          <h3>{item.request.id} · {site.name}</h3>
                          <Badge state={item.request.status} />
                          <Badge state={item.request.priority} />
                        </div>
                        <p className="subtle">
                          Requested {timestamp(item.request.createdAt)} · Wait {age(item.request.ageMinutes)}
                        </p>
                      </div>
                      <strong className="site-balance-figure">
                        {litres(item.request.outstanding)} owed
                      </strong>
                    </div>

                    <dl className="detail-grid">
                      <div><dt>Requested</dt><dd>{litres(item.request.requestedLitres)}</dd></div>
                      <div><dt>Delivered</dt><dd>{litres(item.request.delivered)}</dd></div>
                      <div><dt>Outstanding</dt><dd>{litres(item.request.outstanding)}</dd></div>
                      <div>
                        <dt>Live ETA</dt>
                        <dd>
                          {item.activeTrip?.state === "blocked"
                            ? "Delayed (blocked)"
                            : item.activeTrip?.state === "awaiting receipt"
                              ? `Arrived ${item.activeTrip.arrivedAt !== undefined ? clock(item.activeTrip.arrivedAt) : ""}`.trim()
                              : item.activeTrip?.eta != null
                                ? clock(item.activeTrip.eta)
                                : "Awaiting assignment"}
                        </dd>
                      </div>
                    </dl>

                    <SiteDeliveryNotice item={item} />
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {page === "site-requests" && (
        <section className="records-panel" aria-labelledby="site-requests-heading">
          <div className="section-heading">
            <div>
              <h2 id="site-requests-heading">{site.name} requests ({orderedRequests.length})</h2>
              <p>Showing only requests for {site.name} ({site.district}).</p>
            </div>
          </div>

          {orderedRequests.length === 0 ? (
            <EmptyRecords
              title={`No requests for ${site.name}`}
              description="Submit a request to add water demand for your site."
            />
          ) : (
            <>
              <div className="site-table-scroll" role="region" aria-label={`${site.name} water requests`} tabIndex={0}>
                <table className="site-table">
                  <thead>
                    <tr>
                      <th scope="col">Request</th>
                      <th scope="col">Priority</th>
                      <th scope="col">Status</th>
                      <th scope="col" className="num-col">Wait</th>
                      <th scope="col" className="num-col">Requested</th>
                      <th scope="col" className="num-col">Delivered</th>
                      <th scope="col" className="num-col">Outstanding</th>
                      <th scope="col" className="num-col">ETA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderedRequests.map(({ request, activeTrip }) => (
                      <tr key={request.id}>
                        <th scope="row">
                          <span className="row-name">{request.id}</span>
                          <span className="row-id">{clock(request.createdAt)}</span>
                        </th>
                        <td><Badge state={request.priority} /></td>
                        <td><Badge state={request.status} /></td>
                        <td className="num-col">{age(request.ageMinutes)}</td>
                        <td className="num-col">{litres(request.requestedLitres)}</td>
                        <td className="num-col">{litres(request.delivered)}</td>
                        <td className="num-col weight-semibold">{litres(request.outstanding)}</td>
                        <td className="num-col">
                          {activeTrip?.state === "blocked"
                            ? "Delayed"
                            : activeTrip?.state === "awaiting receipt"
                              ? "Arrived"
                              : activeTrip?.eta != null
                                ? clock(activeTrip.eta)
                                : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="role-card-stack mt-4">
                {orderedRequests.map((item) => (
                  <article key={item.request.id} className="role-subcard" aria-label={`${item.request.id} updates`}>
                    <div className="section-heading">
                      <h3>{item.request.id} · Activity timeline</h3>
                      <Badge state={item.request.status} />
                    </div>
                    <SiteDeliveryNotice item={item} />
                    <div className="history">
                      <ol>
                        {[...item.request.history].reverse().map((event, index) => (
                          <li key={index}>
                            <time dateTime={new Date(event.at).toISOString()}>{timestamp(event.at)}</time>
                            <p>{event.description}</p>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {page === "site-verification" && (
        <div className="role-card-stack">
          <section className="records-panel" aria-labelledby="site-awaiting-heading">
            <div className="section-heading">
              <div>
                <h2 id="site-awaiting-heading">Arrived deliveries awaiting receipt</h2>
                <p>Verify the actual litres received at {site.name}. Shortfalls remain queued automatically.</p>
              </div>
            </div>

            {awaitingReceiptTrips.length === 0 ? (
              <EmptyRecords
                icon={<ClipboardCheck size={22} strokeWidth={1.7} />}
                title={`No deliveries awaiting verification at ${site.name}`}
                description="When a tanker arrives for your site, you can review and confirm the delivered litres here."
              />
            ) : (
              <div className="role-card-stack">
                {awaitingReceiptTrips.map(({ trip, request }) => (
                  <article key={trip.instanceId ?? trip.id} className="role-subcard" aria-label={`Verify delivery ${trip.id}`}>
                    <div className="section-heading">
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          <h3>Delivery {trip.id} · {request.id}</h3>
                          <Badge state={trip.state} />
                        </div>
                        <p className="subtle">
                          Tanker {trip.tankerId} · Arrived {trip.arrivedAt !== undefined ? clock(trip.arrivedAt) : "-"} · {litres(request.outstanding)} remaining owed
                        </p>
                      </div>
                    </div>

                    <dl className="detail-grid">
                      <div><dt>Site</dt><dd>{site.name} · {site.district}</dd></div>
                      <div><dt>Request</dt><dd>{request.id}</dd></div>
                      <div><dt>Tanker</dt><dd>{trip.tankerId}</dd></div>
                      <div><dt>Planned volume</dt><dd>{litres(trip.plannedLitres)}</dd></div>
                    </dl>

                    <ReceiptVerificationForm
                      trip={trip}
                      request={request}
                      onConfirmReceipt={onConfirmReceipt}
                      onConfirmed={setNotice}
                    />
                  </article>
                ))}
              </div>
            )}
          </section>

          {otherActiveTrips.length > 0 && (
            <section className="records-panel" aria-labelledby="site-in-progress-heading">
              <div className="section-heading">
                <div>
                  <h2 id="site-in-progress-heading">In-progress deliveries to {site.name}</h2>
                  <p>Receipt confirmation unlocks once a tanker arrives.</p>
                </div>
              </div>
              <div className="role-card-stack">
                {otherActiveTrips.map(({ request, trip, openIncident, resolvedIncidents }) => {
                  const replacement = resolvedIncidents.find(({ tripId }) => tripId === trip.id)
                  return (
                    <article key={trip.id} className="role-subcard" aria-label={`Active delivery ${trip.id}`}>
                      <div className="section-heading">
                        <div className="flex flex-wrap items-center gap-3">
                          <h3>{trip.id} · {request.id}</h3>
                          <Badge state={trip.state} />
                        </div>
                        <strong>{litres(trip.plannedLitres)} planned</strong>
                      </div>
                      {trip.state === "blocked" ? (
                        <div className="blocked-callout">
                          <AlertTriangle size={16} aria-hidden="true" />
                          <p>
                            Receipt cannot be recorded while {trip.id} is blocked.{" "}
                            {openIncident
                              ? `${openIncident.failedTankerId} broke down at ${clock(openIncident.openedAt)}. Awaiting replacement tanker.`
                              : "Awaiting replacement tanker."}
                          </p>
                        </div>
                      ) : (
                        <p className="subtle">
                          Tanker {trip.tankerId} is en route.{" "}
                          {trip.eta !== null
                            ? replacement
                              ? `Revised ETA ${clock(trip.eta)} after replacement.`
                              : `Estimated arrival ${clock(trip.eta)}.`
                            : "ETA unavailable."}
                        </p>
                      )}
                    </article>
                  )
                })}
              </div>
            </section>
          )}

          {completedReceipts.length > 0 && (
            <section className="records-panel" aria-labelledby="site-receipts-heading">
              <div className="section-heading">
                <div>
                  <h2 id="site-receipts-heading">Recorded receipts for {site.name}</h2>
                  <p>Finalised delivery receipts and updated balances.</p>
                </div>
              </div>
              <ul className="trip-receipt-list">
                {completedReceipts.map(({ receipt, request, trip }) => (
                  <li key={receipt.tripId} className="trip-receipt-item">
                    <div className="trip-receipt-head">
                      <strong>{receipt.tripId} · {request.id}{trip ? ` (${trip.tankerId})` : ""}</strong>
                      <Badge state="completed" />
                    </div>
                    <p className="subtle">
                      {litres(receipt.litres)} confirmed at {timestamp(receipt.confirmedAt)} ·{" "}
                      {request.outstanding > 0
                        ? `${litres(request.outstanding)} still owed (${request.status})`
                        : "Request fulfilled (0 L remaining)"}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  )
}
