const dateOptions = { timeZone: "Asia/Kuala_Lumpur" }
const clockFormat = new Intl.DateTimeFormat("en-GB", { ...dateOptions, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
const dateFormat = new Intl.DateTimeFormat("en-GB", { ...dateOptions, day: "numeric", month: "long", year: "numeric" })
const timestampFormat = new Intl.DateTimeFormat("en-GB", {
  ...dateOptions, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
})
const numberFormat = new Intl.NumberFormat("en-MY")

export const clock = (timestamp: number) => `${clockFormat.format(timestamp)} MYT`
export const date = (timestamp: number) => dateFormat.format(timestamp)
export const timestamp = (value: number) => `${timestampFormat.format(value)} MYT`
export const litres = (value: number) => `${numberFormat.format(value)} L`
export const number = (value: number) => numberFormat.format(value)

export function age(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  const parts = []
  if (hours) parts.push(`${hours} ${hours === 1 ? "hour" : "hours"}`)
  if (remainder || !hours) parts.push(`${remainder} min`)
  return parts.join(" ")
}

export function formatDate(
  input: Date | string | number | undefined,
  opts: Intl.DateTimeFormatOptions = {},
) {
  if (!input) return ""

  try {
    return new Intl.DateTimeFormat("en-GB", {
      ...dateOptions,
      month: opts.month ?? "short",
      day: opts.day ?? "numeric",
      year: opts.year ?? "numeric",
      ...opts,
    }).format(new Date(input))
  } catch {
    return ""
  }
}
