"use client";

import { MotionConfig } from "motion/react";
import { FluidProvider } from "@/lib/fluid-provider";
import { TooltipProvider } from "@/components/ui/tooltip";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <FluidProvider>
        <TooltipProvider>{children}</TooltipProvider>
      </FluidProvider>
    </MotionConfig>
  );
}
