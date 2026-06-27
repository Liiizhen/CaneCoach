import type { User, AnalysisResult, Session, TraineeProgress, SupervisorStats, ReviewListItem, TraineeSummary } from '../types';

export const placeholderUser: User = {
  id: 'user-1',
  name: 'Alex Chen',
  email: 'trainee@example.com',
  role: 'trainee',
  avatar: '',
};

export const placeholderSupervisor: User = {
  id: 'super-1',
  name: 'Dr. Sarah Williams',
  email: 'supervisor@example.com',
  role: 'supervisor',
  avatar: '',
};

export const placeholderSessions: Session[] = [
  {
    id: 'session-1',
    name: 'Overhead Press Form',
    date: '2026-06-11',
    type: 'Technique Drill',
    traineeName: 'Alex Chen',
    notes: 'Good shoulder alignment. Work on wrist stability.',
    exercises: [
      { id: 'ex-1', name: 'Shoulder Press', sets: 3, reps: 12, aiFocus: 'Range of Motion' },
      { id: 'ex-2', name: 'Arm Circles', sets: 3, reps: 10, aiFocus: 'Symmetry' },
    ],
    status: 'completed',
    formScore: 85,
    rangeOfMotionScore: 78,
    symmetryScore: 82,
    tempoScore: 90,
    stabilityScore: 88,
    totalScore: 87,
  },
  {
    id: 'session-2',
    name: 'Squat Depth Analysis',
    date: '2026-06-09',
    type: 'Strength Training',
    traineeName: 'Alex Chen',
    notes: 'Increase depth. Knees tracking correctly.',
    exercises: [
      { id: 'ex-3', name: 'Squats', sets: 4, reps: 10, aiFocus: 'Form Quality' },
      { id: 'ex-4', name: 'Lunges', sets: 3, reps: 12, aiFocus: 'Stability' },
    ],
    status: 'completed',
    formScore: 72,
    rangeOfMotionScore: 80,
    symmetryScore: 65,
    tempoScore: 75,
    stabilityScore: 70,
    totalScore: 74,
  },
  {
    id: 'session-3',
    name: 'Deadlift Mechanics',
    date: '2026-06-07',
    type: 'Conditioning',
    traineeName: 'Maria Garcia',
    notes: '',
    exercises: [
      { id: 'ex-5', name: 'Planks', sets: 3, reps: 30, aiFocus: 'Stability' },
    ],
    status: 'pending',
    formScore: 90,
    rangeOfMotionScore: 85,
    symmetryScore: 88,
    tempoScore: 92,
    stabilityScore: 95,
    totalScore: 91,
  },
  {
    id: 'session-4',
    name: 'Bench Press Stability',
    date: '2026-06-04',
    type: 'Conditioning',
    traineeName: 'James Lee',
    notes: 'Scapular retraction improved significantly.',
    exercises: [
      { id: 'ex-5', name: 'Planks', sets: 3, reps: 30, aiFocus: 'Stability' },
    ],
    status: 'completed',
    formScore: 90,
    rangeOfMotionScore: 85,
    symmetryScore: 88,
    tempoScore: 92,
    stabilityScore: 95,
    totalScore: 83,
  },
];

export const placeholderTraineeDashboard = {
  welcomeName: 'Alex',
  date: '2026-06-20',
  stats: {
    overallFormScore: { label: 'Overall Form Score', value: 85, trend: 'up' as const, trendValue: '+5%' },
    sessionsThisMonth: { label: 'Sessions This Month', value: 12, trend: 'up' as const, trendValue: '+3' },
    improvementRate: { label: 'Improvement Rate', value: '14%', trend: 'up' as const, trendValue: '+12%' },
    coachFeedback: { label: 'Coach Feedback', value: '3', trend: 'up' as const, trendValue: '+0.3' },
  },
  weeklyTrend: [
    { date: 'Week 1', score: 71 },
    { date: 'Week 2', score: 76 },
    { date: 'Week 3', score: 80 },
    { date: 'Week 4', score: 85 },
  ],
  performanceBreakdown: [
    { name: 'Form Quality', value: 85 },
    { name: 'Range of Motion', value: 78 },
    { name: 'Symmetry', value: 82 },
    { name: 'Tempo', value: 90 },
    { name: 'Stability', value: 88 },
  ],
  recentSessions: placeholderSessions,
};

export const placeholderAnalysisResult: AnalysisResult = {
  sessionId: 'session-1',
  sessionName: 'Overhead Press Form',
  date: '2026-06-11',
  metrics: {
    formQuality: 87,
    rangeOfMotion: 72,
    bilateralSymmetry: 91,
    tempoControl: 79,
    stability: 83,
  },
  scoreByRep: [
    { rep: 1, score: 91, label: 'Excellent' },
    { rep: 2, score: 88, label: 'Excellent' },
    { rep: 3, score: 85, label: 'Excellent' },
    { rep: 4, score: 84, label: 'Good' },
    { rep: 5, score: 82, label: 'Good' },
    { rep: 6, score: 79, label: 'Needs Work' },
    { rep: 7, score: 77, label: 'Needs Work' },
    { rep: 8, score: 75, label: 'Needs Work' },
  ],
  keyFindings: [
    { type: 'positive', text: 'Excellent bilateral symmetry (91%) — both arms tracking in near-identical paths.' },
    { type: 'positive', text: 'Wrist position has improved 12 points since last session.' },
    { type: 'warning', text: 'Shoulder external rotation at lockout is limited. Mobility work recommended.' },
    { type: 'warning', text: 'Slight forward lean in torso at reps 6–8, suggesting fatigue compensation.' },
    { type: 'info', text: 'Form degrades progressively per rep — normal for near-max effort sets.' },
  ],
  coachRecommendations: [
    { title: 'Shoulder Mobility Drill', detail: 'Add band pull-aparts and wall slides to warm-up routine. Target: 10 reps, 3 sets.', priority: 'HIGH' },
    { title: 'Reduce Load by 5 kg', detail: 'Current load causes form breakdown after rep 5. Reduce to maintain form across all reps.', priority: 'HIGH' },
    { title: 'Record at 60fps', detail: 'Higher frame rate enables more accurate joint angle measurement at fast phases.', priority: 'LOW' },
  ],
};

export const placeholderTraineeProgress: TraineeProgress = {
  totalSessions: 8,
  avgFormScore: 80.4,
  bestSession: 91,
  monthlyImprovement: 14,
  scoreTrends: [
    { date: '2026-05-01', form: 68, rangeOfMotion: 60, symmetry: 79, tempo: 75, stability: 73 },
    { date: '2026-05-08', form: 71, rangeOfMotion: 62, symmetry: 80, tempo: 80, stability: 76 },
    { date: '2026-05-15', form: 73, rangeOfMotion: 65, symmetry: 83, tempo: 82, stability: 80 },
    { date: '2026-05-22', form: 76, rangeOfMotion: 67, symmetry: 84, tempo: 90, stability: 88 },
    { date: '2026-05-29', form: 80, rangeOfMotion: 70, symmetry: 87, tempo: 90, stability: 88 },
    { date: '2026-06-05', form: 83, rangeOfMotion: 72, symmetry: 89, tempo: 90, stability: 88 },
    { date: '2026-06-12', form: 87, rangeOfMotion: 74, symmetry: 91, tempo: 90, stability: 88 },
  ],
  byExerciseType: [
    { name: 'RDL', score: 77, sessions: 6 },
    { name: 'Bench Press', score: 83, sessions: 15 },
    { name: 'Deadlift', score: 91, sessions: 8 },
    { name: 'Overhead Press', score: 84, sessions: 10 },
    { name: 'Back Squat', score: 75, sessions: 12 },
  ],
  sessionLog: [
    { id: 'log-1', date: '2026-06-11', exercise: 'Overhead Press Form', name: 'Overhead Press', formScore: 87, rangeScore: 72, symmetryScore: 91, totalScore: 87, status: 'reviewed', coachName: 'Dr. Williams' },
    { id: 'log-2', date: '2026-06-16', exercise: 'Squat Depth Analysis', name: 'Back Squat', formScore: 74, rangeScore: 65, symmetryScore: 88, totalScore: 74, status: 'reviewed', coachName: 'Dr. Williams' },
    { id: 'log-3', date: '2026-06-14', exercise: 'Deadlift Mechanics', name: 'Deadlift', formScore: 91, rangeScore: 85, symmetryScore: 94, totalScore: 91, status: 'pending' },
    { id: 'log-4', date: '2026-06-11', exercise: 'Bench Press Stability', name: 'Bench Press', formScore: 83, rangeScore: 78, symmetryScore: 86, totalScore: 83, status: 'reviewed', coachName: 'Dr. Williams' },
    { id: 'log-5', date: '2026-06-09', exercise: 'Back Squat Heavy', name: 'Back Squat', formScore: 79, rangeScore: 78, symmetryScore: 85, totalScore: 79, status: 'reviewed' },
    { id: 'log-6', date: '2026-06-09', exercise: 'Overhead Press Volume', name: 'Overhead Press', formScore: 81, rangeScore: 68, symmetryScore: 88, totalScore: 81, status: 'reviewed' },
    { id: 'log-7', date: '2026-06-09', exercise: 'Romanian Deadlift', name: 'Romanian Deadlift', formScore: 77, rangeScore: 82, symmetryScore: 90, totalScore: 77, status: 'reviewed' },
    { id: 'log-8', date: '2026-06-09', exercise: 'Squat Technique', name: 'Back Squat', formScore: 71, rangeScore: 62, symmetryScore: 82, totalScore: 71, status: 'reviewed' },
  ],
  allMetrics: [
    { date: '2026-05-01', form: 68, rangeOfMotion: 60, symmetry: 79 },
    { date: '2026-05-08', form: 71, rangeOfMotion: 62, symmetry: 80 },
    { date: '2026-05-15', form: 73, rangeOfMotion: 65, symmetry: 83 },
    { date: '2026-05-22', form: 76, rangeOfMotion: 67, symmetry: 84 },
    { date: '2026-05-29', form: 80, rangeOfMotion: 70, symmetry: 87 },
    { date: '2026-06-05', form: 83, rangeOfMotion: 72, symmetry: 89 },
    { date: '2026-06-12', form: 87, rangeOfMotion: 74, symmetry: 91 },
  ],
};

export const placeholderAllReviews: ReviewListItem[] = [
  { id: 'session-3', traineeName: 'Alex Chen', sessionName: 'Core Workout', exercise: 'Core Workout', date: '2026-06-14', formScore: 90, rangeScore: 85, symmetryScore: 88, totalScore: 88, status: 'pending' },
  { id: 'session-4', traineeName: 'Maria Garcia', sessionName: 'Full Body Stretch', exercise: 'Full Body Stretch', date: '2026-06-15', formScore: 78, rangeScore: 82, symmetryScore: 76, totalScore: 79, status: 'pending' },
  { id: 'session-5', traineeName: 'James Lee', sessionName: 'Strength Training', exercise: 'Strength Training', date: '2026-06-13', formScore: 70, rangeScore: 68, symmetryScore: 72, totalScore: 70, status: 'pending' },
  { id: 'sl-1', traineeName: 'Alex Chen', sessionName: 'Upper Body Mobility', exercise: 'Upper Body Mobility', date: '2026-06-18', formScore: 85, rangeScore: 78, symmetryScore: 82, totalScore: 82, status: 'reviewed' },
  { id: 'sl-2', traineeName: 'Maria Garcia', sessionName: 'Lower Body Strength', exercise: 'Lower Body Strength', date: '2026-06-16', formScore: 72, rangeScore: 80, symmetryScore: 65, totalScore: 72, status: 'reviewed' },
  { id: 'session-1', traineeName: 'Sarah Kim', sessionName: 'Morning Yoga', exercise: 'Morning Yoga', date: '2026-06-12', formScore: 88, rangeScore: 86, symmetryScore: 92, totalScore: 89, status: 'reviewed' },
  { id: 'session-2', traineeName: 'David Park', sessionName: 'Cardio Session', exercise: 'Cardio Session', date: '2026-06-10', formScore: 65, rangeScore: 62, symmetryScore: 70, totalScore: 66, status: 'reviewed' },
  { id: 'session-6', traineeName: 'Emily Zhang', sessionName: 'Pilates Routine', exercise: 'Pilates Routine', date: '2026-06-08', formScore: 82, rangeScore: 79, symmetryScore: 85, totalScore: 82, status: 'reviewed' },
  { id: 'session-7', traineeName: 'Sarah Kim', sessionName: 'HIIT Workout', exercise: 'HIIT Workout', date: '2026-06-05', formScore: 91, rangeScore: 88, symmetryScore: 90, totalScore: 90, status: 'reviewed' },
  { id: 'session-8', traineeName: 'David Park', sessionName: 'Stretching Routine', exercise: 'Stretching Routine', date: '2026-06-03', formScore: 58, rangeScore: 55, symmetryScore: 62, totalScore: 58, status: 'pending' },
  { id: 'session-9', traineeName: 'Emily Zhang', sessionName: 'Balance Training', exercise: 'Balance Training', date: '2026-06-01', formScore: 87, rangeScore: 84, symmetryScore: 86, totalScore: 86, status: 'reviewed' },
];

export const placeholderAllTrainees: TraineeSummary[] = [
  { name: 'Alex Chen', avgScore: 80, sessions: 12, progress: 12 },
  { name: 'Maria Garcia', avgScore: 82, sessions: 10, progress: 8 },
  { name: 'James Lee', avgScore: 76, sessions: 8, progress: 11 },
  { name: 'Sarah Kim', avgScore: 88, sessions: 15, progress: 5 },
  { name: 'David Park', avgScore: 71, sessions: 6, progress: 15 },
  { name: 'Emily Zhang', avgScore: 85, sessions: 11, progress: 9 },
  { name: 'Michael Brown', avgScore: 73, sessions: 7, progress: 18 },
  { name: 'Jessica Davis', avgScore: 90, sessions: 14, progress: 4 },
  { name: 'Chris Wilson', avgScore: 68, sessions: 5, progress: 22 },
  { name: 'Anna Taylor', avgScore: 84, sessions: 9, progress: 7 },
  { name: 'Ryan Martinez', avgScore: 77, sessions: 13, progress: 10 },
  { name: 'Lisa Anderson', avgScore: 79, sessions: 8, progress: 6 },
  { name: 'Kevin Thomas', avgScore: 81, sessions: 10, progress: 14 },
  { name: 'Nancy Jackson', avgScore: 86, sessions: 12, progress: 3 },
  { name: 'Tom White', avgScore: 69, sessions: 4, progress: 25 },
];

export const placeholderSupervisorStats: SupervisorStats = {
  activeTrainees: 8,
  pendingReviews: 3,
  groupAvgScore: 76,
  reviewsThisWeek: 5,
  pendingReviewList: [
    { traineeName: 'Alex Chen', sessionName: 'Core Workout', date: '2026-06-14', sessionId: 'session-3' },
    { traineeName: 'Maria Garcia', sessionName: 'Full Body Stretch', date: '2026-06-15', sessionId: 'session-4' },
    { traineeName: 'James Lee', sessionName: 'Strength Training', date: '2026-06-13', sessionId: 'session-5' },
  ],
  avgScoreByExercise: [
    { name: 'Squat', score: 79 },
    { name: 'Deadlift', score: 82 },
    { name: 'Press', score: 74 },
    { name: 'Row', score: 88 },
    { name: 'Clean', score: 67 },
  ],
  groupProgressTrends: [
    { date: 'Week 1', 'Alex Chen': 68, 'Maria Garcia': 70, 'James Lee': 65 },
    { date: 'Week 2', 'Alex Chen': 72, 'Maria Garcia': 74, 'James Lee': 68 },
    { date: 'Week 3', 'Alex Chen': 75, 'Maria Garcia': 78, 'James Lee': 72 },
    { date: 'Week 4', 'Alex Chen': 80, 'Maria Garcia': 82, 'James Lee': 76 },
  ],
  allTrainees: placeholderAllTrainees,
};
