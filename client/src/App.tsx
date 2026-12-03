import { Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { HealthBanner } from './components/HealthBanner';
import { UserPicker } from './components/UserPicker';
import { APP_TITLE } from './constants';
import { IssuesPage } from './pages/IssuesPage';
import { SubmitPage } from './pages/SubmitPage';

export const App = () => (
  <div className="app">
    <header>
      <h1>{APP_TITLE}</h1>
      <nav>
        <NavLink to="/issues">Issues</NavLink>
        <NavLink to="/submit">Submit</NavLink>
      </nav>
      <UserPicker />
    </header>
    <HealthBanner />
    <main>
      <Routes>
        <Route path="/" element={<Navigate to="/issues" replace />} />
        <Route path="/issues" element={<IssuesPage />} />
        <Route path="/submit" element={<SubmitPage />} />
        <Route path="*" element={<p>Page not found.</p>} />
      </Routes>
    </main>
  </div>
);
