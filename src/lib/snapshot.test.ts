import { describe, it, expect, beforeEach } from "vitest";
import { readSnapshot, writeSnapshot, clearSnapshots } from "./snapshot";

class MemoryStorage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return Array.from(this.m.keys())[i] ?? null; }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

describe("snapshot", () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: MemoryStorage }).localStorage = new MemoryStorage();
  });

  it("書いたものを読める。無ければ null", () => {
    expect(readSnapshot("x")).toBeNull();
    writeSnapshot("x", { a: 1 });
    expect(readSnapshot<{ a: number }>("x")).toEqual({ a: 1 });
  });

  it("壊れた中身は null", () => {
    localStorage.setItem("snap:y", "{oops");
    expect(readSnapshot("y")).toBeNull();
  });

  it("サインアウトで控えだけ消す（ほかの値は残す）", () => {
    writeSnapshot("a", 1);
    writeSnapshot("b", 2);
    localStorage.setItem("other", "keep");
    clearSnapshots();
    expect(readSnapshot("a")).toBeNull();
    expect(readSnapshot("b")).toBeNull();
    expect(localStorage.getItem("other")).toBe("keep");
  });
});
