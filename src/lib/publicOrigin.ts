const WEBSITE = "https://nightlifeticket.app";

/**
 * Origin for links that leave the app (payment return, e-mail links, share links).
 * In the installed app the page runs on an internal address (capacitor://localhost)
 * that nobody else can open, so those links always point at the website.
 */
export function publicOrigin(loc: Pick<Location, "protocol" | "hostname" | "origin"> = window.location): string {
  return /^(capacitor|ionic):/.test(loc.protocol) || loc.hostname === "localhost" ? WEBSITE : loc.origin;
}
