// A server that is closing sets SHUTDOWN_DATE (YYYY-MM-DD, the last day it
// runs). Every page then says so and how to take work out, and no new
// accounts or workspaces are made. Unset, nothing changes.

const DATE = /^\d{4}-\d{2}-\d{2}$/

const FORMAT = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })

export type Shutdown = { date: string; label: string }

export function shutdownFrom(value: string | undefined): Shutdown | null {
  const date = value?.trim()
  if (!date || !DATE.test(date)) return null
  const at = new Date(`${date}T00:00:00Z`)
  // new Date accepts 2027-02-30 and rolls it over; a real date reads back the same.
  if (Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== date) return null
  return { date, label: FORMAT.format(at) }
}

export function shutdown(): Shutdown | null {
  return shutdownFrom(process.env.SHUTDOWN_DATE)
}
