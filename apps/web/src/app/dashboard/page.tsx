import type { Metadata } from "next";
import { DashboardWorkspaceClient } from "@/components/dashboard/DashboardWorkspaceClient";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function DashboardPage() {
  return <DashboardWorkspaceClient />;
}
