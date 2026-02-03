import React from "react";
import ReactDOM from "react-dom/client";
import Header from "@/components/Header";
import StandaloneFlameGraph from "@/components/StandaloneFlameGraph";
import "./styles/index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <div className="min-h-screen bg-surface-primary">
      <Header />
      <div className="p-4">
        <StandaloneFlameGraph />
      </div>
    </div>
  </React.StrictMode>,
);
