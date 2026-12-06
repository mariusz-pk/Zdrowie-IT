import { collection, deleteDoc, getDocs } from 'firebase/firestore';
import { auth, db } from './auth';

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
export async function usunDaneZdrowiaZChmury(): Promise<'ok' | 'blad' | 'brak-logowania'> {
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
