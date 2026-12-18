import React from "react";
import { LouisaShell } from "@/components/shell/LouisaShell";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <LouisaShell>{children}</LouisaShell>;
}
