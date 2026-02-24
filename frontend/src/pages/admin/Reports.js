import React, { useState, useEffect } from 'react';
import { reportingAPI } from '../../services/api';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { formatDate } from '../../utils/helpers';
import { Download, TrendingUp, MapPin, Users, DollarSign } from 'lucide-react';
import toast from 'react-hot-toast';

const STATUS_COLORS = {
  CONFIRMED: '#10b981', COMPLETED: '#6366f1', BOARDED: '#3b82f6',
  CANCELLED: '#ef4444', FAILED: '#f87171', PENDING: '#f59e0b',
};

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-default)', borderRadius: 10, padding: '0.75rem', fontSize: '0.8rem' }}>
      <div style={{ color: 'var(--text-muted)', marginBottom: 4 }}>{label}</div>
      {payload.map((entry, i) => (
        <div key={i} style={{ color: entry.color || 'var(--amber-500)', fontWeight: 700 }}>
          {entry.name}: {entry.name === 'revenue' ? `$${parseFloat(entry.value).toFixed(2)}` : entry.value}
        </div>
      ))}
    </div>
  );
};

const Reports = () => {
  const [period, setPeriod] = useState('daily');
  const [revenue, setRevenue] = useState(null);
  const [occupancy, setOccupancy] = useState(null);
  const [bookStats, setBookStats] = useState(null);
  const [topRoutes, setTopRoutes] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadAll(); }, [period]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [revRes, occRes, bsRes, trRes] = await Promise.all([
        reportingAPI.getRevenue({ period }),
        reportingAPI.getOccupancy(),
        reportingAPI.getBookingStats(),
        reportingAPI.getTopRoutes(),
      ]);
      setRevenue(revRes.data);
      setOccupancy(occRes.data);
      setBookStats(bsRes.data);
      setTopRoutes(trRes.data);
    } catch { toast.error('Failed to load reports.'); }
    finally { setLoading(false); }
  };

  const downloadCSV = () => {
    if (!revenue?.series) return;
    const rows = revenue.series.map(s => `${s.date},${s.revenue},${s.transactions}`);
    const csv = `Date,Revenue,Transactions\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `revenue_${period}_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Report downloaded!');
  };

  return (
    <div className="page-enter" style={{ minHeight: '100vh', padding: '2rem 0 4rem' }}>
      <div className="container">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>Analytics & Reports</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Last 30 days performance overview</p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {['daily', 'weekly', 'monthly'].map(p => (
              <button key={p} onClick={() => setPeriod(p)} className="btn btn-ghost btn-sm"
                style={{ textTransform: 'capitalize', borderColor: period === p ? 'var(--amber-500)' : 'var(--border-subtle)', color: period === p ? 'var(--amber-500)' : 'var(--text-secondary)' }}>
                {p}
              </button>
            ))}
            <button className="btn btn-secondary btn-sm" onClick={downloadCSV}>
              <Download size={14} /> Export CSV
            </button>
          </div>
        </div>

        {/* KPI cards */}
        <div className="grid-4 stagger" style={{ marginBottom: '2rem' }}>
          {[
            { label: 'Total Revenue', value: revenue ? `$${parseFloat(revenue.totals?.revenue || 0).toFixed(0)}` : '—', icon: DollarSign, color: '#f59e0b' },
            { label: 'Transactions', value: revenue?.totals?.transactions ?? '—', icon: TrendingUp, color: '#10b981' },
            { label: 'Avg Occupancy', value: occupancy ? `${occupancy.avg_occupancy}%` : '—', icon: Users, color: '#3b82f6' },
            { label: 'Top Route', value: topRoutes?.routes?.[0] ? `${topRoutes.routes[0].origin} → ${topRoutes.routes[0].destination}` : '—', icon: MapPin, color: '#6366f1' },
          ].map(card => (
            <div key={card.label} className="card animate-fade-in">
              <div style={{ width: 40, height: 40, borderRadius: 10, background: `${card.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '0.75rem' }}>
                <card.icon size={20} color={card.color} />
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', fontWeight: 800, marginBottom: 2 }}>{card.value}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{card.label}</div>
            </div>
          ))}
        </div>

        {/* Revenue Area Chart */}
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <h3 style={{ marginBottom: '1.5rem', fontSize: '1rem' }}>Revenue Over Time ({period})</h3>
          {loading ? <div className="skeleton" style={{ height: 260, borderRadius: 10 }} /> : (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={revenue?.series || []} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                <defs>
                  <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#f59e0b" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#475569' }} tickFormatter={d => d ? formatDate(d + 'T12:00:00').slice(0, 6) : ''} />
                <YAxis tick={{ fontSize: 10, fill: '#475569' }} tickFormatter={v => `$${v}`} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="revenue" name="revenue" stroke="#f59e0b" strokeWidth={2} fill="url(#revenueGrad)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
          {/* Booking status donut */}
          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontSize: '1rem' }}>Bookings by Status</h3>
            {loading ? <div className="skeleton" style={{ height: 200, borderRadius: 10 }} /> : (
              <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <PieChart width={150} height={150}>
                  <Pie data={bookStats?.by_status || []} cx={70} cy={70} innerRadius={44} outerRadius={68} dataKey="count" nameKey="status">
                    {(bookStats?.by_status || []).map((entry, i) => (
                      <Cell key={i} fill={STATUS_COLORS[entry.status] || '#475569'} />
                    ))}
                  </Pie>
                </PieChart>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
                  {(bookStats?.by_status || []).map(s => (
                    <div key={s.status} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem' }}>
                      <div style={{ width: 10, height: 10, borderRadius: 2, background: STATUS_COLORS[s.status] || '#475569', flexShrink: 0 }} />
                      <span style={{ color: 'var(--text-secondary)', flex: 1 }}>{s.status}</span>
                      <span style={{ fontWeight: 700 }}>{s.count}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{s.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Occupancy bar chart */}
          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontSize: '1rem' }}>Trip Occupancy</h3>
            {loading ? <div className="skeleton" style={{ height: 200, borderRadius: 10 }} /> : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={(occupancy?.trips || []).slice(0, 6)} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="route" tick={{ fontSize: 9, fill: '#475569' }} tickFormatter={r => r?.split(' → ')[1] || r} />
                  <YAxis tick={{ fontSize: 9, fill: '#475569' }} tickFormatter={v => `${v}%`} domain={[0, 100]} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="occupancy_rate" name="Occupancy %" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Top routes table */}
        <div className="card">
          <h3 style={{ marginBottom: '1.25rem', fontSize: '1rem' }}>Top Routes (30 days)</h3>
          {loading ? <div className="skeleton" style={{ height: 150, borderRadius: 10 }} /> : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-default)' }}>
                  {['#', 'Route', 'Bookings', 'Revenue'].map(h => (
                    <th key={h} style={{ padding: '0.5rem 1rem', textAlign: 'left', color: 'var(--text-muted)', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(topRoutes?.routes || []).map((route, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)', fontWeight: 700, fontSize: '0.8rem' }}>#{i + 1}</td>
                    <td style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>
                      {route.origin} <span style={{ color: 'var(--amber-500)' }}>→</span> {route.destination}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>{route.bookings.toLocaleString()}</td>
                    <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: 'var(--amber-500)' }}>${parseFloat(route.revenue).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

export default Reports;
