// @vitest-environment node
import { describe, it, expect } from "vitest";
import { publicOrigin } from "../lib/publicOrigin";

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
});
