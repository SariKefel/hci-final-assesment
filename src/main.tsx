import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "@fontsource-variable/geist"
import { App } from "./app"
import { createScenarioStore } from "./domain/store"
import "./index.css"

const store = createScenarioStore(() => window.localStorage, navigator.locks)
window.addEventListener("storage", store.handleStorage)

createRoot(document.getElementById("root")!).render(
  <StrictMode><App store={store} /></StrictMode>,
)
