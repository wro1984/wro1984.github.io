import { useState } from 'react';

export function AppIcone({ app }) {
  const [erroImg, setErroImg] = useState(false);
  const mostrarImagem = Boolean(app.imagem) && !erroImg;

  return (
    <span className={`app-ic${mostrarImagem ? ' com-img' : ''}`} aria-hidden="true">
      {mostrarImagem ? (
        <img
          src={app.imagem}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setErroImg(true)}
        />
      ) : (
        app.icone || '📱'
      )}
    </span>
  );
}