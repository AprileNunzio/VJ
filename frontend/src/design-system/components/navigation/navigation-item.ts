import type { IconNode } from "lucide";

export interface NavigationItem {
  readonly id: string;
  readonly label: string;
  readonly icon: IconNode;
}
