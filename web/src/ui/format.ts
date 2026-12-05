import { encode, type Encoding } from "../data/encoding";
import type { LayerDef } from "../layers/registry";
import type { PagePin } from "../pages/registry";
import type { CursorMode } from "../time/cursor";
import { STRINGS } from "../i18n";
import { rangeStops } from "../render/colormap";
import { HOUR_MS } from "../time/timeline";

/** Formateurs mis en cache par fuseau (revue T12 round 1, finding 4) : `formatBanner`/`formatWhen`
 * sont appelés à chaque image pendant la lecture, et construire un `Intl.DateTimeFormat` par appel
 * est coûteux. Un `Map` par format (leurs options diffèrent) suffit, le nombre de fuseaux vus est
 * minuscule (celui du navigateur, éventuellement « UTC » pour le run). */
const hhmmFormatters = new Map<string, Intl.DateTimeFormat>();

function hhmmFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = hhmmFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone });
    hhmmFormatters.set(timeZone, f);
  }
  return f;
}

function hhmm(isoUtc: string, timeZone: string): string {
  return hhmmFormatter(timeZone).format(new Date(isoUtc));
}

export function formatAgo(isoUtc: string, nowMs: number): string {
  const minutes = Math.max(0, Math.floor((nowMs - Date.parse(isoUtc)) / 60_000));
  if (minutes < 1) return STRINGS.banner.justNow;
  if (minutes < 60) return STRINGS.banner.minutesAgo(minutes);
  return STRINGS.banner.hoursAgo(Math.floor(minutes / 60), minutes % 60);
}

/** Libellés des modèles du manifeste (champ `model`) ; repli sur l'id. */
export const SOURCE_LABELS: Record<string, string> = STRINGS.sources;

export function sourceLabel(model: string): string {
  return SOURCE_LABELS[model] ?? model;
}

/** Bandeau (spec lot E §7.1) : source de la couche affichée, son run et la fraîcheur de sa frise ; l'instant choisi est dans la frise. */
export function formatBanner(entry: { model: string; run: string; generated_at: string }, nowMs: number): string {
  return `${sourceLabel(entry.model)} · run ${hhmm(entry.run, "UTC")} UTC · ${STRINGS.banner.updated} ${formatAgo(entry.generated_at, nowMs)}`;
}

let cachedLocalZone: string | null = null;

/** Fuseau du navigateur, résolu une fois puis mis en cache (revue T12 round 2, finding 4) :
 * `formatWhen(t)` sans fuseau explicite est appelé à chaque image pendant la lecture
 * (`ui/timeline.ts::timelineLabel`), et `Intl.DateTimeFormat().resolvedOptions()` est coûteux. */
function localZone(): string {
  if (cachedLocalZone === null) cachedLocalZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return cachedLocalZone;
}

const whenFormatters = new Map<string, Intl.DateTimeFormat>();

function whenFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = whenFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone,
    });
    whenFormatters.set(timeZone, f);
  }
  return f;
}

/** Instant de la frise, heure locale du navigateur : « Sat 12 17:00 ». */
export function formatWhen(t: number, timeZone: string = localZone()): string {
  const parts = whenFormatter(timeZone).formatToParts(new Date(t));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("hour")}:${get("minute")}`;
}

/** Écart à maintenant en heures arrondies : « +3 h », « −2 h », « now » à moins d'une demi-heure. */
export function formatOffset(t: number, nowMs: number): string {
  const h = Math.round((t - nowMs) / HOUR_MS);
  if (h === 0) return STRINGS.timeline.nowShort;
  return h > 0 ? `+${h} h` : `−${-h} h`;
}

/** Libellé de la frise : « Now · Sat 12 16:40 » en live, « Sat 12 18:00 (+3 h) » sinon. */
export function timelineLabel(t: number, nowMs: number, live: boolean, timeZone?: string): string {
  return live ? `${STRINGS.timeline.now} · ${formatWhen(t, timeZone)}` : `${formatWhen(t, timeZone)} (${formatOffset(t, nowMs)})`;
}

/** Libellé court d'une graduation : entier si entier, sinon une décimale. */
function tickLabel(v: number): string {
  return (Number.isInteger(v) ? String(v) : v.toFixed(1)).replace("-", "−");
}

/** Graduations de la légende : valeurs du registre, positions encode(v)/255 (spec couches §11). */
export function legendTicks(def: LayerDef, enc: Encoding): { v: number; label: string; pct: number }[] {
  return def.ticks.map((v) => ({ v, label: (def.tickLabel ?? tickLabel)(v), pct: (encode(v, enc) / 255) * 100 }));
}

/** Une barre de la légende Forest : titre, titre court (légende verticale du téléphone), arrêts, graduations. */
export interface LegendPart {
  title: string;
  short: string;
  stops: { at: number; color: string }[];
  ticks: { label: string; pct: number }[];
}

/**
 * Légende Forest en deux barres (spec forêt §7), pour le DOM et la capture : couvert de la première à
 * la dernière graduation (30 → 100 %, rien n'est dessiné sous le seuil), pertes de la première à la
 * dernière année de `lossStops` (2001 → 2024), graduées à chaque arrêt.
 */
export function forestLegend(def: LayerDef): [LegendPart, LegendPart] {
  const lo = def.ticks[0] ?? 0;
  const hi = def.ticks[def.ticks.length - 1] ?? 100;
  const loss = def.lossStops ?? [];
  const y0 = loss[0]?.v ?? 0;
  const y1 = loss[loss.length - 1]?.v ?? 1;
  const at = (v: number, a: number, b: number) => ((v - a) / (b - a)) * 100;
  return [
    {
      title: `${STRINGS.forest.coverTitle} · ${def.unit}`, short: def.unit, stops: rangeStops(def.stops, lo, hi),
      ticks: def.ticks.map((v) => ({ label: String(v), pct: at(v, lo, hi) })),
    },
    {
      title: STRINGS.forest.lossTitle, short: STRINGS.forest.lossShort, stops: rangeStops(loss, y0, y1),
      ticks: loss.map((st) => ({ label: String(st.v), pct: at(st.v, y0, y1) })),
    },
  ];
}

/** Nom affiché par la légende : le mode s'il existe (« Snowfall », « Depth »), sinon la couche. */
export function legendName(def: LayerDef): string {
  return def.modeLabel ?? def.label;
}

/** Titre de la légende, sans isolignes : « Snowfall · cm · since Sat 3 09:00 » (DOM et capture). */
export function legendTitle(def: LayerDef, note?: string): string {
  return `${legendName(def)} · ${def.unit}${note ? ` · ${note}` : ""}`;
}

/** Note de légende : origine du cumul de neige, l'heure du run en heure locale (spec neige §5.2) ;
 * `undefined` pour les autres couches. */
export function legendNote(def: LayerDef, run: string, timeZone?: string): string | undefined {
  return def.id === "snowfall" ? STRINGS.legend.since(formatWhen(Date.parse(run), timeZone)) : undefined;
}

/** Texte du tooltip : « — » sous le seuil de la couche, sinon son format. */
export function formatReading(def: LayerDef, v: number): string {
  if (def.tooltipMin !== null && v < def.tooltipMin) return "—";
  return def.format(v);
}

/** Direction météo (d'où vient le vent), degrés dans [0, 360[ : (270 − atan2(v, u)) mod 360. */
export function windDirection(u: number, v: number): number {
  const d = 270 - (Math.atan2(v, u) * 180) / Math.PI;
  return ((d % 360) + 360) % 360;
}

/** Point de rose le plus proche (16 points, 22,5° chacun, N centré sur 0°). */
export function compassPoint(deg: number): string {
  return STRINGS.wind.compass[Math.round(deg / 22.5) % 16]!;
}

/** Ligne vent du tooltip (spec vent §10) : « Wind 23 km/h NW », « Calm » sous 1 km/h. */
export function formatWind(u: number, v: number): string {
  const kmh = Math.round(3.6 * Math.hypot(u, v));
  if (kmh < 1) return STRINGS.wind.calm;
  return `${STRINGS.wind.label} ${kmh} km/h ${compassPoint(windDirection(u, v))}`;
}

/** Ligne live du résumé d'une page à épingle (lot H) : « North Pole, right now: −31 °C » ; hors
 * direct, « at the selected time » (la frise est sur un autre instant). */
export function pinLine(name: string, value: string, mode: CursorMode): string {
  return `${name}, ${mode === "live" ? STRINGS.pages.pinLive : STRINGS.pages.pinFixed}: ${value}`;
}

/**
 * Texte de la ligne live (lot H) : `null` sans épingle, si la couche affichée (`defId`) n'est pas
 * celle de la page, ou sans valeur finie au point épinglé ; sinon `pinLine`.
 */
export function liveLineText(
  pin: PagePin | undefined,
  pageLayer: string | null,
  defId: string | null,
  value: number | null,
  fmt: (v: number) => string,
  mode: CursorMode,
): string | null {
  if (!pin || defId !== pageLayer || value === null || !Number.isFinite(value)) return null;
  return pinLine(pin.name, fmt(value), mode);
}
