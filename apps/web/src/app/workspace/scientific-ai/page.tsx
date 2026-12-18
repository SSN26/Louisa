"use client";

import React, { useEffect, useState } from "react";
import { apiFetch, aiFetch } from "@/lib/api";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { Cpu, FileCheck2, ShieldCheck } from "lucide-react";

export default function ScientificAiPage() {
  const [samples, setSamples] = useState<any[]>([]);
  const [capabilities, setCapabilities] = useState<any>(null);
  const [selectedSampleId, setSelectedSampleId] = useState("");
  const [interpretation, setInterpretation] = useState<any>(null);
  const [logId, setLogId] = useState<string | null>(null);
  const [ragQuery, setRagQuery] = useState("Explain soil CaCl2 pH vs water pH SOP requirements.");
  const [ragResult, setRagResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch<any>("/api/v1/lims/samples")
      .then((res) => {
        setSamples(res.samples || []);
        if (res.samples?.[0]?.id) setSelectedSampleId(res.samples[0].id);
      })
      .catch(() => {});
    aiFetch<any>("/api/ai/capabilities")
      .then(setCapabilities)
      .catch(() => {});
  }, []);

  const runInterpretation = async () => {
    if (!selectedSampleId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<any>(`/api/v1/ai/interpret/sample/${selectedSampleId}`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setInterpretation(res.interpretation);
      setLogId(res.logId);
    } catch (e: any) {
      setError(e?.message);
    } finally {
      setLoading(false);
    }
  };

  const approveInterpretation = async () => {
    if (!logId) return;
    try {
      await apiFetch(`/api/v1/ai/interpretations/${logId}/approve`, { method: "POST" });
      alert("AI interpretation approved and audited.");
    } catch (e: any) {
      setError(e?.message);
    }
  };

  const runRagQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<any>("/api/v1/ai/assistant/query", {
        method: "POST",
        body: JSON.stringify({ query: ragQuery }),
      });
      setRagResult(res);
    } catch (e: any) {
      setError(e?.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            NVIDIA Scientific Intelligence Engine & SOP RAG Assistant
          </h2>
          <p className="text-sm text-slate-600">
            Deterministic reference-range calculations paired with NVIDIA Nemotron NIM & NeMo Guardrails.
          </p>
        </div>
        {capabilities && (
          <Badge tone="emerald">
            <ShieldCheck className="h-3.5 w-3.5" />
            {capabilities.nvidia?.provider} · LLM:{" "}
            {capabilities.nvidia?.nim_llm_configured ? capabilities.nvidia.llm_model : "Deterministic Fallback Ready"}
          </Badge>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Cpu className="h-4 w-4 text-teal-700" />
            Sample Deterministic Scientific Analysis
          </h3>
          <div className="flex gap-2">
            <select
              value={selectedSampleId}
              onChange={(e) => setSelectedSampleId(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {samples.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sampleNumber} — {s.sampleType} ({s.discipline})
                </option>
              ))}
            </select>
            <Button onClick={runInterpretation} disabled={loading || !selectedSampleId}>
              Analyse Sample
            </Button>
          </div>

          {interpretation && (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone="teal">{interpretation.calculation_mode}</Badge>
                <Badge tone="indigo">Confidence: {(interpretation.overall_confidence * 100).toFixed(0)}%</Badge>
              </div>
              <p className="whitespace-pre-wrap text-slate-800">{interpretation.narrative}</p>

              {(interpretation.parameter_findings || []).map((f: any) => (
                <div key={f.parameter_code} className="rounded border border-slate-200 bg-white p-2.5">
                  <p className="font-semibold text-slate-900">
                    {f.parameter_name}: {f.measured_value} {f.unit} ({f.status})
                  </p>
                  <p className="text-slate-600">
                    Range: {f.reference_range} · Source: {f.reference_source} v{f.reference_version}
                  </p>
                  <p className="text-slate-700">{f.interpretation}</p>
                </div>
              ))}

              {logId && (
                <Button variant="secondary" onClick={approveInterpretation}>
                  <FileCheck2 className="h-3.5 w-3.5" />
                  Approve AI Interpretation (Authorised Scientist)
                </Button>
              )}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            SOP & Scientific Knowledge RAG Assistant
          </h3>
          <form onSubmit={runRagQuery} className="flex gap-2">
            <input
              value={ragQuery}
              onChange={(e) => setRagQuery(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <Button type="submit" disabled={loading}>Ask RAG</Button>
          </form>

          {ragResult && (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
              <p className="whitespace-pre-wrap text-slate-800">{ragResult.answer}</p>
              {ragResult.epistemic_breakdown && (
                <div className="space-y-1 rounded border border-slate-200 bg-white p-2.5">
                  <p className="font-semibold text-slate-700">Epistemic Separation:</p>
                  <p><strong>Verified Facts:</strong> {(ragResult.epistemic_breakdown.verified_facts || []).join(" ")}</p>
                  <p><strong>Calculated Results:</strong> {(ragResult.epistemic_breakdown.calculated_results || []).join(" ") || "N/A"}</p>
                  <p><strong>Professional Recommendations:</strong> {(ragResult.epistemic_breakdown.professional_recommendations || []).join(" ")}</p>
                </div>
              )}
              {(ragResult.citations || []).length > 0 && (
                <div>
                  <p className="font-semibold text-slate-700">Document Citations:</p>
                  {ragResult.citations.map((c: any, idx: number) => (
                    <p key={idx} className="text-slate-600">
                      • {c.doc_code} ({c.doc_version}) — {c.doc_title} [{c.section_title}]
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
