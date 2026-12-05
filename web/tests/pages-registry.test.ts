import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { layerDef } from "../src/layers/registry";
import { PAGES, SITE, pagePath, pageParagraphs, type PageDef } from "../src/pages/registry";
import { MAX_DISTANCE, MIN_DISTANCE } from "../src/render/scene";

const mots = (p: PageDef) => pageParagraphs(p).join(" ").split(/\s+/).filter(Boolean).length;
const textes = (p: PageDef) => [p.title, p.description, p.h1, p.summary, p.menuLabel, p.ogAlt, ...p.body,
  ...(p.sections ?? []).flatMap((s) => [s.heading, ...s.paragraphs]),
  ...(p.figure ? [p.figure.alt, p.figure.caption] : []),
  ...(p.pin ? [p.pin.name] : []),
];

describe("registre des pages — lot G", () => {
  it("31 pages, slugs uniques, accueil en tête", () => {
    expect(PAGES).toHaveLength(31);
    expect(PAGES[0]!.kind).toBe("home");
    expect(new Set(PAGES.map((p) => p.slug)).size).toBe(31);
    expect(PAGES.filter((p) => p.kind === "layer")).toHaveLength(11);
    expect(PAGES.filter((p) => p.kind === "region")).toHaveLength(19);
    for (const s of ["snow-map", "alps-snow-forecast", "rocky-mountains-snow-forecast", "japan-snow-forecast", "deforestation-map", "amazon-deforestation-map", "borneo-deforestation-map", "congo-basin-deforestation-map",
      "europe-temperature-map", "north-pole-temperature", "global-wind-patterns", "scandinavia-snow-forecast", "himalaya-snow-forecast", "pyrenees-snow-forecast"]) expect(PAGES.some((p) => p.slug === s), s).toBe(true);
    expect(SITE).toBe("https://globelayers.com");
  });

  it("chaque couche citée existe dans LAYERS", () => {
    for (const p of PAGES) expect(p.layer === null || layerDef(p.layer) !== undefined).toBe(true);
  });

  it("description 80–160 caractères, titres uniques", () => {
    for (const p of PAGES) {
      expect(p.description.length, p.slug).toBeGreaterThanOrEqual(80);
      expect(p.description.length, p.slug).toBeLessThanOrEqual(160);
    }
    expect(new Set(PAGES.map((p) => p.title)).size).toBe(31);
  });

  it("Read more : 150–300 mots (600–1 100 avec sections), textes distincts", () => {
    for (const p of PAGES) {
      expect(mots(p), p.slug).toBeGreaterThanOrEqual(p.sections ? 600 : 150);
      expect(mots(p), p.slug).toBeLessThanOrEqual(p.sections ? 1100 : 300);
    }
    const tous = PAGES.flatMap(pageParagraphs);
    expect(new Set(tous).size).toBe(tous.length);
  });

  it("aucun mot interdit", () => {
    for (const p of PAGES) for (const t of textes(p)) expect(t).not.toMatch(/\b(track(er|ing)?|alerts?)\b/i);
  });

  it("related ne cite que des slugs existants, jamais soi-même", () => {
    const slugs = new Set(PAGES.map((p) => p.slug));
    for (const p of PAGES) {
      for (const r of p.related) {
        expect(slugs.has(r), `${p.slug} -> ${r}`).toBe(true);
        expect(r).not.toBe(p.slug);
      }
    }
  });

  it("vent forcé seulement pour vent, cours sur les vents, pression, ouragans, typhons", () => {
    expect(PAGES.filter((p) => p.windForced).map((p) => p.slug)).toEqual([
      "wind-map", "global-wind-patterns", "pressure-map", "atlantic-hurricane-map", "pacific-typhoon-map",
    ]);
  });

  it("vues bornées", () => {
    for (const p of PAGES) {
      if (!p.view) continue;
      expect(Math.abs(p.view.lat), p.slug).toBeLessThanOrEqual(89);
      expect(Math.abs(p.view.lon), p.slug).toBeLessThanOrEqual(180);
      expect(p.view.d, p.slug).toBeGreaterThanOrEqual(MIN_DISTANCE);
      expect(p.view.d, p.slug).toBeLessThanOrEqual(MAX_DISTANCE);
    }
  });

  it("figure : fichier sous /figures/ présent ; pin : coordonnées valides", () => {
    for (const p of PAGES) {
      if (p.figure) {
        expect(p.figure.src.startsWith("/figures/"), p.slug).toBe(true);
        expect(existsSync(join(__dirname, "..", "public", p.figure.src)), p.slug).toBe(true);
      }
      if (p.pin) {
        expect(Math.abs(p.pin.lat), p.slug).toBeLessThanOrEqual(90);
        expect(Math.abs(p.pin.lon), p.slug).toBeLessThanOrEqual(180);
      }
    }
  });

  it("lot H : épingle du pôle seule, H1 retouchés, liens réciproques", () => {
    const page = (slug: string) => PAGES.find((p) => p.slug === slug)!;
    expect(PAGES.filter((p) => p.pin).map((p) => p.slug)).toEqual(["north-pole-temperature"]);
    expect(page("north-pole-temperature").pin).toEqual({ lon: 0, lat: 90, name: "North Pole" });
    expect(page("arctic-temperature-map").h1).toBe("Arctic temperature map");
    expect(page("europe-heatwave-map").h1).toBe("Europe heatwave map");
    expect(page("arctic-temperature-map").related).toContain("north-pole-temperature");
    expect(page("europe-heatwave-map").related).toContain("europe-temperature-map");
    expect(page("alps-snow-forecast").related).toContain("pyrenees-snow-forecast");
    expect(page("wind-map").related).toContain("global-wind-patterns");
  });

  it("lot H : global-wind-patterns, page cours à vue propre, six sections et une figure", () => {
    const p = PAGES.find((x) => x.slug === "global-wind-patterns")!;
    expect(PAGES.findIndex((x) => x.slug === "global-wind-patterns")).toBe(PAGES.findIndex((x) => x.slug === "wind-map") + 1);
    expect(p).toMatchObject({ kind: "layer", layer: null, windForced: true, view: { lon: -35, lat: 25, d: 2.2 } });
    expect(p.h1).toBe("Global wind patterns explained");
    expect(p.menuLabel).toBe("Wind patterns");
    expect(p.related).toEqual(["wind-map", "pressure-map", "atlantic-hurricane-map", "sahara-dust-forecast"]);
    expect(p.sections!.map((s) => s.heading)).toEqual([
      "The three cells", "Trade winds and the doldrums", "The westerlies and the jet stream",
      "Polar easterlies", "The Coriolis effect", "Seeing it on the globe",
    ]);
    expect(p.figure).toMatchObject({ src: "/figures/global-wind-patterns.svg", after: 0 });
    expect(p.body).toHaveLength(1);
  });

  it("pagePath", () => {
    expect(pagePath(PAGES[0]!)).toBe("/");
    expect(pagePath(PAGES.find((p) => p.slug === "wind-map")!)).toBe("/wind-map/");
  });
});
