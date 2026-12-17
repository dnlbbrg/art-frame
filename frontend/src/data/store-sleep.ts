/** The store's actions on sleep plans, split from store.ts (`Store.actions` spreads them in). */
import type { CommandMap } from "../api/contract";
import type { WallHost } from "./store-walls";

/** What the sleep plan actions need from the store: its transport, its state and the way to change it. */
export type SleepHost = Pick<WallHost, "api" | "state" | "set">;

export function sleepPlanActions(host: SleepHost) {
  return {
    /** Create or replace a sleep plan (admin); the answer names the rotations the plans leave no minute to run. */
    upsertSleepPlan: async (plan: CommandMap["artframe_studio/sleep/plan_upsert"]["req"]["plan"]) => {
      const saved = await host.api().call("artframe_studio/sleep/plan_upsert", { plan });
      const sleep = host.state().sleep;
      host.set({ sleep: { ...sleep, plans: sleep.plans.some((p) => p.id === saved.plan.id) ? sleep.plans.map((p) => (p.id === saved.plan.id ? saved.plan : p)) : [...sleep.plans, saved.plan] } });
      return saved;
    },
    /** The sleep figures as if the plan were stored (admin); nothing is stored. */
    previewSleepPlan: (plan: CommandMap["artframe_studio/sleep/plan_preview"]["req"]["plan"]) => host.api().call("artframe_studio/sleep/plan_preview", { plan }),
    deleteSleepPlan: async (planId: string) => {
      await host.api().call("artframe_studio/sleep/plan_delete", { plan_id: planId });
      const sleep = host.state().sleep;
      host.set({ sleep: { ...sleep, plans: sleep.plans.filter((p) => p.id !== planId) } });
    },
    setSleepPlanEnabled: async (planId: string, enabled: boolean) => {
      await host.api().call("artframe_studio/sleep/plan_enable", { plan_id: planId, enabled });
      const sleep = host.state().sleep;
      host.set({ sleep: { ...sleep, plans: sleep.plans.map((p) => (p.id === planId ? { ...p, enabled } : p)) } });
    },
  };
}
