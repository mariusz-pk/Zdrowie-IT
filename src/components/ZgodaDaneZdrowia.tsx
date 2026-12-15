import { useState } from 'react';
import { ShieldCheck, Lock } from 'lucide-react';
import {
  WERSJA_ZGODY, StatusZgody, chmuraDoUsuniecia, maZapisaneDaneZdrowia, otworzEkranZgody,
  usunLokalneDaneZdrowia, zapiszDecyzje,
} from '../lib/zgoda';
import { synchronizujZgode, usunDaneZdrowiaZChmury } from '../lib/zgodaChmura';
import { auth } from '../lib/auth';
import { useZgoda } from '../hooks/useZgoda';

/*
 * Zgoda na dane o zdrowiu (art. 9 ust. 2 lit. a RODO) — ekran, wybór co zrobić z wpisami
 * przy odmowie / wycofaniu, baner „zapis wyłączony” i sekcja w ustawieniach.
 *
 * Treść 1.0 wg dopisku do polityki prywatności v0.2 (sekcja D) — czeka na akceptację prawnika.
 * Po zmianie treści podbij WERSJA_ZGODY w src/lib/zgoda.ts.
 * Kopia danych o zdrowiu w chmurze znika przy odmowie i wycofaniu zawsze (src/lib/zgodaChmura.ts);
 * wybór „usuń / zostaw” dotyczy tylko wpisów na tym urządzeniu.
 */

const przycisk =
  'w-full min-h-12 px-4 py-3 rounded-lg border border-cyan-800 bg-slate-900 text-slate-100 text-sm font-bold ' +
  'hover:bg-cyan-950/60 hover:border-cyan-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ' +
  'transition-colors disabled:opacity-50';

const formatujDate = (iso: string) => {
  try {
    return new Date(iso).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return iso;
  }
};

/**
 * Pyta, co zrobić z wpisami na tym urządzeniu, i zapisuje decyzję (odmowa / wycofanie).
 * Kopię w chmurze usuwa synchronizacja zgody niezależnie od wyboru.
 */
export function WyborWpisow({
  status, onAnuluj,
}: { status: Extract<StatusZgody, 'odmowa' | 'wycofana'>; onAnuluj?: () => void }) {
  const [trwa, setTrwa] = useState(false);
  const [bladChmury, setBladChmury] = useState(false);

  const zakoncz = async (wpisy: 'usuniete' | 'zachowane') => {
    setTrwa(true);
    if (wpisy === 'usuniete') usunLokalneDaneZdrowia();
    zapiszDecyzje(status, wpisy);
    await synchronizujZgode();
    // Flaga zostaje, gdy zalogowany użytkownik nie zdołał usunąć kopii (np. brak sieci).
    if (auth.currentUser && chmuraDoUsuniecia()) {
      setBladChmury(true);
      setTrwa(false);
      return;
    }
    // Komponenty trzymają wpisy w pamięci — przeładowanie pokazuje stan po decyzji.
    window.location.reload();
  };

  if (bladChmury) {
    return (
      <div className="space-y-3" role="alert">
        <p className="text-sm text-amber-300">
          Decyzję zapisaliśmy, ale kopii wpisów w chmurze nie udało się teraz usunąć. Spróbujemy
          ponownie przy następnym uruchomieniu aplikacji. Jeśli to się powtarza, napisz na <a className="underline" href="mailto:biuro@wszystkokolwiek.pl">biuro@wszystkokolwiek.pl</a> albo
          skorzystaj ze strony <a className="underline" href="/usuniecie-konta.html" target="_blank" rel="noopener">Usunięcie konta</a> —
          usuniemy ją ręcznie.
        </p>
        <button className={przycisk} onClick={() => window.location.reload()}>Rozumiem</button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-300">
        Masz zapisane wpisy o zdrowiu. Kopię w chmurze (jeśli korzystasz z logowania Google) usuniemy
        automatycznie. Co zrobić z wpisami na tym urządzeniu?
      </p>
      <button className={przycisk} onClick={() => zakoncz('usuniete')} disabled={trwa}>
        {trwa ? 'Chwila…' : 'Usuń je z tego urządzenia'}
      </button>
      <button className={przycisk} onClick={() => zakoncz('zachowane')} disabled={trwa}>
        Zostaw je na tym urządzeniu
        <span className="block text-[11px] font-normal text-slate-400">
          tylko do wglądu; nowych wpisów nie zapiszemy ani nie wyślemy do chmury
        </span>
      </button>
      {onAnuluj && (
        <button className="w-full min-h-11 text-xs text-slate-400 hover:text-slate-200 underline" onClick={onAnuluj} disabled={trwa}>
          Anuluj
        </button>
      )}
    </div>
  );
}

/**
 * Pełnoekranowa prośba o zgodę. Pokazywana przed pierwszym wpisem: nowym użytkownikom,
 * obecnym przy pierwszym uruchomieniu po aktualizacji i wszystkim po zmianie WERSJA_ZGODY.
 * `wymuszony` = brak decyzji dla aktualnej wersji; inaczej otwarty z banera i można go zamknąć.
 */
export function EkranZgody({ wymuszony, onZamknij }: { wymuszony: boolean; onZamknij: () => void }) {
  const [krok, setKrok] = useState<'tresc' | 'wpisy'>('tresc');

  const zgadzam = () => {
    zapiszDecyzje('udzielona');
    onZamknij();
  };

  const nieZgadzam = () => {
    if (!wymuszony) {
      onZamknij(); // otwarty z banera — nic się nie zmienia
      return;
    }
    if (maZapisaneDaneZdrowia()) {
      setKrok('wpisy');
    } else {
      zapiszDecyzje('odmowa', 'brak');
      onZamknij();
    }
  };

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-50 flex justify-center overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="zgoda-tytul"
        className="w-full max-w-md px-5 pb-8 pt-[max(2rem,env(safe-area-inset-top))] space-y-5"
      >
        <div className="flex items-center gap-3">
          <div className="p-2 bg-slate-900 border border-cyan-900/60 rounded-lg">
            <ShieldCheck className="w-6 h-6 text-cyan-400" />
          </div>
          <h1 id="zgoda-tytul" className="text-lg font-bold text-slate-100">Twoje dane o zdrowiu</h1>
        </div>

        {krok === 'wpisy' ? (
          <WyborWpisow status="odmowa" onAnuluj={() => setKrok('tresc')} />
        ) : (
          <>
            <div className="cyber-panel p-4 space-y-3 text-sm text-slate-300 leading-relaxed">
              <p>
                Część wpisów w aplikacji to <strong className="text-slate-100">dane dotyczące zdrowia</strong> w
                rozumieniu art. 9 RODO:
              </p>
              <ul className="list-disc pl-5 space-y-1">
                <li>nawyki z listy CRON, poziom energii i jakość snu (1–10), kroki, nawodnienie,</li>
                <li>tętno spoczynkowe, saturacja (SpO2) i objawy z modułu INCIDENT.</li>
              </ul>
              <p>
                <strong className="text-slate-100">Gdzie trafiają.</strong> Domyślnie wyłącznie na to urządzenie
                (nie mamy do nich dostępu). Jeśli zalogujesz się kontem Google, kopia listy CRON (nawyki, energia,
                sen, kroki, nawodnienie) jest zapisywana na Twoim koncie w chmurze Google Firebase (dane mogą być
                przekazywane do USA na zasadach z Polityki Prywatności). Tętno, saturacja i objawy nigdy nie
                opuszczają urządzenia.
              </p>
              <p>
                <strong className="text-slate-100">Kto je widzi.</strong> Tylko Ty. Jeśli kod dostępu otrzymałeś od
                pracodawcy, pracodawca nie ma dostępu do Twoich wpisów — ani pojedynczych, ani zbiorczych.
              </p>
              <p>
                <strong className="text-slate-100">Dobrowolność i wycofanie.</strong> Zgoda jest dobrowolna. Bez niej
                treści i poradniki działają dalej, ale wpisy o zdrowiu nie będą zapisywane. Zgodę wycofasz w każdej
                chwili w zakładce Cloud &amp; Alerts — kopia danych o zdrowiu w chmurze zostanie wtedy automatycznie
                usunięta, a dla wpisów na urządzeniu wybierzesz, czy je usunąć, czy zostawić do wglądu. Wycofanie
                zgody nie wpływa na zgodność z prawem przetwarzania przed jej wycofaniem.
              </p>
              <p>
                <strong className="text-slate-100">Administrator:</strong> Wszystkokolwiek sp. z o.o.,
                ul. Modlińska 129A/35, 03-186 Warszawa, kontakt:{' '}
                <a className="text-cyan-400 underline" href="mailto:biuro@wszystkokolwiek.pl">biuro@wszystkokolwiek.pl</a>.
                Szczegóły w{' '}
                <a className="text-cyan-400 underline" href="/prywatnosc.html" target="_blank" rel="noopener">
                  Polityce Prywatności
                </a>.
              </p>
            </div>

            <p className="text-sm text-slate-100 font-medium border-l-2 border-cyan-500 pl-3">
              Wyrażam wyraźną zgodę na przetwarzanie moich danych dotyczących zdrowia wpisywanych w aplikacji
              przez Wszystkokolwiek sp. z o.o. w celu ich zapisywania i wyświetlania mi w aplikacji, w tym
              synchronizacji w chmurze po zalogowaniu kontem Google (art. 9 ust. 2 lit. a RODO).
            </p>

            <div className="grid grid-cols-2 gap-3">
              <button className={przycisk} onClick={nieZgadzam}>Nie zgadzam się</button>
              <button className={przycisk} onClick={zgadzam}>Zgadzam się</button>
            </div>

            <p className="text-[10px] text-slate-600 font-mono text-center">
              Wersja treści zgody: {WERSJA_ZGODY}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

/** Baner nad modułem, gdy zapis wpisów o zdrowiu jest wyłączony (brak zgody). */
export function BanerBrakuZgody() {
  return (
    <div className="flex items-start gap-3 p-3 rounded-lg border border-amber-800/50 bg-amber-950/20">
      <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
      <div className="flex-1 space-y-2">
        <p className="text-xs text-amber-100 leading-relaxed">
          Zapisywanie wpisów o zdrowiu jest wyłączone, bo nie wyraziłeś zgody. Możesz przeglądać
          moduł, ale nic nie zostanie zapisane.
        </p>
        <button
          onClick={otworzEkranZgody}
          className="min-h-11 px-3 text-xs font-bold rounded border border-amber-700 text-amber-200 hover:bg-amber-900/30"
        >
          Włącz zapis
        </button>
      </div>
    </div>
  );
}

/** Sekcja „Dane o zdrowiu” w ustawieniach: stan zgody, wycofanie, usunięcie wpisów. */
export function UstawieniaZgody() {
  const { zgoda, maZgode } = useZgoda();
  const [wycofuje, setWycofuje] = useState(false);
  const [usuwa, setUsuwa] = useState(false);

  return (
    <div>
      <h3 className="text-xs font-bold font-mono tracking-widest text-slate-400 uppercase mb-3 border-b border-slate-800 pb-2">
        Dane o zdrowiu (zgoda)
      </h3>
      <div className="p-4 bg-slate-900/50 border border-slate-800 rounded-lg space-y-3">
        {maZgode && zgoda ? (
          <p className="text-xs text-slate-300 leading-relaxed">
            <span className="text-emerald-400 font-bold">Zgoda udzielona</span> {formatujDate(zgoda.data)}
            {' '}(wersja {zgoda.wersja}). Wpisy o zdrowiu zapisujemy na tym urządzeniu, a po zalogowaniu
            kopię listy CRON także w chmurze.
          </p>
        ) : (
          <p className="text-xs text-slate-300 leading-relaxed">
            <span className="text-amber-400 font-bold">Brak zgody.</span> Wpisy o zdrowiu nie są zapisywane
            ani wysyłane do chmury.
            {chmuraDoUsuniecia() && !auth.currentUser && ' Kopię wpisów w chmurze usuniemy przy najbliższym zalogowaniu kontem Google albo od razu, gdy napiszesz na biuro@wszystkokolwiek.pl.'}
          </p>
        )}

        {wycofuje ? (
          <WyborWpisow status="wycofana" onAnuluj={() => setWycofuje(false)} />
        ) : usuwa ? (
          <WyborUsunieciaBezZgody onAnuluj={() => setUsuwa(false)} />
        ) : maZgode ? (
          <button
            className={przycisk}
            onClick={() => (maZapisaneDaneZdrowia() ? setWycofuje(true) : zapiszDecyzje('wycofana', 'brak'))}
          >
            Wycofaj zgodę
          </button>
        ) : (
          <div className="space-y-2">
            <button className={przycisk} onClick={otworzEkranZgody}>Wyraź zgodę</button>
            {maZapisaneDaneZdrowia() && (
              <button className={przycisk} onClick={() => setUsuwa(true)}>Usuń zapisane wcześniej wpisy</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Usunięcie wpisów zostawionych do wglądu po odmowie / wycofaniu zgody. */
function WyborUsunieciaBezZgody({ onAnuluj }: { onAnuluj: () => void }) {
  const [trwa, setTrwa] = useState(false);
  const [bladChmury, setBladChmury] = useState(false);

  const usun = async () => {
    setTrwa(true);
    const wynik = await usunDaneZdrowiaZChmury();
    usunLokalneDaneZdrowia();
    if (wynik === 'blad') {
      setBladChmury(true);
      setTrwa(false);
      return;
    }
    window.location.reload();
  };

  if (bladChmury) {
    return (
      <p className="text-xs text-amber-300" role="alert">
        Wpisy na urządzeniu usunięte, kopii w chmurze nie udało się usunąć. Napisz na{' '}
        <a className="underline" href="mailto:biuro@wszystkokolwiek.pl">biuro@wszystkokolwiek.pl</a>.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-300">
        Usuniemy wpisy o zdrowiu z tego urządzenia, a jeśli jesteś zalogowany — także kopię w chmurze.
        Tego nie da się cofnąć.
      </p>
      <button className={przycisk} onClick={usun} disabled={trwa}>{trwa ? 'Usuwam…' : 'Tak, usuń wpisy'}</button>
      <button className="w-full min-h-11 text-xs text-slate-400 hover:text-slate-200 underline" onClick={onAnuluj} disabled={trwa}>
        Anuluj
      </button>
    </div>
  );
}
