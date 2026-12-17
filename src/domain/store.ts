import { createDemoScenario, type Scenario } from "./scenario"

export const scenarioKey = "aquadispatch-scenario"

function decode(raw: string | null): Scenario | undefined {
  if (!raw) return undefined
  try {
    const { version, scenario } = JSON.parse(raw)
    if (version === 1 && Number.isFinite(scenario.now) && [
      scenario.requests, scenario.tankers, scenario.trips, scenario.incidents, scenario.receipts,
    ].every(Array.isArray)) {
      return scenario
    }
  } catch {
    // A damaged save falls back to the demo records.
  }
  return undefined
}

export function createScenarioStore(getStorage: () => Storage) {
  let storage: Storage | undefined
  let scenario = createDemoScenario()

  const write = (target: Storage, records: Scenario) => {
    target.setItem(scenarioKey, JSON.stringify({ version: 1, scenario: records }))
  }

  try {
    const target = getStorage()
    scenario = decode(target.getItem(scenarioKey)) ?? scenario
    // Check write access as well as read access so the notice can appear on load.
    write(target, scenario)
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
    update<T>(command: (current: Scenario) => { scenario: Scenario; value: T }): T {
      let current = snapshot.scenario
      try {
        if (storage) current = decode(storage.getItem(scenarioKey)) ?? current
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
    },
  }
}

export type ScenarioStore = ReturnType<typeof createScenarioStore>
