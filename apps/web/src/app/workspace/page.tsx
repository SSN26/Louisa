"use client";

import React, { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { apiFetch, CORE_API_URL, getToken } from "@/lib/api";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { CheckCircle2, FileDown, FlaskConical, Plus, ShieldAlert } from "lucide-react";

export default function LimsWorkspacePage() {
  const [samples, setSamples] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [catalogue, setCatalogue] = useState<any[]>([]);
  const [selectedSample, setSelectedSample] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Registration form state
  const [clientOrgId, setClientOrgId] = useState("");
  const [discipline, setDiscipline] = useState("SOIL_AGRI");
  const [sampleType, setSampleType] = useState("Topsoil Composite 0-20cm");
  const [sourceLocation, setSourceLocation] = useState("Mazowe Block B");
  const [selectedTestIds, setSelectedTestIds] = useState<string[]>([]);

  // Result entry state
  const [allocId, setAllocId] = useState("");
  const [paramId, setParamId] = useState("");
  const [numericValue, setNumericValue] = useState("");
  const [qualitativeValue, setQualitativeValue] = useState("");
  const [methodUsed, setMethodUsed] = useState("ISO-10390-CACL2");

  const loadAll = async () => {
    try {
      const [sRes, cRes, catRes] = await Promise.all([
        apiFetch<any>("/api/v1/lims/samples"),
        apiFetch<any>("/api/v1/lims/clients"),
        apiFetch<any>("/api/v1/lims/catalogue"),
      ]);
      setSamples(sRes.samples || []);
      setClients(cRes.clients || []);
      setCatalogue(catRes.items || []);
      if (!clientOrgId && cRes.clients?.[0]?.id) {
        setClientOrgId(cRes.clients[0].id);
      }
      if (selectedSample) {
        const detail = await apiFetch<any>(`/api/v1/lims/samples/${selectedSample.id}`);
        setSelectedSample(detail.sample);
      }
    } catch (e: any) {
      setError(e?.message || "Failed to load LIMS data.");
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleRegisterSample = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<any>("/api/v1/lims/samples", {
        method: "POST",
        body: JSON.stringify({
          clientOrgId,
          discipline,
          sampleType,
          sourceLocation,
          collectedAt: new Date().toISOString(),
          testCatalogueItemIds: selectedTestIds,
        }),
      });
      setNotice(`Sample ${res.sample.sampleNumber} registered with barcode ${res.sample.barcodeValue}.`);
      await loadAll();
    } catch (e: any) {
      setError(e?.message);
    }
  };

  const handleAcceptance = async (sampleId: string, decision: "ACCEPTED" | "REJECTED") => {
    setError(null);
    try {
      await apiFetch(`/api/v1/lims/samples/${sampleId}/acceptance`, {
        method: "PATCH",
        body: JSON.stringify({
          decision,
          reason: decision === "REJECTED" ? "Container seal compromised on arrival" : undefined,
        }),
      });
      await loadAll();
    } catch (e: any) {
      setError(e?.message);
    }
  };

  const handleEnterResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSample) return;
    setError(null);
    try {
      await apiFetch("/api/v1/lims/results", {
        method: "POST",
        body: JSON.stringify({
          sampleId: selectedSample.id,
          testAllocationId: allocId,
          testParameterId: paramId,
          numericValue: numericValue ? Number(numericValue) : undefined,
          qualitativeValue: qualitativeValue || undefined,
          methodUsed,
        }),
      });
      setNumericValue("");
      setQualitativeValue("");
      setNotice("Result recorded and deterministically checked against validated reference ranges.");
      await loadAll();
    } catch (e: any) {
      setError(e?.message);
    }
  };

  const handleResultAction = async (resultId: string, action: "review" | "approve") => {
    setError(null);
    try {
      await apiFetch(`/api/v1/lims/results/${resultId}/${action}`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      await loadAll();
    } catch (e: any) {
      setError(e?.message);
    }
  };

  const handleGenerateReport = async (sampleId: string) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/reports/sample/${sampleId}`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setNotice("Laboratory report generated.");
      await loadAll();
    } catch (e: any) {
      setError(e?.message);
    }
  };

  const handleReleaseReport = async (reportId: string) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/reports/${reportId}/release`, { method: "POST" });
      setNotice("Report approved, locked as immutable, and client notified.");
      await loadAll();
    } catch (e: any) {
      setError(e?.message);
    }
  };

  const downloadPdf = async (reportId: string, filename: string) => {
    const token = getToken();
    const res = await fetch(`${CORE_API_URL}/api/v1/reports/${reportId}/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      setError("Unable to download PDF report.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Laboratory Information Management & Sample Workflow
          </h2>
          <p className="text-sm text-slate-600">
            Reception → Registration → Acceptance → Allocation → Testing → Technical Review → Approval → Immutable PDF Certificate
          </p>
        </div>
        <Badge tone="teal">
          <FlaskConical className="h-3.5 w-3.5" />
          {samples.length} Active Sample(s)
        </Badge>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Sample Registration */}
        <Card>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Plus className="h-4 w-4 text-teal-700" />
            Register New Sample
          </h3>
          <form onSubmit={handleRegisterSample} className="space-y-3 text-sm">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Client Organisation</label>
              <select
                value={clientOrgId}
                onChange={(e) => setClientOrgId(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Discipline</label>
              <select
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              >
                <option value="SOIL_AGRI">Soil & Agricultural</option>
                <option value="FOOD_SAFETY">Food Safety & Microbiology</option>
                <option value="ENVIRONMENTAL_WATER">Environmental & Water</option>
                <option value="BIOTECH_RESEARCH">Biotechnology & Research</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Sample Type</label>
              <input
                value={sampleType}
                onChange={(e) => setSampleType(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Source / Farm / Site</label>
              <input
                value={sourceLocation}
                onChange={(e) => setSourceLocation(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Allocate Tests</label>
              <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
                {catalogue.map((cat) => (
                  <label key={cat.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={selectedTestIds.includes(cat.id)}
                      onChange={(e) => {
                        setSelectedTestIds((prev) =>
                          e.target.checked ? [...prev, cat.id] : prev.filter((id) => id !== cat.id)
                        );
                      }}
                    />
                    <span>{cat.code} — {cat.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <Button type="submit" className="w-full">
              Register & Generate Barcode/QR
            </Button>
          </form>
        </Card>

        {/* Sample Register List */}
        <Card className="lg:col-span-2">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">
            Sample Tracking Register
          </h3>
          <div className="space-y-2.5">
            {samples.length === 0 ? (
              <p className="text-sm text-slate-500">
                No samples registered yet. Register a sample on the left to start the workflow.
              </p>
            ) : (
              samples.map((s) => (
                <div
                  key={s.id}
                  onClick={async () => {
                    const detail = await apiFetch<any>(`/api/v1/lims/samples/${s.id}`);
                    setSelectedSample(detail.sample);
                    if (detail.sample?.allocations?.[0]) {
                      setAllocId(detail.sample.allocations[0].id);
                    }
                  }}
                  className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-lg border p-3 transition ${
                    selectedSample?.id === s.id
                      ? "border-teal-600 bg-teal-50/40"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {s.sampleNumber} · {s.sampleType}
                    </p>
                    <p className="text-xs text-slate-500">
                      {s.clientOrg?.name} · {s.discipline} · Barcode: {s.barcodeValue}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={s.acceptanceStatus === "ACCEPTED" ? "emerald" : s.acceptanceStatus === "REJECTED" ? "red" : "amber"}>
                      {s.acceptanceStatus}
                    </Badge>
                    <Badge tone="indigo">{s.workflowStage}</Badge>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Selected Sample Detail Workspace */}
      {selectedSample && (
        <Card className="space-y-5 border-teal-200">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {selectedSample.sampleNumber} — {selectedSample.sampleType}
              </h3>
              <p className="text-xs text-slate-600">
                Client: {selectedSample.clientOrg?.name} · Storage: {selectedSample.storageLocation} · Stage: {selectedSample.workflowStage}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {selectedSample.acceptanceStatus === "PENDING" && (
                  <>
                    <Button onClick={() => handleAcceptance(selectedSample.id, "ACCEPTED")}>
                      Accept Sample
                    </Button>
                    <Button variant="danger" onClick={() => handleAcceptance(selectedSample.id, "REJECTED")}>
                      Reject Sample
                    </Button>
                  </>
                )}
                <Button variant="secondary" onClick={() => handleGenerateReport(selectedSample.id)}>
                  Generate Draft/Approved Report
                </Button>
              </div>
            </div>
            <div className="flex flex-col items-center rounded-lg border border-slate-200 bg-white p-2">
              <QRCodeSVG value={selectedSample.qrPayload} size={76} />
              <span className="mt-1 text-[10px] font-mono text-slate-500">
                {selectedSample.barcodeValue}
              </span>
            </div>
          </div>

          {/* Result Entry */}
          <form onSubmit={handleEnterResult} className="grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-5">
            <select
              value={allocId}
              onChange={(e) => setAllocId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">Select Allocation...</option>
              {(selectedSample.allocations || []).map((a: any) => (
                <option key={a.id} value={a.id}>
                  {a.catalogueItem?.code} ({a.status})
                </option>
              ))}
            </select>
            <select
              value={paramId}
              onChange={(e) => {
                const pid = e.target.value;
                setParamId(pid);
                const found = catalogue
                  .flatMap((c) => c.parameters || [])
                  .find((p: any) => p.id === pid);
                if (found) setMethodUsed(found.methodCode);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">Select Parameter...</option>
              {catalogue
                .flatMap((c) => c.parameters || [])
                .map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.unit})
                  </option>
                ))}
            </select>
            <input
              type="number"
              step="any"
              placeholder="Numeric value"
              value={numericValue}
              onChange={(e) => setNumericValue(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />
            <input
              placeholder="Qualitative (optional)"
              value={qualitativeValue}
              onChange={(e) => setQualitativeValue(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />
            <Button type="submit">Record Result</Button>
          </form>

          {/* Results Table & Approvals */}
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Analytical Results & Validation Chain
            </h4>
            <div className="space-y-2">
              {(selectedSample.results || []).map((r: any) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">
                      {r.parameter?.name}:{" "}
                      {r.numericValue !== null ? `${r.numericValue} ${r.unit}` : r.qualitativeValue}
                    </span>
                    <span className="ml-2 text-slate-500">Method: {r.methodUsed}</span>
                    {r.isCritical && (
                      <Badge tone="red">
                        <ShieldAlert className="h-3 w-3" /> Critical
                      </Badge>
                    )}
                    {r.isOutOfRange && !r.isCritical && <Badge tone="amber">Out of Range</Badge>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={r.validationStatus === "APPROVED" ? "emerald" : "slate"}>
                      {r.validationStatus}
                    </Badge>
                    {r.validationStatus === "ENTERED" && (
                      <Button variant="secondary" onClick={() => handleResultAction(r.id, "review")}>
                        Tech Review
                      </Button>
                    )}
                    {r.validationStatus === "TECHNICALLY_REVIEWED" && (
                      <Button onClick={() => handleResultAction(r.id, "approve")}>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Final Approve
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Reports */}
          {(selectedSample.reports || []).length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Generated Certificates & Reports
              </h4>
              <div className="space-y-2">
                {selectedSample.reports.map((rep: any) => (
                  <div
                    key={rep.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <div>
                      <span className="font-semibold">{rep.reportNumber} v{rep.version}</span>
                      <span className="ml-2 text-slate-500">Verify: {rep.verificationCode}</span>
                      <Badge tone={rep.isImmutable ? "emerald" : "amber"} >{rep.status}</Badge>
                    </div>
                    <div className="flex gap-2">
                      {!rep.isImmutable && (
                        <Button onClick={() => handleReleaseReport(rep.id)}>
                          Approve & Release Report
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        onClick={() => downloadPdf(rep.id, `${rep.reportNumber}-v${rep.version}.pdf`)}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        Download PDF
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
