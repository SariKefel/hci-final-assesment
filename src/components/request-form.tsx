import { useEffect, useRef, useState, type FormEvent } from "react"
import { Alert } from "@/components/arc/alert/alert"
import { Button } from "@/components/arc/button/button"
import { Input } from "@/components/arc/input/input"
import type { NewRequestInput, RequestErrors } from "@/domain/commands"
import { sites, type RequestRecord, type Site } from "@/domain/scenario"

export type SaveDemand = (input: NewRequestInput) => Promise<RequestErrors | undefined>

export function RequestForm({ request, lockedSite, onSave, onCancel }: {
  request?: RequestRecord
  lockedSite?: Site
  onSave: SaveDemand
  onCancel: () => void
}) {
  const [errors, setErrors] = useState<RequestErrors>({})
  const formRef = useRef<HTMLFormElement>(null)
  const submitting = useRef(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const first = ["siteId", "litres", "priority"].find((name) => errors[name as keyof RequestErrors])
    if (first) (formRef.current?.elements.namedItem(first) as HTMLElement | null)?.focus()
  }, [errors])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setSaving(true)

    const values = new FormData(event.currentTarget)
    try {
      const result = await onSave({
        siteId: String(values.get("siteId") ?? ""),
        litres: String(values.get("litres") ?? ""),
        priority: String(values.get("priority") ?? ""),
      })
      if (result) {
        setErrors(result)
        submitting.current = false
        setSaving(false)
      }
    } catch {
      setErrors({ form: "Could not save this request. Try again." })
      submitting.current = false
      setSaving(false)
    }
  }

  function fieldError(name: keyof RequestErrors) {
    return errors[name] && <p className="field-error" id={`demand-${name}-error`} role="alert">{errors[name]}</p>
  }

  const errorProps = (name: keyof RequestErrors, hint?: string) => ({
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": [hint, errors[name] && `demand-${name}-error`].filter(Boolean).join(" ") || undefined,
  })

  return (
    <form ref={formRef} className="demand-form" onSubmit={submit} noValidate>
      <div className="form-field">
        {lockedSite ? (
          <>
            <span className="locked-field-label">Delivery site</span>
            <p className="locked-site-value">{lockedSite.name} · {lockedSite.district}</p>
            <input type="hidden" name="siteId" value={lockedSite.id} />
          </>
        ) : (
          <>
            <label htmlFor="demand-site">Delivery site</label>
            <select name="siteId" id="demand-site" defaultValue={request?.siteId ?? ""} required {...errorProps("siteId")}>
              <option value="">Choose a site</option>
              {sites.map((site) => <option key={site.id} value={site.id}>{site.name} · {site.district}</option>)}
            </select>
            {fieldError("siteId")}
          </>
        )}
      </div>
      <div className="form-field">
        <Input
          id="demand-litres"
          name="litres"
          label="Requested litres"
          inputMode="numeric"
          defaultValue={request?.requestedLitres}
          required
          description="Enter 1 to 10,000 whole litres."
          {...errorProps("litres")}
        />
        {fieldError("litres")}
      </div>
      {!request && (
        <div className="form-field">
          <label htmlFor="demand-priority">Priority</label>
          <select name="priority" id="demand-priority" defaultValue="" required {...errorProps("priority")}>
            <option value="">Choose a priority</option>
            <option value="standard">Standard</option>
            <option value="critical">Critical</option>
          </select>
          {fieldError("priority")}
        </div>
      )}
      {errors.form && <Alert tone="danger" title={errors.form} />}
      <div className="dialog-actions">
        <Button type="button" variant="secondary" disabled={saving} onClick={onCancel}>Cancel</Button>
        <Button type="submit" className="app-button" loading={saving}>
          {request ? "Save correction" : "Save request"}
        </Button>
      </div>
    </form>
  )
}
