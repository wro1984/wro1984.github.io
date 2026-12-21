import { useInstalarPWA } from '../hooks/useInstalarPWA';

export default function InstalarBanner() {
  const { disponivel, instalar } = useInstalarPWA();
  if (!disponivel) return null;

  return (
    <div className="instalar">
      <span>Instale o HUB para acesso rápido na tela inicial.</span>
      <button type="button" onClick={instalar}>
        Instalar
      </button>
    </div>
  );
}
