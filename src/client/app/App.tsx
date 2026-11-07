import { Route, Router } from '@solidjs/router';
import { Shell } from '../components/layout/Shell';
import { NotFound } from '../pages/NotFoundPage';
import { RecipesPage } from '../pages/RecipesPage';
import { SettingsPage } from '../pages/SettingsPage';
import { WeekPage } from '../pages/WeekPage';
export function App() {
  return (
    <Router root={Shell}>
      <Route path="/" component={WeekPage} />
      <Route path="/recipes" component={RecipesPage} />
      <Route path="/settings" component={SettingsPage} />
      <Route path="*" component={NotFound} />
    </Router>
  );
}
