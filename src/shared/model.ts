import { t, locale, ukErrorMap } from './i18n';
import { z } from 'zod';
// Zod defaults also cover server-only fields and malformed numeric inputs.
z.setErrorMap(ukErrorMap);
export const ingredientSchema = z.object({
  name: z.string().trim().min(1).max(150),
  quantity: z.number().positive().max(100000).nullable(),
  unit: z.string().trim().max(30),
});
export const recipeSchema = z.object({
  title: z.string().trim().min(1, t('Give your recipe a name.')).max(120),
  description: z.string().trim().max(1000).default(''),
  servings: z.number().int().min(1).max(100),
  minutes: z.number().int().min(0).max(1440),
  emoji: z.enum(['🍝', '🥗', '🍲', '🥞', '🥘', '🥪', '🍰', '🍳', '🍜', '🥔']),
  color: z.enum(['peach', 'green', 'yellow', 'pink', 'blue', 'lavender']),
  tags: z.array(z.string().trim().min(1).max(30)).max(12),
  ingredients: z
    .array(ingredientSchema)
    .min(1, t('Add at least one ingredient.'))
    .max(100),
  steps: z
    .array(z.string().trim().min(1).max(2000))
    .min(1, t('Add at least one instruction.'))
    .max(60),
  source: z
    .string()
    .max(2000)
    .refine(
      (v) => !v || /^https?:\/\//i.test(v),
      t('Use an http or https link.'),
    )
    .default(''),
});
export type RecipeInput = z.infer<typeof recipeSchema>;
export type Recipe = RecipeInput & {
  id: string;
  favorite: boolean;
  archived: boolean;
  version: number;
};
export const mealSchema = z.enum(['breakfast', 'lunch', 'dinner']);
export type Meal = z.infer<typeof mealSchema>;
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const date = new Date(`${s}T12:00:00Z`);
    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === s
    );
  }, t('Choose a valid date.'));
export const menuSchema = z
  .object({
    date: dateSchema,
    meal: mealSchema,
    recipeId: z.string().max(100).nullable(),
    text: z.string().trim().max(200),
    servings: z.number().min(0.25).max(100),
  })
  .refine(
    (v) => Boolean(v.recipeId || v.text),
    t('Choose a recipe or write a meal.'),
  );
export type MenuInput = z.infer<typeof menuSchema>;
export type MenuEntry = MenuInput & {
  id: string;
  version: number;
  recipe: Recipe | null;
};
export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}
export function monday(date: Date): Date {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  return addDays(day, -((day.getDay() + 6) % 7));
}
export function scaledQuantity(
  quantity: number | null,
  servings: number,
  base: number,
): string {
  if (quantity === null) return '';
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(
    (quantity * servings) / base,
  );
}

export type RecipeFilter = { kind: 'all' | 'favorites' | 'tag'; tag?: string };
export function filterRecipes(
  recipes: Recipe[],
  query: string,
  filter: RecipeFilter,
): Recipe[] {
  return recipes.filter(
    (recipe) =>
      recipe.title.toLowerCase().includes(query.toLowerCase()) &&
      (filter.kind === 'all' ||
        (filter.kind === 'favorites'
          ? recipe.favorite
          : recipe.tags.includes(filter.tag ?? ''))),
  );
}
