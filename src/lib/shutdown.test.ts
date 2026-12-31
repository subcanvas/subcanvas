import { describe, expect, it } from "vitest"

import { shutdownFrom } from "./shutdown"

describe("shutdownFrom", () => {
  it("reads a date and names it", () => {
    expect(shutdownFrom("2027-01-31")).toEqual({ date: "2027-01-31", label: "January 31, 2027" })
    expect(shutdownFrom(" 2027-01-31 ")).toEqual({ date: "2027-01-31", label: "January 31, 2027" })
  })

  it("is off when unset, empty or not a real date", () => {
    expect(shutdownFrom(undefined)).toBeNull()
    expect(shutdownFrom("")).toBeNull()
    expect(shutdownFrom("soon")).toBeNull()
    expect(shutdownFrom("2027-02-30")).toBeNull()
    expect(shutdownFrom("31/01/2027")).toBeNull()
  })
})
