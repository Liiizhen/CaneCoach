export type UserRole = 'trainee' | 'supervisor' | 'admin';

export interface User {
  id: number;
  full_name: string | null;
  email: string;
  role: UserRole;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
}

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  reps: number;
  aiFocus: string;
}

export interface Session {
  id: string;
  name: string;
  date: string;
  type?: string;
  notes?: string;
  exercises: Exercise[];
  status: 'pending' | 'completed' | 'reviewed';
  traineeName?: string;
  formScore?: number;
  rangeOfMotionScore?: number;
  symmetryScore?: number;
  tempoScore?: number;
  stabilityScore?: number;
  totalScore?: number;
}

export interface MetricScores {
  formQuality: number;
  rangeOfMotion: number;
  bilateralSymmetry: number;
  tempoControl: number;
  stability: number;
}

export interface AnalysisResult {
  sessionId: string;
  sessionName: string;
  date: string;
  metrics: MetricScores;
  scoreByRep: { rep: number; score: number; label: 'Excellent' | 'Good' | 'Needs Work' }[];
  keyFindings: { type: 'positive' | 'warning' | 'info'; text: string }[];
  coachRecommendations: { title: string; detail: string; priority: 'HIGH' | 'LOW' }[];
}

export interface Annotation {
  id: string;
  timestamp: number;
  content: string;
  author: string;
  authorId: string;
}

export interface VideoAnnotation {
  id: string;
  timestamp: string;
  timestampSeconds: number;
  text: string;
  coach: string;
  type: 'positive' | 'warning' | 'info';
}

export interface NotificationItem {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  duration?: number;
}

export interface StatCardData {
  label: string;
  value: string | number;
}

export interface ProgressData {
  date: string;
  speed: number;
  width: number;
  drift: number;
  rhythm: number;
}

export interface SessionLogEntry {
  id: string;
  date: string;
  sessionName: string;
  taskType: 'sweep' | 'hand';
  speedScore: number;
  widthScore: number;
  driftScore: number;
  rhythmScore: number;
  totalScore: number;
  status: 'pending' | 'reviewed';
  coachName?: string;
}

export interface TraineeDetail {
  totalSessions: number;
  avgScore: number;
  bestSession: number;
  weeklyStreak: number;
  scoreTrends: ProgressData[];
  byTaskType: { name: string; score: number; sessions: number }[];
  sessionLog: SessionLogEntry[];
  allMetrics: ProgressData[];
}

export interface VideoAnalysisRecord {
  id: string;
  date: string;
  sessionName: string;
  taskType: 'sweep' | 'hand';
  source?: 'live' | 'upload';
  status: 'pending' | 'reviewed';
  coachName?: string;
  videoUrl?: string;
}

export interface TraineeSummary {
  id: number;
  full_name: string;
  email: string;
  role: string;
  linked_at: string;
}

export interface ReviewListItem {
  /*
  id: string;
  traineeName: string;
  sessionName: string;
  exercise: string;
  date: string;
  formScore: number;
  rangeScore: number;
  symmetryScore: number;
  totalScore: number;
  status: 'pending' | 'reviewed';
  */
  id: number;
  owner_id: number;
  trainee_name: string;
  trainee_email: string;
  task_type?: string;
  status: 'live' | 'ended';
  started_at: string;
  source?: 'live' | 'upload';
}

export interface SupervisorStats {
  activeTrainees: number;
  pendingReviews: number;
  groupAvgScore: number;
  reviewsThisWeek: number;
  pendingReviewList: { traineeName: string; sessionName: string; date: string; sessionId: string }[];
  avgScoreByExercise: { name: string; score: number }[];
  groupProgressTrends: Record<string, number | string>[];
  allTrainees: TraineeSummary[];
}
