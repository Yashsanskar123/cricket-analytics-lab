import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import "./metric-provenance.css";
import { getMetricById, getMetricByLabel } from "./metricRegistry.js";

const MetricProvenanceContext = createContext(null);

export function MetricProvenanceProvider({ children }) {
  const [activeMetric, setActiveMetric] = useState(null);
  const openMetric = useCallback((metric) => setActiveMetric(metric || null), []);
  const closeMetric = useCallback(() => setActiveMetric(null), []);
  return (
    <MetricProvenanceContext.Provider value={{ openMetric }}>
      {children}
      <ProvenancePanel metric={activeMetric} onClose={closeMetric} />
    </MetricProvenanceContext.Provider>
  );
}

export function MetricInfo({ metric, metricId, label, onOpen }) {
  const context = useContext(MetricProvenanceContext);
  const resolved = metric && typeof metric === "object"
    ? metric
    : metricId
      ? getMetricById(metricId)
      : typeof metric === "string"
        ? getMetricById(metric)
        : getMetricByLabel(label);
  if (!resolved) return null;
  const open = onOpen || context?.openMetric;
  if (!open) return null;
  return (
    <button
      type="button"
      className="cal-metric-info"
      aria-label={`How ${resolved.label || "this metric"} is calculated`}
      title={`How ${resolved.label || "this metric"} is calculated`}
      onClick={() => open(resolved)}
    >
      <span aria-hidden="true">i</span>
    </button>
  );
}

export function ProvenancePanel({ metric, onClose }) {
  useEffect(() => {
    if (!metric) return undefined;
    const onKey = (event) => { if (event.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [metric, onClose]);

  if (!metric) return null;
  const rows = [
    ["Meaning", metric.meaning],
    ["Calculation", metric.calculation],
    ["Data source", metric.dataSource],
    ["Pipeline / model", metric.pipeline],
    ["Population", metric.population],
    ["Unit", metric.unit],
    ["Interpretation", metric.interpretation],
    ["Limitations", metric.limitations],
  ].filter(([, value]) => value);

  return (
    <div className="cal-provenance-backdrop" role="presentation" onMouseDown={(e) => {
      if (e.target === e.currentTarget) onClose?.();
    }}>
      <section className="cal-provenance-panel" role="dialog" aria-modal="true"
        aria-labelledby="cal-provenance-title">
        <header className="cal-provenance-head">
          <div>
            <p className="cal-provenance-eyebrow">METRIC METHODOLOGY</p>
            <h2 id="cal-provenance-title">{metric.label}</h2>
            {metric.kind && <span className={`cal-provenance-kind kind-${metric.kind}`}>{metric.kindLabel || metric.kind}</span>}
          </div>
          <button type="button" className="cal-provenance-close" onClick={onClose} aria-label="Close methodology">×</button>
        </header>
        <div className="cal-provenance-body">
          {metric.shortDefinition && <p className="cal-provenance-summary">{metric.shortDefinition}</p>}
          {rows.map(([label, value]) => (
            <section className="cal-provenance-row" key={label}>
              <h3>{label}</h3>
              <p>{value}</p>
            </section>
          ))}
          {metric.formula && <section className="cal-provenance-row">
            <h3>Formula / pseudocode</h3>
            <pre>{metric.formula}</pre>
          </section>}
          {metric.references?.length > 0 && <section className="cal-provenance-row">
            <h3>Technical references</h3>
            <ul>{metric.references.map((ref) => <li key={ref}>{ref}</li>)}</ul>
          </section>}
        </div>
      </section>
    </div>
  );
}

export function MethodKind({ kind, children }) {
  const labels = {
    observed: "Observed",
    derived: "Calculated",
    modelled: "Model estimate",
    simulated: "Scenario simulation",
    evaluation: "Model evaluation",
    contextual: "Historical context",
  };
  return <span className={`cal-method-kind kind-${kind || "derived"}`}>{children || labels[kind] || "Calculated"}</span>;
}
