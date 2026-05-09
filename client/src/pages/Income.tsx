import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';

interface Contributor {
  id: number;
  name: string;
  role: 'admin' | 'contributor';
}

interface IncomeRow {
  contributor_id: number;
  contributor_name: string;
  net_take_home: number;
  income_tax_tds: number;
  pf_contribution: number;
  barclays_stock_amount: number;
}

// Admin response: array with contributor_name joined in
interface AdminIncomeItem extends IncomeRow {
  id: number;
}

// Non-admin response: single row without contributor_name
interface SelfIncomeItem {
  id: number;
  contributor_id: number;
  net_take_home: number;
  income_tax_tds: number;
  pf_contribution: number;
  barclays_stock_amount: number;
}

type IncomePayload = Pick<IncomeRow, 'net_take_home' | 'income_tax_tds' | 'pf_contribution' | 'barclays_stock_amount'>;

const ZERO_INCOME: IncomePayload = {
  net_take_home: 0,
  income_tax_tds: 0,
  pf_contribution: 0,
  barclays_stock_amount: 0,
};

const FIELD_LABELS: { key: keyof IncomePayload; label: string }[] = [
  { key: 'net_take_home', label: 'Net Take-Home' },
  { key: 'income_tax_tds', label: 'Income Tax (TDS)' },
  { key: 'pf_contribution', label: 'PF Contribution' },
  { key: 'barclays_stock_amount', label: 'Barclays Stock Purchase' },
];

function formatINR(value: number): string {
  return '₹' + value.toLocaleString('en-IN');
}

export default function Income() {
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<IncomePayload>(ZERO_INCOME);

  const { data: contributors = [] } = useQuery<Contributor[]>({
    queryKey: ['contributors'],
    queryFn: () => apiFetch<Contributor[]>('/contributors'),
  });

  const { data: incomeRaw, isLoading } = useQuery<AdminIncomeItem[] | SelfIncomeItem | null>({
    queryKey: ['income'],
    queryFn: () => apiFetch<AdminIncomeItem[] | SelfIncomeItem | null>('/income'),
  });

  // Normalize raw response into contributorId → IncomeRow map
  const incomeMap = useMemo((): Map<number, IncomeRow> => {
    const map = new Map<number, IncomeRow>();
    if (!incomeRaw) return map;
    if (Array.isArray(incomeRaw)) {
      for (const row of incomeRaw) map.set(row.contributor_id, row);
    } else {
      map.set(incomeRaw.contributor_id, {
        ...incomeRaw,
        contributor_name: user?.name ?? '',
      });
    }
    return map;
  }, [incomeRaw, user?.name]);

  const activeId = selectedId ?? user?.id ?? null;
  const activeContributor = contributors.find((c) => c.id === activeId);
  const activeIncome = activeId !== null ? (incomeMap.get(activeId) ?? null) : null;
  const gross = activeIncome
    ? activeIncome.net_take_home + activeIncome.income_tax_tds + activeIncome.pf_contribution + activeIncome.barclays_stock_amount
    : 0;
  const draftGross = draft.net_take_home + draft.income_tax_tds + draft.pf_contribution + draft.barclays_stock_amount;

  const saveMutation = useMutation({
    mutationFn: (payload: IncomePayload) =>
      apiFetch<SelfIncomeItem>(`/income/${activeId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['income'] });
      qc.invalidateQueries({ queryKey: ['dashboard-v2'] });
      setEditing(false);
    },
  });

  const startEdit = () => {
    setDraft({
      net_take_home: activeIncome?.net_take_home ?? 0,
      income_tax_tds: activeIncome?.income_tax_tds ?? 0,
      pf_contribution: activeIncome?.pf_contribution ?? 0,
      barclays_stock_amount: activeIncome?.barclays_stock_amount ?? 0,
    });
    setEditing(true);
  };

  const showTabs = isAdmin && contributors.length > 1;

  const householdRows = isAdmin
    ? contributors.map((c) => ({ name: c.name, take_home: incomeMap.get(c.id)?.net_take_home ?? 0 }))
    : user
    ? [{ name: user.name, take_home: incomeMap.get(user.id)?.net_take_home ?? 0 }]
    : [];
  const totalTakeHome = householdRows.reduce((s, r) => s + r.take_home, 0);

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-[#43474e] text-base">
          Loading…
        </span>
      </div>
    );
  }

  return (
    <div className="bg-[#f7f9fb] min-h-screen">
      <main className="w-full max-w-[1200px] mx-auto px-6 py-12 flex flex-col gap-12">

        {/* Page header */}
        <header className="flex flex-col gap-2">
          <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-4xl font-bold text-[#002444]">
            Income
          </h1>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-lg text-[#43474e]">
            What comes in every month?
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">

          {/* Left column */}
          <div className="lg:col-span-8 flex flex-col gap-6">

            {/* Contributor tabs (admin only, 2+ contributors) */}
            {showTabs && (
              <div className="flex border-b border-[#c3c6cf]/30">
                {contributors.map((c) => {
                  const active = c.id === activeId;
                  return (
                    <button
                      key={c.id}
                      onClick={() => { setSelectedId(c.id); setEditing(false); }}
                      style={{ fontFamily: "'Inter', sans-serif" }}
                      className={[
                        'px-6 py-4 text-base transition-colors',
                        active
                          ? 'text-[#002444] border-b-2 border-[#002444] font-semibold'
                          : 'text-[#43474e] hover:text-[#002444]',
                      ].join(' ')}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Income card */}
            <div className="bg-white rounded-xl p-6 shadow-[0_4px_12px_rgba(27,58,92,0.12)] flex flex-col gap-6 relative">
              {!editing && (
                <button
                  onClick={startEdit}
                  aria-label="Edit income"
                  className="absolute top-6 right-6 text-[#43474e] hover:text-[#002444] transition-colors"
                >
                  <span className="material-symbols-outlined">edit</span>
                </button>
              )}

              <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#191c1e] pr-10">
                {(activeContributor?.name ?? user?.name ?? '')}'s Monthly Salary Details
              </h3>

              {editing ? (
                <div className="flex flex-col gap-4">
                  {FIELD_LABELS.map(({ key, label }) => (
                    <div key={key} className="flex justify-between items-center py-2 border-b border-[#c3c6cf]/30 gap-4">
                      <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#43474e] whitespace-nowrap">
                        {label}
                      </label>
                      <div className="flex items-center gap-1">
                        <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-[#43474e]">₹</span>
                        <input
                          type="number"
                          min={0}
                          value={draft[key]}
                          onChange={(e) => setDraft((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                          style={{ fontFamily: "'Inter', sans-serif" }}
                          className="w-36 text-right border border-[#c3c6cf] rounded-lg px-3 py-1.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C]"
                        />
                      </div>
                    </div>
                  ))}
                  <div className="flex justify-between items-center pt-4 pb-2 mt-2 bg-[#f7f9fb] px-4 rounded-lg border border-[#abc9f2]/50">
                    <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#002444] font-semibold">Gross Salary</span>
                    <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#002444] font-bold">{formatINR(draftGross)}</span>
                  </div>
                  {saveMutation.isError && (
                    <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">
                      {(saveMutation.error as Error)?.message || 'Failed to save. Please try again.'}
                    </p>
                  )}
                  <div className="flex gap-3 pt-2">
                    <button
                      onClick={() => saveMutation.mutate(draft)}
                      disabled={saveMutation.isPending}
                      style={{ fontFamily: "'Inter', sans-serif" }}
                      className="flex-1 bg-[#1B3A5C] text-white py-3 px-6 rounded-lg text-base font-medium hover:bg-[#002444] transition-colors disabled:opacity-50"
                    >
                      {saveMutation.isPending ? 'Saving…' : 'Save'}
                    </button>
                    <button
                      onClick={() => setEditing(false)}
                      disabled={saveMutation.isPending}
                      style={{ fontFamily: "'Inter', sans-serif" }}
                      className="flex-1 border border-[#c3c6cf] text-[#43474e] py-3 px-6 rounded-lg text-base font-medium hover:bg-[#f2f4f6] transition-colors disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {FIELD_LABELS.map(({ key, label }) => (
                    <div key={key} className="flex justify-between items-center py-2 border-b border-[#c3c6cf]/30">
                      <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#43474e]">{label}</span>
                      <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">
                        {formatINR(activeIncome?.[key] ?? 0)}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between items-center pt-4 pb-2 mt-2 bg-[#f7f9fb] px-4 rounded-lg border border-[#abc9f2]/50">
                    <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#002444] font-semibold">Gross Salary</span>
                    <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#002444] font-bold">{formatINR(gross)}</span>
                  </div>
                </div>
              )}

            </div>

          </div>

          {/* Right column — Combined Household */}
          <aside className="lg:col-span-4">
            <div className="bg-[#1B3A5C] rounded-xl p-6 text-white shadow-[0_8px_20px_rgba(27,58,92,0.15)] flex flex-col gap-6">
              <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold">
                Combined Household
              </h3>
              <div className="flex flex-col gap-4 mb-2">
                {householdRows.map((row) => (
                  <div key={row.name} className="flex justify-between items-center opacity-80">
                    <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base">{row.name}</span>
                    <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium">{formatINR(row.take_home)}</span>
                  </div>
                ))}
              </div>
              <div className="pt-4 border-t border-white/20 flex justify-between items-end">
                <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm opacity-90 pb-1">Total Take-Home</span>
                <div>
                  <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-3xl font-bold tracking-tight">
                    {formatINR(totalTakeHome)}
                  </span>
                  <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-normal opacity-80">/mo</span>
                </div>
              </div>
            </div>
          </aside>

        </div>
      </main>

      <footer className="bg-[#f2f4f6] border-t border-[#c3c6cf] mt-auto">
        <div className="w-full max-w-[1200px] mx-auto px-8 py-12 flex flex-col md:flex-row justify-between items-center gap-6">
          <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#002444]">
            Money Journey v2
          </div>
          <nav className="flex gap-6 flex-wrap justify-center">
            {['Support', 'Privacy Policy', 'Terms of Service', 'Security'].map((label) => (
              <span key={label} style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">{label}</span>
            ))}
          </nav>
          <div style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#191c1e]">
            © 2024 Money Journey v2. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
