import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import ClicPatternApp from "./app/clic-pattern-app";
import "./app/globals.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ClicPatternApp />
  </StrictMode>,
);
