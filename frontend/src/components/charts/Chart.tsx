import {
  LineChart, Line, BarChart, Bar, Cell, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

interface ChartBaseProps {
  data: Record<string, unknown>[];
  description?: string;
  height?: number;
}

interface LineChartProps extends ChartBaseProps {
  lines: { dataKey: string; color: string; name?: string }[];
  xKey: string;
  xInterval?: number;
}

export function LineChartWrapper({ data, lines, xKey, description, height = 300, xInterval }: LineChartProps) {
  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
          <XAxis dataKey={xKey} stroke="var(--color-text-muted)" tick={{ fontSize: 12 }} interval={xInterval ?? 'preserveStartEnd'} />
          <YAxis stroke="var(--color-text-muted)" tick={{ fontSize: 12 }} domain={[0, 100]} />
          <Tooltip
            contentStyle={{ background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)', borderRadius: 8 }}
            labelStyle={{ color: 'var(--color-text-primary)' }}
          />
          <Legend />
          {lines.map((l) => (
            <Line key={l.dataKey} type="monotone" dataKey={l.dataKey} stroke={l.color} name={l.name || l.dataKey} strokeWidth={2} dot={{ r: 3 }} />
          ))}
        </LineChart>
      </ResponsiveContainer>
      {description && <p className="sr-only" aria-describedby="chart-desc">{description}</p>}
    </div>
  );
}

interface BarChartProps extends ChartBaseProps {
  bars: { dataKey: string; color: string; name?: string }[];
  xKey: string;
  layout?: 'horizontal' | 'vertical';
  barColorAccessor?: (entry: Record<string, unknown>, index: number) => string;
}

export function BarChartWrapper({ data, bars, xKey, description, height = 300, layout = 'vertical', barColorAccessor }: BarChartProps) {
  const isHorizontal = layout === 'horizontal';
  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout={isHorizontal ? 'vertical' : 'horizontal'} margin={{ top: 5, right: 20, left: 0, bottom: 5 }} maxBarSize={30}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
          {isHorizontal ? (
            <>
              <XAxis type="number" domain={[0, 100]} stroke="var(--color-text-muted)" tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey={xKey} stroke="var(--color-text-muted)" tick={{ fontSize: 12 }} width={90} />
            </>
          ) : (
            <>
              <XAxis type="category" dataKey={xKey} stroke="var(--color-text-muted)" tick={{ fontSize: 12 }} />
              <YAxis type="number" domain={[0, 100]} stroke="var(--color-text-muted)" tick={{ fontSize: 12 }} />
            </>
          )}
          <Tooltip
            contentStyle={{ background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)', borderRadius: 8 }}
            labelStyle={{ color: 'var(--color-text-primary)' }}
          />
          <Legend />
          {bars.map((b) => (
            <Bar key={b.dataKey} dataKey={b.dataKey} fill={b.color} name={b.name || b.dataKey} radius={isHorizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]}>
              {barColorAccessor && data.map((entry, i) => (
                <Cell key={i} fill={barColorAccessor(entry, i)} />
              ))}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
      {description && <p className="sr-only">{description}</p>}
    </div>
  );
}

interface RadarChartProps extends ChartBaseProps {
  angleKey: string;
  values: { dataKey: string; color: string; name?: string }[];
}

export function RadarChartWrapper({ data, angleKey, values, description, height = 300 }: RadarChartProps) {
  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <RadarChart data={data}>
          <PolarGrid stroke="var(--color-border)" />
          <PolarAngleAxis dataKey={angleKey} stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} />
          <PolarRadiusAxis angle={30} domain={[0, 100]} stroke="var(--color-text-muted)" tick={{ fontSize: 10 }} />
          {values.map((v) => (
            <Radar key={v.dataKey} name={v.name || v.dataKey} dataKey={v.dataKey} stroke={v.color} fill={v.color} fillOpacity={0.2} />
          ))}
          <Legend />
          <Tooltip
            contentStyle={{ background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)', borderRadius: 8 }}
            labelStyle={{ color: 'var(--color-text-primary)' }}
          />
        </RadarChart>
      </ResponsiveContainer>
      {description && <p className="sr-only">{description}</p>}
    </div>
  );
}
