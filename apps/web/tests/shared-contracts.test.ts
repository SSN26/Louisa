import { describe, expect, it } from "vitest";
import {
  LOUISA_LANGUAGES,
  UserRole,
  assertNvidiaOnlyConfig,
  getLanguageCapability,
  roleHasPermission,
} from "@louisa/shared";

describe("Louisa Frontend Shared Contracts", () => {
  it("verifies 13 RBAC roles and high-risk permission restrictions", () => {
    expect(Object.keys(UserRole).length).toBe(13);
    expect(roleHasPermission(UserRole.SENIOR_SCIENTIST, "test:final_approve")).toBe(true);
    expect(roleHasPermission(UserRole.CLIENT, "test:final_approve")).toBe(false);
    expect(roleHasPermission(UserRole.CEO_DIRECTOR, "ceo:view_dashboard")).toBe(true);
  });

  it("verifies Shona and Ndebele are truthfully flagged as Adapter-Assisted", () => {
    const sn = getLanguageCapability("sn");
    const nd = getLanguageCapability("nd");
    const en = getLanguageCapability("en");
    expect(sn.asrTier).toBe("ADAPTER_ASSISTED");
    expect(nd.asrTier).toBe("ADAPTER_ASSISTED");
    expect(en.asrTier).toBe("VERIFIED_NVIDIA_NIM");
    expect(LOUISA_LANGUAGES.length).toBeGreaterThanOrEqual(6);
  });

  it("blocks OpenAI URLs and models", () => {
    expect(() => assertNvidiaOnlyConfig("https://api.openai.com/v1", "nvidia/nemotron")).toThrow();
    expect(() => assertNvidiaOnlyConfig("https://integrate.api.nvidia.com/v1", "gpt-4o")).toThrow();
  });
});
