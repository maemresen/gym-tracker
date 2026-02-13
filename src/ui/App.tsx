import { BrowserRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom';
import WorkoutDaysPage from './pages/WorkoutDaysPage.tsx';
import ActiveWorkoutPage from './pages/ActiveWorkoutPage.tsx';
import HistoryPage from './pages/HistoryPage.tsx';
import SettingsPage from './pages/SettingsPage.tsx';
import './App.css';

export default function App() {
  return (
    <BrowserRouter>
      <div className="app-layout">
        <main className="app-main">
          <Routes>
            <Route path="/" element={<Navigate to="/workout-days" replace />} />
            <Route path="/workout-days" element={<WorkoutDaysPage />} />
            <Route path="/workout/:dayId" element={<ActiveWorkoutPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>

        <nav className="bottom-nav" aria-label="Main navigation">
          <NavLink to="/workout-days" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <span className="nav-icon" aria-hidden="true">🏋️</span>
            <span className="nav-label">Workouts</span>
          </NavLink>
          <NavLink to="/history" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <span className="nav-icon" aria-hidden="true">📊</span>
            <span className="nav-label">History</span>
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <span className="nav-icon" aria-hidden="true">⚙️</span>
            <span className="nav-label">Settings</span>
          </NavLink>
        </nav>
      </div>
    </BrowserRouter>
  );
}
