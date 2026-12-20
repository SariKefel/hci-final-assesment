import { litres, number } from "../lib/format"
import { selectOperations, type Receipt, type Scenario } from "./scenario"

export type ReceiptValidation =
  | { ok: true; litres: number }
  | { ok: false; error: string }

function validateDeliveredQuantity(quantity: number, plannedLitres: number): ReceiptValidation {
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    return { ok: false, error: `Enter a whole number from 1 to ${number(plannedLitres)}.` }
  }
  if (quantity > plannedLitres) {
    return { ok: false, error: `Delivered litres cannot exceed the planned ${litres(plannedLitres)}.` }
  }
  return { ok: true, litres: quantity }
}

export function validateReceiptLitres(raw: string, plannedLitres: number): ReceiptValidation {
  const value = raw.trim()
  if (!value) return { ok: false, error: "Enter the delivered litres." }
  if (!/^\d+$/.test(value)) {
    return { ok: false, error: `Enter a whole number from 1 to ${number(plannedLitres)}.` }
  }
  return validateDeliveredQuantity(Number(value), plannedLitres)
}

export interface ReceiptReview {
  tripId: string
  instanceId?: string
  requestId: string
  tankerId: string
  plannedLitres: number
  deliveredLitres: number
}

export type ReceiptResult =
  | { ok: false; message: string }
  | { ok: true; scenario: Scenario; receipt: Receipt; remaining: number; message: string }

export function confirmReceipt(scenario: Scenario, review: ReceiptReview): ReceiptResult {
  const trip = scenario.trips.find(({ id }) => id === review.tripId)
  if (!trip || trip.instanceId !== review.instanceId) {
    return { ok: false, message: "This delivery is no longer current. Check the updated trip in Deliveries." }
  }
  if (scenario.receipts.some(({ tripId }) => tripId === trip.id)) {
    return { ok: false, message: `A receipt has already been recorded for ${trip.id}.` }
  }
  if (trip.state !== "awaiting receipt") {
    return { ok: false, message: `Cannot record a receipt while ${trip.id} is ${trip.state}.` }
  }
  if (trip.requestId !== review.requestId || trip.tankerId !== review.tankerId || trip.plannedLitres !== review.plannedLitres) {
    return { ok: false, message: "The delivery details changed. Review the updated trip before confirming." }
  }

  const quantityCheck = validateDeliveredQuantity(review.deliveredLitres, trip.plannedLitres)
  if (!quantityCheck.ok) return { ok: false, message: quantityCheck.error }

  const view = selectOperations(scenario)
  const request = view.requests.find(({ id }) => id === trip.requestId)
  if (!request || request.outstanding <= 0) {
    return { ok: false, message: `${trip.requestId} no longer has an outstanding balance.` }
  }
  if (quantityCheck.litres > request.outstanding) {
    return { ok: false, message: `Delivered litres cannot exceed the remaining ${litres(request.outstanding)}.` }
  }

  const remaining = request.outstanding - quantityCheck.litres
  const receipt: Receipt = {
    tripId: trip.id,
    litres: quantityCheck.litres,
    confirmedAt: scenario.now,
  }
  const event = {
    at: scenario.now,
    description: remaining > 0
      ? `Receipt recorded for ${trip.id} (${trip.tankerId}): ${litres(receipt.litres)} delivered. ${litres(remaining)} remaining and requeued.`
      : `Receipt recorded for ${trip.id} (${trip.tankerId}): ${litres(receipt.litres)} delivered. ${request.id} fulfilled (0 L remaining).`,
  }
  const message = remaining > 0
    ? `Receipt recorded for ${trip.id}: ${litres(receipt.litres)} delivered. ${litres(remaining)} remaining for ${request.id}.`
    : `Receipt recorded for ${trip.id}: ${litres(receipt.litres)} delivered. ${request.id} is fulfilled (0 L remaining).`

  return {
    ok: true,
    receipt,
    remaining,
    message,
    scenario: {
      ...scenario,
      trips: scenario.trips.map((record) => record.id === trip.id
        ? { ...record, state: "completed", history: [...record.history, event] }
        : record),
      requests: scenario.requests.map((record) => record.id === request.id
        ? { ...record, history: [...record.history, event] }
        : record),
      receipts: [...scenario.receipts, receipt],
    },
  }
}
