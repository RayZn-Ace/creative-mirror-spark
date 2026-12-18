// @vitest-environment node
import { describe, it, expect } from "vitest";
import { publicOrigin, websiteUrl, inInstalledApp } from "../lib/publicOrigin";

const at = (url: string) => { const u = new URL(url); return { protocol: u.protocol, hostname: u.hostname, origin: u.origin }; };

describe("links that leave the app", () => {
  it("point at the website from the installed app", () => {
    expect(publicOrigin({ protocol: "capacitor:", hostname: "localhost", origin: "capacitor://localhost" })).toBe("https://nightlifeticket.app");
    expect(publicOrigin({ protocol: "ionic:", hostname: "localhost", origin: "ionic://localhost" })).toBe("https://nightlifeticket.app");
    expect(publicOrigin(at("https://localhost/"))).toBe("https://nightlifeticket.app");
  });
  it("keep the visitor's own site in the browser", () => {
    expect(publicOrigin(at("https://nightlife.smeanet.de/x"))).toBe("https://nightlife.smeanet.de");
    expect(publicOrigin(at("https://nightlifeticket.app/"))).toBe("https://nightlifeticket.app");
  });
  it("open an in-app page on the website by plain path only", () => {
    expect(websiteUrl("/bingen0512")).toBe("https://nightlifeticket.app/bingen0512");
    expect(websiteUrl("/xxl-schuelerparty-18.12.2026")).toBe("https://nightlifeticket.app/xxl-schuelerparty-18.12.2026");
  });
  it("never carry a foreign host, query, hash or token to the browser", () => {
    for (const bad of ["//evil.example/x", "/a//evil.example", "https://evil.example", "/x?token=abc", "/x#access_token=abc", "/../admin", "/a b", "\\\\evil.example", "", "/x@evil.example"])
      expect(websiteUrl(bad)).toBe("https://nightlifeticket.app/");
  });
  it("recognise the installed app by its internal address", () => {
    (globalThis as { window?: unknown }).window = {};
    expect(inInstalledApp({ protocol: "capacitor:" })).toBe(true);
    expect(inInstalledApp({ protocol: "https:" })).toBe(false);
    (globalThis as { window?: unknown }).window = { Capacitor: { isNativePlatform: () => true } };
    expect(inInstalledApp({ protocol: "https:" })).toBe(true);
    delete (globalThis as { window?: unknown }).window;
  });
});
