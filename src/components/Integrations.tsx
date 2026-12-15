import { useState, useEffect, ChangeEvent } from 'react';
import { Share2, Cloud, CheckCircle2, Bell, BellOff } from 'lucide-react';
import { User } from 'firebase/auth';
import { googleSignIn, initAuth, logout } from '../lib/auth';
import { UstawieniaZgody } from './ZgodaDaneZdrowia';
import { useZgoda } from '../hooks/useZgoda';

export function Integrations() {
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [message, setMessage] = useState('');

  // Notifications state
  const [notifEnabled, setNotifEnabled] = useState(false);
  const [notifTime, setNotifTime] = useState('18:00');
  const [permissionState, setPermissionState] = useState<NotificationPermission>('default');
  const [notifError, setNotifError] = useState('');
  const [isSaved, setIsSaved] = useState(false);
  const { maZgode: zgodaUdzielona } = useZgoda();

  useEffect(() => {
    // Load notification settings
    const savedEnabled = localStorage.getItem('v2_notif_enabled') === 'true';
    const savedTime = localStorage.getItem('v2_notif_time') || '18:00';
    setNotifEnabled(savedEnabled);
    setNotifTime(savedTime);
    
    if ('Notification' in window) {
      setPermissionState(Notification.permission);
    }
  }, []);

  useEffect(() => {
    const unsub = initAuth(
      (u, token) => {
        setUser(u);
        setNeedsAuth(false);
      },
      () => {
        setUser(null);
        setNeedsAuth(true);
      }
    );
    return () => { if (unsub) unsub(); };
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setMessage('');
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err: any) {
      console.error('Login failed:', err);
      if (err?.code === 'auth/unauthorized-domain') {
        setMessage('Błąd: Ta domena (np. Vercel) nie jest autoryzowana. Dodaj ją w konsoli Firebase -> Authentication -> Settings -> Authorized domains.');
      } else if (err?.code !== 'auth/popup-closed-by-user') {
        setMessage('Błąd logowania: ' + (err?.message || 'Nieznany błąd'));
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleToggleNotif = async () => {
    try {
      setNotifError('');
      if (!notifEnabled) {
        if (!('Notification' in window)) {
          setNotifError('Brak obsługi powiadomień systemowych. Otrzymasz przypomnienia tylko wewnątrz aplikacji.');
        } else {
          let perm = Notification.permission;
          if (perm !== 'granted' && perm !== 'denied') {
            try {
              perm = await Notification.requestPermission();
              setPermissionState(perm);
            } catch (e) {
               console.error("Notif error", e);
            }
          }
          if (perm !== 'granted') {
             setNotifError('Powiadomienia systemowe zablokowane. Otrzymasz przypomnienia tylko wewnątrz aplikacji.');
          }
        }

        setNotifEnabled(true);
        localStorage.setItem('v2_notif_enabled', 'true');
      } else {
        setNotifEnabled(false);
        localStorage.setItem('v2_notif_enabled', 'false');
      }
    } catch (error) {
      console.error("Notif error:", error);
      setNotifEnabled(true);
      localStorage.setItem('v2_notif_enabled', 'true');
      setNotifError('Zablokowano. Otrzymasz przypomnienia wewnątrz aplikacji.');
    }
  };

  const handleTimeChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setNotifTime(val);
    localStorage.setItem('v2_notif_time', val);
    setIsSaved(false);
  };

  const handleSaveTime = () => {
    localStorage.setItem('v2_notif_time', notifTime);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  return (
    <div className="space-y-6 pb-8 animate-in fade-in duration-300">
      <div className="flex flex-col mb-4">
        <h2 className="text-xl font-bold tracking-tight text-slate-200">Cloud & Alerts</h2>
        <p className="text-sm text-slate-500 font-mono mt-1">Przypomnienia i kopie zapasowe</p>
      </div>

      <div className="cyber-panel p-5 space-y-6">
        {/* Sekcja Powiadomień */}
        <div>
           <h3 className="text-xs font-bold font-mono tracking-widest text-slate-400 uppercase mb-3 border-b border-slate-800 pb-2">Przypomnienia (CRON)</h3>
           <div className="p-4 bg-slate-900/50 border border-slate-800 rounded-lg">
              <div className="flex items-center justify-between gap-3 mb-4">
                 <div className="flex gap-3">
                   {notifEnabled ? <Bell className="w-5 h-5 text-cyan-400 mt-0.5 shrink-0" /> : <BellOff className="w-5 h-5 text-slate-600 mt-0.5 shrink-0" />}
                   <div>
                     <p className="text-sm font-bold text-slate-200 mb-1">Powiadomienie o zadaniach</p>
                     <p className="text-xs text-slate-500 leading-relaxed max-w-[200px]">
                       Przypomni Ci o odznaczeniu boxów w CRON o wybranej godzinie.
                     </p>
                   </div>
                 </div>
                 
                 <button
                    onClick={handleToggleNotif}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${notifEnabled ? 'bg-cyan-500' : 'bg-slate-700'}`}
                 >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${notifEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
                 </button>
              </div>
              
              {notifError && (
                 <div className="mt-2 mb-2 p-3 bg-red-950/50 border border-red-900/50 rounded flex items-start gap-2">
                   <div className="text-red-400 text-[11px] leading-relaxed">
                     <span className="font-bold">Uwaga:</span> {notifError}
                   </div>
                 </div>
              )}

              {notifEnabled && (
                <div className="mt-4 pt-4 border-t border-slate-800/50 flex flex-col gap-2">
                   <div className="flex justify-between items-center">
                     <span className="text-xs text-slate-400 font-mono">Godzina przypomnienia:</span>
                     <div className="flex items-center gap-2">
                       <input 
                         type="time" 
                         value={notifTime}
                         onChange={handleTimeChange}
                         className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-sm text-cyan-400 focus:outline-none focus:border-cyan-500 font-mono"
                       />
                       <button
                         onClick={handleSaveTime}
                         className={`px-3 py-1 text-xs font-bold rounded transition-colors ${
                           isSaved 
                             ? 'bg-emerald-500/20 text-emerald-400' 
                             : 'bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20'
                         }`}
                       >
                         {isSaved ? 'Zapisano!' : 'Zapisz'}
                       </button>
                     </div>
                   </div>
                   {permissionState === 'denied' && (
                     <p className="text-xs text-red-400 mt-2">Brak uprawnień. Zmień ustawienia w przeglądarce.</p>
                   )}
                 </div>
              )}
           </div>
        </div>

        <UstawieniaZgody />

        <div>
        <h3 className="text-xs font-bold font-mono tracking-widest text-slate-400 uppercase mb-3 border-b border-slate-800 pb-2">Synchronizacja z chmurą</h3>
        {!needsAuth && user ? (
          <div>
            <div className="flex items-center gap-3 mb-6 p-4 bg-slate-900/50 rounded-lg border border-slate-800">
              {user.photoURL ? (
                <img src={user.photoURL} alt="Avatar" className="w-10 h-10 rounded-full" />
              ) : (
                <div className="w-10 h-10 rounded-full bg-cyan-900/50 flex items-center justify-center">
                  <span className="text-cyan-500 font-bold">{user.email?.[0]?.toUpperCase()}</span>
                </div>
              )}
              <div className="flex-1">
                <p className="text-sm font-bold text-slate-200">{user.displayName || user.email}</p>
                <p className="text-xs text-slate-500 font-mono">Zalogowano pomyślnie</p>
              </div>
              <button 
                onClick={logout}
                className="text-xs text-slate-400 hover:text-red-400 p-2 transition-colors font-mono uppercase"
              >
                Wyloguj
              </button>
            </div>

            {zgodaUdzielona ? (
            <div className="p-4 bg-emerald-900/20 border border-emerald-800/50 rounded-lg">
               <div className="flex gap-3">
                 <Cloud className="w-5 h-5 text-emerald-500 mt-0.5 shrink-0" />
                 <div>
                   <p className="text-sm text-emerald-100 font-bold mb-1">Backup automatyczny</p>
                   <p className="text-xs text-emerald-400/80 leading-relaxed">
                     Twoje postępy są automatycznie zabezpieczane na Twoim własnym koncie w chmurze bez limitów.
                   </p>
                 </div>
               </div>
            </div>
            ) : (
            <div className="p-4 bg-amber-950/20 border border-amber-800/50 rounded-lg">
              <p className="text-xs text-amber-100 leading-relaxed">
                Jesteś zalogowany, ale bez zgody na dane o zdrowiu nie synchronizujemy listy CRON z chmurą.
                Samo logowanie nie jest zgodą — wyrazisz ją w sekcji „Dane o zdrowiu” powyżej.
              </p>
            </div>
            )}

            {message && (
              <div className="mt-4 p-3 bg-cyan-900/20 border border-cyan-800 rounded text-xs text-cyan-300 font-mono flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {message}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-8 space-y-6">
            <Share2 className="w-12 h-12 text-slate-600 mb-2" />
            <p className="text-sm text-slate-400 text-center px-4">
              Twoja przeglądarka blokuje dostęp do funkcji Google, dopóki nie zostaniesz zalogowany za pomocą konta Google.
            </p>
            {message && (
              <div className="p-3 bg-red-950/50 border border-red-900/50 rounded-lg text-xs text-red-400 text-center max-w-sm">
                {message}
              </div>
            )}
            <button 
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="gsi-material-button bg-white text-slate-900 rounded shadow py-2 px-4 flex items-center gap-3 hover:bg-slate-100 transition-colors"
            >
              <div className="gsi-material-button-icon">
                <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-5 h-5">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                  <path fill="none" d="M0 0h48v48H0z"></path>
                </svg>
              </div>
              <span className="font-medium text-sm">Sign in with Google</span>
            </button>
          </div>
        )}
        </div>
      </div>

      {/* Wymagane przy publikacji w sklepach: polityka prywatności oraz osobna
          ścieżka usunięcia konta i danych. */}
      <div className="flex items-center justify-center gap-2 pt-2 text-[11px] text-slate-500">
        <a
          href="/prywatnosc.html"
          target="_blank"
          rel="noopener"
          className="inline-flex items-center min-h-11 px-2 hover:text-slate-300 underline"
        >
          Polityka prywatności
        </a>
        <span aria-hidden="true">·</span>
        <a
          href="/usuniecie-konta.html"
          target="_blank"
          rel="noopener"
          className="inline-flex items-center min-h-11 px-2 hover:text-slate-300 underline"
        >
          Usunięcie konta
        </a>
      </div>
    </div>
  );
}
