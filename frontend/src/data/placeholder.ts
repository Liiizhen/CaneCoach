import type { AnalysisResult, Session, TraineeDetail, SupervisorStats, ReviewListItem, TraineeSummary, VideoAnalysisRecord } from '../types';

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
  totalSessions: 12,
  avgScore: 78,
  bestSession: 92,
  weeklyStreak: 4,
  weeklyTrend: [
    { date: 'Week 1', score: 71 },
    { date: 'Week 2', score: 76 },
    { date: 'Week 3', score: 80 },
    { date: 'Week 4', score: 85 },
  ],
  byTaskType: [
    { name: 'Sweep', score: 81, sessions: 7 },
    { name: 'Hand', score: 74, sessions: 5 },
  ],
  performanceBreakdown: [
    { name: 'Form Quality', value: 85 },
    { name: 'Range of Motion', value: 78 },
    { name: 'Symmetry', value: 82 },
    { name: 'Tempo', value: 90 },
    { name: 'Stability', value: 88 },
  ],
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

export const placeholderTraineeDetail: TraineeDetail = {
  totalSessions: 12,
  avgScore: 78,
  bestSession: 92,
  weeklyStreak: 4,
  scoreTrends: [
    { date: '2026-05-01', speed: 65, width: 70, drift: 60, rhythm: 68 },
    { date: '2026-05-08', speed: 68, width: 72, drift: 63, rhythm: 71 },
    { date: '2026-05-15', speed: 72, width: 75, drift: 68, rhythm: 74 },
    { date: '2026-05-22', speed: 76, width: 78, drift: 72, rhythm: 78 },
    { date: '2026-05-29', speed: 80, width: 80, drift: 75, rhythm: 82 },
    { date: '2026-06-05', speed: 83, width: 82, drift: 78, rhythm: 85 },
    { date: '2026-06-12', speed: 87, width: 85, drift: 82, rhythm: 88 },
  ],
  byTaskType: [
    { name: 'Sweep', score: 81, sessions: 7 },
    { name: 'Hand', score: 74, sessions: 5 },
  ],
  sessionLog: [
    { id: 'log-1', date: '2026-06-12', sessionName: 'Morning Sweep Practice', taskType: 'sweep', speedScore: 85, widthScore: 88, driftScore: 82, rhythmScore: 90, totalScore: 86, status: 'reviewed', coachName: 'Dr. Williams' },
    { id: 'log-2', date: '2026-06-11', sessionName: 'Hand Grip Drill', taskType: 'hand', speedScore: 72, widthScore: 68, driftScore: 75, rhythmScore: 70, totalScore: 71, status: 'reviewed', coachName: 'Dr. Williams' },
    { id: 'log-3', date: '2026-06-10', sessionName: 'Sweep Width Control', taskType: 'sweep', speedScore: 80, widthScore: 82, driftScore: 76, rhythmScore: 84, totalScore: 81, status: 'pending' },
    { id: 'log-4', date: '2026-06-09', sessionName: 'Full Sweep Technique', taskType: 'sweep', speedScore: 78, widthScore: 75, driftScore: 70, rhythmScore: 76, totalScore: 75, status: 'reviewed', coachName: 'Dr. Williams' },
    { id: 'log-5', date: '2026-06-07', sessionName: 'Hand Roll Analysis', taskType: 'hand', speedScore: 65, widthScore: 60, driftScore: 68, rhythmScore: 62, totalScore: 64, status: 'reviewed' },
    { id: 'log-6', date: '2026-06-05', sessionName: 'Sweep Rhythm Training', taskType: 'sweep', speedScore: 75, widthScore: 78, driftScore: 72, rhythmScore: 80, totalScore: 76, status: 'reviewed', coachName: 'Dr. Williams' },
    { id: 'log-7', date: '2026-06-03', sessionName: 'Sweep Speed Control', taskType: 'sweep', speedScore: 70, widthScore: 72, driftScore: 65, rhythmScore: 73, totalScore: 70, status: 'reviewed' },
    { id: 'log-8', date: '2026-06-01', sessionName: 'Hand Grip Basics', taskType: 'hand', speedScore: 58, widthScore: 55, driftScore: 62, rhythmScore: 56, totalScore: 58, status: 'reviewed', coachName: 'Dr. Williams' },
  ],
  allMetrics: [
    { date: '2026-05-01', speed: 65, width: 70, drift: 60, rhythm: 68 },
    { date: '2026-05-08', speed: 68, width: 72, drift: 63, rhythm: 71 },
    { date: '2026-05-15', speed: 72, width: 75, drift: 68, rhythm: 74 },
    { date: '2026-05-22', speed: 76, width: 78, drift: 72, rhythm: 78 },
    { date: '2026-05-29', speed: 80, width: 80, drift: 75, rhythm: 82 },
    { date: '2026-06-05', speed: 83, width: 82, drift: 78, rhythm: 85 },
    { date: '2026-06-12', speed: 87, width: 85, drift: 82, rhythm: 88 },
  ],
};

export const placeholderAllReviews: ReviewListItem[] = [
];

export const placeholderAllTrainees: TraineeSummary[] = [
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

export const placeholderVideoAnalysisHistory: VideoAnalysisRecord[] = [
  { id: 'va-1', date: '2026-07-15', sessionName: 'Afternoon Sweep Analysis', taskType: 'sweep', status: 'reviewed', coachName: 'Dr. Williams' },
  { id: 'va-2', date: '2026-07-13', sessionName: 'Hand Grip Roll Check', taskType: 'hand', status: 'reviewed', coachName: 'Dr. Williams' },
  { id: 'va-3', date: '2026-07-10', sessionName: 'Sweep Width Practice', taskType: 'sweep', status: 'reviewed' },
  { id: 'va-4', date: '2026-07-08', sessionName: 'Hand Roll Speed Test', taskType: 'hand', status: 'pending' },
  { id: 'va-5', date: '2026-07-05', sessionName: 'Full Sweep Recording', taskType: 'sweep', status: 'reviewed', coachName: 'Dr. Williams' },
  { id: 'va-6', date: '2026-07-02', sessionName: 'Hand Grip Baseline', taskType: 'hand', status: 'reviewed' },
];
