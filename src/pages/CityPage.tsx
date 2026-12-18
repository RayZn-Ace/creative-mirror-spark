import { publicOrigin, inInstalledApp, websiteUrl } from "@/lib/publicOrigin";
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useParams, Link, useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, MessageCircle, Instagram, Timer, MapPin, X, ArrowRight, Sun, ArrowLeft } from "lucide-react";
import { AdDisplay } from "@/components/AdDisplay";
// Logo removed – neutral platform
import { supabase } from "@/integrations/supabase/client";
import { getCityLandmarkUrl } from "@/data/cityLandmarks";
import { getTranslations, translateBadge, translateTicketDesc, getCurrencyForCity, getCurrencySymbol, convertPrice, getLangForCity, getPaymentProvider, type Translations } from "@/lib/i18n";
import { useSeoMeta } from "@/hooks/useSeoMeta";
import LoungeSection from "@/components/lounge/LoungeSection";
import NeonGlowCard from "@/components/NeonGlowCard";
import FavoriteButton from "@/components/FavoriteButton";
import { TicketProtectionTermsButton } from "@/components/TicketProtectionTerms";
import EventAgeBadge from "@/components/EventAgeBadge";
import MuttizettelPrompt from "@/components/MuttizettelPrompt";
import { useTicketInventory } from "@/hooks/useTicketInventory";
import { availableBundles } from "@/lib/reservation";
import { useCheckoutPreview, type PricePreview } from "@/hooks/useCheckoutPreview";



/* ─── Types ─── */
interface GalleryConfig {
  grid_cols?: number;
  view_mode?: "grid" | "masonry" | "slideshow";
  slideshow_speed?: number;
  slideshow_transition?: "simultaneous" | "staggered";
  slideshow_order?: "sequential" | "random";
  aspect_ratio?: "square" | "4:3" | "16:9" | "3:4" | "9:16";
  hover_effect?: boolean;
  show_captions?: boolean;
  lightbox_enabled?: boolean;
}
interface CityEvent {
  id: string;
  is16plus: boolean | null;
  date: string;
  dateShort: string;
  weekday: string;
  time: string;
  venue: string;
  address: string;
  city: string;
  openAir: boolean;
  soldOut: boolean;
  boxOfficeEnabled: boolean;
  boxOfficePrice: number | null;
  ticketLink: string | null;
  infoSections: { id: string; title: string; content: string; show_title?: boolean; external_urls?: string[]; gallery_config?: GalleryConfig }[];
  description: string | null;
  insuranceEnabled: boolean;
  insuranceAmount: number;
  loungeEnabled: boolean;
  loungeViewMode: string;
}

interface TicketItem {
  id: string;
  name: string;
  description: string;
  price: string;
  priceEur: number;
  soldOut: boolean;
  badge?: string;
  comingSoon?: boolean;
  scarcityCount?: number | null; // KVK: fake remaining count per session
  remaining?: number | null; // real remaining capacity (null = unlimited)
}

interface TicketCategory {
  title: string;
  items: TicketItem[];
}

/* ─── Helpers ─── */
const WEEKDAYS_DE_UNUSED = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

const formatDateDE = (iso: string) => {
  const d = new Date(iso + "T00:00:00");
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
};

const formatDateShort = (iso: string) => {
  const d = new Date(iso + "T00:00:00");
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}.${mm}`;
};

const getWeekday = (iso: string, weekdays?: string[]) => {
  const d = new Date(iso + "T00:00:00");
  const wd = weekdays || WEEKDAYS_DE_UNUSED;
  return wd[d.getDay()];
};

const MONTHS_SHORT_DEFAULT = ["", "Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

const makeInfoSections = (event: CityEvent, t: Translations) => [
  {
    id: "eventinfo",
    title: t.eventInfoTitle,
    content: t.eventInfoContent(event.weekday, event.date, event.venue, event.address, event.time),
  },
  {
    id: "einlass",
    title: t.admissionTitle,
    content: t.admissionContent,
  },
];

/* ─── Instagram / WhatsApp config ─── */
const instagramHandle = "@nightlifegeneration_de";
const instagramUrl = "https://instagram.com/nightlifegeneration_de";
const whatsappNumber = "49123456789";

/* ─── Event Date Tiles ─── */
const EventDateTiles = ({ events, selectedId, onSelect, t }: { events: CityEvent[]; selectedId: string; onSelect: (id: string) => void; t: Translations }) => (
  <div className="flex gap-1.5 sm:gap-3 pb-2 scrollbar-hide justify-center overflow-visible flex-wrap">
    {events.map((event) => {
      const isSelected = event.id === selectedId;
      return (
        <motion.button
          key={event.id}
          onClick={() => onSelect(event.id)}
          className="relative flex flex-col items-center px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl text-center shrink-0 transition-all backdrop-blur-sm"
          style={{
            background: isSelected ? "hsl(210 80% 30% / 0.5)" : event.soldOut ? "hsl(0 0% 100% / 0.08)" : "hsl(0 0% 100% / 0.15)",
            border: `2px solid ${isSelected ? "hsl(0 0% 100% / 0.8)" : "hsl(0 0% 100% / 0.25)"}`,
            color: "hsl(0 0% 100%)",
            minWidth: "56px",
            opacity: event.soldOut ? 0.5 : 1,
            boxShadow: isSelected ? "0 4px 20px hsl(210 80% 40% / 0.3)" : "none",
          }}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          {event.soldOut && (
            <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[8px] sm:text-[9px] font-bold uppercase whitespace-nowrap"
              style={{ background: event.boxOfficeEnabled ? "hsl(45 80% 40%)" : "hsl(0 70% 50%)", color: "hsl(0 0% 100%)" }}>
              {event.boxOfficeEnabled ? "Abendkasse" : t.soldOutLabel}
            </span>
          )}
          {event.openAir && !event.soldOut && (
            <span className="absolute -top-2 -right-2 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase"
              style={{ background: "hsl(45 100% 50%)", color: "hsl(0 0% 10%)" }}>
              <Sun className="w-2.5 h-2.5" /> Open Air
            </span>
          )}
          <span className="text-base sm:text-lg font-black leading-none" style={{ textShadow: "0 1px 3px hsl(210 80% 15% / 0.7)" }}>{event.dateShort.split(".")[0]}</span>
          <span className="text-[10px] sm:text-xs font-extrabold uppercase mt-0.5" style={{ color: "hsl(0 0% 100%)", textShadow: "0 1px 3px hsl(210 80% 15% / 0.7)" }}>
            {t.monthsShort[parseInt(event.dateShort.split(".")[1])]}
          </span>
          <span className="text-[9px] sm:text-[11px] font-bold mt-0.5 leading-tight" style={{ color: "hsl(0 0% 100% / 0.95)" }}>{event.venue.split("/")[0].trim().substring(0, 15)}</span>
        </motion.button>
      );
    })}
  </div>
);

/* ─── Quantity Selector ─── */
const QuantitySelector = ({ qty, onQtyChange, max }: { qty: number; onQtyChange: (v: number) => void; max?: number }) => {
  const limit = max != null ? max : 99;
  return (
    <div className="flex items-center gap-1.5">
      <button className="pp-qty-btn" onClick={() => onQtyChange(Math.max(0, qty - 1))} aria-label="Menge reduzieren">−</button>
      <input type="number" className="pp-qty-input" value={qty} readOnly min={0} max={limit} />
      <button className="pp-qty-btn" onClick={() => onQtyChange(Math.min(limit, qty + 1))} aria-label="Menge erhöhen" disabled={qty >= limit}>+</button>
    </div>
  );
};

/* ─── Ticket Row ─── */
const TicketRow = ({ item, qty, onQtyChange, t, currency }: { item: TicketItem; qty: number; onQtyChange: (v: number) => void; t: Translations; currency: string }) => {
  if (item.comingSoon) {
    return (
      <div className="pp-ticket-item" style={{ opacity: 0.7 }}>
        <div className="flex items-center justify-between gap-4">
          <h4 className="pp-ticket-title text-sm sm:text-base">{item.name}</h4>
          <motion.span
            className="px-4 py-1.5 rounded-full text-[10px] sm:text-xs font-black uppercase tracking-widest shrink-0"
            style={{ background: "linear-gradient(135deg, hsl(280 60% 50% / 0.3), hsl(200 80% 50% / 0.3))", color: "hsl(0 0% 100%)", border: "1px solid hsl(200 80% 60% / 0.5)" }}
            animate={{ opacity: [0.7, 1, 0.7] }}
            transition={{ duration: 2, repeat: Infinity }}
          >
            {t.comingSoonLabel}
          </motion.span>
        </div>
      </div>
    );
  }

  if (item.soldOut) {
    return (
      <div className="pp-ticket-item relative overflow-hidden" style={{ opacity: 0.5, padding: "8px 12px" }}>
        <div className="flex items-center justify-between gap-2">
          <h4 className="pp-ticket-title text-xs sm:text-sm line-through decoration-1" style={{ textDecorationColor: "hsl(0 0% 100% / 0.4)" }}>{item.name}</h4>
          <div className="flex items-center gap-2 shrink-0">
            <span className="pp-ticket-price text-xs sm:text-sm line-through decoration-1"><span className="text-[9px] sm:text-xs font-normal mr-0.5">{currency}</span>{item.price}</span>
            <span className="px-2 sm:px-3 py-0.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-black uppercase" style={{ background: "hsl(0 70% 50%)", color: "hsl(0 0% 100%)" }}>{t.soldOutBadge}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pp-ticket-item">
      <div className="hidden sm:flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="pp-ticket-title text-base">{item.name}</h4>
            {item.badge && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase" style={{ background: "hsl(0 0% 100% / 0.2)", color: "hsl(0 0% 100%)" }}>{translateBadge(item.badge, t)}</span>}
            {item.scarcityCount != null && (
              <motion.span
                className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                style={{ background: item.scarcityCount <= 10 ? "hsl(0 70% 50% / 0.2)" : "hsl(35 90% 50% / 0.2)", color: item.scarcityCount <= 10 ? "hsl(0 70% 60%)" : "hsl(35 90% 55%)" }}
                animate={{ opacity: [0.8, 1, 0.8] }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                🔥 Nur noch {item.scarcityCount} verfügbar!
              </motion.span>
            )}
          </div>
          <p className="pp-ticket-desc mt-0.5 text-sm">{translateTicketDesc(item.name, item.description, t)}</p>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right">
            <div className="pp-ticket-price text-base"><span className="text-xs font-normal mr-1">{currency}</span>{item.price}</div>
            <div className="pp-ticket-tax text-xs">{t.inclVat}</div>
          </div>
          <QuantitySelector qty={qty} onQtyChange={onQtyChange} max={item.remaining != null ? item.remaining : undefined} />
        </div>
      </div>
      <div className="sm:hidden space-y-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="pp-ticket-title text-sm">{item.name}</h4>
            {item.badge && <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase" style={{ background: "hsl(0 0% 100% / 0.2)", color: "hsl(0 0% 100%)" }}>{translateBadge(item.badge, t)}</span>}
          </div>
          {item.scarcityCount != null && (
            <motion.span
              className="inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-bold"
              style={{ background: item.scarcityCount <= 10 ? "hsl(0 70% 50% / 0.2)" : "hsl(35 90% 50% / 0.2)", color: item.scarcityCount <= 10 ? "hsl(0 70% 60%)" : "hsl(35 90% 55%)" }}
              animate={{ opacity: [0.8, 1, 0.8] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              🔥 Nur noch {item.scarcityCount} verfügbar!
            </motion.span>
          )}
          <p className="pp-ticket-desc mt-0.5 text-xs">{translateTicketDesc(item.name, item.description, t)}</p>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <div className="pp-ticket-price text-sm"><span className="text-[10px] font-normal mr-1">{currency}</span>{item.price}</div>
            <div className="pp-ticket-tax">{t.inclVat}</div>
          </div>
          <QuantitySelector qty={qty} onQtyChange={onQtyChange} max={item.remaining != null ? item.remaining : undefined} />
        </div>
      </div>
    </div>
  );
};

/* ─── Info Accordion ─── */
const InfoAccordion = ({ id, title, content, t, event }: { id: string; title: string; content: string; t: Translations; event?: CityEvent }) => {
  const [open, setOpen] = useState(false);
  const isWhatsapp = content === "whatsapp";
  const isAutoEventInfo = content === "auto-eventinfo";
  const isCountdown = content === "countdown";
  const isSpotify = content === "spotify";

  // Auto-generate eventinfo content from event data
  const displayContent = isAutoEventInfo && event
    ? t.eventInfoContent(event.weekday, event.date, event.venue, event.address, event.time)
    : content;

  return (
    <div className="pp-accordion">
      <button onClick={() => setOpen(!open)} className="w-full flex items-center justify-between py-3.5 px-4 sm:px-5 text-left">
        <span className="text-sm sm:text-base font-display uppercase tracking-wide" style={{ color: "hsl(0 0% 100%)", textShadow: "0 1px 3px hsl(210 80% 15% / 0.7)" }}>{isAutoEventInfo && event ? t.eventInfoTitle : title}</span>
        <motion.div animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.25 }}>
          <ChevronDown className="w-5 h-5 sm:w-6 sm:h-6" style={{ color: "hsl(0 0% 100%)" }} />
        </motion.div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
            <div className="px-4 sm:px-5 pb-4 sm:pb-5 space-y-3">
              {isWhatsapp ? (
                <>
                  <p className="text-sm sm:text-base leading-relaxed font-body font-medium" style={{ color: "hsl(0 0% 100%)" }}>{t.whatsappDesc}</p>
                  <a href="https://chat.whatsapp.com/LG26Vpcf7vfBU1AZKNuJS0" target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold uppercase tracking-wide mt-2 hover:scale-[1.02]"
                    style={{ background: "hsl(142, 70%, 45%)", color: "white" }}>
                    <MessageCircle className="w-4 h-4" /> {t.whatsappJoin}
                  </a>
                </>
              ) : isCountdown ? (
                <div className="text-center py-4">
                  <p className="text-sm font-medium" style={{ color: "hsl(0 0% 100% / 0.7)" }}>⏱️ Countdown läuft...</p>
                </div>
              ) : isSpotify ? (
                <div className="text-center py-4">
                  <p className="text-sm font-medium" style={{ color: "hsl(0 0% 100% / 0.7)" }}>🎵 Spotify Playlist folgt...</p>
                </div>
              ) : (
                <p className="text-sm sm:text-base whitespace-pre-line leading-relaxed font-body font-medium" style={{ color: "hsl(0 0% 100%)", textShadow: "0 1px 6px hsl(210 70% 10% / 0.7)" }}>{displayContent}</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ─── City Coordinates for distance calc ─── */
const CITY_COORDS: Record<string, [number, number]> = {
  Aachen:[50.7753,6.0839],Aalen:[48.8375,10.0933],Albstadt:[48.2106,9.0254],Amsterdam:[52.3676,4.9041],
  Antwerpen:[51.2194,4.4025],Apolda:[51.0260,11.5152],Aschaffenburg:[49.9757,9.1539],Augsburg:[48.3705,10.8978],
  Balingen:[48.2753,8.8501],Bautzen:[51.1814,14.4244],Berlin:[52.5200,13.4050],Bielefeld:[52.0302,8.5325],
  Bochum:[51.4818,7.2162],Bonn:[50.7374,7.0982],Bottrop:[51.5247,6.9227],Braunschweig:[52.2689,10.5268],
  Bremen:[53.0793,8.8017],Bremervörde:[53.4856,9.1408],Buxtehude:[53.4677,9.6861],Celle:[52.6224,10.0805],
  Cloppenburg:[52.8476,8.0445],Cuxhaven:[53.8617,8.6907],Darmstadt:[49.8728,8.6512],Detmold:[51.9386,8.8789],
  Dornbirn:[47.4125,9.7417],Dortmund:[51.5136,7.4653],Dresden:[51.0504,13.7373],Düsseldorf:[51.2277,6.7735],
  Erfurt:[50.9787,11.0328],Essen:[51.4556,7.0116],Frankfurt:[50.1109,8.6821],Freiburg:[47.9990,7.8421],
  Freilassing:[47.8396,12.9822],Fulda:[50.5558,9.6808],Geldern:[51.5178,6.3225],Gera:[50.8810,12.0836],
  Gießen:[50.5840,8.6784],Gotha:[50.9489,10.7018],Göttingen:[51.5413,9.9158],Gralla:[46.7333,15.5333],
  Hagen:[51.3671,7.4633],Halle:[51.4969,11.9688],Hamburg:[53.5511,9.9937],Hamm:[51.6739,7.8160],
  Hanau:[50.1337,8.9167],Hannover:[52.3759,9.7320],Heide:[54.1961,9.0939],Ingolstadt:[48.7665,11.4258],
  Innsbruck:[47.2692,11.4041],Kaiserslautern:[49.4401,7.7491],Karlsruhe:[49.0069,8.4037],Kiel:[54.3233,10.1228],
  Kitzbühel:[47.4493,12.3922],Koblenz:[50.3569,7.5890],Kollerschlag:[48.6000,13.8333],Köln:[50.9375,6.9603],
  Krakow:[50.0647,19.9450],Krefeld:[51.3388,6.5853],LeHavre:[49.4944,0.1079],Leingarten:[49.1500,9.1167],
  Leipzig:[51.3397,12.3731],Linz:[48.3069,14.2858],Lörrach:[47.6151,7.6614],Lübeck:[53.8655,10.6866],
  Luxembourg:[49.6117,6.1300],Lyss:[47.0743,7.3069],Magdeburg:[52.1205,11.6276],Mainz:[49.9929,8.2473],
  Mathay:[47.4333,6.7833],Melle:[52.2036,8.3381],Merenberg:[50.5167,8.1833],Mönchengladbach:[51.1805,6.4428],
  Monheim:[51.0917,6.8917],München:[48.1351,11.5820],Münster:[51.9607,7.6261],Nabburg:[49.4542,12.1789],
  Naumburg:[51.1521,11.8097],Neuss:[51.2042,6.6879],Nürnberg:[49.4521,11.0767],Oberhausen:[51.4963,6.8634],
  Offenburg:[48.4738,7.9452],Oldenburg:[53.1435,8.2146],Olpe:[51.0289,7.8514],Olten:[47.3500,7.9000],
  Osnabrück:[52.2799,8.0472],Paderborn:[51.7189,8.7575],Paris:[48.8566,2.3522],Pforzheim:[48.8922,8.6947],
  Potsdam:[52.3906,13.0645],Rastatt:[48.8583,8.2039],Ravensburg:[47.7811,9.6122],Recklinghausen:[51.6139,7.1979],
  Regensburg:[49.0134,12.1016],Reutlingen:[48.4914,9.2108],Rosenheim:[47.8561,12.1283],Rostock:[54.0924,12.0991],
  Rotterdam:[51.9244,4.4777],Saarbrücken:[49.2402,6.9969],Salzburg:[47.8095,13.0550],SãoPaulo:[-23.5505,-46.6333],
  Schwerin:[53.6355,11.4015],Siegen:[50.8748,8.0243],Singen:[47.7600,8.8400],Sinsheim:[49.2528,8.8789],
  StGallen:[47.4245,9.3767],StMartin:[47.1167,14.4833],Stollberg:[50.7097,12.7789],Stuttgart:[48.7758,9.1829],
  Trier:[49.7490,6.6371],Ulm:[48.4011,9.9876],Utrecht:[52.0907,5.1214],Verl:[51.8833,8.5167],
  Vöcklabruck:[48.0025,13.6578],Wien:[48.2082,16.3738],Winterthur:[47.5006,8.7234],Wuppertal:[51.2562,7.1508],
  Würzburg:[49.7913,9.9534],Zadar:[44.1194,15.2314],Zürich:[47.3769,8.5417],Zwickau:[50.7183,12.4964],
};

const getCityCoords = (city: string): [number, number] | null => {
  if (CITY_COORDS[city]) return CITY_COORDS[city];
  // Try without spaces/special chars
  const normalized = city.replace(/\s+/g, "").replace("ö", "ö").replace("ü", "ü").replace("ä", "ä");
  for (const [key, val] of Object.entries(CITY_COORDS)) {
    if (key.replace(/\s+/g, "") === normalized) return val;
  }
  return null;
};

const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
/* ─── Helpers: detect YouTube URLs and extract video ID ─── */
const getYouTubeId = (url: string): string | null => {
  const m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : null;
};
const isYouTubeUrl = (url: string) => getYouTubeId(url) !== null;

/* ─── Video Slideshow Tile: dual-layer A/B crossfade for smooth transitions ─── */
const VideoSlideshowTile = ({ files, startIdx, aspectClass, intervalMs }: { files: string[]; startIdx: number; aspectClass: string; intervalMs: number }) => {
  const total = files.length;
  const [layerA, setLayerA] = useState(startIdx % total);
  const [layerB, setLayerB] = useState((startIdx + 1) % total);
  const [activeLayer, setActiveLayer] = useState<"A" | "B">("A");
  const [ready, setReady] = useState(false);
  const videoARef = useRef<HTMLVideoElement>(null);
  const videoBRef = useRef<HTMLVideoElement>(null);

  const srcA = files[layerA];
  const srcB = files[layerB];
  const ytIdA = getYouTubeId(srcA);
  const ytIdB = getYouTubeId(srcB);
  const isAActive = activeLayer === "A";

  // Mark ready after a short delay so the first iframe can load
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 800);
    return () => clearTimeout(t);
  }, []);

  // Auto-advance timer
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      if (isAActive) {
        // B is already preloaded → fade to B, then queue next into A
        setActiveLayer("B");
        setTimeout(() => {
          setLayerA((layerB + 1) % total);
        }, 1500); // after fade completes
      } else {
        setActiveLayer("A");
        setTimeout(() => {
          setLayerB((layerA + 1) % total);
        }, 1500);
      }
    }, intervalMs);
    return () => clearTimeout(timer);
  }, [activeLayer, ready, intervalMs, layerA, layerB, total, isAActive]);

  // For direct video files: play active layer
  useEffect(() => {
    if (ytIdA || !isAActive) return;
    const v = videoARef.current;
    if (!v) return;
    v.muted = true; v.playsInline = true; v.currentTime = 0;
    const tryPlay = () => { v.play().catch(() => {}); };
    if (v.readyState >= 2) tryPlay();
    else v.addEventListener("loadeddata", tryPlay, { once: true });
  }, [layerA, isAActive, ytIdA]);

  useEffect(() => {
    if (ytIdB || isAActive) return;
    const v = videoBRef.current;
    if (!v) return;
    v.muted = true; v.playsInline = true; v.currentTime = 0;
    const tryPlay = () => { v.play().catch(() => {}); };
    if (v.readyState >= 2) tryPlay();
    else v.addEventListener("loadeddata", tryPlay, { once: true });
  }, [layerB, isAActive, ytIdB]);

  const iframeStyle = (active: boolean) => ({
    opacity: active ? 1 : 0,
    transition: "opacity 1.4s ease-in-out",
    zIndex: active ? 2 : 1,
  });

  const ytIframeSrc = (id: string) =>
    `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&modestbranding=1&rel=0&playsinline=1&showinfo=0&iv_load_policy=3&disablekb=1&fs=0&cc_load_policy=0&origin=${window.location.origin}`;

  return (
    <div className={`${aspectClass} rounded-xl overflow-hidden relative bg-black`}>
      {/* Layer A */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none" style={iframeStyle(isAActive)}>
        {ytIdA ? (
          <iframe
            src={ytIframeSrc(ytIdA)}
            className="absolute"
            style={{ top: "-60px", left: "-10px", width: "calc(100% + 20px)", height: "calc(100% + 120px)", border: 0 }}
            allow="autoplay; encrypted-media"
            tabIndex={-1}
          />
        ) : (
          <video ref={videoARef} src={srcA} className="absolute inset-0 w-full h-full object-cover" muted playsInline preload="auto" />
        )}
      </div>
      {/* Layer B */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none" style={iframeStyle(!isAActive)}>
        {ytIdB ? (
          <iframe
            src={ytIframeSrc(ytIdB)}
            className="absolute"
            style={{ top: "-60px", left: "-10px", width: "calc(100% + 20px)", height: "calc(100% + 120px)", border: 0 }}
            allow="autoplay; encrypted-media"
            tabIndex={-1}
          />
        ) : (
          <video ref={videoBRef} src={srcB} className="absolute inset-0 w-full h-full object-cover" muted playsInline preload="auto" />
        )}
      </div>
    </div>
  );
};

const VideoSlideshow = ({ files, cols = 3, aspectClass = "aspect-video", gridColsClass = "grid-cols-3", intervalMs = 15000 }: { files: string[]; cols?: number; aspectClass?: string; gridColsClass?: string; intervalMs?: number }) => {
  if (files.length === 0) return null;

  // Always render the configured number of cols; tiles cycle through files
  return (
    <div className={`grid ${gridColsClass} gap-2`}>
      {Array.from({ length: cols }).map((_, tileIdx) => (
        <VideoSlideshowTile
          key={tileIdx}
          files={files}
          startIdx={tileIdx % files.length}
          aspectClass={aspectClass}
          intervalMs={intervalMs}
        />
      ))}
    </div>
  );
};

const MediaWidget = ({ eventId, title, showTitle, type, externalUrls = [], galleryConfig }: { eventId: string; title: string; showTitle: boolean; type: "photos" | "videos"; externalUrls?: string[]; galleryConfig?: GalleryConfig }) => {
  const [storageFiles, setStorageFiles] = useState<string[]>([]);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [slideOffset, setSlideOffset] = useState(0);
  const [slidePlaying, setSlidePlaying] = useState(true);
  // Flip-flop: two persistent layers per tile, each tile has its own active layer
  const [flipState, setFlipState] = useState<{ layerA: number[]; layerB: number[]; activeLayers: ("A" | "B")[] }>({
    layerA: [], layerB: [], activeLayers: [],
  });
  const flipInitialized = useRef(false);
  const isVideo = type === "videos";

  const viewMode = galleryConfig?.view_mode || "grid";
  const cols = galleryConfig?.grid_cols || (isVideo ? 2 : 3);
  const aspect = galleryConfig?.aspect_ratio || "square";
  const hoverEffect = galleryConfig?.hover_effect !== false;
  const lightboxEnabled = galleryConfig?.lightbox_enabled !== false;
  const showCaptions = galleryConfig?.show_captions === true;
  const slideSpeed = galleryConfig?.slideshow_speed || 3000;
  const slideTransition = galleryConfig?.slideshow_transition || "simultaneous";
  const slideOrder = galleryConfig?.slideshow_order || "sequential";

  const aspectClass = aspect === "square" ? "aspect-square" : aspect === "4:3" ? "aspect-[4/3]" : aspect === "16:9" ? "aspect-video" : aspect === "9:16" ? "aspect-[9/16]" : "aspect-[3/4]";

  const gridColsClass = {
    1: "grid-cols-1",
    2: "grid-cols-2",
    3: "grid-cols-3",
    4: "grid-cols-2 sm:grid-cols-4",
  }[cols] || "grid-cols-3";

  useEffect(() => {
    const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
    supabase.storage.from("event-images").list(`gallery-${type}/${eventId}`, { sortBy: { column: "created_at", order: "asc" } })
      .then(({ data }) => {
        if (data) {
          setStorageFiles(data.filter(f => f.name !== ".emptyFolderPlaceholder").map(f => `${SUPABASE_URL}/storage/v1/object/public/event-images/gallery-${type}/${eventId}/${f.name}`));
        }
      });
  }, [eventId, type]);

  const allFiles = [...storageFiles, ...externalUrls];

  // Helper: pick a random index not in excluded set
  const pickUniqueRandom = useCallback((exclude: Set<number>, total: number): number => {
    if (total <= exclude.size) return 0;
    let pick: number;
    let attempts = 0;
    do {
      pick = Math.floor(Math.random() * total);
      attempts++;
    } while (exclude.has(pick) && attempts < total * 3);
    return pick;
  }, []);

  // Compute next set of indices
  const getNextIndices = useCallback((current: number[]): number[] => {
    const next = [...current];
    if (slideOrder === "random") {
      const newSet = new Set<number>();
      for (let i = 0; i < cols; i++) {
        const exclude = new Set([...newSet, ...current]);
        next[i] = pickUniqueRandom(exclude, allFiles.length);
        newSet.add(next[i]);
      }
    } else {
      for (let i = 0; i < cols; i++) {
        next[i] = (current[i] + cols) % allFiles.length;
      }
    }
    return next;
  }, [cols, slideOrder, allFiles.length, pickUniqueRandom]);

  const totalPages = Math.max(1, Math.ceil(allFiles.length / cols));

  // Initialize flip state when files load
  useEffect(() => {
    if (allFiles.length > 0 && !flipInitialized.current) {
      const initial = Array.from({ length: cols }, (_, i) => i % allFiles.length);
      const second = getNextIndices(initial);
      setFlipState({ layerA: initial, layerB: second, activeLayers: Array(cols).fill("A") });
      flipInitialized.current = true;
    }
  }, [allFiles.length, cols, getNextIndices]);

  // Reset on config change
  useEffect(() => {
    if (allFiles.length > 0) {
      const initial = Array.from({ length: cols }, (_, i) => i % allFiles.length);
      const second = getNextIndices(initial);
      setFlipState({ layerA: initial, layerB: second, activeLayers: Array(cols).fill("A") });
      flipInitialized.current = true;
    }
  }, [cols, slideTransition, slideOrder]);

  // Slideshow timer
  useEffect(() => {
    if (viewMode !== "slideshow" || !slidePlaying || allFiles.length <= cols) return;

    if (slideTransition === "staggered") {
      // Staggered: each tile flips independently with its own timer offset
      const timers = Array.from({ length: cols }, (_, tileIdx) => {
        const tileDelay = tileIdx * (slideSpeed / (cols + 1));
        // Initial delay before first flip for this tile
        const initialTimeout = setTimeout(() => {
          // Do the first flip, then start interval
          const doFlip = () => {
            setFlipState(prev => {
              const isA = prev.activeLayers[tileIdx] === "A";
              const currentVisible = isA ? prev.layerA[tileIdx] : prev.layerB[tileIdx];
              // Collect all currently visible images across all tiles
              const allVisible = new Set(prev.activeLayers.map((layer, i) =>
                layer === "A" ? prev.layerA[i] : prev.layerB[i]
              ));

              // Pick next image for the hidden layer of this tile
              let nextImg: number;
              if (slideOrder === "random") {
                allVisible.add(currentVisible);
                nextImg = pickUniqueRandom(allVisible, allFiles.length);
              } else {
                nextImg = (currentVisible + cols) % allFiles.length;
                let attempts = 0;
                while (allVisible.has(nextImg) && nextImg !== currentVisible && attempts < allFiles.length) {
                  nextImg = (nextImg + 1) % allFiles.length;
                  attempts++;
                }
              }

              // Update hidden layer with new image, then flip this tile
              const newLayerA = [...prev.layerA];
              const newLayerB = [...prev.layerB];
              const newActiveLayers = [...prev.activeLayers];

              if (isA) {
                newLayerB[tileIdx] = nextImg;
                newActiveLayers[tileIdx] = "B";
              } else {
                newLayerA[tileIdx] = nextImg;
                newActiveLayers[tileIdx] = "A";
              }

              return { layerA: newLayerA, layerB: newLayerB, activeLayers: newActiveLayers };
            });
          };

          doFlip();
          const interval = setInterval(doFlip, slideSpeed);
          // Store interval for cleanup
          (timers as any)[`interval_${tileIdx}`] = interval;
        }, tileDelay);

        return initialTimeout;
      });

      return () => {
        timers.forEach(t => clearTimeout(t));
        // Also clear intervals
        Array.from({ length: cols }, (_, i) => {
          const interval = (timers as any)[`interval_${i}`];
          if (interval) clearInterval(interval);
        });
      };
    } else {
      // Simultaneous: all tiles flip at once
      const timer = setInterval(() => {
        setFlipState(prev => {
          const currentVisible = prev.activeLayers.map((layer, i) =>
            layer === "A" ? prev.layerA[i] : prev.layerB[i]
          );
          const nextImages = getNextIndices(currentVisible);
          const newLayerA = [...prev.layerA];
          const newLayerB = [...prev.layerB];
          const newActiveLayers = [...prev.activeLayers];

          for (let i = 0; i < cols; i++) {
            const isA = prev.activeLayers[i] === "A";
            if (isA) {
              newLayerB[i] = nextImages[i];
              newActiveLayers[i] = "B";
            } else {
              newLayerA[i] = nextImages[i];
              newActiveLayers[i] = "A";
            }
          }

          return { layerA: newLayerA, layerB: newLayerB, activeLayers: newActiveLayers };
        });
      }, slideSpeed);
      return () => clearInterval(timer);
    }
  }, [viewMode, slidePlaying, slideSpeed, allFiles.length, slideTransition, slideOrder, cols, getNextIndices, pickUniqueRandom]);

  if (allFiles.length === 0) return null;

  return (
    <div className="pt-6">
      {showTitle && (
        <div className="text-center mb-4">
          <h3 className="text-base sm:text-lg font-black uppercase tracking-wider" style={{ color: "hsl(0 0% 100%)", textShadow: "0 1px 4px hsl(210 80% 15% / 0.8)" }}>
            {title}
          </h3>
        </div>
      )}

      {/* Lightbox */}
      {lightboxIdx !== null && lightboxEnabled && !isVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={() => setLightboxIdx(null)}>
          <button className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white/10 backdrop-blur flex items-center justify-center" onClick={() => setLightboxIdx(null)}>
            <X className="w-5 h-5 text-white" />
          </button>
          <button className="absolute left-4 top-1/2 -translate-y-1/2 z-10 w-12 h-12 rounded-full bg-white/10 backdrop-blur flex items-center justify-center" onClick={e => { e.stopPropagation(); setLightboxIdx((lightboxIdx - 1 + allFiles.length) % allFiles.length); }}>
            <ArrowLeft className="w-6 h-6 text-white" />
          </button>
          <img src={allFiles[lightboxIdx]} alt="" className="max-w-full max-h-[90vh] rounded-xl object-contain" onClick={e => e.stopPropagation()} />
          <button className="absolute right-4 top-1/2 -translate-y-1/2 z-10 w-12 h-12 rounded-full bg-white/10 backdrop-blur flex items-center justify-center" onClick={e => { e.stopPropagation(); setLightboxIdx((lightboxIdx + 1) % allFiles.length); }}>
            <ArrowRight className="w-6 h-6 text-white" />
          </button>
          <div className="absolute bottom-6 text-white/50 text-sm">{lightboxIdx + 1} / {allFiles.length}</div>
        </div>
      )}

      {/* Video Slideshow – multi-tile grid, fades to next when current ends */}
      {viewMode === "slideshow" && isVideo ? (
        <VideoSlideshow files={allFiles} cols={cols} aspectClass={aspectClass} gridColsClass={gridColsClass} />
      ) : viewMode === "slideshow" && !isVideo ? (
        <div>
          <div className="relative">
            <div className={`grid ${gridColsClass} gap-2`}>
              {Array.from({ length: cols }).map((_, tileIdx) => {
                const isAActive = flipState.activeLayers[tileIdx] === "A";
                const aIdx = (flipState.layerA[tileIdx] ?? 0) % Math.max(allFiles.length, 1);
                const bIdx = (flipState.layerB[tileIdx] ?? 0) % Math.max(allFiles.length, 1);
                const activeIdx = isAActive ? aIdx : bIdx;
                const fadeDur = 1.8;
                const zoomDur = slideSpeed / 1000 + 2;

                return (
                  <div
                    key={tileIdx}
                    className={`${aspectClass} rounded-xl overflow-hidden ${hoverEffect ? "group cursor-pointer" : ""} relative`}
                    onClick={() => lightboxEnabled && setLightboxIdx(activeIdx)}
                  >
                    {/* Layer A - persistent, never remounted */}
                    <div
                      className="absolute inset-0"
                      style={{
                        opacity: isAActive ? 1 : 0,
                        transition: `opacity ${fadeDur}s cubic-bezier(0.4, 0, 0.2, 1)`,
                        animation: `kenburns-a ${zoomDur * 2}s ease-in-out infinite`,
                        willChange: "opacity",
                      }}
                    >
                      <img src={allFiles[aIdx]} alt="" className="w-full h-full object-cover" />
                    </div>

                    {/* Layer B - persistent, never remounted */}
                    <div
                      className="absolute inset-0"
                      style={{
                        opacity: isAActive ? 0 : 1,
                        transition: `opacity ${fadeDur}s cubic-bezier(0.4, 0, 0.2, 1)`,
                        animation: `kenburns-b ${zoomDur * 2}s ease-in-out infinite`,
                        willChange: "opacity",
                      }}
                    >
                      <img src={allFiles[bIdx]} alt="" className="w-full h-full object-cover" />
                    </div>

                    {/* Hover overlay */}
                    {hoverEffect && (
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors duration-500 z-10" />
                    )}
                    {showCaptions && (
                      <div className="absolute bottom-0 left-0 right-0 p-2 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity z-10">
                        <span className="text-white text-xs">Impression {activeIdx + 1}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Nav arrows */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 mt-3">
                <button
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors"
                  onClick={() => { setSlideOffset((slideOffset - 1 + totalPages) % totalPages); setSlidePlaying(false); }}
                >
                  <ArrowLeft className="w-4 h-4 text-white" />
                </button>
                <div className="flex gap-1.5">
                  {Array.from({ length: totalPages }).map((_, i) => (
                    <button key={i} onClick={() => { setSlideOffset(i); setSlidePlaying(false); }} className={`w-2 h-2 rounded-full transition-all ${i === slideOffset ? "bg-white scale-125" : "bg-white/30"}`} />
                  ))}
                </div>
                <button
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors"
                  onClick={() => { setSlideOffset((slideOffset + 1) % totalPages); setSlidePlaying(false); }}
                >
                  <ArrowRight className="w-4 h-4 text-white" />
                </button>
              </div>
            )}

            {/* Progress bar */}
            {slidePlaying && totalPages > 1 && (
              <div className="mt-2 h-0.5 bg-white/10 rounded-full overflow-hidden">
                <motion.div className="h-full bg-white/40 rounded-full" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: slideSpeed / 1000, ease: "linear" }} key={slideOffset} />
              </div>
            )}
          </div>
        </div>
      ) : viewMode === "masonry" && !isVideo ? (
        /* Masonry */
        <div className={`columns-1 ${cols >= 2 ? "sm:columns-2" : ""} ${cols >= 3 ? "lg:columns-3" : ""} ${cols >= 4 ? "xl:columns-4" : ""} gap-2`}>
          {allFiles.map((url, i) => (
            <div
              key={i}
              className={`break-inside-avoid mb-2 rounded-lg overflow-hidden ${hoverEffect ? "group cursor-pointer" : ""} relative`}
              onClick={() => lightboxEnabled && setLightboxIdx(i)}
            >
              <img
                src={url}
                className={`w-full object-cover ${hoverEffect ? "transition-transform duration-500 group-hover:scale-105" : ""} ${i % 3 === 0 ? "aspect-[3/4]" : i % 3 === 1 ? "aspect-square" : "aspect-[4/3]"}`}
                loading="lazy"
                alt={`Impression ${i + 1}`}
              />
              {showCaptions && (
                <div className="absolute bottom-0 left-0 right-0 p-2 bg-gradient-to-t from-black/60 to-transparent">
                  <span className="text-white text-xs">Impression {i + 1}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        /* Grid (default) */
        <div className={`grid ${gridColsClass} gap-2`}>
          {allFiles.map((url, i) => (
            <div
              key={i}
              className={`${isVideo ? "aspect-video" : aspectClass} rounded-lg overflow-hidden ${!isVideo && hoverEffect ? "group cursor-pointer" : ""} relative`}
              onClick={() => !isVideo && lightboxEnabled && setLightboxIdx(i)}
            >
              {isVideo ? (
                <video src={url} className="w-full h-full object-cover" controls preload="metadata" />
              ) : (
                <img
                  src={url}
                  className={`w-full h-full object-cover ${hoverEffect ? "transition-transform duration-500 group-hover:scale-110" : ""}`}
                  loading="lazy"
                  alt={`Impression ${i + 1}`}
                />
              )}
              {!isVideo && hoverEffect && (
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors duration-300" />
              )}
              {showCaptions && !isVideo && (
                <div className="absolute bottom-0 left-0 right-0 p-2 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-white text-xs">Impression {i + 1}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ─── Nearby Events (from DB) ─── */
const NearbyEvents = ({ currentSlug, currentCity, t }: { currentSlug: string; currentCity: string; t: Translations }) => {
  const [nearby, setNearby] = useState<{ slug: string; city: string; km: number | null }[]>([]);

  useEffect(() => {
    let cancelled = false;

    const loadAndSort = async (refLat: number, refLon: number, allSeries: { slug: string; city: string }[]) => {
      const withDist = allSeries
        .map((s) => {
          const coords = getCityCoords(s.city);
          const km = coords ? Math.round(haversineKm(refLat, refLon, coords[0], coords[1])) : null;
          return { slug: s.slug, city: s.city, km };
        })
        .sort((a, b) => (a.km ?? 99999) - (b.km ?? 99999));
      if (!cancelled) setNearby(withDist.slice(0, 4));
    };

    supabase
      .from("event_series")
      .select("slug, city, title")
      .eq("status", "published")
      .neq("slug", currentSlug)
      .then(({ data }) => {
        if (!data || cancelled) return;
        const series = data.map((s) => ({ slug: s.slug, city: s.city || s.title }));

        // Try user geolocation first
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              loadAndSort(pos.coords.latitude, pos.coords.longitude, series);
            },
            () => {
              // Fallback: use current event city coords
              const fallback = getCityCoords(currentCity);
              if (fallback) loadAndSort(fallback[0], fallback[1], series);
              else if (!cancelled) setNearby(series.slice(0, 4).map((s) => ({ ...s, km: null })));
            },
            { timeout: 5000, maximumAge: 300000 }
          );
        } else {
          const fallback = getCityCoords(currentCity);
          if (fallback) loadAndSort(fallback[0], fallback[1], series);
          else if (!cancelled) setNearby(series.slice(0, 4).map((s) => ({ ...s, km: null })));
        }
      });

    return () => { cancelled = true; };
  }, [currentSlug, currentCity]);

  if (nearby.length === 0) return null;

  return (
    <div className="pt-6">
      <div className="text-center mb-4">
        <h3 className="text-base sm:text-lg font-black uppercase tracking-wider" style={{ color: "hsl(0 0% 100%)", textShadow: "0 1px 4px hsl(210 80% 15% / 0.8)" }}>
          {t.moreCities}
        </h3>
        <p className="text-[11px] sm:text-xs mt-1" style={{ color: "hsl(0 0% 100% / 0.95)" }}>{t.moreCitiesDesc}</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        {nearby.map((ev) => (
          <Link key={ev.slug} to={`/${ev.slug}`}
            className="group relative flex flex-col items-center justify-end py-4 sm:py-5 px-3 rounded-2xl text-center transition-all hover:scale-[1.03] overflow-hidden"
            style={{ minHeight: "120px", border: "1px solid hsl(0 0% 100% / 0.2)", color: "hsl(0 0% 100%)" }}>
            {/* Landmark background */}
            <div className="absolute inset-0 z-0">
              <img
                src={getCityLandmarkUrl(ev.city)}
                alt={ev.city}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                loading="lazy"
              />
              <div className="absolute inset-0" style={{ background: "linear-gradient(to top, hsl(210 70% 10% / 0.85) 0%, hsl(210 70% 15% / 0.5) 50%, hsl(210 70% 20% / 0.3) 100%)" }} />
            </div>
            {/* Content */}
            <div className="relative z-10 flex flex-col items-center">
              <MapPin className="w-4 h-4 mb-1.5 opacity-70 group-hover:opacity-100 transition-opacity drop-shadow-md" />
              <span className="text-sm sm:text-base font-black uppercase tracking-wide drop-shadow-lg">{ev.city}</span>
              {ev.km !== null && (
                <span className="text-[10px] sm:text-xs mt-1 font-semibold drop-shadow-md" style={{ color: "hsl(0 0% 100% / 0.9)" }}>
                  ~{ev.km} {t.kmAway}
                </span>
              )}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};

/* ─── Waitlist / Box Office Form ─── */
const WaitlistForm = ({ eventId, t, boxOfficeEnabled, boxOfficePrice }: { eventId: string; t: Translations; boxOfficeEnabled?: boolean; boxOfficePrice?: number | null }) => {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Bitte gib eine gültige E-Mail-Adresse ein");
      return;
    }
    setSubmitting(true);
    setError(null);
    const { error: dbError } = await supabase.from("waitlist").insert({ event_id: eventId, email: email.trim().toLowerCase() });
    setSubmitting(false);
    if (dbError) {
      if (dbError.code === "23505") {
        setSubmitted(true); // already on waitlist
      } else {
        setError("Etwas ist schiefgelaufen. Bitte versuche es erneut.");
      }
      return;
    }
    setSubmitted(true);
  };

  return (
    <div className="text-center py-6 sm:py-10">
      {boxOfficeEnabled ? (
        <>
          <div className="text-2xl sm:text-3xl font-black uppercase tracking-wider mb-2" style={{ color: "hsl(45 80% 55%)" }}>
            🎫 ABENDKASSE GEÖFFNET
          </div>
          <p className="text-sm mb-2" style={{ color: "hsl(0 0% 100% / 0.7)" }}>
            Tickets sind an der Abendkasse vor Ort erhältlich!
          </p>
          {boxOfficePrice != null && boxOfficePrice > 0 && (
            <p className="text-lg font-bold mb-4" style={{ color: "hsl(45 80% 60%)" }}>
              Abendkasse: {boxOfficePrice.toFixed(2).replace(".", ",")} €
            </p>
          )}
        </>
      ) : (
        <>
          <div className="text-2xl sm:text-3xl font-black uppercase tracking-wider mb-2" style={{ color: "hsl(0 70% 60%)" }}>
            {t.soldOutTitle}
          </div>
          <p className="text-sm mb-6" style={{ color: "hsl(0 0% 100% / 0.7)" }}>
            {t.soldOutDesc}
          </p>
        </>
      )}

      <AnimatePresence mode="wait">
        {submitted ? (
          <motion.div
            key="success"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center gap-2"
          >
            <div className="w-12 h-12 rounded-full flex items-center justify-center mb-2" style={{ background: "hsl(142 70% 45% / 0.15)" }}>
              <svg className="w-6 h-6" style={{ color: "hsl(142 70% 55%)" }} fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
            </div>
            <p className="text-sm font-bold" style={{ color: "hsl(142 70% 55%)" }}>Du stehst auf der Warteliste! 🎉</p>
            <p className="text-xs" style={{ color: "hsl(0 0% 100% / 0.5)" }}>Wir benachrichtigen dich, sobald Tickets verfügbar sind.</p>
          </motion.div>
        ) : (
          <motion.form
            key="form"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            onSubmit={handleSubmit}
            className="flex flex-col gap-3 max-w-sm mx-auto"
          >
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: "hsl(0 0% 100% / 0.5)" }}>
              Warteliste beitreten
            </p>
            <div className="flex gap-2">
              <input
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError(null); }}
                placeholder="Deine E-Mail-Adresse"
                className="flex-1 px-4 py-3 rounded-xl text-sm outline-none transition-all focus:ring-1"
                style={{
                  background: "hsl(0 0% 100% / 0.08)",
                  border: `1px solid ${error ? "hsl(0 70% 50% / 0.5)" : "hsl(0 0% 100% / 0.15)"}`,
                  color: "hsl(0 0% 100%)",
                  caretColor: "hsl(330 80% 55%)",
                }}
                required
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-3 rounded-xl text-sm font-bold uppercase tracking-wider transition-all hover:scale-[1.02] disabled:opacity-50"
                style={{
                  background: "hsl(330 80% 55%)",
                  color: "hsl(0 0% 100%)",
                  boxShadow: "0 4px 15px hsl(330 80% 55% / 0.3)",
                }}
              >
                {submitting ? "..." : "Eintragen"}
              </button>
            </div>
            {error && (
              <p className="text-xs" style={{ color: "hsl(0 70% 55%)" }}>{error}</p>
            )}
            <p className="text-[10px]" style={{ color: "hsl(0 0% 100% / 0.3)" }}>
              Keine Spam-Mails. Nur eine Benachrichtigung, wenn Tickets verfügbar sind.
            </p>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ─── Price preview ─── */
const PriceSummary = ({ preview, couponValid, currency, lang, loading }: { preview: PricePreview; couponValid: boolean; currency: string; lang: ReturnType<typeof getLangForCity>; loading: boolean }) => {
  const money = (v?: number) => `${currency} ${convertPrice(Number(v) || 0, currency, lang)}`;
  const discount = Number(preview.discount) || 0;
  const fee = Number(preview.service_fee) || 0;
  const insurance = Number(preview.insurance_fee) || 0;
  return (
    <div data-testid="price-summary" className="rounded-xl px-4 py-3 space-y-1.5 text-sm transition-opacity"
      style={{ background: "hsl(0 0% 100% / 0.08)", border: "1px solid hsl(0 0% 100% / 0.15)", opacity: loading ? 0.6 : 1 }}>
      <div className="flex justify-between" style={{ color: "hsl(0 0% 100% / 0.8)" }}>
        <span>Tickets</span>
        <span className={couponValid && discount > 0 ? "line-through opacity-70" : ""}>{money(preview.ticket_total)}</span>
      </div>
      {couponValid && discount > 0 && (
        <div className="flex justify-between font-semibold" style={{ color: "hsl(140 70% 65%)" }}>
          <span>Rabatt{preview.coupon_label ? ` (${preview.coupon_label})` : ""}</span>
          <span>− {money(discount)}</span>
        </div>
      )}
      {fee > 0 && (
        <div className="flex justify-between" style={{ color: "hsl(0 0% 100% / 0.8)" }}>
          <span>Servicegebühr</span><span>{money(fee)}</span>
        </div>
      )}
      {insurance > 0 && (
        <div className="flex justify-between" style={{ color: "hsl(0 0% 100% / 0.8)" }}>
          <span>Ticketschutz</span><span>{money(insurance)}</span>
        </div>
      )}
      <div className="flex justify-between font-bold text-base pt-1.5" style={{ color: "white", borderTop: "1px solid hsl(0 0% 100% / 0.15)" }}>
        <span>Gesamt</span><span>{money(preview.total)}</span>
      </div>
    </div>
  );
};

/* ─── Ticket Widget ─── */
const SAVED_INFO_KEY = "gimme_checkout_info";

const CityTicketWidget = ({ event, allEvents, citySlug, t }: { event: CityEvent; allEvents: CityEvent[]; citySlug: string; t: Translations }) => {
  const savedInfo = (() => { try { return JSON.parse(localStorage.getItem(SAVED_INFO_KEY) || "{}"); } catch { return {}; } })();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [discountCode, setDiscountCode] = useState("");
  const [discountApplied, setDiscountApplied] = useState(false);
  const [ticketCategories, setTicketCategories] = useState<TicketCategory[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [showCheckout, setShowCheckout] = useState(false);
  const [checkoutEmail, setCheckoutEmail] = useState(savedInfo.email || "");
  const [checkoutName, setCheckoutName] = useState(savedInfo.name || "");
  const [checkoutBirthDate, setCheckoutBirthDate] = useState(savedInfo.birthDate || "");
  const [checkoutPhone, setCheckoutPhone] = useState(savedInfo.phone || "");
  const [saveInfo, setSaveInfo] = useState(!!savedInfo.email);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutOrderId, setCheckoutOrderId] = useState<string | null>(null);
  const [paymentHandedOff, setPaymentHandedOff] = useState(false);
  const { pathname } = useLocation();
  const inApp = inInstalledApp();
  const stock = useTicketInventory(event.id);
  const groupSizes = useRef(new Map<string, number>());
  const manualSoldOut = useRef(new Set<string>());
  const checkoutAttempt = useRef<{ id: string; key: string } | null>(null);
  const [showInsurancePopup, setShowInsurancePopup] = useState(false);
  const [insuranceAccepted, setInsuranceAccepted] = useState(false);
  useEffect(() => {
    // Keep this marker when an error unmounts the checkout: never force a
    // version reload while the payment result may still be unknown.
    window.__NIGHTLIFE_CHECKOUT_ACTIVE__ = showCheckout || checkoutLoading || showInsurancePopup;
  }, [showCheckout, checkoutLoading, showInsurancePopup]);


  useEffect(() => {
    setQuantities({});
    setDiscountCode("");
    setDiscountApplied(false);
    setLoadingTickets(true);

    Promise.all([
      supabase.from("ticket_categories").select("*").eq("event_id", event.id).order("sort_order"),
      supabase.rpc("ticket_inventory", { p_event: event.id }),
    ]).then(([{ data }, { data: soldTickets }]) => {
        if (!data || data.length === 0) { setTicketCategories([]); setLoadingTickets(false); return; }
        if (!soldTickets) { setCheckoutError('Ticketverfügbarkeit konnte nicht geprüft werden. Bitte lade die Seite später erneut.'); setTicketCategories([]); setLoadingTickets(false); return; }

        // Count sold tickets per category
        const soldMap = new Map<string, number>();
        ((soldTickets as any[]) || []).forEach((t: any) => {
          if (t.ticket_category_id) soldMap.set(t.ticket_category_id, Number(t.sold) || 0);
        });

        const groups: Record<string, TicketItem[]> = {};
        const now = new Date();
        let sessionSeed = sessionStorage.getItem("kvk_seed");
        if (!sessionSeed) {
          sessionSeed = String(Math.random());
          sessionStorage.setItem("kvk_seed", sessionSeed);
        }
        const seedNum = parseFloat(sessionSeed);

        manualSoldOut.current.clear();
        for (const row of data) {
          groupSizes.current.set(row.id, Math.max(1, row.group_size ?? 1));
          if (row.sold_out) manualSoldOut.current.add(row.id);
          if (row.internal_only) continue;
          if (row.sale_start && new Date(row.sale_start) > now) continue;
          if (row.sale_end && new Date(row.sale_end) < now) continue;

          const group = row.category_group || "TICKETS";
          if (!groups[group]) groups[group] = [];
          const currency = getCurrencyForCity(event.city);
          const lang = getLangForCity(event.city);

          // Compute real remaining capacity
          let remaining: number | null = null;
          const live = soldTickets.find(stock => stock.ticket_category_id === row.id);
          remaining = live ? availableBundles(live.available, row.group_size) : null;

          // KVK scarcity (fake display only)
          let scarcityCount: number | null = null;
          if (row.kvk_enabled && row.max_capacity) {
            const minPct = row.kvk_min_percent ?? 5;
            const maxPct = row.kvk_max_percent ?? 25;
            const ticketHash = row.id.split("").reduce((a: number, c: string) => a + c.charCodeAt(0), 0);
            const factor = ((seedNum * 1000 + ticketHash) % 100) / 100;
            const minCount = Math.max(1, Math.round(row.max_capacity * minPct / 100));
            const maxCount = Math.max(minCount + 1, Math.round(row.max_capacity * maxPct / 100));
            scarcityCount = Math.round(minCount + factor * (maxCount - minCount));
          }

          // If remaining is 0, mark as sold out
          const isSoldOut = row.sold_out || (remaining !== null && remaining <= 0);

          groups[group].push({
            id: row.id,
            name: row.name,
            description: row.description || "",
            priceEur: row.price,
            price: row.price > 0 ? convertPrice(row.price, currency, lang) : "",
            soldOut: isSoldOut,
            badge: row.badge || undefined,
            comingSoon: row.coming_soon || false,
            scarcityCount: isSoldOut ? null : scarcityCount,
            remaining: isSoldOut ? 0 : remaining,
          });
        }
        setTicketCategories(Object.entries(groups).map(([title, items]) => ({ title, items })));
        setLoadingTickets(false);
      });
  }, [event.id]);

  const totalItems = Object.values(quantities).reduce((a, b) => a + b, 0);
  const checkoutPreview = useCheckoutPreview({ eventId: event.id, quantities, codeText: discountCode, applied: discountApplied, insurance: insuranceAccepted });
  const { couponStatus, decision: couponDecision, loading: previewLoading } = checkoutPreview;
  const pricePreview = checkoutPreview.preview ?? checkoutPreview.lastPreview;
  const couponValid = couponStatus === "valid";
  const couponBlocked = !couponDecision.ok;
  const removeCoupon = () => { setDiscountCode(""); setDiscountApplied(false); setCheckoutError(""); };
  const recheckCoupon = () => {
    setCheckoutError("");
    if (!discountCode.trim()) return;
    if (!discountApplied) setDiscountApplied(true); else checkoutPreview.retry();
  };
  const displayedCategories = ticketCategories.map(category => ({ ...category, items: category.items.map(item => {
    const live = stock.find(s => s.ticket_category_id === item.id);
    if (!live) return item;
    const remaining = availableBundles(live.available, groupSizes.current.get(item.id) ?? 1);
    return { ...item, remaining, soldOut: manualSoldOut.current.has(item.id) || remaining === 0 };
  }) }));

  const handleQtyChange = (id: string, val: number) => {
    const newQuantities = { ...quantities, [id]: val };
    setQuantities(newQuantities);
  };

  const handleCheckout = async () => {
    if (!checkoutEmail || !checkoutEmail.includes("@")) {
      setCheckoutError(t.invalidEmail);
      return;
    }
    if (totalItems === 0) {
      setCheckoutError("Bitte wähle mindestens ein Ticket aus.");
      return;
    }
    // An entered code is sent only once confirmed for this exact state; never drop it silently.
    if (!couponDecision.ok) {
      setCheckoutError(couponDecision.message);
      return;
    }
    const confirmedDiscountCode = couponDecision.discountCode;
    setCheckoutLoading(true);
    setCheckoutError("");

    // Build items array from selected tickets
    const allItems = ticketCategories.flatMap((c) => c.items);
    const selectedItems = Object.entries(quantities)
      .filter(([_, qty]) => qty > 0)
      .map(([id, qty]) => {
        const item = allItems.find((i) => i.id === id);
        return { ticketId: id, name: item?.name || "", quantity: qty, priceEur: item?.priceEur || 0 };
      });

    const currency = getCurrencyForCity(event.city);
    const redirectBase = publicOrigin();

    // Save or clear checkout info
    if (saveInfo) {
      localStorage.setItem(SAVED_INFO_KEY, JSON.stringify({ name: checkoutName, email: checkoutEmail, birthDate: checkoutBirthDate, phone: checkoutPhone }));
    } else {
      localStorage.removeItem(SAVED_INFO_KEY);
    }

    try {
      const provider = getPaymentProvider(currency);
      const functionName = provider === "stripe" ? "create-stripe-payment" : "create-mollie-payment";
      const key = JSON.stringify([event.id, selectedItems.map(i => [i.ticketId, i.quantity]), checkoutEmail, checkoutName, checkoutBirthDate, checkoutPhone, currency, confirmedDiscountCode, insuranceAccepted]);
      if (checkoutAttempt.current?.key !== key) checkoutAttempt.current = { id: crypto.randomUUID(), key };
      
      const { data, error } = await supabase.functions.invoke(functionName, {
        body: {
          email: checkoutEmail,
          name: checkoutName || null,
          birthDate: checkoutBirthDate || null,
          phone: checkoutPhone || null,
          eventId: event.id,
          items: selectedItems,
          currency,
          discountCode: confirmedDiscountCode,
          redirectBase,
          insuranceAccepted,
          attemptId: checkoutAttempt.current?.id,
        },
      });

      if (error) {
        let serverMsg = "";
        try {
          const ctx = (error as { context?: Response }).context;
          if (ctx && typeof ctx.json === "function") {
            const body = await ctx.json();
            serverMsg = body?.error || "";
            if (body?.orderId) setCheckoutOrderId(body.orderId);
          }
        } catch { /* ignore */ }
        if (serverMsg && serverMsg !== "Missing required fields" && !/failed|unknown/i.test(serverMsg)) {
          setCheckoutError(serverMsg);
        } else if (serverMsg === "Missing required fields") {
          setCheckoutError("Bitte wähle mindestens ein Ticket aus.");
        } else {
          setCheckoutError("Zahlung konnte gerade nicht gestartet werden. Bitte versuche es in einer Minute erneut.");
        }
        setCheckoutLoading(false);
        return;
      }
      if (data?.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        // The installed app hands the payment page to the phone's browser and stays open here:
        // release the button. Pressing it again reuses this purchase attempt, never a second order.
        if (inApp) { setPaymentHandedOff(true); setCheckoutOrderId(data.orderId ?? null); setCheckoutLoading(false); }
      } else if (data?.orderId && inApp) {
        // The app has the order page itself: show its link instead of leaving for the browser with a stuck button.
        setCheckoutOrderId(data.orderId);
        setCheckoutError("Für diesen Kauf gibt es bereits eine Bestellung. Prüfe oben ihren Status, bevor du erneut kaufst.");
        setCheckoutLoading(false);
      } else if (data?.orderId) {
        window.location.href = `${redirectBase}/bestellung/${encodeURIComponent(data.orderId)}`;
      } else {
        setCheckoutError("Zahlung konnte nicht erstellt werden. Bitte versuche es erneut.");
        setCheckoutLoading(false);
      }
    } catch (err) {
      console.error("Checkout result unavailable");
      setCheckoutError("Zahlungsstart nicht bestätigt. Bitte vor einem weiteren Kauf den Bestellstatus prüfen.");
      setCheckoutLoading(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-7">
      {totalItems > 0 && <p className="text-xs text-foreground flex items-start gap-2"><Timer className="h-4 w-4 shrink-0" />Bei weniger als 10 % freien Plätzen gilt ab Reservierungsbeginn eine Frist von höchstens 20 Minuten. Deine genaue Frist steht auf der Bestellseite. Die Auswahl allein reserviert noch keine Plätze.</p>}
      {checkoutOrderId && <Link className="text-sm underline text-foreground" to={`/bestellung/${checkoutOrderId}`}>Bestehende Bestellung und Zahlungsstatus prüfen</Link>}

      <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(event.venue + ", " + event.address)}`}
        target="_blank" rel="noopener noreferrer"
        className="flex items-center gap-2 text-sm sm:text-base font-medium px-3 py-2.5 rounded-xl transition-all hover:scale-[1.01]"
        style={{ color: "hsl(0 0% 100% / 0.9)", background: "hsl(0 0% 100% / 0.08)", border: "1px solid hsl(0 0% 100% / 0.15)" }}>
        <MapPin className="w-4 h-4 shrink-0" style={{ color: "hsl(0 80% 60%)" }} />
        <span className="flex-1">{event.venue} · {event.address}</span>
        <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-50" />
      </a>

      {event.soldOut ? (
        <WaitlistForm eventId={event.id} t={t} boxOfficeEnabled={event.boxOfficeEnabled} boxOfficePrice={event.boxOfficePrice} />
      ) : loadingTickets ? (
        <div className="text-center py-8"><div className="text-sm" style={{ color: "hsl(0 0% 100% / 0.6)" }}>{t.ticketsLoading}</div></div>
      ) : (
        <>
          {displayedCategories.map((category) => {
            // Hide category title if only 1 item and the item name contains the category title (redundant)
            const hideTitle = category.items.length === 1 && category.items[0].name.toUpperCase().includes(category.title.toUpperCase());
            return (
              <div key={category.title}>
                {!hideTitle && <h3 className="pp-category-title mb-2 sm:mb-3 text-sm sm:text-base">{category.title}</h3>}
                <div>
                  {category.items.map((item) => (
                    <TicketRow key={item.id} item={item} qty={quantities[item.id] || 0} onQtyChange={(v) => handleQtyChange(item.id, v)} t={t} currency={getCurrencyForCity(event.city)} />
                  ))}
                </div>
              </div>
            );
          })}

          <div className="flex gap-2">
            <input type="text" placeholder={t.discountPlaceholder} value={discountCode}
              onChange={(e) => { setDiscountCode(e.target.value); setDiscountApplied(false); setCheckoutError(""); }} maxLength={30} className="pp-form-input flex-1 text-sm" aria-label="Gutscheincode" />
            <motion.button onClick={() => { if (discountCode.trim().length > 0) { setDiscountApplied(true); setCheckoutError(""); } }}
              className="px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold uppercase tracking-wide shrink-0"
              style={{ background: "hsl(0 0% 100% / 0.25)", color: "white", border: "1px solid hsl(0 0% 100% / 0.35)" }}
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              {t.discountApply}
            </motion.button>
            {discountCode.trim().length > 0 && (
              <button type="button" onClick={removeCoupon} aria-label="Code entfernen"
                className="px-3 rounded-xl shrink-0" style={{ background: "hsl(0 0% 100% / 0.12)", color: "white", border: "1px solid hsl(0 0% 100% / 0.25)" }}>
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {couponStatus === "unapplied" && <p className="text-xs" style={{ color: "hsl(0 0% 100% / 0.7)" }}>Code noch nicht eingelöst – tippe auf Einlösen.</p>}
          {couponStatus === "pending" && <p className="text-xs" style={{ color: "hsl(0 0% 100% / 0.7)" }}>Code wird geprüft…</p>}
          {couponStatus === "error" && (
            <p className="text-xs font-semibold" style={{ color: "hsl(0 80% 70%)" }}>
              Code konnte gerade nicht geprüft werden.{" "}
              <button type="button" onClick={recheckCoupon} className="underline">Erneut prüfen</button>
            </p>
          )}
          {couponStatus === "invalid" && (
            <p className="text-xs font-semibold" style={{ color: "hsl(0 80% 70%)" }}>✗ {checkoutPreview.preview?.coupon_reason || "Gutschein nicht gültig."}</p>
          )}
          {couponValid && (
            <p className="text-xs font-semibold" style={{ color: "hsl(140 70% 65%)" }}>
              ✓ {discountCode.trim().toUpperCase()} aktiv{pricePreview?.coupon_label ? ` – ${pricePreview.coupon_label} Rabatt` : ""}{totalItems === 0 ? ". Wähle jetzt deine Tickets." : ""}
            </p>
          )}
          {totalItems > 0 && pricePreview && !pricePreview.error && (
            <PriceSummary preview={pricePreview} couponValid={previewLoading ? discountApplied && pricePreview.coupon_valid === true : couponValid} currency={getCurrencyForCity(event.city)} lang={getLangForCity(event.city)} loading={previewLoading} />
          )}
          {totalItems > 0 && pricePreview?.error && couponStatus !== "error" && <p className="text-xs" style={{ color: "hsl(0 80% 70%)" }}>{pricePreview.error}</p>}

          {!showCheckout ? (
            <motion.button 
              className="pp-cart-btn mt-1 text-sm sm:text-base py-3.5 sm:py-4 flex items-center justify-center gap-2"
              whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
              onClick={() => {
                if (totalItems > 0) {
                  if (event.insuranceEnabled && event.insuranceAmount > 0) {
                    setShowInsurancePopup(true);
                  } else {
                    setShowCheckout(true);
                  }
                }
              }}
              style={{ opacity: totalItems > 0 ? 1 : 0.5, cursor: totalItems > 0 ? "pointer" : "not-allowed" }}
            >
              {t.continueBtn} {totalItems > 0 && `(${totalItems})`} <ArrowRight className="w-5 h-5" />
            </motion.button>
          ) : (
            <motion.div 
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              className="space-y-3 p-5 rounded-2xl" 
              style={{ background: "hsl(210 40% 18% / 0.85)", border: "1px solid hsl(0 0% 100% / 0.15)", backdropFilter: "blur(16px)", boxShadow: "0 8px 32px hsl(210 50% 5% / 0.5)" }}
            >
              <h3 className="text-sm font-bold uppercase tracking-wider text-center" style={{ color: "hsl(0 0% 100%)" }}>
                {t.checkoutTitle}
              </h3>
              <input type="text" placeholder={t.namePlaceholder} value={checkoutName}
                onChange={(e) => setCheckoutName(e.target.value)}
                className="pp-form-input text-sm w-full" />
              <input type="date" placeholder={t.birthDatePlaceholder} value={checkoutBirthDate}
                onChange={(e) => setCheckoutBirthDate(e.target.value)}
                className="pp-form-input text-sm w-full"
                style={{ colorScheme: "dark" }} />
              <input type="email" placeholder={t.emailPlaceholder} value={checkoutEmail}
                onChange={(e) => { setCheckoutEmail(e.target.value); setCheckoutError(""); }}
                className="pp-form-input text-sm w-full" required />
              <input type="tel" placeholder={t.phonePlaceholder} value={checkoutPhone}
                onChange={(e) => setCheckoutPhone(e.target.value)}
                className="pp-form-input text-sm w-full" />
              <label className="flex items-center gap-2 cursor-pointer select-none py-1">
                <input type="checkbox" checked={saveInfo} onChange={(e) => setSaveInfo(e.target.checked)}
                  className="w-4 h-4 rounded accent-white" style={{ accentColor: "hsl(210 80% 60%)" }} />
                <span className="text-xs font-medium" style={{ color: "hsl(0 0% 100% / 0.8)" }}>Kontoinfos speichern</span>
              </label>
              {checkoutError && !couponBlocked && (
                <p className="text-xs font-semibold" style={{ color: "hsl(0 70% 60%)" }}>{checkoutError}</p>
              )}
              {inApp && paymentHandedOff && (
                <p data-testid="app-payment-handoff" className="text-xs font-semibold" style={{ color: "hsl(0 0% 100%)" }}>
                  Die Zahlung wurde in deinem Browser geöffnet. Schließe sie dort ab – deine Tickets kommen per E-Mail. „Jetzt bezahlen“ öffnet dieselbe Zahlung noch einmal.
                </p>
              )}
              {inApp && checkoutError && !couponBlocked && !checkoutOrderId && !paymentHandedOff && (
                <a data-testid="app-browser-fallback" href={websiteUrl(pathname)} target="_blank" rel="noopener noreferrer" className="block text-xs font-semibold underline" style={{ color: "hsl(0 0% 100%)" }}>
                  Klappt es in der App nicht? Diese Veranstaltung im Browser öffnen
                </a>
              )}
              {!couponDecision.ok && (
                <div data-testid="coupon-checkout-block" className="space-y-2 rounded-xl px-3 py-2" style={{ background: "hsl(0 80% 60% / 0.12)", border: "1px solid hsl(0 80% 60% / 0.35)" }}>
                  <p className="text-xs font-semibold" style={{ color: "hsl(0 0% 100%)" }}>{couponDecision.message}</p>
                  <div className="flex gap-2">
                    {(couponStatus === "unapplied" || couponStatus === "error") && (
                      <button type="button" onClick={recheckCoupon} className="flex-1 py-2 rounded-lg text-xs font-bold uppercase" style={{ background: "hsl(0 0% 100% / 0.2)", color: "white" }}>
                        {couponStatus === "unapplied" ? "Code einlösen" : "Erneut prüfen"}
                      </button>
                    )}
                    {couponStatus !== "pending" && (
                      <button type="button" onClick={removeCoupon} className="flex-1 py-2 rounded-lg text-xs font-bold uppercase" style={{ background: "hsl(0 0% 100% / 0.1)", color: "white", border: "1px solid hsl(0 0% 100% / 0.25)" }}>
                        Ohne Code zahlen
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="flex gap-2">
                <motion.button
                  onClick={() => setShowCheckout(false)}
                  className="flex-1 py-3 rounded-xl text-sm font-bold uppercase tracking-wide"
                  style={{ background: "hsl(0 0% 100% / 0.15)", color: "hsl(0 0% 100%)", border: "1px solid hsl(0 0% 100% / 0.25)" }}
                  whileTap={{ scale: 0.98 }}
                >
                  {t.backBtn}
                </motion.button>
                <motion.button
                  onClick={handleCheckout}
                  disabled={checkoutLoading || couponBlocked}
                  className="flex-[2] py-3 rounded-xl text-sm font-bold uppercase tracking-wide flex items-center justify-center gap-2"
                  style={{ 
                    background: checkoutLoading || couponBlocked ? "hsl(0 0% 100% / 0.2)" : "hsl(140 60% 45%)", 
                    color: "hsl(0 0% 100%)", 
                    border: "1px solid hsl(0 0% 100% / 0.3)" 
                  }}
                  whileHover={checkoutLoading || couponBlocked ? {} : { scale: 1.01 }} 
                  whileTap={checkoutLoading || couponBlocked ? {} : { scale: 0.98 }}
                >
                  {checkoutLoading ? t.checkoutLoadingBtn : t.payNowBtn} 
                  {!checkoutLoading && <ArrowRight className="w-4 h-4" />}
                </motion.button>
              </div>
            </motion.div>
          )}
        </>
      )}

      <MuttizettelPrompt is16plus={event.is16plus} eventId={event.id} />

      {/* Insurance Popup */}
      <AnimatePresence>
        {showInsurancePopup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: "hsl(0 0% 0% / 0.7)", backdropFilter: "blur(8px)" }}
            onClick={() => { setShowInsurancePopup(false); setInsuranceAccepted(false); setShowCheckout(true); }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ type: "spring", damping: 25 }}
              className="w-full max-w-sm rounded-2xl p-6 space-y-5"
              style={{ background: "hsl(220 30% 14%)", border: "1px solid hsl(0 0% 100% / 0.15)", boxShadow: "0 20px 60px hsl(0 0% 0% / 0.5)" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-center space-y-2">
                <div className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center" style={{ background: "hsl(210 80% 55% / 0.15)", border: "1px solid hsl(210 80% 55% / 0.3)" }}>
                  <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="hsl(210, 80%, 55%)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                </div>
                <h3 className="text-lg font-black uppercase tracking-wider" style={{ color: "hsl(0 0% 100%)" }}>
                  Ticket versichern?
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: "hsl(0 0% 100% / 0.7)" }}>
                  Bei unerwarteter Krankheit, Unfall oder einem Todesfall in der nahen Familie kannst du den Eintrittspreis zurückerhalten – nur mit geeignetem Beleg und abzüglich der Gebühren. Der Ticketschutz-Beitrag wird nicht erstattet. Es gelten die Ticketschutz-AGB.
                </p>
                <TicketProtectionTermsButton />
              </div>

              <div className="rounded-xl p-4 text-center" style={{ background: "hsl(0 0% 100% / 0.06)", border: "1px solid hsl(0 0% 100% / 0.1)" }}>
                <span className="text-xs uppercase tracking-wider font-bold" style={{ color: "hsl(0 0% 100% / 0.5)" }}>Versicherungsbeitrag</span>
                <div className="text-2xl font-black mt-1" style={{ color: "hsl(210 80% 55%)" }}>
                  {event.insuranceAmount.toFixed(2).replace(".", ",")} €
                  <span className="text-xs font-normal ml-1" style={{ color: "hsl(0 0% 100% / 0.5)" }}>pro Ticket</span>
                </div>
              </div>

              <div className="flex gap-3">
                <motion.button
                  onClick={() => { setShowInsurancePopup(false); setInsuranceAccepted(false); setShowCheckout(true); }}
                  className="flex-1 py-3.5 rounded-xl text-sm font-bold uppercase tracking-wide"
                  style={{ background: "hsl(0 0% 100% / 0.1)", color: "hsl(0 0% 100% / 0.8)", border: "1px solid hsl(0 0% 100% / 0.2)" }}
                  whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                >
                  Nein, danke
                </motion.button>
                <motion.button
                  onClick={() => { setShowInsurancePopup(false); setInsuranceAccepted(true); setShowCheckout(true); }}
                  className="flex-[1.5] py-3.5 rounded-xl text-sm font-bold uppercase tracking-wide flex items-center justify-center gap-2"
                  style={{ background: "hsl(210 80% 50%)", color: "hsl(0 0% 100%)", border: "1px solid hsl(210 80% 60% / 0.5)", boxShadow: "0 4px 15px hsl(210 80% 50% / 0.3)" }}
                  whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                  Ja, versichern
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Insurance indicator in checkout */}
      {insuranceAccepted && event.insuranceEnabled && showCheckout && (
        <div className="flex items-center justify-between py-2 px-3 rounded-xl text-sm"
          style={{ background: "hsl(210 80% 55% / 0.1)", border: "1px solid hsl(210 80% 55% / 0.25)", color: "hsl(210 80% 70%)" }}>
          <span className="flex items-center gap-2">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            Ticketversicherung <TicketProtectionTermsButton />
          </span>
          <span className="font-bold">+{event.insuranceAmount.toFixed(2).replace(".", ",")} €</span>
        </div>
      )}

      <a href={instagramUrl} target="_blank" rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-xs font-semibold transition-all hover:opacity-100"
        style={{ color: "hsl(0 0% 100% / 0.8)", border: "1px solid hsl(0 0% 100% / 0.25)", background: "hsl(0 0% 100% / 0.1)" }}>
        <Instagram className="w-3.5 h-3.5" /> {instagramHandle}
      </a>

      {/* Lounge Section */}
      {event.loungeEnabled && (
        <LoungeSection eventId={event.id} viewMode={event.loungeViewMode as "list" | "floorplan"} />
      )}

      {/* Event description */}
      {event.description && (
        <div className="pt-3">
          <div className="rounded-2xl p-4 sm:p-5 text-sm sm:text-base leading-relaxed whitespace-pre-line"
            style={{ background: "hsl(0 0% 100% / 0.08)", border: "1px solid hsl(0 0% 100% / 0.12)", color: "hsl(0 0% 100% / 0.9)" }}>
            {event.description}
          </div>
        </div>
      )}

      <div className="space-y-2 pt-2">
        {event.infoSections.filter(s => s.content !== "spacer" && s.content !== "divider").map((s) => (
          s.content === "weitere-staedte" ? (
            <NearbyEvents key={s.id} currentSlug={citySlug} currentCity={event.city} t={t} />
          ) : (s.content === "gallery" || s.content === "gallery-photos" || s.content === "gallery-videos") ? (
            <MediaWidget key={s.id} eventId={event.id} title={s.title} showTitle={s.show_title !== false} type={s.content === "gallery-videos" ? "videos" : "photos"} externalUrls={s.external_urls} galleryConfig={s.gallery_config} />
          ) : (
            <InfoAccordion key={s.id} id={s.id} title={s.title} content={s.content} t={t} event={event} />
          )
        ))}
        {/* Fallback: render NearbyEvents if no weitere-staedte block exists */}
        {!event.infoSections.some(s => s.content === "weitere-staedte") && (
          <NearbyEvents currentSlug={citySlug} currentCity={event.city} t={t} />
        )}
      </div>
    </div>
  );
};

/* ─── Hero ─── */
const CityHero = ({ cityName, event, events, selectedId, onSelect, t, headerImage }: { cityName: string; event: CityEvent; events: CityEvent[]; selectedId: string; onSelect: (id: string) => void; t: Translations; headerImage?: string | null }) => (
  <motion.div className="flex flex-col items-center text-center relative"
    initial={{ opacity: 0, x: -60 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8, ease: "easeOut" }}>
    <div className="self-end flex items-center gap-2 mb-2 z-10">
      <EventAgeBadge is16plus={event.is16plus} />
      <FavoriteButton eventId={event.id} size="lg" />
    </div>
    {headerImage && (
      <div className="relative w-[85%] sm:w-[75%] max-w-md mx-auto mb-4 sm:mb-6">
        <motion.img
          src={headerImage}
          alt={cityName}
          className="w-full rounded-2xl"
          style={{
            boxShadow: "0 8px 40px hsl(0 0% 0% / 0.4)",
            transition: "filter 0.6s ease, opacity 0.6s ease",
            ...(event.soldOut && !event.boxOfficeEnabled ? { filter: "grayscale(100%)", opacity: 0.7 } : { filter: "grayscale(0%)", opacity: 1 }),
          }}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: event.soldOut && !event.boxOfficeEnabled ? 0.7 : 1, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.2 }}
        />
        <AnimatePresence>
          {event.soldOut && (
            <motion.div
              className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5 }}
            >
              <div
                className="absolute font-black uppercase text-center text-white text-sm sm:text-base tracking-widest"
                style={{
                  background: event.boxOfficeEnabled ? "hsl(45 80% 40%)" : "hsl(0 70% 45%)",
                  width: "120%",
                  top: "50%",
                  left: "50%",
                  transform: "translate(-50%, -50%) rotate(-35deg)",
                  padding: "8px 0",
                  boxShadow: "0 2px 8px hsl(0 0% 0% / 0.4)",
                }}
              >
                {event.boxOfficeEnabled ? "ABENDKASSE" : "AUSVERKAUFT"}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    )}
    {!headerImage && (
      <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black uppercase leading-[0.9]"
        style={{ fontFamily: "'Orbitron', sans-serif", color: "hsl(0 0% 100%)", textShadow: "0 2px 6px hsl(210 80% 15% / 0.7)" }}>
        {cityName}
      </h1>
    )}
    <p className="text-sm sm:text-lg md:text-xl font-extrabold uppercase tracking-[0.15em] mt-0.5 sm:mt-3"
      style={{ color: "hsl(0 0% 100%)", textShadow: "0 1px 4px hsl(210 80% 15% / 0.7)" }}>
      {t.tourSubtitle}
    </p>
    {event.openAir && (
      <motion.div className="flex items-center gap-1.5 mt-1.5 px-3 py-1 rounded-full text-xs sm:text-sm font-bold uppercase"
        style={{ background: "hsl(45 100% 50%)", color: "hsl(0 0% 10%)" }}
        initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 400, damping: 15 }}>
        <Sun className="w-3.5 h-3.5" /> Open Air
      </motion.div>
    )}
    <div className="flex items-center justify-center gap-4 sm:gap-8 mt-0.5 sm:mt-4 text-[11px] sm:text-sm font-bold uppercase tracking-wider"
      style={{ color: "hsl(0 0% 100%)", textShadow: "0 1px 3px hsl(210 80% 15% / 0.7)" }}>
      <span>{event.dateShort}</span>
      <span>{t.from} {event.time} {t.clock}</span>
      <span>{event.city.toUpperCase()}</span>
    </div>
    {!headerImage && (
      <div className="w-full flex justify-center -mt-1 sm:mt-4">
        <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-wider" style={{ color: "hsl(0 0% 100%)", textShadow: "0 2px 8px hsl(210 80% 15% / 0.5)" }}>{cityName}</h1>
      </div>
    )}
    {events.length > 1 && (
      <div className="-mt-2 sm:mt-6">
        <h2 className="text-center text-[10px] sm:text-sm font-bold uppercase tracking-widest mb-2 sm:mb-4" style={{ color: "hsl(0 0% 100% / 0.95)" }}>
          {t.selectDate}
        </h2>
        <EventDateTiles events={events} selectedId={selectedId} onSelect={onSelect} t={t} />
      </div>
    )}
  </motion.div>
);

/* ─── Footer ─── */
const CityFooter = ({ t }: { t: Translations }) => (
  <footer className="mt-8 sm:mt-12 pb-6 sm:pb-8">
    <div className="flex flex-wrap justify-center gap-4 lg:gap-6 text-xs lg:text-sm">
      <a href="/impressum" className="footer-link">{t.imprint}</a>
      <a href="/datenschutz" className="footer-link">{t.privacy}</a>
      <a href="/agb" className="footer-link">{t.terms}</a>
    </div>
  </footer>
);

/* ─── Main Page ─── */
const CityPage = () => {
  const { citySlug } = useParams<{ citySlug: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [cityName, setCityName] = useState("");
  const [events, setEvents] = useState<CityEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [showWhatsapp, setShowWhatsapp] = useState(false);
  const [t, setT] = useState<Translations>(getTranslations("Berlin"));
  const [headerImageUrl, setHeaderImageUrl] = useState<string | null>(null);
  

  // SEO meta tags
  const selectedEvent = events.find((e) => e.id === selectedEventId) || events[0];
  const seoJsonLd = useMemo(() => {
    if (!selectedEvent || !cityName) return undefined;
    return {
      "@context": "https://schema.org",
      "@type": "Event",
      name: `Event ${cityName} – Nightlife Generation`,
      description: `Event in ${cityName}! Jetzt Tickets sichern auf nightlifeticket.app.`,
      startDate: selectedEvent.date ? `${selectedEvent.date.split('.').reverse().join('-')}T${selectedEvent.time || '20:00'}:00` : undefined,
      eventStatus: selectedEvent.soldOut ? "https://schema.org/EventPostponed" : "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: {
        "@type": "Place",
        name: selectedEvent.venue,
        address: {
          "@type": "PostalAddress",
          addressLocality: cityName,
          streetAddress: selectedEvent.address,
        },
      },
      organizer: {
        "@type": "Organization",
        name: "Nightlife Generation",
        url: "https://nightlifeticket.app",
      },
      image: getCityLandmarkUrl(cityName),
      offers: {
        "@type": "AggregateOffer",
        url: `https://nightlifeticket.app/${citySlug}`,
        availability: selectedEvent.soldOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
        priceCurrency: "EUR",
      },
    } as Record<string, unknown>;
  }, [cityName, selectedEvent, citySlug]);

  useSeoMeta({
    title: cityName ? `Event ${cityName} – Tickets & Termine | Nightlife Generation` : "Nightlife Generation",
    description: cityName
      ? `Event in ${cityName} – Tickets ab sofort verfügbar. Jetzt Tickets sichern für ${selectedEvent?.venue || cityName}!`
      : "Dein Ticketshop für die besten Events!",
    canonical: citySlug ? `https://nightlifeticket.app/${citySlug}` : undefined,
    ogImage: cityName ? `https://nightlifeticket.app${getCityLandmarkUrl(cityName)}` : undefined,

    ogType: "event",
    jsonLd: seoJsonLd,
  });

  useEffect(() => {
    if (!citySlug) return;
    setLoading(true);

    const fetchData = async () => {
      // 1) Try series
      const { data: series } = await supabase
        .from("event_series")
        .select("*")
        .eq("slug", citySlug)
        .eq("status", "published")
        .maybeSingle();

      let city = "";
      let eventsData: any[] | null = null;

      if (series) {
        city = series.city || series.title;
        const today = new Date().toISOString().split("T")[0];
        const { data } = await supabase
          .from("events")
          .select("*")
          .eq("series_id", series.id)
          .eq("status", "published")
          .gte("date", today)
          .order("date");
        eventsData = data;
      } else {
        // 2) Try standalone events by slug prefix (base slug without date)
        const today = new Date().toISOString().split("T")[0];
        const { data } = await supabase
          .from("events")
          .select("*")
          .eq("status", "published")
          .gte("date", today)
          .like("slug", `${citySlug}-%`)
          .order("date");
        
        // Filter to only events whose base slug (without date) matches exactly
        eventsData = data?.filter((e: any) => {
          const baseSlug = e.slug.replace(/-\d{2}-\d{2}-\d{4}$/, "").replace(/-\d{4}-\d{2}-\d{2}$/, "");
          return baseSlug === citySlug;
        }) || null;

        if (eventsData && eventsData.length > 0) {
          city = eventsData[0].city || eventsData[0].title || "Unknown";
        }
      }

      // 3) Try exact event slug match
      if (!eventsData || eventsData.length === 0) {
        const { data: exactMatch } = await supabase
          .from("events")
          .select("*")
          .eq("slug", citySlug)
          .eq("status", "published")
          .maybeSingle();
        if (exactMatch) {
          eventsData = [exactMatch];
          city = exactMatch.city || exactMatch.title || "Unknown";
        } else {
          navigate("/", { replace: true });
          return;
        }
      }

      // Set header image from series or first event
      const imgUrl = series?.image_url || eventsData[0]?.image_url || null;
      setHeaderImageUrl(imgUrl);

      setCityName(city);
      const translations = getTranslations(city);
      setT(translations);

      const mapped: CityEvent[] = eventsData.map((e: any) => ({
        id: e.id,
        is16plus: e.is_16plus,
        date: e.date ? formatDateDE(e.date) : "TBA",
        dateShort: e.date ? formatDateShort(e.date) : "TBA",
        weekday: e.date ? getWeekday(e.date, translations.weekdays) : "",
        time: e.time || "20:00",
        venue: e.location_name || "TBA",
        address: e.location_address || e.city || "",
        city: e.city || city,
        openAir: e.open_air === true,
        soldOut: e.sold_out === true,
        boxOfficeEnabled: e.box_office_enabled === true,
        boxOfficePrice: e.box_office_price != null ? Number(e.box_office_price) : null,
        ticketLink: e.ticket_link,
        description: e.description || null,
        insuranceEnabled: e.insurance_enabled === true,
        insuranceAmount: Number(e.insurance_amount) || 0,
        loungeEnabled: e.lounge_enabled === true,
        loungeViewMode: e.lounge_view_mode || "list",
        infoSections: Array.isArray(e.info_sections) && (e.info_sections as any[]).length > 0
          ? (e.info_sections as unknown as { id: string; title: string; content: string; show_title?: boolean; external_urls?: string[]; gallery_config?: GalleryConfig }[])
          : [],
      }));

      mapped.forEach((m) => {
        if (m.infoSections.length === 0) {
          m.infoSections = makeInfoSections(m, translations);
        }
      });

      setEvents(mapped);
      setSelectedEventId(mapped[0].id);
      setLoading(false);
    };

    fetchData();
  }, [citySlug, navigate]);

  // Apply header image as page background
  useEffect(() => {
    const root = document.querySelector('.pp-bg') as HTMLElement | null;
    if (!root) return;
    if (headerImageUrl) {
      root.style.setProperty('--pp-bg-image', `url(${headerImageUrl})`);
      root.classList.remove('pp-bg--no-image');
    } else {
      root.style.removeProperty('--pp-bg-image');
      root.classList.add('pp-bg--no-image');
    }
  }, [headerImageUrl]);

  useEffect(() => {
    const onScroll = () => {
      const scrollPercent = window.scrollY / (document.documentElement.scrollHeight - window.innerHeight);
      setShowWhatsapp(scrollPercent > 0.5);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "hsl(210 55% 52%)" }}>
        <div className="text-lg font-bold uppercase tracking-wider animate-pulse" style={{ color: "hsl(0 0% 100%)" }}>{t.loading}</div>
      </div>
    );
  }

  // selectedEvent already declared above for SEO

  return (
    <div className="min-h-screen pp-bg">
      {/* Neon glow beams overlay */}
      <NeonGlowCard imageUrl={headerImageUrl} className="!absolute inset-0 pointer-events-none z-[1]">
        <span />
      </NeonGlowCard>
      {/* Ticker ads at very top */}
      <AdDisplay eventId={selectedEvent.id} type="ticker" />
      
      <div className="pp-confetti-container">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={`c${i}`} className={`pp-confetti pp-confetti--${i + 1}`} />
        ))}
        <div className="pp-smoke pp-smoke--1" />
        <div className="pp-smoke pp-smoke--2" />
        <div className="pp-smoke pp-smoke--3" />
        <div className="pp-smoke pp-smoke--4" />
        <div className="pp-smoke pp-smoke--5" />
      </div>
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-8 lg:py-12">
        {/* Back to all dates */}
        <Link to="/termine" className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold uppercase tracking-wide mb-4 sm:mb-6 px-3 py-1.5 rounded-lg transition-all hover:scale-[1.02]"
          style={{ color: "hsl(0 0% 100% / 0.8)", background: "hsl(0 0% 100% / 0.1)", border: "1px solid hsl(0 0% 100% / 0.2)" }}>
          <ArrowLeft className="w-3.5 h-3.5" /> Alle Termine
        </Link>
        
        {/* Top banners */}
        <AdDisplay eventId={selectedEvent.id} type="banner" position="top" />
        
        <div className="hidden md:grid md:grid-cols-2 gap-6 lg:gap-8 items-start">
          <CityHero cityName={cityName} event={selectedEvent} events={events} selectedId={selectedEventId} onSelect={setSelectedEventId} t={t} headerImage={headerImageUrl} />
          <motion.div key={selectedEvent.id} initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5 }} className="space-y-4">
            <CityTicketWidget event={selectedEvent} allEvents={events} citySlug={citySlug!} t={t} />
            
          </motion.div>
        </div>
        <div className="md:hidden space-y-2">
          <motion.div key={`hero-${selectedEvent.id}`} initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <CityHero cityName={cityName} event={selectedEvent} events={events} selectedId={selectedEventId} onSelect={setSelectedEventId} t={t} headerImage={headerImageUrl} />
          </motion.div>
          <motion.div key={`tickets-${selectedEvent.id}`} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.1 }} className="space-y-3">
            <CityTicketWidget event={selectedEvent} allEvents={events} citySlug={citySlug!} t={t} />
          </motion.div>
        </div>
        {/* Interstitial ads */}
        <AdDisplay eventId={selectedEvent.id} type="interstitial" />
        
        {/* Pop-up ads */}
        <AdDisplay eventId={selectedEvent.id} type="popup" />
        
        {/* SEO crawlable text – visually hidden but readable by search engines */}
        <section className="sr-only" aria-hidden="false">
          <h1>Events in {cityName} – Nightlife Generation</h1>
          <p>
            Willkommen zu den besten Events in {cityName}! Auf nightlifeticket.app findest du die angesagtesten Partys und Events in deiner Stadt.
            Sichere dir jetzt deine Tickets!

          </p>
          <p>Events {cityName} Tickets • Party {cityName} • Konzert {cityName} • Tickets {cityName}</p>
        </section>

        <CityFooter t={t} />
      </div>
    </div>
  );
};

export default CityPage;
