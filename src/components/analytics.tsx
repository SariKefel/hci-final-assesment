import { ArrowRight, ArrowUpRight, CheckCircle2, Clock3, Droplets, Scale } from "lucide-react"
import { BarChart, type BarChartDatum } from "panelui-web/bar-chart"
import { Kpi } from "panelui-web/kpi"
import { useMemo, useState } from "react"
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter"
import { Button } from "@/components/arc/button/button"
import { selectDistrictAnalytics, type District } from "@/domain/analytics"
import type { Operations, Scenario } from "@/domain/scenario"
import { age, litres, number } from "@/lib/format"
import type { OpenRequest } from "./overview"
import { Badge, EmptyRecords } from "./record-ui"

export function Analytics({
  scenario,
  view,
  onOpenRequest,
}: {
  scenario: Scenario
  view: Operations
  onOpenRequest: OpenRequest
}) {
  const analytics = useMemo(() => selectDistrictAnalytics(scenario, view), [scenario, view])
  const [selectedDistrict, setSelectedDistrict] = useState<District | "all">("all")
  const [activeVolume, setActiveVolume] = useState<BarChartDatum | null>(null)
  const [activeWait, setActiveWait] = useState<BarChartDatum | null>(null)

  const volumeData = useMemo(
    () =>
      analytics.districts.map((row) => ({
        district: row.district,
        outstandingLitres: row.outstandingLitres,
        deliveredLitres: row.deliveredLitres,
        requestedLitres: row.requestedLitres,
      })),
    [analytics],
  )

  const waitData = useMemo(
    () =>
      analytics.districts.map((row) => ({
        district: row.district,
        oldestQueuedWaitMinutes: row.oldestQueuedWaitMinutes ?? 0,
        queuedCount: row.queuedCount,
      })),
    [analytics],
  )

  const inspectedRequests = useMemo(() => {
    if (selectedDistrict === "all") {
      return analytics.districts.flatMap((entry) => entry.requests)
    }
    return analytics.districts.find(({ district }) => district === selectedDistrict)?.requests ?? []
  }, [analytics, selectedDistrict])

  const activeVolumeRow = activeVolume
    ? analytics.districts.find(({ district }) => district === String(activeVolume.district))
    : undefined
  const activeWaitRow = activeWait
    ? analytics.districts.find(({ district }) => district === String(activeWait.district))
    : undefined

  const summaryCards = [
    {
      title: "Original demand",
      tone: "info" as const,
      Icon: Scale,
      value: <AnimatedCounter value={analytics.totals.requestedLitres} suffix=" L" />,
      note: `Counted once across ${analytics.totals.requestCount} requests`,
    },
    {
      title: "Delivered water",
      tone: "success" as const,
      Icon: CheckCircle2,
      value: <AnimatedCounter value={analytics.totals.deliveredLitres} suffix=" L" />,
      note: `${scenario.receipts.length} confirmed ${scenario.receipts.length === 1 ? "receipt" : "receipts"}`,
    },
    {
      title: "Outstanding water",
      tone: "primary" as const,
      Icon: Droplets,
      value: <AnimatedCounter value={analytics.totals.outstandingLitres} suffix=" L" />,
      note: "Includes water in transit",
    },
    {
      title: "Oldest queued wait",
      tone: "warning" as const,
      Icon: Clock3,
      value: analytics.totals.oldestQueuedWaitMinutes !== null
        ? age(analytics.totals.oldestQueuedWaitMinutes)
        : "None waiting",
      note: analytics.totals.oldestQueuedRequest
        ? `${analytics.totals.oldestQueuedRequest.site.name} · ${analytics.totals.oldestQueuedRequest.site.district}`
        : "No queued requests",
    },
  ]

  function inspectDistrict(district: District | "all") {
    setSelectedDistrict(district)
    document.getElementById("district-requests-title")?.focus()
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>Analytics</h1>
          <p>District reconciliation of original demand, confirmed receipts and waiting times.</p>
        </div>
        <a
          className="primary-link"
          href={selectedDistrict === "all" ? "#requests" : `#requests?district=${encodeURIComponent(selectedDistrict)}`}
        >
          View water requests <ArrowRight aria-hidden="true" size={17} />
        </a>
      </div>

      <section className="metric-grid" aria-label="District summary totals">
        {summaryCards.map(({ title, tone, Icon, value, note }) => (
          <Kpi className="metric" key={title}>
            <Kpi.Header className="metric-header">
              <span className="metric-icon" data-tone={tone}>
                <Icon aria-hidden="true" size={18} strokeWidth={1.85} />
              </span>
            </Kpi.Header>
            <Kpi.Title className="metric-label">{title}</Kpi.Title>
            <Kpi.Value className="metric-value">{value}</Kpi.Value>
            <p className="metric-note">{note}</p>
          </Kpi>
        ))}
      </section>

      <div className="analytics-grid">
        <section className="records-panel analytics-card" aria-labelledby="volume-chart-title">
          <div className="section-heading">
            <div>
              <h2 id="volume-chart-title">Water volume by district</h2>
              <p>Outstanding litres versus confirmed delivered receipts. Original demand is counted once.</p>
            </div>
          </div>

          <div className="analytics-chart">
            <BarChart
              data={volumeData}
              xDataKey="district"
              aspectRatio={2.4}
              onActiveIndexChange={(_index, datum) => setActiveVolume(datum)}
              label="Outstanding and delivered litres by district"
              labelForDatum={(datum) =>
                `${datum.district}: ${litres(Number(datum.outstandingLitres))} outstanding, ${litres(Number(datum.deliveredLitres))} delivered`
              }
            >
              <BarChart.Header
                title={activeVolumeRow ? `${activeVolumeRow.district} district` : "All districts"}
                value={litres(activeVolumeRow ? activeVolumeRow.outstandingLitres : analytics.totals.outstandingLitres)}
                caption={activeVolumeRow
                  ? `${litres(activeVolumeRow.deliveredLitres)} delivered of ${litres(activeVolumeRow.requestedLitres)} original demand`
                  : `${litres(analytics.totals.deliveredLitres)} delivered of ${litres(analytics.totals.requestedLitres)} original demand`}
                legend
                labels={{ outstandingLitres: "Outstanding", deliveredLitres: "Delivered" }}
              />
              <BarChart.Grid rows={4} />
              <BarChart.Bar dataKey="outstandingLitres" color="primary" />
              <BarChart.Bar dataKey="deliveredLitres" color="success" />
              <BarChart.YAxis format={(value) => `${number(value)} L`} />
              <BarChart.XAxis />
              <BarChart.Tooltip
                labels={{ outstandingLitres: "Outstanding", deliveredLitres: "Delivered" }}
                formatValue={(value) => litres(value)}
              />
            </BarChart>
          </div>

          <div className="table-scroll" role="region" aria-label="District volume reconciliation table" tabIndex={0}>
            <table className="analytics-table">
              <caption>Water volume and request totals by district</caption>
              <thead>
                <tr>
                  <th scope="col">District</th>
                  <th scope="col" className="num">Requests</th>
                  <th scope="col" className="num">Original demand</th>
                  <th scope="col" className="num">Delivered</th>
                  <th scope="col" className="num">Outstanding</th>
                  <th scope="col" className="num">Inspect</th>
                </tr>
              </thead>
              <tbody>
                {analytics.districts.map((row) => (
                  <tr key={row.district} aria-current={selectedDistrict === row.district ? "true" : undefined}>
                    <th scope="row">{row.district}</th>
                    <td className="num">{row.requestCount}</td>
                    <td className="num">{litres(row.requestedLitres)}</td>
                    <td className="num">{litres(row.deliveredLitres)}</td>
                    <td className="num weight-semibold">{litres(row.outstandingLitres)}</td>
                    <td className="num">
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => inspectDistrict(row.district)}
                      >
                        Inspect {row.district}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  <td className="num">{analytics.totals.requestCount}</td>
                  <td className="num">{litres(analytics.totals.requestedLitres)}</td>
                  <td className="num">{litres(analytics.totals.deliveredLitres)}</td>
                  <td className="num weight-semibold">{litres(analytics.totals.outstandingLitres)}</td>
                  <td className="num">
                    <button type="button" className="text-link" onClick={() => inspectDistrict("all")}>
                      Show all
                    </button>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <section className="records-panel analytics-card" aria-labelledby="wait-chart-title">
          <div className="section-heading">
            <div>
              <h2 id="wait-chart-title">Oldest queued wait by district</h2>
              <p>Longest waiting unassigned site and request status counts per district.</p>
            </div>
          </div>

          <div className="analytics-chart">
            <BarChart
              data={waitData}
              xDataKey="district"
              aspectRatio={2.4}
              onActiveIndexChange={(_index, datum) => setActiveWait(datum)}
              label="Oldest queued wait by district"
              labelForDatum={(datum) => {
                const mins = Number(datum.oldestQueuedWaitMinutes)
                return Number(datum.queuedCount) > 0
                  ? `${datum.district}: oldest queued wait ${age(mins)} (${datum.queuedCount} queued)`
                  : `${datum.district}: no queued requests`
              }}
            >
              <BarChart.Header
                title={activeWaitRow ? `${activeWaitRow.district} oldest queued wait` : "Longest queued wait"}
                value={activeWaitRow
                  ? (activeWaitRow.oldestQueuedWaitMinutes !== null ? age(activeWaitRow.oldestQueuedWaitMinutes) : "None waiting")
                  : (analytics.totals.oldestQueuedWaitMinutes !== null ? age(analytics.totals.oldestQueuedWaitMinutes) : "None waiting")}
                caption={activeWaitRow
                  ? (activeWaitRow.oldestQueuedRequest
                    ? `${activeWaitRow.oldestQueuedRequest.site.name} (${activeWaitRow.oldestQueuedRequest.id})`
                    : "No queued requests in this district")
                  : (analytics.totals.oldestQueuedRequest
                    ? `${analytics.totals.oldestQueuedRequest.site.name} (${analytics.totals.oldestQueuedRequest.id})`
                    : "No queued requests")}
                legend
                labels={{ oldestQueuedWaitMinutes: "Oldest queued wait" }}
              />
              <BarChart.Grid rows={4} />
              <BarChart.Bar dataKey="oldestQueuedWaitMinutes" color="warning" />
              <BarChart.YAxis format={(value) => age(value)} />
              <BarChart.XAxis />
              <BarChart.Tooltip
                labels={{ oldestQueuedWaitMinutes: "Oldest queued wait" }}
                formatValue={(value) =>
                  activeWaitRow && activeWaitRow.oldestQueuedWaitMinutes === null
                    ? "No queued requests"
                    : age(value)
                }
              />
            </BarChart>
          </div>

          <div className="table-scroll" role="region" aria-label="District waiting time and status counts table" tabIndex={0}>
            <table className="analytics-table">
              <caption>Oldest queued wait and status counts by district</caption>
              <thead>
                <tr>
                  <th scope="col">District</th>
                  <th scope="col" className="num">Queued</th>
                  <th scope="col" className="num">Active</th>
                  <th scope="col" className="num">Fulfilled</th>
                  <th scope="col">Oldest queued site</th>
                  <th scope="col" className="num">Oldest wait</th>
                </tr>
              </thead>
              <tbody>
                {analytics.districts.map((row) => (
                  <tr key={row.district}>
                    <th scope="row">{row.district}</th>
                    <td className="num">{row.queuedCount}</td>
                    <td className="num">{row.activeCount}</td>
                    <td className="num">{row.fulfilledCount}</td>
                    <td>
                      {row.oldestQueuedRequest ? (
                        <button
                          type="button"
                          className="text-link"
                          onClick={(event) => onOpenRequest(row.oldestQueuedRequest!, event.currentTarget)}
                        >
                          {row.oldestQueuedRequest.site.name} · {row.oldestQueuedRequest.id}
                        </button>
                      ) : (
                        <span className="subtle">None waiting</span>
                      )}
                    </td>
                    <td className="num weight-semibold">
                      {row.oldestQueuedWaitMinutes !== null ? age(row.oldestQueuedWaitMinutes) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  <td className="num">{analytics.totals.queuedCount}</td>
                  <td className="num">{analytics.totals.activeCount}</td>
                  <td className="num">{analytics.totals.fulfilledCount}</td>
                  <td>
                    {analytics.totals.oldestQueuedRequest
                      ? `${analytics.totals.oldestQueuedRequest.site.name} · ${analytics.totals.oldestQueuedRequest.id}`
                      : "None waiting"}
                  </td>
                  <td className="num weight-semibold">
                    {analytics.totals.oldestQueuedWaitMinutes !== null ? age(analytics.totals.oldestQueuedWaitMinutes) : "-"}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      </div>

      <section className="records-panel" aria-labelledby="district-requests-title">
        <div className="section-heading">
          <div>
            <h2 id="district-requests-title" tabIndex={-1}>
              {selectedDistrict === "all" ? "Underlying requests · All districts" : `Underlying requests · ${selectedDistrict}`}
            </h2>
            <p>Each request contributes its original demand once, reconciled against all confirmed trip receipts.</p>
          </div>
          <div className="analytics-filter-group" role="group" aria-label="Filter underlying requests by district">
            <Button
              type="button"
              size="sm"
              variant={selectedDistrict === "all" ? "primary" : "secondary"}
              aria-pressed={selectedDistrict === "all"}
              onClick={() => setSelectedDistrict("all")}
            >
              All districts
            </Button>
            {analytics.districts.map(({ district }) => (
              <Button
                key={district}
                type="button"
                size="sm"
                variant={selectedDistrict === district ? "primary" : "secondary"}
                aria-pressed={selectedDistrict === district}
                onClick={() => setSelectedDistrict(district)}
              >
                {district}
              </Button>
            ))}
          </div>
        </div>

        {inspectedRequests.length ? (
          <div className="table-scroll" role="region" aria-label="Underlying district requests" tabIndex={0}>
            <table className="analytics-table">
              <caption>
                {selectedDistrict === "all"
                  ? "Requests behind all district totals"
                  : `Requests behind ${selectedDistrict} district totals`}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Site</th>
                  <th scope="col">District</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="num">Trips</th>
                  <th scope="col" className="num">Original demand</th>
                  <th scope="col" className="num">Delivered</th>
                  <th scope="col" className="num">Outstanding</th>
                  <th scope="col" className="num">Wait</th>
                  <th scope="col" className="num"><span className="sr-only">Inspect</span></th>
                </tr>
              </thead>
              <tbody>
                {inspectedRequests.map((record) => (
                  <tr key={record.id}>
                    <th scope="row">
                      <button
                        className="site-button"
                        type="button"
                        onClick={(event) => onOpenRequest(record, event.currentTarget)}
                      >
                        <span className="row-name">{record.site.name}</span>
                        <span className="row-id">{record.id}</span>
                      </button>
                    </th>
                    <td>{record.site.district}</td>
                    <td><Badge state={record.status} /></td>
                    <td className="num">{record.tripCount}</td>
                    <td className="num">{litres(record.requestedLitres)}</td>
                    <td className="num">{litres(record.delivered)}</td>
                    <td className="num weight-semibold">{litres(record.outstanding)}</td>
                    <td className="num">{age(record.ageMinutes)}</td>
                    <td className="num">
                      <button
                        className="row-action"
                        type="button"
                        aria-label={`Inspect ${record.id} ${record.site.name}`}
                        onClick={(event) => onOpenRequest(record, event.currentTarget)}
                      >
                        <ArrowUpRight size={17} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyRecords
            title="No requests in this district"
            description="Add a water request or switch districts to inspect demand."
          />
        )}
      </section>
    </>
  )
}
