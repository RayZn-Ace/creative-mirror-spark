const WEBSITE = "https://nightlifeticket.app";

/**
 * Origin for links that leave the app (payment return, e-mail links, share links).
 * In the installed app the page runs on an internal address (capacitor://localhost)
 * that nobody else can open, so those links always point at the website.
 */
export function publicOrigin(loc: Pick<Location, "protocol" | "hostname" | "origin"> = window.location): string {
  return /^(capacitor|ionic):/.test(loc.protocol) || loc.hostname === "localhost" ? WEBSITE : loc.origin;
}

/** True inside the installed app's webview. */
export function inInstalledApp(loc: Pick<Location, "protocol"> = window.location): boolean {
  return /^(capacitor|ionic):/.test(loc.protocol) || !!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
}

/**
 * Website address of an in-app page, for "open in browser" links.
 * Fixed host and a plain path only: no query, hash, session or order data ever leaves the app this way.
 */
export function websiteUrl(pathname: string): string {
  return WEBSITE + (/^\/[\w.\-/]*$/.test(pathname) && !pathname.includes("//") && !pathname.includes("..") ? pathname : "/");
}
