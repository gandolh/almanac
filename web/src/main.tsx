import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./styles/index.css";

import { App } from "./App";
import { refreshOnReturn } from "./data/occurrences";
import { registerWorker } from "./push/subscription";

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerWorker();
refreshOnReturn();
