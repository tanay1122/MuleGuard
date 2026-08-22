import { Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";
import Layout from "./components/layout/Layout.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Accounts from "./pages/Accounts.jsx";
import AccountDetail from "./pages/AccountDetail.jsx";
import Login from "./pages/Login.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";

const GraphInvestigation = lazy(() => import("./pages/GraphInvestigation.jsx"));

function NotFound() {
  return <div className="p-6 text-center"><h1 className="text-lg font-semibold">404 — Not found</h1><p className="text-sm text-slate-400">The requested page does not exist.</p></div>;
}

function Loading() {
  return <div className="p-6 text-sm text-slate-400">Loading…</div>;
}

function ProtectedLayout({ children }) {
  return (
    <ProtectedRoute>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<ProtectedLayout><Dashboard /></ProtectedLayout>} />
          <Route path="/dashboard" element={<ProtectedLayout><Dashboard /></ProtectedLayout>} />
          <Route path="/accounts" element={<ProtectedLayout><Accounts /></ProtectedLayout>} />
          <Route path="/accounts/:id" element={<ProtectedLayout><AccountDetail /></ProtectedLayout>} />
          <Route path="/graph/:id" element={<ProtectedLayout><GraphInvestigation /></ProtectedLayout>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
