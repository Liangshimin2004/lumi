import { create } from "zustand";
import { persist } from "zustand/middleware";
import { runSimulation } from "../engine/simulate";
import type { Decisions, Report } from "../engine/types";

const initialDecisions: Decisions = {
  marketId: null,
  skuId: null,
  supplierId: null,
  orderQty: 500,
  shippingMode: "air",
  priceLocal: null,
  adBudgetCNY: 5000,
  promo: false,
  returnPolicy: "standard",
};

interface SimStore {
  decisions: Decisions;
  step: number;
  report: Report | null;
  update: (patch: Partial<Decisions>) => void;
  goTo: (step: number) => void;
  next: () => void;
  prev: () => void;
  run: () => void;
  reset: () => void;
}

export const useSimulation = create<SimStore>()(
  persist(
    (set, get) => ({
      decisions: initialDecisions,
      step: 1,
      report: null,
      update: (patch) =>
        set((state) => ({
          decisions: { ...state.decisions, ...patch },
          report: null,
        })),
      goTo: (step) => set({ step: Math.min(4, Math.max(1, step)) }),
      next: () => set((state) => ({ step: Math.min(4, state.step + 1) })),
      prev: () => set((state) => ({ step: Math.max(1, state.step - 1) })),
      run: () => {
        const report = runSimulation(get().decisions);
        if (report) set({ report, step: 4 });
      },
      reset: () =>
        set({ decisions: initialDecisions, step: 1, report: null }),
    }),
    { name: "overseas-sim-v1" },
  ),
);
