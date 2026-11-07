import type { Recipe } from '../../../shared/model';
import type { recipes } from '../../database/schema';
export type Row = Pick<
  typeof recipes.$inferSelect,
  'id' | 'data' | 'favorite' | 'archived_at' | 'version'
>;
export const recipe = (r: Row): Recipe => ({
  ...JSON.parse(r.data),
  id: r.id,
  favorite: !!r.favorite,
  archived: !!r.archived_at,
  version: r.version,
});
