## AquaDispatch

AquaDispatch is a high-fidelity desktop web prototype for coordinating clean-water tanker deliveries during supply disruptions.
Dispatchers prioritise requests, assign tankers, respond to breakdowns and record deliveries, including any litres still owed.

- **Requirements.** Read `AquaDispatch-PRD.md` before changing workflows, simulation data or acceptance criteria.
  Follow the stack and deployment decisions in `AGENTS.md`.
- **Stack.** Build with React and TypeScript on Vite, using Tailwind CSS and shadcn/ui.
  Deploy the static production build to Cloudflare.
- **Components.** Reuse existing components and prefer Arc UI for new components.
  Use Panel UI for supplementary components 
  Consult the `panelui-web` skill when adding or modifying Panel UI components.
  Keep both libraries on the same shadcn/ui theme tokens.
- **Simulation.** Use labelled fictional data and keep state in the browser.
  Derive request, fleet and delivery views from the same state, preserve outstanding litres after a partial delivery, and make demo reset restore the original scenario.
- **Accessibility.** Support keyboard navigation and visible focus in core workflows.
  Pair status colours with readable text and keep dispatch actions available through the list if the map is unavailable.
- **Verification.** Before completing changes to the dispatch workflow, run the production build and replay the PRD scenario from reset through tanker replacement and final delivery.

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues for `SariKefel/hci-final-assesment`.
See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five default triage labels.
See `docs/agents/triage-labels.md`.

### Domain docs

Use a single-context layout with a root `GLOSSARY.md` and decisions in `docs/adr/`.
See `docs/agents/domain.md`.
