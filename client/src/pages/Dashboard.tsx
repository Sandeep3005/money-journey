import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';

interface SectionHealth {
  emergency_fund: 'healthy' | 'incomplete' | 'missing';
  life_insurance: 'healthy' | 'incomplete' | 'missing';
  health_insurance: 'healthy' | 'missing';
  investments: 'healthy' | 'incomplete' | 'missing';
}

interface DashboardData {
  net_worth: number;
  monthly_surplus: number;
  total_income: number;
  total_emi: number;
  total_wish_savings: number;
  total_outstanding: number;
  loan_count: number;
  wishes_on_track: number;
  wishes_total: number;
  section_health: SectionHealth;
  alerts: string[];
}

type HealthStatus = 'healthy' | 'incomplete' | 'missing';

function formatINR(value: number): string {
  return '₹' + Math.abs(value).toLocaleString('en-IN');
}

interface HealthStripProps {
  icon: string;
  title: string;
  subtitle: string;
  status: HealthStatus;
  statusLabel: string;
  statusSub: string;
}

function HealthStrip({ icon, title, subtitle, status, statusLabel, statusSub }: HealthStripProps) {
  const scheme = status === 'healthy'
    ? { bg: 'bg-[#16a34a]/10', border: 'border-[#16a34a]/20', text: 'text-[#16a34a]', icon: 'check_circle' }
    : { bg: 'bg-[#d97706]/10', border: 'border-[#d97706]/20', text: 'text-[#d97706]', icon: 'warning' };

  return (
    <div className="bg-white rounded-lg px-4 py-4 shadow-[0_4px_12px_rgba(27,58,92,0.12)] border border-[#e0e3e5] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
      <div className="flex items-center gap-6">
        <div className="bg-[#1B3A5C]/5 p-4 rounded-lg text-[#1B3A5C]">
          <span className="material-symbols-outlined">{icon}</span>
        </div>
        <div>
          <h4 style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-semibold text-[#191c1e]">
            {title}
          </h4>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#505f76]">
            {subtitle}
          </p>
        </div>
      </div>
      <div className={`flex items-center gap-4 ${scheme.bg} px-4 py-3 rounded-lg border ${scheme.border}`}>
        <span className={`material-symbols-outlined ${scheme.text}`}>{scheme.icon}</span>
        <div>
          <span className={`text-sm font-semibold ${scheme.text} block`} style={{ fontFamily: "'Inter', sans-serif" }}>
            {statusLabel}
          </span>
          <span className="text-sm text-[#191c1e]" style={{ fontFamily: "'Inter', sans-serif" }}>
            {statusSub}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [alertDismissed, setAlertDismissed] = useState(false);

  const { data, isLoading } = useQuery<DashboardData>({
    queryKey: ['dashboard-v2'],
    queryFn: () => apiFetch<DashboardData>('/dashboard'),
    staleTime: 0,
  });

  if (isLoading || !data) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-[#43474e] text-base">
          Loading dashboard…
        </span>
      </div>
    );
  }

  const {
    net_worth,
    monthly_surplus,
    total_income,
    total_outstanding,
    loan_count,
    wishes_on_track,
    wishes_total,
    section_health,
    alerts,
  } = data;

  // Income health
  const incomeHealth: HealthStatus = total_income > 0 ? 'healthy' : 'missing';
  const incomeLabel = total_income > 0 ? 'Healthy' : 'Not set up';
  const incomeSub = total_income > 0 ? `${formatINR(total_income)}/mo combined` : 'No income recorded';

  // Liabilities health
  const liabHealth: HealthStatus = loan_count === 0 ? 'healthy' : 'incomplete';
  const liabLabel = loan_count === 0 ? 'No loans' : `${formatINR(total_outstanding)} outstanding`;
  const liabSub = loan_count === 0 ? 'No active loans recorded' : `${loan_count} loan${loan_count > 1 ? 's' : ''}`;

  // Emergency fund health labels
  const efLabels: Record<HealthStatus, string> = {
    healthy: 'Healthy',
    incomplete: 'Below target',
    missing: 'Not set up',
  };
  const efSubs: Record<HealthStatus, string> = {
    healthy: 'Target amount reached',
    incomplete: 'Savings below target',
    missing: 'No emergency fund recorded',
  };

  // Life insurance health labels
  const liLabels: Record<HealthStatus, string> = {
    healthy: 'All covered',
    incomplete: 'Partially covered',
    missing: 'Not set up',
  };
  const liSubs: Record<HealthStatus, string> = {
    healthy: 'Every contributor has a policy',
    incomplete: 'Some contributors have no policy',
    missing: 'No life insurance recorded',
  };

  // Health insurance health labels
  const hiLabel = section_health.health_insurance === 'healthy' ? 'Healthy' : 'Not set up';
  const hiSub = section_health.health_insurance === 'healthy' ? 'Policy active' : 'No health insurance recorded';

  // Investments health labels
  const invLabels: Record<HealthStatus, string> = {
    healthy: 'Healthy',
    incomplete: 'Incomplete',
    missing: 'Missing',
  };
  const invSubs: Record<HealthStatus, string> = {
    healthy: 'All journeys have components',
    incomplete: 'Some journeys missing components',
    missing: 'No journeys created',
  };

  // Wishes health
  const wishesHealth: HealthStatus =
    wishes_total === 0 ? 'missing' :
    wishes_on_track === wishes_total ? 'healthy' : 'incomplete';
  const wishesLabel =
    wishes_total === 0 ? 'No wishes set' :
    wishes_on_track === wishes_total ? 'All on track' :
    `${wishes_on_track} of ${wishes_total} on track`;
  const wishesSub =
    wishes_total === 0 ? 'Add your first wish to get started' :
    wishes_on_track === wishes_total ? 'All wishes are on schedule' :
    `${wishes_total - wishes_on_track} behind schedule`;

  const onTrackPct = wishes_total > 0 ? (wishes_on_track / wishes_total) * 100 : 0;

  return (
    <div className="bg-[#f7f9fb] min-h-screen">
      <main className="w-full max-w-[1200px] mx-auto px-6 py-12 flex flex-col gap-12">

        {/* Welcome + Alerts */}
        <div className="flex flex-col gap-6">
          <div>
            <h1
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              className="text-4xl font-bold text-[#002444] leading-tight"
            >
              Welcome back, {user?.name ?? 'there'}.
            </h1>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-lg text-[#505f76] mt-2">
              Here is a snapshot of your financial journey today.
            </p>
          </div>

          {alerts.length > 0 && !alertDismissed && (
            <div className="bg-[#ffddb1]/30 border border-[#ecbf80] rounded-lg px-4 py-4 shadow-[0_4px_12px_rgba(27,58,92,0.05)]">
              <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-2 text-[#d97706] font-semibold" style={{ fontFamily: "'Inter', sans-serif" }}>
                  <span className="material-symbols-outlined">warning</span>
                  {alerts.length} {alerts.length === 1 ? 'item needs' : 'items need'} your attention
                </div>
                <button
                  onClick={() => setAlertDismissed(true)}
                  className="text-[#73777f] hover:text-[#191c1e] transition-colors"
                  aria-label="Dismiss alerts"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
              <ul className="flex flex-col gap-1 pl-8">
                {alerts.map((alert, i) => (
                  <li
                    key={i}
                    className="flex items-center gap-2 text-sm text-[#191c1e]"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    <span className="material-symbols-outlined text-[16px] text-[#d97706]">error</span>
                    {alert}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Hero cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

          {/* Net Worth */}
          <div className="bg-white rounded-xl p-6 shadow-[0_4px_12px_rgba(27,58,92,0.12)] flex flex-col justify-between h-[180px] border border-[#e0e3e5]">
            <div className="flex justify-between items-start">
              <h3
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="text-xs font-semibold tracking-widest text-[#505f76] uppercase"
              >
                Net Worth
              </h3>
              <div className="flex items-center gap-1 bg-[#16a34a]/10 text-[#16a34a] px-2 py-1 rounded">
                <span className="material-symbols-outlined text-[16px]">trending_up</span>
              </div>
            </div>
            <div>
              <div
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className={`text-3xl font-semibold ${net_worth < 0 ? 'text-[#dc2626]' : 'text-[#002444]'}`}
              >
                {net_worth < 0 ? '-' : ''}{formatINR(net_worth)}
              </div>
              <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] mt-1">
                Total asset value across all accounts
              </p>
            </div>
          </div>

          {/* Monthly Surplus */}
          <div className="bg-white rounded-xl p-6 shadow-[0_4px_12px_rgba(27,58,92,0.12)] flex flex-col justify-between h-[180px] border border-[#e0e3e5]">
            <div className="flex justify-between items-start">
              <h3
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="text-xs font-semibold tracking-widest text-[#505f76] uppercase"
              >
                Monthly Surplus
              </h3>
              <span className="material-symbols-outlined text-[#73777f]">account_balance_wallet</span>
            </div>
            <div>
              <div
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className={`text-3xl font-semibold ${monthly_surplus < 0 ? 'text-[#dc2626]' : 'text-[#002444]'}`}
              >
                {monthly_surplus < 0 ? '-' : ''}{formatINR(monthly_surplus)}
              </div>
              <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] mt-1">
                after EMIs, wishes &amp; investments
              </p>
            </div>
          </div>

          {/* Wishes on Track */}
          <div className="bg-white rounded-xl p-6 shadow-[0_4px_12px_rgba(27,58,92,0.12)] flex flex-col justify-between h-[180px] border border-[#e0e3e5]">
            <div className="flex justify-between items-start">
              <h3
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="text-xs font-semibold tracking-widest text-[#505f76] uppercase"
              >
                Wishes on Track
              </h3>
              <span className="material-symbols-outlined text-[#73777f]">favorite</span>
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <span
                  style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                  className="text-3xl font-semibold text-[#002444]"
                >
                  {wishes_on_track}
                </span>
                <span
                  style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                  className="text-2xl font-semibold text-[#73777f]"
                >
                  / {wishes_total}
                </span>
              </div>
              {wishes_total > 0 && (
                <div className="mt-3 flex">
                  <div className="flex-grow bg-[#e0e3e5] h-2 rounded-full overflow-hidden flex">
                    <div className="bg-[#16a34a] h-full" style={{ width: `${onTrackPct}%` }} />
                    <div className="bg-[#d97706] h-full" style={{ width: `${100 - onTrackPct}%` }} />
                  </div>
                </div>
              )}
              <p style={{ fontFamily: "'Inter', sans-serif" }} className={`text-sm mt-2 ${wishes_total - wishes_on_track > 0 ? 'text-[#d97706]' : 'text-[#73777f]'}`}>
                {wishes_total === 0
                  ? 'No wishes added yet'
                  : wishes_on_track === wishes_total
                  ? 'All on track'
                  : `${wishes_total - wishes_on_track} behind schedule`}
              </p>
            </div>
          </div>

        </div>

        {/* Section health */}
        <div className="flex flex-col gap-4">
          <h2
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            className="text-2xl font-semibold text-[#002444]"
          >
            Journey Health
          </h2>

          <HealthStrip
            icon="payments"
            title="Income"
            subtitle="What comes in every month?"
            status={incomeHealth}
            statusLabel={incomeLabel}
            statusSub={incomeSub}
          />
          <HealthStrip
            icon="credit_card"
            title="Liabilities"
            subtitle="What do I owe?"
            status={liabHealth}
            statusLabel={liabLabel}
            statusSub={liabSub}
          />
          <HealthStrip
            icon="savings"
            title="Emergency Fund"
            subtitle="3–6 months of expenses saved?"
            status={section_health.emergency_fund}
            statusLabel={efLabels[section_health.emergency_fund]}
            statusSub={efSubs[section_health.emergency_fund]}
          />
          <HealthStrip
            icon="shield"
            title="Life Insurance"
            subtitle="Are all contributors covered?"
            status={section_health.life_insurance}
            statusLabel={liLabels[section_health.life_insurance]}
            statusSub={liSubs[section_health.life_insurance]}
          />
          <HealthStrip
            icon="health_and_safety"
            title="Health Insurance"
            subtitle="Is your family protected?"
            status={section_health.health_insurance}
            statusLabel={hiLabel}
            statusSub={hiSub}
          />
          <HealthStrip
            icon="trending_up"
            title="Investments"
            subtitle="Am I protected and building wealth?"
            status={section_health.investments}
            statusLabel={invLabels[section_health.investments]}
            statusSub={invSubs[section_health.investments]}
          />
          <HealthStrip
            icon="star"
            title="Wishes"
            subtitle="What am I saving to buy?"
            status={wishesHealth}
            statusLabel={wishesLabel}
            statusSub={wishesSub}
          />
        </div>

      </main>

      <footer className="bg-[#f2f4f6] border-t border-[#c3c6cf] mt-auto">
        <div className="w-full max-w-[1200px] mx-auto px-8 py-12 flex flex-col md:flex-row justify-between items-center gap-6">
          <div
            style={{ fontFamily: "'Inter', sans-serif" }}
            className="text-xs font-semibold tracking-widest text-[#002444] uppercase"
          >
            © 2024 Money Journey v2. All rights reserved.
          </div>
          <nav className="flex gap-6 flex-wrap justify-center">
            {['Privacy Policy', 'Terms of Service', 'Support', 'Security'].map((label) => (
              <span
                key={label}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="text-sm text-[#73777f]"
              >
                {label}
              </span>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
