"use client";

import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { Badge, Button, Card } from "@/components/ui/primitives";

export default function SpecialisedModulesPage() {
  const [samples, setSamples] = useState<any[]>([]);
  const [biotech, setBiotech] = useState<{ projects: any[]; materials: any[] }>({
    projects: [],
    materials: [],
  });
  const [projectCode, setProjectCode] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const [sRes, bRes] = await Promise.all([
      apiFetch<any>("/api/v1/lims/samples").catch(() => ({ samples: [] })),
      apiFetch<any>("/api/v1/lims/biotech/projects").catch(() => ({ projects: [], materials: [] })),
    ]);
    setSamples(sRes.samples || []);
    setBiotech({ projects: bRes.projects || [], materials: bRes.materials || [] });
  };

  useEffect(() => {
    load();
  }, []);

  const createProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    await apiFetch("/api/v1/lims/biotech/projects", {
      method: "POST",
      body: JSON.stringify({ projectCode, title: projectTitle, biosafetyLevel: "BSL-2" }),
    });
    setProjectCode("");
    setProjectTitle("");
    setMsg("Biotechnology research project created.");
    load();
  };

  const soilSamples = samples.filter((s) => s.discipline === "SOIL_AGRI");
  const foodSamples = samples.filter((s) => s.discipline === "FOOD_SAFETY");
  const waterSamples = samples.filter((s) => s.discipline === "ENVIRONMENTAL_WATER");

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Specialised Laboratory Modules</h2>
        <p className="text-sm text-slate-600">
          Soil & Agricultural Fertility · Food Safety Batch Control · Environmental & Water · Biotechnology Research
        </p>
      </div>

      {msg && <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{msg}</div>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">A. Soil & Agricultural Laboratory</h3>
            <Badge tone="teal">{soilSamples.length} Soil Sample(s)</Badge>
          </div>
          <p className="text-xs text-slate-600">
            Supports pH (CaCl2), N, P, K, Ca, Mg, S, Organic Matter, EC, CEC, USDA Soil Texture Triangle, and Zimbabwe agro-ecological crop suitability.
          </p>
          {soilSamples.map((s) => (
            <div key={s.id} className="rounded border border-slate-200 p-2.5 text-xs">
              <strong>{s.sampleNumber}</strong> — {s.soilProfile?.farmName || s.sourceLocation || "Field Sample"} · Texture:{" "}
              {s.soilProfile?.textureClass || "Pending particle-size entry"}
            </div>
          ))}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">B. Food Safety & Microbiology</h3>
            <Badge tone="amber">{foodSamples.length} Food Batch(es)</Badge>
          </div>
          <p className="text-xs text-slate-600">
            Pathogen testing, chemical residues, nutritional/moisture/pH/allergen/shelf-life batches. Enforces mandatory human approval before safety clearance.
          </p>
          {foodSamples.map((s) => (
            <div key={s.id} className="rounded border border-slate-200 p-2.5 text-xs">
              <strong>{s.sampleNumber}</strong> — {s.foodBatch?.productName || s.sampleType} · Clearance:{" "}
              <Badge tone={s.foodBatch?.safetyClearanceStatus === "CLEARED_FOR_RELEASE" ? "emerald" : "amber"}>
                {s.foodBatch?.safetyClearanceStatus || "PENDING_REVIEW"}
              </Badge>
            </div>
          ))}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">C. Environmental & Water Laboratory</h3>
            <Badge tone="indigo">{waterSamples.length} Water Sample(s)</Badge>
          </div>
          <p className="text-xs text-slate-600">
            Drinking water (WHO / ZINWA / SAZ 560), wastewater (EMA limits), heavy metals, and borehole/watershed monitoring.
          </p>
          {waterSamples.map((s) => (
            <div key={s.id} className="rounded border border-slate-200 p-2.5 text-xs">
              <strong>{s.sampleNumber}</strong> — {s.waterPoint?.siteName || s.sampleType} ({s.waterPoint?.complianceStd || "WHO/ZINWA"})
            </div>
          ))}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">D. Biotechnology & Research Laboratory</h3>
            <Badge tone="teal">{biotech.projects.length} Project(s)</Badge>
          </div>
          <form onSubmit={createProject} className="flex gap-2">
            <input
              placeholder="Code (BIO-2026-01)"
              value={projectCode}
              onChange={(e) => setProjectCode(e.target.value)}
              required
              className="w-36 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              placeholder="Research project title"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              required
              className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <Button type="submit">Add</Button>
          </form>
          {biotech.projects.map((p) => (
            <div key={p.id} className="rounded border border-slate-200 p-2.5 text-xs">
              <strong>{p.projectCode}</strong> — {p.title} ({p.biosafetyLevel} · Protocol v{p.protocolVersion})
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
