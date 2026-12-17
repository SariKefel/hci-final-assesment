import { createDemoScenario, type Scenario } from "./scenario"

export const scenarioKey = "aquadispatch-scenario"

function decode(raw: string | null): Scenario | undefined {
  if (!raw) return undefined
  try {
    const { version, scenario } = JSON.parse(raw)
    if (version === 1 && Number.isFinite(scenario.now) && [
      scenario.requests, scenario.tankers, scenario.trips, scenario.incidents, scenario.receipts,
    ].every(Array.isArray)) {
      return {
        ...scenario,
        // Earlier saves only specified T-04's seeded ETA, not its travel time once released.
        tankers: (scenario.tankers as Scenario["tankers"]).map((tanker) =>
          tanker.id === "T-04" && tanker.travelMinutes === null ? { ...tanker, travelMinutes: 15 } : tanker),
        trips: (scenario.trips as Scenario["trips"]).map((trip) => ({
          ...trip,
          ...(trip.state === "awaiting receipt" && trip.arrivedAt === undefined && trip.eta !== null ? { arrivedAt: trip.eta } : {}),
          history: trip.history ?? [],
        })),
      }
    }
  } catch {
    // A damaged save falls back to the demo records.
  }
  return undefined
}

export function createScenarioStore(getStorage: () => Storage, locks?: LockManager) {
  let storage: Storage | undefined
  let scenario = createDemoScenario()

  const write = (target: Storage, records: Scenario) => {
    target.setItem(scenarioKey, JSON.stringify({ version: 1, scenario: records }))
  }

  try {
    const target = getStorage()
    scenario = decode(target.getItem(scenarioKey)) ?? scenario
    // Probe without writing the scenario back over another tab's changes.
    const probeKey = `${scenarioKey}-probe`
    target.setItem(probeKey, "")
    target.removeItem(probeKey)
    storage = target
  } catch {
    storage = undefined
  }

  let snapshot = { scenario, sessionOnly: !storage }
  const listeners = new Set<() => void>()

  function publish(records: Scenario) {
    if (snapshot.scenario === records && snapshot.sessionOnly === !storage) return
    snapshot = { scenario: records, sessionOnly: !storage }
    listeners.forEach((listener) => listener())
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    handleStorage(event: StorageEvent) {
      if (storage && event.storageArea === storage && (event.key === scenarioKey || event.key === null)) {
        try {
          publish(decode(storage.getItem(scenarioKey)) ?? createDemoScenario())
        } catch {
          storage = undefined
          publish(snapshot.scenario)
        }
      }
    },
    async update<T>(command: (current: Scenario) => { scenario: Scenario; value: T }): Promise<T> {
      function commit() {
        let current = snapshot.scenario
        try {
          if (storage) current = decode(storage.getItem(scenarioKey)) ?? createDemoScenario()
        } catch {
          storage = undefined
        }

        const result = command(current)
        try {
          if (storage && result.scenario !== current) write(storage, result.scenario)
        } catch {
          storage = undefined
        }
        publish(result.scenario)
        return result.value
      }

      // Keep the read, command and write together when tabs share a save.
      return storage && locks ? locks.request(scenarioKey, commit) : commit()
    },
  }
}

export type ScenarioStore = ReturnType<typeof createScenarioStore>
