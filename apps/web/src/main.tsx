import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { beginHydration, canHydrate } from "./lib/hydration";
import "./index.css";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element #root not found in index.html");
}

const app = (
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);

// Prerendered pages carry markup and a data-prerender marker naming the page.
// Hydrate only when that page is the one being shown. Otherwise (development,
// a fallback page from a preview server, a stale cache) clear the root and
// render from scratch.
if (
  rootElement.firstElementChild &&
  canHydrate(rootElement.dataset.prerender, window.location.pathname)
) {
  beginHydration();
  hydrateRoot(rootElement, app);
} else {
  rootElement.replaceChildren();
  createRoot(rootElement).render(app);
}