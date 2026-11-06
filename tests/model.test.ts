import { describe, expect, it } from 'vitest';
import {
  addDays,
  dateKey,
  dateSchema,
  monday,
  menuSchema,
  recipeSchema,
  scaledQuantity,
  filterRecipes,
  type Recipe,
} from '../src/shared/model';
describe('family recipe rules', () => {
  it('scales numeric amounts but leaves unquantified ingredients alone', () => {
    expect(scaledQuantity(200, 6, 4)).toBe('300');
    expect(scaledQuantity(1, 1, 3)).toBe('0,33');
    expect(scaledQuantity(null, 6, 4)).toBe('');
  });
  it('rejects invalid dates, including silent JS date normalization', () => {
    expect(dateSchema.safeParse('2026-02-29').success).toBe(false);
    expect(dateSchema.safeParse('2028-02-29').success).toBe(true);
    expect(dateSchema.safeParse('2026-13-01').success).toBe(false);
  });
  it('finds Monday across year boundaries and for Sundays', () => {
    expect(dateKey(monday(new Date(2027, 0, 3, 12)))).toBe('2026-12-28');
    expect(dateKey(addDays(monday(new Date(2026, 10, 5)), 6))).toBe(
      '2026-11-08',
    );
  });
  it('requires a recipe or an actual text meal', () => {
    const base = {
      date: '2026-11-05',
      meal: 'dinner',
      servings: 4,
      recipeId: null,
    };
    expect(menuSchema.safeParse({ ...base, text: '  ' }).success).toBe(false);
    expect(menuSchema.safeParse({ ...base, text: 'Leftovers' }).success).toBe(
      true,
    );
    expect(
      menuSchema.safeParse({ ...base, text: 'Leftovers', servings: 0 }).success,
    ).toBe(false);
  });
  it('rejects executable source links and incomplete recipes', () => {
    const recipe = {
      title: 'Soup',
      servings: 4,
      minutes: 30,
      emoji: '🍲',
      color: 'green',
      tags: [],
      ingredients: [{ name: 'Salt', quantity: null, unit: '' }],
      steps: ['Cook.'],
    };
    expect(recipeSchema.safeParse(recipe).success).toBe(true);
    expect(
      recipeSchema.safeParse({ ...recipe, source: 'javascript:alert(1)' })
        .success,
    ).toBe(false);
    expect(recipeSchema.safeParse({ ...recipe, ingredients: [] }).success).toBe(
      false,
    );
  });
});

describe('Ukrainian title search and filters', () => {
  const recipes: Recipe[] = [
    {
      id: 'soup',
      title: 'Томатний суп',
      description: 'З лимоном',
      favorite: true,
      tags: ['На щодень'],
      ingredients: [{ name: 'Томати', quantity: 1, unit: 'кг' }],
      steps: ['Зварити.'],
      servings: 4,
      minutes: 30,
      emoji: '🍲',
      color: 'green',
      source: '',
      version: 1,
      archived: false,
    },
    {
      id: 'pasta',
      title: 'Паста',
      description: 'Томатний соус',
      favorite: false,
      tags: ['Улюблені'],
      ingredients: [{ name: 'Лимон', quantity: 1, unit: '' }],
      steps: ['Зварити.'],
      servings: 4,
      minutes: 20,
      emoji: '🍝',
      color: 'peach',
      source: '',
      version: 1,
      archived: false,
    },
  ];
  it('matches Ukrainian titles without changing search into description or ingredient search', () => {
    expect(
      filterRecipes(recipes, 'ТОМАТНИЙ', { kind: 'all' }).map((r) => r.id),
    ).toEqual(['soup']);
    expect(filterRecipes(recipes, 'Лимон', { kind: 'all' })).toEqual([]);
  });
  it('combines title search with favorites and tags without treating tag names as filters', () => {
    expect(filterRecipes(recipes, 'Паста', { kind: 'favorites' })).toEqual([]);
    expect(
      filterRecipes(recipes, '', { kind: 'tag', tag: 'Улюблені' }).map(
        (r) => r.id,
      ),
    ).toEqual(['pasta']);
    expect(
      filterRecipes(recipes, 'суп', { kind: 'tag', tag: 'На щодень' }).map(
        (r) => r.id,
      ),
    ).toEqual(['soup']);
  });
});
