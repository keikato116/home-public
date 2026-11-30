import { describe, it, expect, vi, afterEach } from "vitest";
import { isPrivateAddress, fetchPublicImage } from "./safeFetch";

describe("isPrivateAddress", () => {
  it.each([
    "127.0.0.1", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.1.1",
    "169.254.169.254", "0.0.0.0", "100.64.0.1", "224.0.0.1",
    "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:169.254.169.254",
  ])("%s は通さない", (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });

  it.each(["8.8.8.8", "172.32.0.1", "203.0.113.10", "2606:4700:4700::1111", "::ffff:8.8.8.8"])(
    "%s は通す",
    (ip) => {
      expect(isPrivateAddress(ip)).toBe(false);
    }
  );

  it("IP として読めないものは通さない", () => {
    expect(isPrivateAddress("localhost")).toBe(true);
  });
});

describe("fetchPublicImage", () => {
  const serve = (body: string, type: string) =>
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(body, { headers: { "Content-Type": type } }));
  afterEach(() => vi.restoreAllMocks());

  it("JPEG などの画像は返す", async () => {
    serve("jpegbytes", "image/jpeg; charset=binary");
    const r = await fetchPublicImage("https://8.8.8.8/a.jpg");
    expect(r.contentType).toBe("image/jpeg");
    expect(r.bytes.toString()).toBe("jpegbytes");
  });

  it("SVG と画像でないものは返さない（スクリプトを持てる・中継を悪用される）", async () => {
    serve("<svg/>", "image/svg+xml");
    await expect(fetchPublicImage("https://8.8.8.8/a.svg")).rejects.toThrow();
    serve("<html>", "text/html");
    await expect(fetchPublicImage("https://8.8.8.8/a")).rejects.toThrow();
  });

  it("内部のアドレスには行かない", async () => {
    const f = serve("x", "image/png");
    await expect(fetchPublicImage("https://127.0.0.1/a.png")).rejects.toThrow();
    expect(f).not.toHaveBeenCalled();
  });
});
