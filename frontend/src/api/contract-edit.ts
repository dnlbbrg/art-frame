/** Reply of the edit commands, split from contract.ts. */
import type { RecipeV2 } from "../editor/recipe";

/** Reply of the edit commands: the stored recipe and its revision (0 before the first save). */
export interface EditReply {
  recipe: RecipeV2 | null;
  rev: number;
  /** Display name of whoever saved the recipe last, when Home Assistant knows the user. */
  updated_by_name?: string | null;
}
