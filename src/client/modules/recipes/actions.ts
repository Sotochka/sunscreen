import { type Recipe } from '../../../shared/model';
import { api } from '../../lib/api';

import { toast } from '../../components/ui/notifications';
import { refreshRecipes } from './state';
async function favorite(r: Recipe) {
  try {
    await api(`/recipes/${r.id}`, {
      method: 'PATCH',
      body: { version: r.version, favorite: !r.favorite },
    });
    await refreshRecipes();
  } catch (err) {
    toast((err as Error).message);
  }
}

export { favorite };
