import { useSyncExternalStore } from 'react';

// O evento dispara uma única vez, por isso é capturado fora dos componentes
// (assim não se perde ao trocar de rota).
let prompt = null;
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((f) => f());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  prompt = e;
  avisar();
});

const assinar = (f) => {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
};

export function useInstalarPWA() {
  const disponivel = useSyncExternalStore(assinar, () => prompt !== null);

  async function instalar() {
    if (!prompt) return;
    prompt.prompt();
    await prompt.userChoice;
    prompt = null;
    avisar();
  }

  return { disponivel, instalar };
}
