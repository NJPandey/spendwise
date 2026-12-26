import { BrowserRouter, HashRouter, Routes, Route } from 'react-router-dom';
import { AppProvider } from './contexts/AppContext';
import AppLayout from './layouts/AppLayout';
import Dashboard from './pages/Dashboard';
import MonthlyPlanner from './pages/MonthlyPlanner';
import FuturePlanner from './pages/FuturePlanner';
import Splitwise from './pages/Splitwise';
import EventPlanner from './pages/EventPlanner';
import SharedReport from './pages/SharedReport';
import AddExpense from './pages/AddExpense';
import EditExpense from './pages/EditExpense';
import ExpensesList from './pages/ExpensesList';
import Insights from './pages/Insights';
import Settings from './pages/Settings';
import NotFound from './pages/NotFound';

const Router = import.meta.env.VITE_DEMO_MODE === 'true' ? HashRouter : BrowserRouter;

function App() {
    return (
        <Router>
            <AppProvider>
                <Routes>
                    <Route path="/shared/:token" element={<SharedReport />} />
                    <Route element={<AppLayout />}>
                        <Route path="/" element={<Dashboard />} />
                        <Route path="/planner" element={<MonthlyPlanner />} />
                        <Route path="/future" element={<FuturePlanner />} />
                        <Route path="/forecast" element={<FuturePlanner />} />
                        <Route path="/splits" element={<Splitwise />} />
                        <Route path="/events" element={<EventPlanner />} />
                        <Route path="/add" element={<AddExpense />} />
                        <Route path="/edit/:id" element={<EditExpense />} />
                        <Route path="/expenses" element={<ExpensesList />} />
                        <Route path="/insights" element={<Insights />} />
                        <Route path="/settings" element={<Settings />} />
                        <Route path="*" element={<NotFound />} />
                    </Route>
                </Routes>
            </AppProvider>
        </Router>
    );
}

export default App;
