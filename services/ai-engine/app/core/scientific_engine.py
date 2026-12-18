from typing import Any, Dict, List, Optional


def _evaluate_numeric(value: float, ref: Dict[str, Any]) -> Dict[str, Any]:
    min_val = ref.get("min_value")
    max_val = ref.get("max_value")
    crit_min = ref.get("critical_min")
    crit_max = ref.get("critical_max")

    if crit_min is not None and value < crit_min:
        return {"status": "CRITICAL_LOW", "out_of_range": True, "critical": True}
    if crit_max is not None and value > crit_max:
        return {"status": "CRITICAL_HIGH", "out_of_range": True, "critical": True}
    if min_val is not None and value < min_val:
        return {"status": "LOW", "out_of_range": True, "critical": False}
    if max_val is not None and value > max_val:
        return {"status": "HIGH", "out_of_range": True, "critical": False}
    return {"status": "WITHIN_RANGE", "out_of_range": False, "critical": False}


def analyze_sample_deterministically(
    sample: Dict[str, Any],
    results: List[Dict[str, Any]],
    historical_results: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    100% deterministic scientific evaluation engine.
    Never relies on generative AI for numeric comparison, reference thresholds, or safety decisions.
    """
    discipline = sample.get("discipline", "GENERAL_MULTI")
    findings: List[Dict[str, Any]] = []
    missing_or_questionable_flags: List[str] = []
    methodology_warnings: List[str] = []
    requires_professional_approval = False

    if not results:
        missing_or_questionable_flags.append(
            "NO_ANALYTICAL_RESULTS: Sample has no entered test results yet."
        )
        requires_professional_approval = True

    # Build lookup of historical results by parameter_code for deterministic trend comparison
    hist_by_param: Dict[str, List[Dict[str, Any]]] = {}
    for hs in historical_results or []:
        for hr in hs.get("results", []):
            code = hr.get("parameter_code")
            if code:
                hist_by_param.setdefault(code, []).append(
                    {
                        "sample_number": hs.get("sample_number"),
                        "received_at": hs.get("received_at"),
                        "numeric_value": hr.get("numeric_value"),
                        "unit": hr.get("unit"),
                        "method_used": hr.get("method_used"),
                    }
                )

    for r in results:
        p_code = r.get("parameter_code", "UNKNOWN")
        p_name = r.get("parameter_name", p_code)
        num_val = r.get("numeric_value")
        qual_val = r.get("qualitative_value")
        unit = r.get("unit", "")
        method_used = r.get("method_used", "UNSPECIFIED")
        uncertainty = r.get("uncertainty_value")
        val_status = r.get("validation_status", "PENDING")
        ref = r.get("reference_range")

        if val_status != "APPROVED":
            requires_professional_approval = True

        if num_val is None and not qual_val:
            missing_or_questionable_flags.append(f"{p_name}: missing measured value.")
            findings.append(
                {
                    "parameter_code": p_code,
                    "parameter_name": p_name,
                    "measured_value": None,
                    "unit": unit,
                    "method_used": method_used,
                    "uncertainty": uncertainty,
                    "reference_range": "N/A",
                    "reference_source": "None",
                    "reference_version": "N/A",
                    "status": "MISSING_DATA",
                    "interpretation": f"Measurement missing for {p_name}; repeat or verify analytical entry.",
                    "confidence": 0.0,
                    "requires_professional_approval": True,
                }
            )
            continue

        if not ref:
            missing_or_questionable_flags.append(
                f"{p_name}: no active validated reference range configured for method {method_used}."
            )
            requires_professional_approval = True
            findings.append(
                {
                    "parameter_code": p_code,
                    "parameter_name": p_name,
                    "measured_value": num_val if num_val is not None else qual_val,
                    "unit": unit,
                    "method_used": method_used,
                    "uncertainty": uncertainty,
                    "reference_range": "NO_VALIDATED_RANGE",
                    "reference_source": "Not Configured",
                    "reference_version": "N/A",
                    "status": "NO_REFERENCE_RANGE",
                    "interpretation": f"{p_name} measured at {num_val if num_val is not None else qual_val} {unit}. Cannot classify automatically without a validated reference range.",
                    "confidence": 0.55,
                    "requires_professional_approval": True,
                }
            )
            continue

        ref_method = ref.get("method_code", method_used)
        if ref_method and method_used and ref_method != method_used:
            methodology_warnings.append(
                f"Methodology mismatch on {p_name}: result used '{method_used}' while reference range specifies '{ref_method}'. Direct comparison is restricted."
            )
            requires_professional_approval = True

        # Numeric vs Qualitative deterministic comparison
        if num_val is not None:
            eval_res = _evaluate_numeric(float(num_val), ref)
            ref_range_str = f"{ref.get('min_value', '-')} to {ref.get('max_value', '-')} {unit}"
            status = eval_res["status"]
            if eval_res["out_of_range"] or eval_res["critical"]:
                requires_professional_approval = True
            if status == "WITHIN_RANGE":
                interp = f"{p_name} ({num_val} {unit}) is within the validated reference range ({ref_range_str})."
            elif status == "LOW":
                interp = f"{p_name} ({num_val} {unit}) is BELOW the validated minimum ({ref.get('min_value')} {unit})."
            elif status == "HIGH":
                interp = f"{p_name} ({num_val} {unit}) EXCEEDS the validated maximum ({ref.get('max_value')} {unit})."
            elif status == "CRITICAL_LOW":
                interp = f"CRITICAL LOW: {p_name} ({num_val} {unit}) is below critical threshold ({ref.get('critical_min')} {unit})."
            else:
                interp = f"CRITICAL HIGH: {p_name} ({num_val} {unit}) exceeds critical threshold ({ref.get('critical_max')} {unit})."
        else:
            target = str(ref.get("qualitative_target") or "").strip()
            ref_range_str = target or "N/A"
            matches = str(qual_val).strip().lower() == target.lower() if target else False
            status = "WITHIN_RANGE" if matches else "DETECTED_NON_CONFORMING"
            if not matches:
                requires_professional_approval = True
                interp = f"NON-CONFORMING: {p_name} reported '{qual_val}' against target '{target}'."
            else:
                interp = f"{p_name} conforms to qualitative requirement ('{target}')."

        # Historical trend check (only when method and unit match!)
        historical_trend = None
        if num_val is not None and p_code in hist_by_param:
            prev = hist_by_param[p_code][0]
            if prev.get("method_used") != method_used or prev.get("unit") != unit:
                methodology_warnings.append(
                    f"Historical comparison blocked for {p_name}: previous sample {prev.get('sample_number')} used method '{prev.get('method_used')}' ({prev.get('unit')}) vs current '{method_used}' ({unit})."
                )
            elif prev.get("numeric_value") is not None:
                prev_val = float(prev["numeric_value"])
                delta = round(float(num_val) - prev_val, 4)
                pct = round((delta / prev_val) * 100, 2) if prev_val != 0 else None
                direction = "INCREASED" if delta > 0 else "DECREASED" if delta < 0 else "UNCHANGED"
                historical_trend = {
                    "previous_sample": prev.get("sample_number"),
                    "previous_value": prev_val,
                    "delta": delta,
                    "percent_change": pct,
                    "direction": direction,
                }

        confidence = 0.96 if (not methodology_warnings and val_status == "APPROVED") else 0.85
        findings.append(
            {
                "parameter_code": p_code,
                "parameter_name": p_name,
                "measured_value": num_val if num_val is not None else qual_val,
                "unit": unit,
                "method_used": method_used,
                "uncertainty": uncertainty,
                "reference_range": ref_range_str,
                "reference_source": ref.get("source_standard", "Validated Standard"),
                "reference_version": ref.get("source_version", "1.0"),
                "status": status,
                "interpretation": interp,
                "historical_trend": historical_trend,
                "confidence": confidence,
                "requires_professional_approval": True if discipline == "FOOD_SAFETY" else (val_status != "APPROVED" or status != "WITHIN_RANGE"),
            }
        )

    # Discipline-specific deterministic advisories (preliminary only — human approval required)
    preliminary_recommendations: List[str] = []
    if discipline == "SOIL_AGRI":
        ph_f = next((f for f in findings if "PH" in f["parameter_code"]), None)
        p_f = next((f for f in findings if f["parameter_code"].startswith("SOIL_P")), None)
        n_f = next((f for f in findings if f["parameter_code"].startswith("SOIL_N")), None)
        if ph_f and isinstance(ph_f["measured_value"], (int, float)):
            ph_v = float(ph_f["measured_value"])
            if ph_v < 5.2:
                preliminary_recommendations.append(
                    f"Soil acidity detected (pH {ph_v} CaCl2). Preliminary agronomist review: evaluate agricultural lime (calcitic or dolomitic depending on Ca:Mg ratio) prior to Maize/Soyabean planting."
                )
            elif 5.5 <= ph_v <= 6.8:
                preliminary_recommendations.append(
                    f"Soil pH ({ph_v} CaCl2) is favourable for Maize, Tobacco, Wheat, and Soyabean nutrient availability."
                )
        if p_f and p_f["status"] in ("LOW", "CRITICAL_LOW"):
            preliminary_recommendations.append(
                "Available Phosphorus is below reference threshold; consider basal phosphate supplementation subject to agronomist crop-target calibration."
            )
        if n_f and n_f["status"] in ("LOW", "CRITICAL_LOW"):
            preliminary_recommendations.append(
                "Available Nitrogen is below threshold; evaluate split top-dressing schedule for cereal crops."
            )
    elif discipline == "FOOD_SAFETY":
        requires_professional_approval = True
        preliminary_recommendations.append(
            "MANDATORY FOOD SAFETY CONTROL: Laboratory results and batch clearance require authorised Quality Manager / Senior Scientist sign-off. Never auto-release food products."
        )
    elif discipline == "ENVIRONMENTAL_WATER":
        out = [f for f in findings if f["status"] != "WITHIN_RANGE"]
        if out:
            preliminary_recommendations.append(
                "Water parameter deviation(s) detected against WHO/ZINWA standards. Escalate for immediate treatment verification and resampling."
            )

    return {
        "sample_number": sample.get("sample_number"),
        "discipline": discipline,
        "calculation_mode": "DETERMINISTIC_PYTHON_ENGINE",
        "parameter_findings": findings,
        "missing_or_questionable_flags": missing_or_questionable_flags,
        "methodology_warnings": methodology_warnings,
        "preliminary_recommendations": preliminary_recommendations,
        "requires_professional_approval": requires_professional_approval,
        "overall_confidence": 0.94 if not missing_or_questionable_flags and not methodology_warnings else 0.78,
    }
