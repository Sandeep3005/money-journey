import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Flag, Users, Calendar, AlertTriangle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Progress } from '../components/ui/progress';
import { Button } from '../components/ui/button';
import { apiFetch } from '../lib/api';
import { generateReport } from '../lib/generateReport';
import type { ReportJourney } from '../lib/generateReport';

interface DashboardJourney {
  id: number;
  name: string;
  journey_type: 'long' | 'short';
  journey_subtype: string | null;
  target_amount: number;
  target_date: string | null;
  current_total: number;
  component_count: number;
  flag_count: number;
  contributors: string | null;
}

// Format rupee amounts using Indian number system: ₹XX,XX,XXX
function formatINR(value: number): string {
  return '₹' + value.toLocaleString('en-IN');
}

// Derive user initials for the topbar avatar (up to 2 characters)
function getInitials(name: string): string {
  return name
    .split(' ')
    .map(p => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function Dashboard() {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();

  const handleDownloadReport = async () => {
    const data = await apiFetch<ReportJourney[]>('/journeys/report');
    generateReport(data, user?.name ?? 'User');
  };

  const { data: journeys = [], isLoading } = useQuery<DashboardJourney[]>({
    queryKey: ['dashboard'],
    queryFn: async () => apiFetch<DashboardJourney[]>('/journeys/dashboard'),
  });

  // Aggregated stat totals
  const totalInvested = journeys.reduce((s, j) => s + j.current_total, 0);
  const totalComponents = journeys.reduce((s, j) => s + j.component_count, 0);
  const totalFlags = journeys.reduce((s, j) => s + j.flag_count, 0);

  // Journeys that have at least one nominee flag (for alert banner copy)
  const flaggedJourneys = journeys.filter(j => j.flag_count > 0);

  return (
    <div className="min-h-screen" style={{ background: '#f7f9fc' }}>
      {/* Topbar */}
      <header
        className="sticky top-0 z-50 flex items-center justify-between"
        style={{
          height: '60px',
          background: 'white',
          borderBottom: '1px solid #dde3ed',
          padding: '0 32px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        }}
      >
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div
            className="flex items-center justify-center rounded"
            style={{ width: 28, height: 28, background: '#1a4189', borderRadius: 6 }}
          >
            <span style={{ color: 'white', fontSize: 11, fontWeight: 600 }}>MJ</span>
          </div>
          <span style={{ fontSize: 16, fontWeight: 600, color: '#1a2a47' }}>Money Journey</span>
        </div>

        {/* Nav links */}
        <nav className="flex items-center">
          {[
            { label: 'Dashboard', active: true, onClick: () => { } },
            { label: 'Journeys', active: false, onClick: () => navigate('/setup') },
            { label: 'Reports', active: false, onClick: () => { } },
          ].map(link => (
            <button
              key={link.label}
              onClick={link.onClick}
              style={{
                height: 60,
                padding: '0 16px',
                fontSize: 13,
                fontWeight: link.active ? 600 : 400,
                color: link.active ? '#1a4189' : '#5a6a82',
                background: 'none',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: 2,
                borderBottomColor: link.active ? '#1a4189' : 'transparent',
                cursor: link.label === 'Reports' ? 'default' : 'pointer',
                transition: 'color 0.15s',
              }}
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Avatar + name */}
        {user && (
          <div className="flex items-center gap-2">
            <div
              className="flex items-center justify-center rounded-full"
              style={{ width: 30, height: 30, background: '#1a4189', flexShrink: 0 }}
            >
              <span style={{ color: 'white', fontSize: 11, fontWeight: 600 }}>
                {getInitials(user.name)}
              </span>
            </div>
            <span style={{ fontSize: 13, color: '#5a6a82' }}>
              {user.name}{' '}
              <span style={{ color: '#8a9aae' }}>
                ({isAdmin ? 'Admin' : 'Contributor'})
              </span>
            </span>
          </div>
        )}
      </header>

      {/* Body */}
      <main style={{ padding: 32 }}>
        {/* Dashboard header */}
        <div
          className="flex items-start justify-between"
          style={{ marginBottom: 24 }}
        >
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 600, color: '#1a2a47', lineHeight: 1.0 }}>
              Dashboard
            </h1>
            <p style={{ fontSize: 13, color: '#7a8a9e', marginTop: 4 }}>
              {journeys.length} {journeys.length === 1 ? 'journey' : 'journeys'} · Last updated today
            </p>
          </div>
          <Button onClick={handleDownloadReport} style={{ background: '#1a4189' }}>
            Get PDF Report
          </Button>
        </div>

        {isLoading ? (
          <div style={{ fontSize: 13, color: '#5a6a7e' }}>Loading...</div>
        ) : (
          <>
            {/* Global alert banner — only shown when totalFlags > 0 */}
            {totalFlags > 0 && (
              <div
                style={{
                  background: '#fff8ec',
                  border: '1px solid #fcd97a',
                  borderLeft: '3px solid #e88c00',
                  borderRadius: 6,
                  padding: '8px 16px',
                  marginBottom: 20,
                  fontSize: 13,
                  color: '#7a4a00',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <AlertTriangle size={13} />
                <span>
                  <strong>
                    {flaggedJourneys.length === 1
                      ? '1 journey has'
                      : `${flaggedJourneys.length} journeys have`}{' '}
                    components with missing nominee details.
                  </strong>
                  {flaggedJourneys.length > 0 && (
                    <> Review needed for {flaggedJourneys.map(j => j.name).join(' and ')}.</>
                  )}
                </span>
              </div>
            )}

            {/* Stat cards */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 12,
                marginBottom: 24,
              }}
            >
              {/* Total Invested */}
              <div
                style={{
                  background: 'white',
                  border: '1px solid #dde3ed',
                  borderRadius: 8,
                  padding: '16px 20px',
                }}
              >
                <p style={{ fontSize: 11, fontWeight: 600, color: '#8a9aae', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                  Total Invested
                </p>
                <p style={{ fontSize: 22, fontWeight: 600, color: '#1a2a47', lineHeight: 1.0 }}>
                  {formatINR(totalInvested)}
                </p>
                <p style={{ fontSize: 13, color: '#8a9aae', marginTop: 4 }}>
                  across {journeys.length} {journeys.length === 1 ? 'journey' : 'journeys'}
                </p>
              </div>

              {/* Active Components */}
              <div
                style={{
                  background: 'white',
                  border: '1px solid #dde3ed',
                  borderRadius: 8,
                  padding: '16px 20px',
                }}
              >
                <p style={{ fontSize: 11, fontWeight: 600, color: '#8a9aae', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                  Active Components
                </p>
                <p style={{ fontSize: 22, fontWeight: 600, color: '#1a2a47', lineHeight: 1.0 }}>
                  {totalComponents}
                </p>
                <p style={{ fontSize: 13, color: '#8a9aae', marginTop: 4 }}>
                  investment instruments
                </p>
              </div>

              {/* Nominee Flags */}
              <div
                style={{
                  background: 'white',
                  border: '1px solid #dde3ed',
                  borderRadius: 8,
                  padding: '16px 20px',
                }}
              >
                <p style={{ fontSize: 11, fontWeight: 600, color: '#8a9aae', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                  Nominee Flags
                </p>
                <p style={{ fontSize: 22, fontWeight: 600, lineHeight: 1.0, color: totalFlags > 0 ? '#c0392b' : '#1a2a47' }}>
                  {totalFlags}
                </p>
                <p style={{ fontSize: 13, color: '#8a9aae', marginTop: 4 }}>
                  {totalFlags > 0 ? 'action needed' : 'all clear'}
                </p>
              </div>
            </div>

            {/* Journey cards or empty state */}
            {journeys.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 0' }}>
                <p style={{ fontSize: 16, fontWeight: 600, color: '#1a2a47', marginBottom: 8 }}>
                  No journeys yet
                </p>
                <p style={{ fontSize: 13, color: '#5a6a7e', marginBottom: 24 }}>
                  Add your first journey to start tracking your financial goals.
                </p>
                {isAdmin && (
                  <Button onClick={() => navigate('/setup')} style={{ background: '#1a4189' }}>
                    + Add journey
                  </Button>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {journeys.map(journey => {
                  const pct = journey.target_amount > 0
                    ? Math.min(100, (journey.current_total / journey.target_amount) * 100)
                    : 0;
                  const isLong = journey.journey_type === 'long';
                  const contributorNames = journey.contributors
                    ? journey.contributors.split(',').map(s => s.trim()).join(', ')
                    : '';

                  return (
                    <div
                      key={journey.id}
                      onClick={() => navigate('/setup')}
                      style={{
                        background: 'white',
                        border: '1px solid #dde3ed',
                        borderRadius: 8,
                        padding: '20px 24px',
                        cursor: 'pointer',
                        display: 'grid',
                        gridTemplateColumns: '1fr auto',
                        gap: 16,
                        alignItems: 'center',
                        transition: 'box-shadow 0.15s, border-color 0.15s',
                      }}
                      onMouseEnter={e => {
                        (e.currentTarget as HTMLDivElement).style.borderColor = '#b8c8e0';
                        (e.currentTarget as HTMLDivElement).style.boxShadow = '0 3px 8px rgba(0,0,0,0.07)';
                      }}
                      onMouseLeave={e => {
                        (e.currentTarget as HTMLDivElement).style.borderColor = '#dde3ed';
                        (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
                      }}
                    >
                      {/* Left column */}
                      <div>
                        <p style={{ fontSize: 16, fontWeight: 600, color: '#1a2a47', marginBottom: 4 }}>
                          {journey.name}
                        </p>
                        <p style={{ fontSize: 11, color: '#8a9aae', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 12 }}>
                          {isLong ? 'Long-term' : 'Short-term'} · {journey.component_count} {journey.component_count === 1 ? 'component' : 'components'}
                        </p>

                        {/* Progress bar */}
                        <Progress
                          value={pct}
                          className={`h-[6px] max-w-[400px] mb-2 ${isLong ? '[&>div]:bg-[#1a4189]' : '[&>div]:bg-[#22863a]'}`}
                        />

                        {/* Meta line */}
                        <div style={{ fontSize: 13, color: '#8a9aae', display: 'flex', alignItems: 'center', gap: 12 }}>
                          {contributorNames && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Users size={13} />
                              {contributorNames}
                            </span>
                          )}
                          {journey.target_date && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Calendar size={13} />
                              Target: {journey.target_date.slice(0, 4)}
                            </span>
                          )}
                        </div>

                        {/* Flag badge — only when flag_count > 0 (D-04: silent clean state) */}
                        {journey.flag_count > 0 && (
                          <div
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 11,
                              color: '#c0392b',
                              background: '#fff0ee',
                              border: '1px solid #fcc',
                              borderRadius: 4,
                              padding: '4px 8px',
                              marginTop: 8,
                            }}
                          >
                            <Flag size={11} />
                            {journey.flag_count} {journey.flag_count === 1 ? 'nominee missing' : 'nominees missing'}
                          </div>
                        )}
                      </div>

                      {/* Right column */}
                      <div style={{ textAlign: 'right', minWidth: 120 }}>
                        <p style={{ fontSize: 16, fontWeight: 600, color: '#1a4189' }}>
                          {formatINR(journey.current_total)}
                        </p>
                        <p style={{ fontSize: 13, color: '#8a9aae', marginTop: 4 }}>
                          of {formatINR(journey.target_amount)}
                        </p>
                        <p
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            marginTop: 8,
                            color: isLong ? '#1a4189' : '#22863a',
                          }}
                        >
                          {pct.toFixed(1)}%
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
