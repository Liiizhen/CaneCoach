import { useState, useEffect/*, type ReactNode*/ } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Play, FileDown, Share2/*, ChevronDown*/ } from 'lucide-react';
// import { Play, FileDown, Share2, Check, AlertTriangle, ChevronDown, Info } from 'lucide-react';
// import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { /*Card,*/ Spinner, Button } from '../../components/ui';
// import { RadarChartWrapper } from '../../components/charts/Chart';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchAnalysisResult } from '../../lib/placeholderService';
import type { AnalysisResult } from '../../types';
import { VideoReview } from '../../components/video/VideoReview';
import type { VideoAnnotation } from '../../types';

/*
function scoreGrade(score: number): string {
  if (score >= 85) return 'Excellent';
  if (score >= 80) return 'Good';
  return 'Needs Work';
}

function scoreLabel(score: number): string {
  if (score >= 85) return 'Excellent';
  if (score >= 80) return 'Good';
  return 'Needs Work';
}

const repColors: Record<string, string> = {
  Excellent: 'var(--color-success)',
  Good: '#3B82F6',
  'Needs Work': 'var(--color-warning)',
};

const metricLabels: Record<string, string> = {
  formQuality: 'Form Quality',
  rangeOfMotion: 'Range of Motion',
  bilateralSymmetry: 'Bilateral Symmetry',
  tempoControl: 'Tempo Control',
  stability: 'Stability',
};

function AccordionSection({ title, count, open, onToggle, children }: { title: string; count?: number; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <Card padding="none" className="overflow-hidden">
      <button onClick={onToggle} data-announce={`${title} section, ${open ? 'expanded' : 'collapsed'}`} className="w-full flex items-center justify-between px-6 py-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] tracking-wider">{title}</h2>
          {count !== undefined && (
            <span className="text-xs text-[var(--color-text-secondary)] bg-[var(--color-bg-tertiary)] rounded-full w-6 h-6 flex items-center justify-center">{count}</span>
          )}
        </div>
        <ChevronDown size={18} className={`text-[var(--color-text-muted)] transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="px-6 pb-5 flex flex-col gap-2.5">{children}</div>}
    </Card>
  );
}
*/

const sampleAnnotations: VideoAnnotation[] = [
  { id: 'ann-1', timestamp: '00:03', timestampSeconds: 3, text: 'Good initial setup — feet hip-width apart, neutral spine.', coach: 'Coach Rivera', type: 'positive' },
  { id: 'ann-2', timestamp: '00:08', timestampSeconds: 8, text: 'Slight forward lean during descent — keep chest upright.', coach: 'Coach Rivera', type: 'warning' },
  { id: 'ann-3', timestamp: '00:14', timestampSeconds: 14, text: 'Depth is adequate but could go 2 inches lower for full ROM.', coach: 'Coach Rivera', type: 'info' },
  { id: 'ann-4', timestamp: '00:22', timestampSeconds: 22, text: 'Strong lockout at the top — good control throughout.', coach: 'Coach Rivera', type: 'positive' },
];

export function ResultsPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { speak } = useSpeech();
  const [data, setData] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);
  // const [activeSection, setActiveSection] = useState<string | null>('keyFindings');

  useEffect(() => {
    document.title = 'Analysis Results - DONUT';
    speak('Analysis Results page');
    if (sessionId) {
      fetchAnalysisResult(sessionId).then((d) => {
        setData(d as unknown as AnalysisResult);
        setLoading(false);
        speak('Analysis completed. You can now view your results.');
      });
    }
  }, [sessionId]);

  if (loading || !data) return <Spinner size="lg" label="Loading results" />;
  /*
  const metrics = Object.entries(data.metrics).map(([key, value]) => ({
    key,
    label: metricLabels[key] || key.replace(/([A-Z])/g, ' $1').trim(),
    value,
  }));

  const overallScore = Math.round(metrics.reduce((s, m) => s + m.value, 0) / metrics.length);
  const grade = scoreGrade(overallScore);

  const radarData = metrics.map((m) => ({ metric: m.label, value: m.value }));

  const scoreByRep = data.scoreByRep.map((r) => ({ ...r, fill: repColors[r.label] }));
  */

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Analysis Results</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
            {data.sessionName} &mdash;{' '}
            {new Date(data.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <Button variant="secondary" size="sm" onClick={() => navigate(`/trainee/video-review/${sessionId}`)} data-announce="View Video button">
            <Play size={16} /> View Video
          </Button>
          <Button variant="secondary" size="sm" data-announce="Export PDF button">
            <FileDown size={16} /> Export PDF
          </Button>
          <Button variant="secondary" size="sm" data-announce="Share with Coach button">
            <Share2 size={16} /> Share with Coach
          </Button>
        </div>
      </div>

      {/*
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card padding="lg" className="flex items-center gap-6">
          <div className="relative shrink-0">
            <svg width="120" height="120" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="52" fill="none" stroke="var(--color-bg-tertiary)" strokeWidth="10" />
              <circle
                cx="60" cy="60" r="52"
                fill="none"
                stroke={overallScore >= 85 ? 'var(--color-success)' : overallScore >= 80 ? 'var(--color-warning)' : 'var(--color-danger)'}
                strokeWidth="10"
                strokeDasharray={`${overallScore * 3.267} 326.7`}
                strokeLinecap="round"
                transform="rotate(-90 60 60)"
              />
              <text x="60" y="60" textAnchor="middle" dominantBaseline="central" fontSize="32" fontWeight="bold" fill="var(--color-text-primary)">
                {overallScore}
              </text>
            </svg>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">OVERALL SCORE</p>
            <p className={`text-lg font-semibold ${overallScore >= 85 ? 'text-[var(--color-success)]' : overallScore >= 80 ? 'text-[var(--color-warning)]' : 'text-[var(--color-danger)]'}`}>
              {grade}
            </p>
            <p className="text-xs text-[var(--color-text-muted)]">Top 15% of all sessions</p>
          </div>
        </Card>
        <Card padding="lg" className="flex flex-col gap-3">
          <p className="text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider mb-1">Metric Breakdown</p>
          {metrics.map((m) => (
            <div key={m.key} className="flex items-center gap-3">
              <span className="text-sm text-[var(--color-text-primary)] w-36 shrink-0">{m.label}</span>
              <div className="flex-1 h-2 bg-[var(--color-bg-tertiary)] rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${m.value}%`,
                    backgroundColor: m.value >= 80 ? 'var(--color-success)' : m.value >= 60 ? 'var(--color-warning)' : 'var(--color-danger)',
                  }}
                />
              </div>
              <span className="text-sm font-medium text-[var(--color-text-primary)] w-8 text-right">{m.value}</span>
            </div>
          ))}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding="lg">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">PERFORMANCE RADAR</h2>
          <RadarChartWrapper
            data={radarData}
            angleKey="metric"
            values={[{ dataKey: 'value', color: 'var(--color-accent)', name: 'Score' }]}
            description="Radar chart showing performance across all metrics"
            height={300}
          />
        </Card>
        <Card padding="lg">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">SCORE BY REP</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={scoreByRep} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="rep" tickFormatter={(v: number) => `Rep ${v}`} stroke="var(--color-text-muted)" tick={{ fontSize: 12 }} />
              <YAxis domain={[0, 100]} stroke="var(--color-text-muted)" tick={{ fontSize: 12 }} />
              <Tooltip
                contentStyle={{ background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)', borderRadius: 8 }}
                labelStyle={{ color: 'var(--color-text-primary)' }}
                formatter={(value) => value != null ? `${value} - ${scoreLabel(value as number)}` : ''}
              />
              <Bar dataKey="score" name="Score" radius={[4, 4, 0, 0]}>
                {scoreByRep.map((entry, i) => (
                  <Cell key={i} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <div className="flex items-center justify-center gap-5 mt-3">
            {[
              { label: 'Excellent', color: 'var(--color-success)' },
              { label: 'Good', color: '#3B82F6' },
              { label: 'Needs Work', color: 'var(--color-warning)' },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: item.color }} />
                <span className="text-xs text-[var(--color-text-secondary)]">{item.label}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="flex flex-col gap-4">
        <AccordionSection
          title="Key Findings"
          count={data.keyFindings.length}
          open={activeSection === 'keyFindings'}
          onToggle={() => setActiveSection(activeSection === 'keyFindings' ? null : 'keyFindings')}
        >
          {data.keyFindings.map((f, i) => (
            <div key={i} className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] p-3 flex items-start gap-2 text-sm">
              {f.type === 'positive' ? (
                <Check size={18} className="text-[var(--color-success)] mt-0.5 shrink-0" />
              ) : f.type === 'warning' ? (
                <AlertTriangle size={18} className="text-[var(--color-warning)] mt-0.5 shrink-0" />
              ) : (
                <Info size={18} className="text-[var(--color-accent)] mt-0.5 shrink-0" />
              )}
              <span className="text-[var(--color-text-primary)]">{f.text}</span>
            </div>
          ))}
        </AccordionSection>
        <AccordionSection
          title="Coach Recommendations"
          count={data.coachRecommendations.length}
          open={activeSection === 'coachRecommendations'}
          onToggle={() => setActiveSection(activeSection === 'coachRecommendations' ? null : 'coachRecommendations')}
        >
          {data.coachRecommendations.map((r, i) => (
            <div key={i} className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] p-3 text-sm grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
              <span className={`inline-flex items-center text-xs font-bold px-2 py-0.5 rounded ${r.priority === 'HIGH' ? 'bg-[var(--color-danger)]/20 text-[var(--color-danger)]' : 'bg-[var(--color-text-muted)]/20 text-[var(--color-text-muted)]'}`}>
                {r.priority}
              </span>
              <span className="font-semibold text-[var(--color-text-primary)] self-center">{r.title}</span>
              <div />
              <p className="text-[var(--color-text-secondary)]">{r.detail}</p>
            </div>
          ))}
        </AccordionSection>
      </div>
      */}

      <VideoReview
        // videoSrc="http://vjs.zencdn.net/v/oceans.mp4"
        videoSrc="/videos/pose_sam_sweep.mp4"
        athleteName="Alex Chen"
        sessionName="Deadlift Mechanics"
        date="2026-06-11"
        initialAnnotations={sampleAnnotations}
        onBack={() => navigate('/trainee/results/session-placeholder')}
      />

    </div>
  );
}
