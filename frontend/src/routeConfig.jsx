/**
 * Route configuration and loading fallback for the app.
 */
import { lazy } from 'react';
import { Navigate, useParams, useLocation } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';
import LoadingScreen from './components/LoadingScreen';
import { LEGACY_REDIRECTS } from './constants/navigation';

const AppShell = lazy(() => import('./features/shell/AppShell'));

export const PageLoadFallback = LoadingScreen;

/** A route's boundary clears its error when the path changes, so navigating away recovers. */
function RouteErrorBoundary({ children }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

const withErrorBoundary = (children) => <RouteErrorBoundary>{children}</RouteErrorBoundary>;

const HomePage = lazy(() => import('./features/home/HomePage'));
const AllObjectsPage = lazy(() => import('./features/objects/AllObjectsPage'));
const ObjectNew = lazy(() => import('./pages/ObjectNew'));
const QuickCapture = lazy(() => import('./pages/QuickCapture'));
const ObjectPage = lazy(() => import('./features/object/ObjectPage'));
const Settings = lazy(() => import('./pages/Settings'));
const PromptBank = lazy(() => import('./pages/PromptBank'));
const Templates = lazy(() => import('./pages/Templates'));
const Notifications = lazy(() => import('./pages/Notifications'));
const AuditLogs = lazy(() => import('./pages/AuditLogs'));
const Integrations = lazy(() => import('./pages/Integrations'));
const PasteBin = lazy(() => import('./pages/PasteBin'));
const Journal = lazy(() => import('./pages/Journal'));
const Search = lazy(() => import('./pages/Search'));
const Trash = lazy(() => import('./pages/Trash'));
const Import = lazy(() => import('./pages/Import'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));

const protectedLayout = withErrorBoundary(
  <ProtectedRoute>
    <AppShell />
  </ProtectedRoute>
);

/**
 * Public routes: path + element.
 */
/* eslint-disable-next-line react-refresh/only-export-components */
export const publicRoutes = [
  { path: '/login', element: withErrorBoundary(<Login />) },
  { path: '/register', element: withErrorBoundary(<Register />) },
  { path: '/forgot-password', element: withErrorBoundary(<ForgotPassword />) },
  { path: '/reset-password', element: withErrorBoundary(<ResetPassword />) },
];

/** Remount ObjectPage per object so edit state never carries over to another object. */
function ObjectDetailRoute() {
  const { id } = useParams();
  return <ObjectPage key={id} />;
}

/** An old URL: go to its new home, keeping the query and hash (bookmarks, shared links). */
function LegacyRedirect({ to }) {
  const { search, hash } = useLocation();
  return <Navigate replace to={{ pathname: to, search, hash }} />;
}

/** The old dashboard's filter links (`/?due=soon`, `/?q=…`) and saved views belong to All objects. */
const OBJECT_LIST_PARAMS = ['q', 'due', 'type', 'status', 'updated', 'domain', 'tag', 'view', 'layout'];

function HomeRoute() {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  if (OBJECT_LIST_PARAMS.some((k) => params.has(k))) return <Navigate replace to={{ pathname: '/objects', search, hash }} />;
  return <HomePage />;
}

/**
 * Authenticated child routes under a single AppShell (no remount on navigation). Explicit
 * /settings/* paths are listed before /settings/:section?, so they win.
 */
/* eslint-disable-next-line react-refresh/only-export-components */
export const protectedChildRoutes = [
  { path: '/', element: withErrorBoundary(<HomeRoute />) },
  { path: '/objects', element: withErrorBoundary(<AllObjectsPage />) },
  { path: '/objects/new', element: withErrorBoundary(<ObjectNew />) },
  { path: '/quick', element: withErrorBoundary(<QuickCapture />) },
  { path: '/objects/:id', element: withErrorBoundary(<ObjectDetailRoute />) },
  { path: '/today', element: withErrorBoundary(<Journal />) },
  { path: '/snippets', element: withErrorBoundary(<PasteBin />) },
  { path: '/prompts', element: withErrorBoundary(<PromptBank />) },
  { path: '/templates', element: withErrorBoundary(<Templates />) },
  { path: '/notifications', element: withErrorBoundary(<Notifications />) },
  { path: '/search', element: withErrorBoundary(<Search />) },
  { path: '/trash', element: withErrorBoundary(<Trash />) },
  { path: '/settings/integrations', element: withErrorBoundary(<Integrations />) },
  { path: '/settings/activity', element: withErrorBoundary(<AuditLogs />) },
  { path: '/settings/data/import', element: withErrorBoundary(<Import />) },
  { path: '/settings/:section?', element: withErrorBoundary(<Settings />) },
  ...Object.entries(LEGACY_REDIRECTS).map(([from, to]) => ({ path: from, element: <LegacyRedirect to={to} /> })),
];

/** Layout route element wrapping all protectedChildRoutes. */
/* eslint-disable-next-line react-refresh/only-export-components */
export const protectedLayoutRoute = { element: protectedLayout, children: protectedChildRoutes };
