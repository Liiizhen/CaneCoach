import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { NotificationContainer } from './components/ui/Notification';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { TraineeLayout } from './components/layout/TraineeLayout';
import { SupervisorLayout } from './components/layout/SupervisorLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { TraineeDashboardPage } from './pages/trainee/DashboardPage';
import { SessionNewPage } from './pages/trainee/SessionNewPage';
import { LiveSessionPage } from './pages/trainee/LiveSessionPage';
import { SessionsListPage } from './pages/trainee/SessionsListPage';
import { RecordPage } from './pages/trainee/RecordPage';
import { RecordLivePage } from './pages/trainee/RecordLivePage';
import { RecordUploadPage } from './pages/trainee/RecordUploadPage';
import { ProgressPage } from './pages/trainee/ProgressPage';
import { ResultsPage } from './pages/trainee/ResultsPage';
import { AnalysisPage } from './pages/trainee/AnalysisPage';
import { VideoReviewPage } from './pages/trainee/VideoReviewPage';
import { SupervisorDashboardPage } from './pages/supervisor/DashboardPage';
import { ReviewPage } from './pages/supervisor/ReviewPage';
import { SupervisorProgressPage } from './pages/supervisor/ProgressPage';
import { TraineeProgressDetailPage } from './pages/supervisor/TraineeProgressDetailPage';
import { ReviewsPage } from './pages/supervisor/ReviewsPage';
import { TraineesPage } from './pages/supervisor/TraineesPage';
import { NotFoundPage } from './pages/public/NotFoundPage';
import { useAuthStore } from './stores/authStore';
import { useFocusAnnouncer } from './hooks/useFocusAnnouncer';

function AppContent() {
  useFocusAnnouncer();

  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/trainee" element={<ProtectedRoute allowedRoles={['trainee']}><TraineeLayout /></ProtectedRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<TraineeDashboardPage />} />
        <Route path="session/new" element={<SessionNewPage />} />
        <Route path="live/:sessionId" element={<LiveSessionPage />} />
        <Route path="sessions" element={<SessionsListPage />} />
        <Route path="record" element={<RecordPage />} />
        <Route path="record/live" element={<RecordLivePage />} />
        <Route path="record/upload" element={<RecordUploadPage />} />
        <Route path="analysis" element={<AnalysisPage />} />
        <Route path="video-review/:sessionId" element={<VideoReviewPage />} />
        <Route path="progress" element={<ProgressPage />} />
        <Route path="results/:sessionId" element={<ResultsPage />} />
      </Route>
      <Route path="/supervisor" element={<ProtectedRoute allowedRoles={['supervisor']}><SupervisorLayout /></ProtectedRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<SupervisorDashboardPage />} />
        <Route path="review/:sessionId" element={<ReviewPage />} />
        <Route path="progress" element={<SupervisorProgressPage />} />
        <Route path="reviews" element={<ReviewsPage />} />
        <Route path="trainees" element={<TraineesPage />} />
        <Route path="trainee-progress/:traineeName" element={<TraineeProgressDetailPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

function RootRedirect() {
  const { isAuthenticated, user } = useAuthStore();
  if (isAuthenticated && user) {
    return <Navigate to={user.role === 'supervisor' ? '/supervisor/dashboard' : '/trainee/dashboard'} replace />;
  }
  return <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <NotificationContainer />
      <AppContent />
    </BrowserRouter>
  );
}
