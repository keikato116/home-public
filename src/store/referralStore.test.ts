import { describe, it, expect } from "vitest";
import { withinReferralWindow } from "./referralStore";

describe("withinReferralWindow", () => {
  const now = new Date("2026-12-01T00:00:00Z").getTime();
  it("アカウントを作って14日以内なら入れられる", () => {
    expect(withinReferralWindow("2026-11-30T00:00:00Z", now)).toBe(true);
    expect(withinReferralWindow("2026-11-18T00:00:01Z", now)).toBe(true);
  });
  it("14日を過ぎた・日付が無い・読めないときは入れられない", () => {
    expect(withinReferralWindow("2026-11-17T00:00:00Z", now)).toBe(false);
    expect(withinReferralWindow(undefined, now)).toBe(false);
    expect(withinReferralWindow("not a date", now)).toBe(false);
  });
});
