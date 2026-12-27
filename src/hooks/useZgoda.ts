import { useEffect, useState } from 'react';
import { maZgode, nasluchujZmianZgody, odczytajZgode, wymagaDecyzji } from '../lib/zgoda';

/** Stan zgody na dane o zdrowiu, odświeżany po każdej decyzji (także w innej karcie). */
export function useZgoda() {
  const odczytaj = () => ({
    zgoda: odczytajZgode(),
    maZgode: maZgode(),
    wymagaDecyzji: wymagaDecyzji(),
  });
  const [stan, setStan] = useState(odczytaj);

  useEffect(() => nasluchujZmianZgody(() => setStan(odczytaj())), []);

  return stan;
}
