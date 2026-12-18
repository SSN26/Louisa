"use client";

import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { Badge, Card } from "@/components/ui/primitives";

export default function EquipmentPage() {
  const [data, setData] = useState<{ equipment: any[]; reagents: any[] }>({
    equipment: [],
    reagents: [],
  });

  useEffect(() => {
    apiFetch<any>("/api/v1/lims/equipment")
      .then(setData)
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Laboratory Equipment, Calibration & Reagent Inventory
        </h2>
        <p className="text-sm text-slate-600">
          Instrument calibration schedules, utilisation metrics, service records, and reagent expiry monitoring.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Equipment Register</h3>
          {data.equipment.length === 0 ? (
            <p className="text-xs text-slate-500">No instruments registered yet.</p>
          ) : (
            data.equipment.map((eq) => (
              <div key={eq.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{eq.assetTag} · {eq.name}</span>
                  <Badge tone={eq.status === "OPERATIONAL" ? "emerald" : "red"}>{eq.status}</Badge>
                </div>
                <p className="mt-1 text-slate-500">
                  {eq.manufacturer} {eq.modelNumber} · Utilisation: {eq.utilizationPct}% · Next Calibration:{" "}
                  {eq.nextCalibrationAt ? eq.nextCalibrationAt.slice(0, 10) : "Unscheduled"}
                </p>
              </div>
            ))
          )}
        </Card>

        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Reagents & Consumables Expiry Monitor</h3>
          {data.reagents.length === 0 ? (
            <p className="text-xs text-slate-500">No reagents tracked yet.</p>
          ) : (
            data.reagents.map((r) => (
              <div key={r.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{r.sku} · {r.name}</span>
                  <Badge tone={r.quantityOnHand <= r.reorderLevel ? "amber" : "teal"}>
                    {r.quantityOnHand} {r.unit}
                  </Badge>
                </div>
                <p className="mt-1 text-slate-500">
                  Lot: {r.lotNumber} · Expires: {r.expiryDate.slice(0, 10)}
                </p>
              </div>
            ))
          )}
        </Card>
      </div>
    </div>
  );
}
