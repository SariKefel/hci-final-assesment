import { defineConfig } from "@playwright/test"

const baseURL = "http://127.0.0.1:4173"

export default defineConfig({
  testDir: "test",
  use: {
    baseURL,
    viewport: { width: 1366, height: 768 },
    channel: process.env.AQUADISPATCH_BROWSER_CHANNEL,
    reducedMotion: "reduce",
  },
  webServer: {
    command: "bun run preview --host 127.0.0.1 --port 4173 --strictPort",
    url: baseURL,
  },
})
