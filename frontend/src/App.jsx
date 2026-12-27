import { lazy, Suspense } from 'react';
import { BrowserRouter, HashRouter, Routes, Route } from 'react-router-dom';
import { AppProvider } from './contexts/AppContext';
import AppLayout from './layouts/AppLayout';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const MonthlyPlanner = lazy(() => import('./pages/MonthlyPlanner'));
const FuturePlanner = lazy(() => import('./pages/FuturePlanner'));
const Splitwise = lazy(() => import('./pages/Splitwise'));
const EventPlanner = lazy(() => import('./pages/EventPlanner'));
const SharedReport = lazy(() => import('./pages/SharedReport'));
const AddExpense = lazy(() => import('./pages/AddExpense'));
const EditExpense = lazy(() => import('./pages/EditExpense'));
const ExpensesList = lazy(() => import('./pages/ExpensesList'));
const Insights = lazy(() => import('./pages/Insights'));
const Settings = lazy(() => import('./pages/Settings'));
const NotFound = lazy(() => import('./pages/NotFound'));

const Router = import.meta.env.VITE_DEMO_MODE === 'true' ? HashRouter : BrowserRouter;

function PageFallback() {
    return (
        <div className="min-h-[40vh] flex items-center justify-center">
            <div className="h-7 w-7 rounded-full border-2 border-teal-500/30 border-t-teal-500 animate-spin" aria-label="Loading page" />
        </div>
    );
}

function App() {
    return (
        <Router>
            <AppProvider>
                <Suspense fallback={<PageFallback />}>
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
                </Suspense>
            </AppProvider>
        </Router>
    );
}

export default App;
