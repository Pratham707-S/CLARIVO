export type ComponentStatus = "Planned" | "Researching" | "Designing" | "Implementing" | "Testing" | "Approved";

export interface RoadmapComponentItem {
  id: string;
  order: number;
  name: string;
  description: string;
  status: ComponentStatus;
  playgroundRoute?: string;
  animationReference?: string;
}

export type ViewportPreset = "desktop" | "tablet" | "mobile";
export type SurfaceTheme = "dark" | "light";
