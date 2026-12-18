"use client";

import React, { useEffect, useState } from "react";
import { apiFetch, CORE_API_URL, getToken } from "@/lib/api";
import { Badge, Button, Card } from "@/components/ui/primitives";

export default function ClientPortalPage() {
  const [data, setData] = useState<any>(null);
  const [sampleType, setSampleType] = useState("Maize Field Topsoil");
  const [discipline, setDiscipline] = useState("SOIL_AGRI");
  const [notes, setNotes] = useState("");

  const load = () => {
    apiFetch<any>("/api/v1/client-portal/overview")
      .then(setData)
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/client-portal/sample-requests", {
      method: "POST",
      body: JSON.stringify({
        sampleType,
        discipline,
        requestedTests: ["SOIL-COMP-01"],
        notes,
      }),
    });
    setNotes("");
    load();
  };

  const downloadPdf = async (reportId: string, filename: string) => {
    const token = getToken();
    const res = await fetch(`${CORE_API_URL}/api/v1/reports/${reportId}/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!data) return <div className="text-sm text-slate-600">Loading Client Portal...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Client & Customer Portal — {data.clientOrg?.name}
        </h2>
        <p className="text-sm text-slate-600">
          Submit sample requests, track analytical progress, download verified PDF certificates, and settle invoices.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Submit New Sample Request</h3>
          <form onSubmit={submitRequest} className="space-y-3 text-xs">
            <input
              value={sampleType}
              onChange={(e) => setSampleType(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <select
              value={discipline}
              onChange={(e) => setDiscipline(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="SOIL_AGRI">Soil & Agricultural</option>
              <option value="FOOD_SAFETY">Food Safety</option>
              <option value="ENVIRONMENTAL_WATER">Water & Environmental</option>
            </select>
            <textarea
              placeholder="Collection notes / additional tests..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <Button type="submit">Submit Request</Button>
          </form>
        </Card>

        <Card className="space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900">Approved Laboratory Reports</h3>
          {(data.reports || []).length === 0 ? (
            <p className="text-xs text-slate-500">No released reports available yet.</p>
          ) : (
            data.reports.map((r: any) => (
              <div key={r.id} className="flex items-center justify-between rounded border border-slate-200 p-2.5 text-xs">
                <span>{r.reportNumber} v{r.version} ({r.sample?.sampleNumber})</span>
                <Button variant="secondary" onClick={() => downloadPdf(r.id, `${r.reportNumber}.pdf`)}>
                  Download PDF
                </Button>
              </div>
            ))
          )}
        </Card>
      </div>

      <Card className="space-y-2.5">
        <h3 className="text-sm font-semibold text-slate-900">Invoices</h3>
        {(data.invoices || []).map((inv: any) => (
          <div key={inv.id} className="flex items-center justify-between rounded border border-slate-200 p-2.5 text-xs">
            <span>{inv.invoiceNumber} — ${inv.totalAmount} ({inv.status})</span>
            {inv.status !== "PAID" ? (
              <Button
                onClick={async () => {
                  await apiFetch(`/api/v1/client-portal/invoices/${inv.id}/pay-sandbox`, {
                    method: "POST",
                    body: JSON.stringify({ provider: "ECOCASH_SANDBOX" }),
                  });
                  load();
                }}
              >
                Pay via EcoCash Sandbox
              </Button>
            ) : (
              <Badge tone="emerald">PAID</Badge>
            )}
          </div>
        ))}
      </Card>
    </div>
  );
}
