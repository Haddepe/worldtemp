import { describe, it, expect } from "vitest";
import { PAGES, pagePath, type PageDef } from "../src/pages/registry";
import { bootAwaitsForest, pagePinAction, pinReading, pageForPath, pageDefaultsSearch, pageAfterLayerChange, pageAfterModeChange, searchForPageChange, searchForPageState, searchWithShownView } from "../src/pages/route";

const page = (slug: string) => PAGES.find((p) => p.slug === slug)!;

describe("pageForPath", () => {
  it("la racine donne l'accueil", () => expect(pageForPath("/").slug).toBe(""));
  it("avec ou sans barre finale donne la page vent", () => {
    expect(pageForPath("/wind-map/").slug).toBe("wind-map");
    expect(pageForPath("/wind-map").slug).toBe("wind-map");
  });
  it("un chemin inconnu donne l'accueil", () => expect(pageForPath("/foo/").slug).toBe(""));
  it("est sensible à la casse", () => expect(pageForPath("/WIND-MAP/").slug).toBe(""));
  it("aller-retour exact pagePath → pageForPath pour toutes les pages (popstate)", () => {
    for (const p of PAGES) expect(pageForPath(pagePath(p))).toBe(p);
  });
});

describe("pageDefaultsSearch", () => {
  it("accueil : couche temp", () => expect(pageDefaultsSearch("", page(""), false)).toBe("?layer=temp"));
  it("page vent : layer=none et wind=1", () => {
    const s = pageDefaultsSearch("", page("wind-map"), false);
    expect(s).toContain("layer=none");
    expect(s).toContain("wind=1");
  });
  it("autre page d'entrée : vent éteint (wind=0), même en reduced-motion", () => {
    expect(new URLSearchParams(pageDefaultsSearch("", page("rain-map"), false)).get("wind")).toBe("0");
    expect(new URLSearchParams(pageDefaultsSearch("", page("sahara-dust-forecast"), true)).get("wind")).toBe("0");
  });
  it("wind=1 explicite gardé sur une page à vent éteint", () => {
    expect(new URLSearchParams(pageDefaultsSearch("?wind=1", page("rain-map"), false)).get("wind")).toBe("1");
  });
  it("accueil : pas de wind, défaut du site", () => {
    expect(pageDefaultsSearch("", page(""), false)).not.toContain("wind");
  });
  it("page vent en reduced-motion : pas de wind", () => {
    expect(pageDefaultsSearch("", page("wind-map"), true)).not.toContain("wind");
  });
  it("page régionale : couche et vue", () => {
    expect(pageDefaultsSearch("", page("sahara-dust-forecast"), false)).toBe("?layer=dust&wind=0&lon=-5&lat=20&d=2");
  });
  it("une vue explicite n'est pas complétée par celle de la page", () => {
    const p = new URLSearchParams(pageDefaultsSearch("?layer=rain&lon=10&lat=10", page("sahara-dust-forecast"), false));
    expect(p.get("layer")).toBe("rain");
    expect(p.get("lon")).toBe("10");
    expect(p.get("lat")).toBe("10");
    expect(p.has("d")).toBe(false);
  });
  it("lon seul suffit à écarter la vue de la page", () => {
    const p = new URLSearchParams(pageDefaultsSearch("?lon=3", page("sahara-dust-forecast"), false));
    expect(p.has("lat")).toBe(false);
    expect(p.has("d")).toBe(false);
  });
  it("wind=0 explicite est conservé", () => {
    expect(new URLSearchParams(pageDefaultsSearch("?wind=0", page("wind-map"), false)).get("wind")).toBe("0");
  });
});

describe("pageAfterLayerChange", () => {
  it("accueil vers pluie", () => expect(pageAfterLayerChange(page(""), "rain", false).slug).toBe("rain-map"));
  it("pluie vers temp : jamais l'accueil", () => expect(pageAfterLayerChange(page("rain-map"), "temp", false).slug).toBe("temperature-map"));
  it("page régionale vers sa couche", () => expect(pageAfterLayerChange(page("sahara-dust-forecast"), "dust", false).slug).toBe("dust-forecast"));
  it("aucune couche, vent allumé : page vent", () => expect(pageAfterLayerChange(page("rain-map"), null, true).slug).toBe("wind-map"));
  it("aucune couche, vent éteint : accueil", () => expect(pageAfterLayerChange(page("rain-map"), null, false).slug).toBe(""));
  it("déjà la bonne page : même objet", () => {
    const p = page("temperature-map");
    expect(pageAfterLayerChange(p, "temp", false)).toBe(p);
  });
});

describe("pageAfterLayerChange — page sans couche autre que wind-map (lot H)", () => {
  // Page fictive : la vraie global-wind-patterns arrive plus tard.
  const gwp: PageDef = { ...page("wind-map"), slug: "x-wind", view: { lon: -35, lat: 25, d: 2.2 } };
  it("sans couche, vent éteint ou allumé : la page garde son adresse (même objet)", () => {
    expect(pageAfterLayerChange(gwp, null, false)).toBe(gwp);
    expect(pageAfterLayerChange(gwp, null, true)).toBe(gwp);
  });
  it("choisir une couche quitte la page : température", () => {
    expect(pageAfterLayerChange(gwp, "temp", false).slug).toBe("temperature-map");
  });
  it("wind-map reste soumise au vent : éteint, accueil", () => {
    expect(pageAfterLayerChange(page("wind-map"), null, false).slug).toBe("");
  });
  it("vue affichée écrite en quittant la page, comme depuis une page régionale", () => {
    const search = "?layer=none&wind=1&lon=-35&lat=25&d=2.2";
    const shown = () => ({ lon: 10, lat: 20, d: 2 });
    const region = searchWithShownView(search, page("sahara-dust-forecast"), page("temperature-map"), shown);
    expect(region).toBe("?layer=none&wind=1&lon=-35&lat=25&d=2.2");
    expect(searchWithShownView(search, gwp, page("temperature-map"), shown)).toBe(region);
  });
});

describe("searchForPageChange", () => {
  it("retire layer et wind, garde la vue et le reste", () => {
    expect(searchForPageChange("?layer=rain&wind=1&labels=0&lon=1&lat=2&d=3")).toBe("?labels=0&lon=1&lat=2&d=3");
  });
  it("chaîne vide quand rien ne reste", () => expect(searchForPageChange("?layer=rain")).toBe(""));
});

describe("searchForPageState", () => {
  it("couche exprimée par le chemin : pas de layer", () => {
    expect(searchForPageState("?layer=temp&labels=0", page("rain-map"), "rain", false, false)).toBe("?labels=0");
  });
  it("accueil sans couche : layer=none écrit", () => expect(searchForPageState("", page(""), null, false, false)).toBe("?layer=none"));
  it("vent différent du défaut de la page : écrit", () => {
    expect(searchForPageState("", page("rain-map"), "rain", true, false)).toBe("?wind=1");
    expect(searchForPageState("?wind=1", page("wind-map"), null, false, true)).toBe("?wind=0");
  });
  it("page à vent forcé, vent au défaut : retiré", () => expect(searchForPageState("?wind=1", page("wind-map"), null, true, true)).toBe(""));
  it("wind explicite gardé ailleurs, même égal au défaut", () => expect(searchForPageState("?wind=1", page("rain-map"), "rain", true, true)).toBe("?wind=1"));
  it("wind absent et égal au défaut : reste absent", () => expect(searchForPageState("", page("rain-map"), "rain", true, true)).toBe(""));
  it("la vue est gardée", () => {
    expect(searchForPageState("?layer=temp&lon=1&lat=2&d=3", page("rain-map"), "rain", false, false)).toBe("?lon=1&lat=2&d=3");
  });
});

describe("searchWithShownView", () => {
  const shown = () => ({ lon: 10, lat: 45, d: 1.8 });
  const never = () => {
    throw new Error("shown() ne doit pas être consulté");
  };
  it("page cible à vue (région) : vue retirée, son vol l'écrira", () => {
    expect(searchWithShownView("?labels=0&lon=1&lat=2&d=3", page("rain-map"), page("europe-heatwave-map"), never)).toBe("?labels=0");
    expect(searchWithShownView("?lon=1&lat=2&d=3", page("europe-heatwave-map"), page("europe-heatwave-map"), never)).toBe("");
  });
  it("page cible sans vue : la vue de l'adresse est gardée (y compris vers la page courante)", () => {
    expect(searchWithShownView("?lon=1&lat=2&d=3", page("rain-map"), page("rain-map"), never)).toBe("?lon=1&lat=2&d=3");
    expect(searchWithShownView("?lon=1&lat=2&d=3", page("sahara-dust-forecast"), page("dust-forecast"), never)).toBe("?lon=1&lat=2&d=3");
  });
  it("région non touchée vers une page sans vue : la vue affichée est écrite", () => {
    expect(searchWithShownView("", page("sahara-dust-forecast"), page("dust-forecast"), shown)).toBe("?lon=10.00&lat=45.00&d=1.8000");
    expect(searchWithShownView("?labels=0", page("europe-heatwave-map"), page("rain-map"), shown)).toBe("?labels=0&lon=10.00&lat=45.00&d=1.8000");
  });
  it("garde « ma position » ou vol en cours (shown() null) : aucune vue écrite", () => {
    expect(searchWithShownView("?labels=0", page("europe-heatwave-map"), page("rain-map"), () => null)).toBe("?labels=0");
    expect(searchWithShownView("", page("europe-heatwave-map"), page("rain-map"), () => null)).toBe("");
  });
  it("page sans vue et adresse sans vue : caméra sur la vue par défaut, rien n'est écrit", () => {
    expect(searchWithShownView("", page(""), page("rain-map"), never)).toBe("");
    expect(searchWithShownView("?layer=none", page("wind-map"), page(""), never)).toBe("?layer=none");
  });
});

describe("pageAfterModeChange — changer de mode ne change jamais de page (neige, Review Focus 5)", () => {
  it("page régionale existante : même objet, là où pageAfterLayerChange partirait vers la page couche", () => {
    const p = page("europe-heatwave-map");
    expect(pageAfterLayerChange(p, "temp", false).slug).toBe("temperature-map");
    expect(pageAfterModeChange(p)).toBe(p);
  });
  it("page régionale neige synthétique (les vraies pages arrivent en Task 6) : inchangée", () => {
    const alps: PageDef = { ...page("europe-heatwave-map"), slug: "alps-snow-forecast", layer: "snowfall" };
    expect(pageAfterModeChange(alps)).toBe(alps);
  });
  it("page couche : inchangée", () => {
    const p = page("rain-map");
    expect(pageAfterModeChange(p)).toBe(p);
  });
});

describe("bootAwaitsForest (revue finale M1)", () => {
  const page = (slug: string): PageDef => PAGES.find((p) => p.slug === slug)!;
  it("attend le jeu forêt seulement si le démarrage demande Forest", () => {
    expect(bootAwaitsForest(pageDefaultsSearch("", page("deforestation-map"), false))).toBe(true);
    expect(bootAwaitsForest(pageDefaultsSearch("", page("congo-basin-deforestation-map"), false))).toBe(true);
    expect(bootAwaitsForest(pageDefaultsSearch("?layer=forest", page("temperature-map"), false))).toBe(true);
    expect(bootAwaitsForest(pageDefaultsSearch("", page(""), false))).toBe(false); // accueil : température
    expect(bootAwaitsForest(pageDefaultsSearch("", page("temperature-map"), false))).toBe(false);
    expect(bootAwaitsForest(pageDefaultsSearch("?layer=rain", page("deforestation-map"), false))).toBe(false); // URL prioritaire
  });
});

describe("épingle de page (lot H, Review Focus 3 et 4)", () => {
  // Page fictive : aucune page réelle n'a encore d'épingle.
  const pole: PageDef = { ...page("arctic-temperature-map"), slug: "test-pole", pin: { lon: 0, lat: 90, name: "North Pole" } };
  const reading = { lon: 0, lat: 90, name: "North Pole", origin: "page" as const };

  it("pinReading : lecture d'origine page, ou null sans épingle", () => {
    expect(pinReading(pole)).toEqual(reading);
    expect(pinReading(page("wind-map"))).toBeNull();
  });
  it("arrivée sur une page à épingle, rien d'épinglé : pose l'épingle", () => {
    expect(pagePinAction(null, pole)).toEqual({ clear: false, set: reading });
  });
  it("épingle de page, page suivante sans épingle : levée", () => {
    expect(pagePinAction("page", page("wind-map"))).toEqual({ clear: true, set: null });
  });
  it("épingle de ville, page suivante sans épingle : la ville reste", () => {
    expect(pagePinAction("city", page("wind-map"))).toEqual({ clear: false, set: null });
  });
  it("épingle de ville, arrivée sur une page à épingle : la page la remplace", () => {
    expect(pagePinAction("city", pole)).toEqual({ clear: false, set: reading });
  });
  it("épingle de page, même page : reposée à l'identique (idempotent)", () => {
    expect(pagePinAction("page", pole)).toEqual({ clear: false, set: reading });
  });
});
