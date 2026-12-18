import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from './context/AuthContext';

import "./assets/css/index.css";
import App from "./App.jsx";

import { TemaProvider } from "./context/TemaContext";
import { PerfilProvider } from "./context/PerfilContext";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <TemaProvider>
        <PerfilProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </PerfilProvider>
      </TemaProvider>
    </BrowserRouter>
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js");
  });
}
