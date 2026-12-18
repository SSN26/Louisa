"use client";

import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { Badge, Button, Card } from "@/components/ui/primitives";

export default function QmsPage() {
  const [data, setData] = useState<any>(null);
  const [ncrTitle, setNcrTitle] = useState("");
  const [ncrDesc, setNcrDesc] = useState("");
  const [qcValue, setQcValue] = useState("7.02");

  const load = () => {
    apiFetch<any>("/api/v1/qms/overview")
      .then(setData)
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const submitQc = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/qms/qc-runs", {
      method: "POST",
      body: JSON.stringify({
        testCode: "SOIL_PH_CACL2",
        controlLot: "CRM-PH-7.00",
        measuredValue: Number(qcValue),
        targetMean: 7.0,
        targetSd: 0.05,
      }),
    });
    load();
  };

  const submitNcr = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/qms/ncrs", {
      method: "POST",
      body: JSON.stringify({
        title: ncrTitle,
        description: ncrDesc,
        severity: "MEDIUM",
        sourceModule: "QMS_LABORATORY",
      }),
    });
    setNcrTitle("");
    setNcrDesc("");
    load();
  };

  if (!data) return <div className="text-sm text-slate-600">Loading QMS workspace...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Quality Management System (Configurable ISO/IEC 17025)
        </h2>
        <p className="mt-1 rounded-lg border border-slate-200 bg-slate-100 p-2.5 text-xs text-slate-700">
          {data.complianceDisclaimer}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Internal Quality Control (Westgard 1-2s Z-Score)
          </h3>
          <form onSubmit={submitQc} className="flex gap-2">
            <input
              type="number"
              step="0.01"
              value={qcValue}
              onChange={(e) => setQcValue(e.target.value)}
              className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <Button type="submit">Log CRM 7.00 QC Run</Button>
          </form>
          <div className="space-y-1.5">
            {(data.qcRuns || []).map((q: any) => (
              <div key={q.id} className="flex items-center justify-between rounded border border-slate-200 p-2 text-xs">
                <span>{q.testCode} · Lot {q.controlLot}: {q.measuredValue} (Z={q.zScore})</span>
                <Badge tone={q.passed ? "emerald" : "red"}>{q.passed ? "PASS" : "FAIL"}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Non-Conformances (NCR) & CAPA
          </h3>
          <form onSubmit={submitNcr} className="space-y-2">
            <input
              placeholder="Non-conformance title"
              value={ncrTitle}
              onChange={(e) => setNcrTitle(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <input
              placeholder="Description & immediate containment"
              value={ncrDesc}
              onChange={(e) => setNcrDesc(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <Button type="submit">Raise NCR</Button>
          </form>
          {(data.ncrs || []).map((n: any) => (
            <div key={n.id} className="rounded border border-slate-200 p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">{n.ncrNumber} — {n.title}</span>
                <Badge tone="amber">{n.severity} · {n.status}</Badge>
              </div>
              <p className="mt-1 text-slate-600">{n.description}</p>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
