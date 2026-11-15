import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { STATUS_COLORS, TASK_STATUSES } from '../utils/constants.js';

export function TaskStatusChart({ byStatus, total }) {
  const data = TASK_STATUSES.map((s) => ({ name: s, value: byStatus[s] || 0 }));
  return (
    <div className="status-chart">
      <div style={{ position: 'relative', width: 180, height: 180 }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={58} outerRadius={84} paddingAngle={total ? 2 : 0} stroke="none" startAngle={90} endAngle={-270}>
              {data.map((d) => <Cell key={d.name} fill={STATUS_COLORS[d.name]} />)}
            </Pie>
            <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)' }} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center"><strong>{total}</strong><span>tasks</span></div>
      </div>
      <ul className="legend">
        {data.map((d) => (
          <li key={d.name}><i style={{ background: STATUS_COLORS[d.name] }} /><span className="grow">{d.name}</span><strong>{d.value}</strong></li>
        ))}
      </ul>
    </div>
  );
}

export function ProjectProgressChart({ data }) {
  const rows = data.map((p) => ({ ...p, label: p.name.length > 18 ? `${p.name.slice(0, 17)}…` : p.name }));
  return (
    <div style={{ width: '100%', height: Math.max(160, rows.length * 44) }}>
      <ResponsiveContainer>
        <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 24, top: 4, bottom: 4 }} barSize={14}>
          <XAxis type="number" domain={[0, 100]} hide />
          <YAxis type="category" dataKey="label" width={118} axisLine={false} tickLine={false} tick={{ fill: 'var(--ink-2)', fontSize: 13 }} />
          <Tooltip cursor={{ fill: 'var(--surface-2)' }} formatter={(v) => [`${v}%`, 'Complete']} contentStyle={{ borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)' }} />
          <Bar dataKey="percent" radius={[0, 8, 8, 0]} fill="var(--accent)" background={{ fill: 'var(--line)', radius: 8 }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ProgressRing({ value, size = 120, stroke = 12, label = 'complete' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${value}% ${label}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={value === 100 ? 'var(--success)' : 'var(--accent)'} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (c * value) / 100} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dashoffset .6s ease' }} />
      </svg>
      <div className="ring-text"><strong>{value}%</strong><span>{label}</span></div>
    </div>
  );
}
