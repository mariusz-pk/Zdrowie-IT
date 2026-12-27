import { addDoc, collection, deleteDoc, getDocs, serverTimestamp } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from './auth';
import {
  StatusZgody, chmuraDoUsuniecia, decyzjaZapisanaWChmurze, nasluchujZmianZgody,
  odczytajZgode, oznaczChmureUsunieta, oznaczDecyzjeZapisanaWChmurze,
} from './zgoda';

export type WynikChmury = 'ok' | 'blad' | 'brak-logowania';

/**
 * Usuwa kopię wpisów o zdrowiu z chmury zalogowanego użytkownika
 * (`users/{uid}/cron_history`). Zwraca:
 *  - 'brak-logowania' — nikt nie jest zalogowany, z tego urządzenia nie da się usunąć kopii w chmurze,
 *  - 'ok' — usunięto wszystkie dokumenty,
 *  - 'blad' — nie udało się (np. brak sieci albo reguły Firestore bez prawa usuwania).
 *
 * UWAGA: reguły wdrożone na produkcji przed tą zmianą nie pozwalają usuwać dokumentów
 * cron_history — działa to dopiero po `npm run rules:deploy` z tej gałęzi.
 */
export async function usunDaneZdrowiaZChmury(): Promise<WynikChmury> {
  const user = auth.currentUser;
  if (!user) return 'brak-logowania';
  try {
    const snap = await getDocs(collection(db, 'users', user.uid, 'cron_history'));
    await Promise.all(snap.docs.map(d => deleteDoc(d.ref)));
    return 'ok';
  } catch (e) {
    console.error('Usuwanie danych z chmury nie powiodło się', e);
    return 'blad';
  }
}

const STATUS_W_CHMURZE: Record<StatusZgody, 'zgoda' | 'odmowa' | 'wycofanie'> = {
  udzielona: 'zgoda',
  odmowa: 'odmowa',
  wycofana: 'wycofanie',
};

async function wykonajSynchronizacje(): Promise<WynikChmury> {
  const user = auth.currentUser;
  if (!user) return 'brak-logowania';
  let wynik: WynikChmury = 'ok';

  // 1. Zapis decyzji na koncie (art. 7 ust. 1 RODO) — bez żadnych danych o zdrowiu.
  //    Reguły pozwalają tylko na create przez właściciela; decyzji nie da się zmienić ani usunąć.
  const z = odczytajZgode();
  if (z && !decyzjaZapisanaWChmurze(user.uid, z)) {
    try {
      await addDoc(collection(db, 'users', user.uid, 'consents'), {
        status: STATUS_W_CHMURZE[z.status],
        version: z.wersja,
        decidedAt: z.data, // czas decyzji na urządzeniu (może być wcześniejszy niż zapis, np. offline)
        timestamp: serverTimestamp(),
      });
      oznaczDecyzjeZapisanaWChmurze(user.uid, z);
    } catch (e) {
      console.error('Zapis decyzji o zgodzie w chmurze nie powiódł się', e);
      wynik = 'blad';
    }
  }

  // 2. Po odmowie / wycofaniu kopia danych o zdrowiu w chmurze znika zawsze —
  //    także gdy użytkownik zostawił wpisy na urządzeniu.
  if (chmuraDoUsuniecia()) {
    const usuniecie = await usunDaneZdrowiaZChmury();
    if (usuniecie === 'ok') oznaczChmureUsunieta();
    else wynik = 'blad';
  }
  return wynik;
}

let kolejka: Promise<WynikChmury> = Promise.resolve('ok');

/**
 * Zapisuje bieżącą decyzję w Firestore i — po odmowie / wycofaniu — kasuje kopię danych
 * o zdrowiu w chmurze. Wywołania idą po kolei, więc można je powtarzać bez ryzyka.
 * Bez logowania nic nie robi: flagi zostają i zadziałają przy najbliższym logowaniu.
 */
export function synchronizujZgode(): Promise<WynikChmury> {
  kolejka = kolejka.then(wykonajSynchronizacje, wykonajSynchronizacje);
  return kolejka;
}

/** Uruchamia synchronizację przy starcie, każdym zalogowaniu i każdej zmianie decyzji. */
export function uruchomSynchronizacjeZgody() {
  const przestanAuth = onAuthStateChanged(auth, user => {
    if (user) void synchronizujZgode();
  });
  const przestanZgoda = nasluchujZmianZgody(() => void synchronizujZgode());
  return () => {
    przestanAuth();
    przestanZgoda();
  };
}
