import { SITE, pagePath, type PageDef } from "../pages/registry";
import { pageForPath } from "../pages/route";
import { renderMoreBody } from "../build/pages";
import { shouldIntercept } from "./drawer";

/**
 * Résumé refermable de la page courante + panneau « Read more » (lot G, spec §5).
 * Le HTML initial (index.html / pages générées) porte déjà le contenu indexable ; ici seulement
 * le remplacement lors d'une navigation interne et la mémoire du choix « masqué ».
 */
export const SUMMARY_KEY = "globelayers.summaryHidden";

/** Lève ou stockage absent : le résumé reste visible. */
export function summaryHidden(storage: Pick<Storage, "getItem"> | null): boolean {
  try {
    return storage?.getItem(SUMMARY_KEY) === "1";
  } catch {
    return false;
  }
}

/** Mémorise (ou efface) le choix ; une erreur de stockage est ignorée. */
export function setSummaryHidden(storage: Pick<Storage, "setItem" | "removeItem"> | null, hidden: boolean): void {
  try {
    if (hidden) storage?.setItem(SUMMARY_KEY, "1");
    else storage?.removeItem(SUMMARY_KEY);
  } catch {
    /* sans stockage, le choix dure le temps de la session (état en mémoire) */
  }
}

export interface Summary {
  /** Affiche le résumé de `page` ; `notice` s'ajoute au texte (ex. reduced-motion). */
  show(page: PageDef, notice: string | null): void;
  /** Ligne live d'une page à épingle (lot H) ; `null` la cache. `show` la remet à `null`. */
  setLive(text: string | null): void;
  /** Ré-affiche le résumé et efface la mémoire du choix. */
  reveal(): void;
  /** `cb` est appelé à chaque affichage/masquage (recalcul du décalage du globe sur mobile). */
  onLayout(cb: () => void): void;
}

export function createSummary(storage: Storage | null, navigate?: (page: PageDef) => void): Summary {
  const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const box = byId<HTMLElement>("summary");
  const title = byId<HTMLElement>("summary-title");
  const text = byId<HTMLElement>("summary-text");
  const moreOpen = byId<HTMLButtonElement>("more-open");
  const close = byId<HTMLButtonElement>("summary-close");
  const more = byId<HTMLDialogElement>("more");
  const moreClose = byId<HTMLButtonElement>("more-close");
  const moreBody = byId<HTMLElement>("more-body");
  // Avis (ex. reduced-motion) hors de #summary-text : ce dernier est tronqué à 3 lignes sur mobile.
  const noticeEl = document.createElement("p");
  noticeEl.id = "summary-notice";
  noticeEl.hidden = true;
  text.after(noticeEl);
  // Ligne live (lot H) juste après #summary-text, avant l'avis : réécrite à chaque image pendant la
  // lecture, le DOM n'est touché que si le texte change.
  const liveEl = document.createElement("p");
  liveEl.id = "summary-live";
  liveEl.hidden = true;
  text.after(liveEl);
  let live: string | null = null;
  const setLive = (t: string | null): void => {
    if (t === live) return;
    live = t;
    liveEl.textContent = t ?? "";
    liveEl.hidden = t === null;
  };
  let hidden = summaryHidden(storage); // repli mémoire si le stockage échoue
  let layout: (() => void) | null = null;

  const apply = (): void => {
    box.hidden = hidden;
    layout?.();
  };

  moreOpen.addEventListener("click", () => {
    if (!more.open) more.showModal();
  });
  moreClose.addEventListener("click", () => more.close());
  more.addEventListener("click", (e) => {
    if (e.target === more) more.close();
  });
  // Liens « Read more » : navigation interne (le contenu est remplacé à chaque show, d'où la délégation).
  moreBody.addEventListener("click", (e) => {
    const a = (e.target as Element).closest("a");
    if (!a || !navigate || !shouldIntercept(e, a.getAttribute("href") ?? "", location.origin)) return;
    e.preventDefault();
    navigate(pageForPath(new URL(a.href, location.origin).pathname));
    more.close();
  });
  close.addEventListener("click", () => {
    hidden = true;
    setSummaryHidden(storage, true);
    apply();
  });

  const setMeta = (selector: string, attr: string, value: string): void => {
    document.querySelector(selector)?.setAttribute(attr, value);
  };

  apply();
  return {
    show(page, notice) {
      title.textContent = page.h1;
      text.textContent = page.summary;
      noticeEl.textContent = notice ?? "";
      noticeEl.hidden = !notice;
      setLive(null);
      moreBody.innerHTML = renderMoreBody(page);
      more.setAttribute("aria-labelledby", "more-title");
      document.title = page.title;
      setMeta('meta[name="description"]', "content", page.description);
      setMeta('link[rel="canonical"]', "href", SITE + pagePath(page));
      apply();
    },
    setLive,
    reveal() {
      hidden = false;
      setSummaryHidden(storage, false);
      apply();
    },
    onLayout(cb) {
      layout = cb;
    },
  };
}
