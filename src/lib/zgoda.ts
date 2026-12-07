/**
 * Zgoda na przetwarzanie danych dotyczących zdrowia (art. 9 ust. 2 lit. a RODO).
 *
 * Jedno źródło prawdy: bez ważnej zgody aplikacja nie zapisuje wpisów o zdrowiu
 * (ani na urządzeniu, ani w chmurze). Zgoda jest osobna — nie wynika z aktywacji kodu
 * ani z zalogowania kontem Google.
 *
 * WERSJA_ZGODY: zmiana wartości = każdy użytkownik zobaczy ekran zgody ponownie
 * (także ci, którzy już się zgodzili). Podbij ją, gdy zmienia się treść zgody.
 * Treść 1.0 czeka na akceptację prawnika (dopisek do polityki v0.2, sekcja D).
 *
 * Decyzja leży na urządzeniu (localStorage), a dla zalogowanych także w Firestore
 * (`users/{uid}/consents`, rozliczalność z art. 7 ust. 1) — patrz src/lib/zgodaChmura.ts.
 * Odmowa i wycofanie zawsze usuwają kopię danych o zdrowiu z chmury; gdy nikt nie jest
 * zalogowany, flaga czeka do najbliższego logowania.
 */

export const WERSJA_ZGODY = '1.0';

const KLUCZ_ZGODY = 'v2_zgoda_dane_zdrowia';
const KLUCZ_HISTORII = 'v2_zgoda_dane_zdrowia_historia';
/** Flaga „skasuj kopię danych o zdrowiu w chmurze” — ustawiana przy odmowie / wycofaniu. */
const KLUCZ_CHMURA_DO_USUNIECIA = 'v2_zgoda_chmura_do_usuniecia';
/** `uid|data decyzji` ostatniej decyzji zapisanej w Firestore — żeby nie zapisywać jej dwa razy. */
const KLUCZ_ZAPISU_W_CHMURZE = 'v2_zgoda_zapis_w_chmurze';
const ZDARZENIE_ZMIANY = 'zgoda-dane-zdrowia-zmiana';
const ZDARZENIE_OTWORZ = 'zgoda-dane-zdrowia-otworz';

/** Klucze localStorage z wpisami o zdrowiu — zapisywane tylko za zgodą, usuwane przy wycofaniu. */
export const KLUCZE_DANYCH_ZDROWIA = [
  'v2_dailyCronHistory_v2', // nawyki, energia, sen, kroki, nawodnienie (kopia w chmurze po zalogowaniu)
  'v2_incidentLogs',        // tętno spoczynkowe, saturacja, objawy (tylko urządzenie)
  'v2_hydration_history',   // ostatnie wpisy nawodnienia (tylko urządzenie)
] as const;

export type StatusZgody = 'udzielona' | 'odmowa' | 'wycofana';

export interface ZapisZgody {
  status: StatusZgody;
  wersja: string;
  /** Data i godzina decyzji, ISO 8601. */
  data: string;
  /** Co użytkownik zrobił z wcześniejszymi wpisami przy odmowie / wycofaniu. */
  wpisy?: 'usuniete' | 'zachowane' | 'brak';
}

export function odczytajZgode(): ZapisZgody | null {
  try {
    const raw = localStorage.getItem(KLUCZ_ZGODY);
    if (!raw) return null;
    const z = JSON.parse(raw) as ZapisZgody;
    return z && typeof z.status === 'string' && typeof z.wersja === 'string' ? z : null;
  } catch {
    return null;
  }
}

/** Czy wolno zapisywać wpisy o zdrowiu (zgoda udzielona na AKTUALNĄ wersję treści). */
export function maZgode(): boolean {
  const z = odczytajZgode();
  return !!z && z.status === 'udzielona' && z.wersja === WERSJA_ZGODY;
}

/** Czy pokazać ekran zgody: brak decyzji albo decyzja dotyczy starszej wersji treści. */
export function wymagaDecyzji(): boolean {
  const z = odczytajZgode();
  return !z || z.wersja !== WERSJA_ZGODY;
}

export function zapiszDecyzje(status: StatusZgody, wpisy?: ZapisZgody['wpisy']) {
  const zapis: ZapisZgody = { status, wersja: WERSJA_ZGODY, data: new Date().toISOString() };
  if (wpisy) zapis.wpisy = wpisy;
  try {
    localStorage.setItem(KLUCZ_ZGODY, JSON.stringify(zapis));
    // Historia decyzji (rozliczalność) — ostatnie 50 zdarzeń, tylko na urządzeniu.
    const historia: ZapisZgody[] = JSON.parse(localStorage.getItem(KLUCZ_HISTORII) || '[]');
    historia.push(zapis);
    localStorage.setItem(KLUCZ_HISTORII, JSON.stringify(historia.slice(-50)));
    // Odmowa / wycofanie = kopia w chmurze do usunięcia (także przy „zostaw na urządzeniu”).
    // Nowa zgoda przed usunięciem znosi flagę: obowiązuje ostatnia decyzja.
    if (status === 'udzielona') localStorage.removeItem(KLUCZ_CHMURA_DO_USUNIECIA);
    else localStorage.setItem(KLUCZ_CHMURA_DO_USUNIECIA, '1');
  } catch {
    // tryb prywatny bez localStorage — decyzja obowiązuje do zamknięcia karty
  }
  window.dispatchEvent(new Event(ZDARZENIE_ZMIANY));
}

export function chmuraDoUsuniecia(): boolean {
  try {
    return localStorage.getItem(KLUCZ_CHMURA_DO_USUNIECIA) === '1';
  } catch {
    return false;
  }
}

export function oznaczChmureUsunieta() {
  try {
    localStorage.removeItem(KLUCZ_CHMURA_DO_USUNIECIA);
  } catch {
    // brak dostępu do localStorage
  }
}

export function decyzjaZapisanaWChmurze(uid: string, z: ZapisZgody): boolean {
  try {
    return localStorage.getItem(KLUCZ_ZAPISU_W_CHMURZE) === `${uid}|${z.data}`;
  } catch {
    return false;
  }
}

export function oznaczDecyzjeZapisanaWChmurze(uid: string, z: ZapisZgody) {
  try {
    localStorage.setItem(KLUCZ_ZAPISU_W_CHMURZE, `${uid}|${z.data}`);
  } catch {
    // brak dostępu do localStorage
  }
}

/** Czy na urządzeniu leżą jakiekolwiek wpisy o zdrowiu (np. sprzed wprowadzenia zgody). */
export function maZapisaneDaneZdrowia(): boolean {
  try {
    return KLUCZE_DANYCH_ZDROWIA.some(k => {
      const v = localStorage.getItem(k);
      return !!v && v !== '{}' && v !== '[]';
    });
  } catch {
    return false;
  }
}

export function usunLokalneDaneZdrowia() {
  try {
    KLUCZE_DANYCH_ZDROWIA.forEach(k => localStorage.removeItem(k));
  } catch {
    // brak dostępu do localStorage
  }
}

/** Otwiera ekran zgody z dowolnego miejsca (np. z banera „zapis wyłączony”). */
export function otworzEkranZgody() {
  window.dispatchEvent(new Event(ZDARZENIE_OTWORZ));
}

export function nasluchujZmianZgody(cb: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KLUCZ_ZGODY) cb(); };
  window.addEventListener(ZDARZENIE_ZMIANY, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(ZDARZENIE_ZMIANY, cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function nasluchujOtwarciaEkranu(cb: () => void) {
  window.addEventListener(ZDARZENIE_OTWORZ, cb);
  return () => window.removeEventListener(ZDARZENIE_OTWORZ, cb);
}
