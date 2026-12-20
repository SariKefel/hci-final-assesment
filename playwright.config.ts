import { defineConfig } from "@playwright/test"

const externalURL = process.env.AQUADISPATCH_BASE_URL
const baseURL = externalURL || "http://127.0.0.1:4173"

export default defineConfig({
  testDir: "test",
  use: {
    baseURL,
    viewport: { width: 1366, height: 768 },
    channel: process.env.AQUADISPATCH_BROWSER_CHANNEL,
    reducedMotion: "reduce",
  },
  ...(externalURL
    ? {}
    : {
        webServer: {
          command: "bun run preview --host 127.0.0.1 --port 4173 --strictPort",
          url: baseURL,
        },
      }),
})
