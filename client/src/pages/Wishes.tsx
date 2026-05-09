import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';

interface Wish {
  id: number;
  name: string;
  target_amount: number;
  monthly_saving: number;
  current_amount: number;
  target_date: string | null;
  interest_rate: number | null;
  monthly_debit_date: number | null;
  sort_order: number;
}

interface WishFormState {
  name: string;
  target_amount: number;
  monthly_saving: number;
  current_amount: number;
  target_date: string;
  interest_rate: number | '';
  monthly_debit_date: number | '';
}

function emptyForm(): WishFormState {
  return { name: '', target_amount: 0, monthly_saving: 0, current_amount: 0, target_date: '', interest_rate: '', monthly_debit_date: '' };
}

function wishToForm(w: Wish): WishFormState {
  return {
    name: w.name,
    target_amount: w.target_amount,
    monthly_saving: w.monthly_saving,
    current_amount: w.current_amount,
    target_date: w.target_date ?? '',
    interest_rate: w.interest_rate ?? '',
    monthly_debit_date: w.monthly_debit_date ?? '',
  };
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]);
}

function formatINR(v: number): string {
  return '₹' + v.toLocaleString('en-IN');
}

function formatTargetDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

function monthsLeft(dateStr: string, today: Date): number {
  const target = new Date(dateStr + 'T00:00:00');
  return Math.max(
    0,
    (target.getFullYear() - today.getFullYear()) * 12 + (target.getMonth() - today.getMonth()),
  );
}

/**
 * Project the savings balance after `months` months.
 * If interest_rate is set: uses compound interest compounded quarterly,
 * converted to an equivalent monthly rate for the annuity calculation.
 * Formula: FV = P×(1+m)^n + PMT×[(1+m)^n − 1]/m
 *   where m = (1 + r/4)^(1/3) − 1  (quarterly rate → monthly equivalent)
 */
function projectedAmount(wish: Wish, months: number): number {
  if (months <= 0) return wish.current_amount;
  const r = wish.interest_rate;
  if (!r || r === 0) {
    return wish.current_amount + wish.monthly_saving * months;
  }
  const m = Math.pow(1 + r / 400, 1 / 3) - 1; // monthly equivalent rate
  const growth = Math.pow(1 + m, months);
  const fvCurrent = wish.current_amount * growth;
  const fvSavings = wish.monthly_saving > 0 ? wish.monthly_saving * (growth - 1) / m : 0;
  return fvCurrent + fvSavings;
}

function checkOnTrack(wish: Wish, today: Date): boolean {
  if (!wish.target_date) return wish.monthly_saving > 0;
  const ml = monthsLeft(wish.target_date, today);
  return projectedAmount(wish, ml) >= wish.target_amount;
}

function neededMonthly(wish: Wish, today: Date): number {
  if (!wish.target_date) return 0;
  const n = Math.max(1, monthsLeft(wish.target_date, today));
  const r = wish.interest_rate;
  if (!r || r === 0) {
    return Math.ceil((wish.target_amount - wish.current_amount) / n);
  }
  const m = Math.pow(1 + r / 400, 1 / 3) - 1;
  const growth = Math.pow(1 + m, n);
  const fvCurrent = wish.current_amount * growth;
  const remaining = wish.target_amount - fvCurrent;
  if (remaining <= 0) return 0;
  return Math.ceil(remaining * m / (growth - 1));
}

// ── Wish Card ──────────────────────────────────────────────────────────────────

interface WishCardProps {
  wish: Wish;
  onTrack: boolean;
  today: Date;
  isAdmin: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

function WishCard({ wish, onTrack, today, isAdmin, onEdit, onDelete }: WishCardProps) {
  const pct = wish.target_amount > 0
    ? Math.min(100, Math.max(0, (wish.current_amount / wish.target_amount) * 100))
    : 0;
  const needed = !onTrack ? neededMonthly(wish, today) : 0;
  const barColor = onTrack ? '#16a34a' : '#d97706';

  return (
    <article className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.12)] border border-[#e6e8ea] flex flex-col hover:shadow-[0_8px_20px_rgba(27,58,92,0.15)] transition-shadow duration-200 relative overflow-hidden">
      {/* Top accent bar */}
      <div className="absolute top-0 left-0 w-full h-1" style={{ background: barColor }} />

      <div className="p-6 flex flex-col gap-6 flex-1 pt-7">
        {/* Card header */}
        <div className="flex justify-between items-start">
          <div className="flex-1 pr-3">
            <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#191c1e] mb-1">
              {wish.name}
            </h3>
            <div className="flex items-center gap-1 text-[#43474e] text-sm" style={{ fontFamily: "'Inter', sans-serif" }}>
              <span className="material-symbols-outlined text-[16px]">group</span>
              Household
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onTrack ? (
              <span
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="bg-[#16a34a]/10 text-[#16a34a] text-xs font-semibold px-3 py-1.5 rounded-full flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px]">check_circle</span>
                On Track
              </span>
            ) : (
              <span
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="bg-[#d97706]/10 text-[#d97706] text-xs font-semibold px-3 py-1.5 rounded-full flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px]">warning</span>
                Behind
              </span>
            )}
            <button onClick={onEdit} aria-label="Edit wish" className="text-[#43474e] hover:text-[#002444] transition-colors p-1">
              <span className="material-symbols-outlined text-[20px]">edit</span>
            </button>
            {isAdmin && (
              <button onClick={onDelete} aria-label="Delete wish" className="text-[#43474e] hover:text-[#ba1a1a] transition-colors p-1">
                <span className="material-symbols-outlined text-[20px]">delete</span>
              </button>
            )}
          </div>
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 gap-4 flex-1">
          <div>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] mb-1">Target Amount</p>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">{formatINR(wish.target_amount)}</p>
          </div>
          <div>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] mb-1">Currently Saved</p>
            <p
              style={{ fontFamily: "'Inter', sans-serif" }}
              className={`text-base font-medium ${onTrack ? 'text-[#16a34a]' : 'text-[#191c1e]'}`}
            >
              {formatINR(wish.current_amount)}
            </p>
          </div>
          <div>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] mb-1">Monthly Contrib.</p>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#43474e]">{formatINR(wish.monthly_saving)}</p>
          </div>
          <div>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] mb-1">Target Date</p>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">{formatTargetDate(wish.target_date)}</p>
          </div>
          <div>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] mb-1">Debit Date</p>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">
              {wish.monthly_debit_date ? `${ordinal(wish.monthly_debit_date)} of month` : '—'}
            </p>
          </div>
          <div>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] mb-1">Interest Rate</p>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">
              {wish.interest_rate ? `${wish.interest_rate}% p.a.` : '—'}
            </p>
          </div>
        </div>

        {/* Behind hint */}
        {!onTrack && needed > 0 && (
          <div className="bg-[#ffdad6]/20 px-4 py-3 rounded-lg flex items-start gap-2">
            <span className="material-symbols-outlined text-[#d97706] text-[18px] mt-0.5">info</span>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">
              Need <span className="font-semibold">{formatINR(needed)}/mo</span> to stay on track
            </p>
          </div>
        )}

        {/* Progress */}
        <div className="pt-4 border-t border-[#c3c6cf]">
          <div className="flex justify-between mb-1">
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">Progress</span>
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold text-[#43474e]">{pct.toFixed(0)}%</span>
          </div>
          <div className="w-full bg-[#e6e8ea] h-2 rounded-full overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: barColor }} />
          </div>
        </div>
      </div>
    </article>
  );
}

// ── Wish Modal ─────────────────────────────────────────────────────────────────

interface WishModalProps {
  form: WishFormState;
  setForm: React.Dispatch<React.SetStateAction<WishFormState>>;
  isEdit: boolean;
  isPending: boolean;
  isError: boolean;
  onSave: () => void;
  onClose: () => void;
}

function WishModal({ form, setForm, isEdit, isPending, isError, onSave, onClose }: WishModalProps) {
  const set = (key: keyof WishFormState, value: string | number) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
      <div className="bg-white rounded-xl shadow-[0_8px_32px_rgba(27,58,92,0.2)] w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center px-6 py-5 border-b border-[#e0e3e5]">
          <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-xl font-semibold text-[#191c1e]">
            {isEdit ? 'Edit Wish' : 'Add Wish'}
          </h2>
          <button onClick={onClose} className="text-[#43474e] hover:text-[#191c1e] transition-colors">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="px-6 py-6 flex flex-col gap-5">
          {/* Name */}
          <div className="flex flex-col gap-1.5">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
              Wish Name *
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="e.g. New iPhone"
              style={{ fontFamily: "'Inter', sans-serif" }}
              className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C] placeholder:text-[#43474e]/40"
            />
          </div>

          {/* Target amount */}
          <div className="flex flex-col gap-1.5">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
              Target Amount (₹) *
            </label>
            <input
              type="number"
              min={1}
              value={form.target_amount}
              onChange={(e) => set('target_amount', Number(e.target.value))}
              style={{ fontFamily: "'Inter', sans-serif" }}
              className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C]"
            />
          </div>

          {/* Amounts row */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
                Saved So Far (₹)
              </label>
              <input
                type="number"
                min={0}
                value={form.current_amount}
                onChange={(e) => set('current_amount', Number(e.target.value))}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C]"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
                Monthly Saving (₹)
              </label>
              <input
                type="number"
                min={0}
                value={form.monthly_saving}
                onChange={(e) => set('monthly_saving', Number(e.target.value))}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C]"
              />
            </div>
          </div>

          {/* Interest Rate */}
          <div className="flex flex-col gap-1.5">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
              Interest Rate (% p.a.) <span className="normal-case font-normal text-[#73777f]">— compounded quarterly, optional</span>
            </label>
            <input
              type="number"
              min={0}
              max={100}
              step={0.01}
              value={form.interest_rate}
              onChange={(e) => set('interest_rate', e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="e.g. 7.5"
              style={{ fontFamily: "'Inter', sans-serif" }}
              className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C] placeholder:text-[#43474e]/40"
            />
          </div>

          {/* Target date + Debit date row */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
                Target Date
              </label>
              <input
                type="date"
                value={form.target_date}
                onChange={(e) => set('target_date', e.target.value)}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C]"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
                Monthly Debit Date
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={form.monthly_debit_date}
                onChange={(e) => set('monthly_debit_date', e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="e.g. 5"
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C] placeholder:text-[#43474e]/40"
              />
            </div>
          </div>

          {isError && (
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">
              Failed to save. Please check your inputs and try again.
            </p>
          )}
        </div>

        <div className="flex gap-3 px-6 pb-6">
          <button
            onClick={onSave}
            disabled={isPending || !form.name.trim() || form.target_amount <= 0}
            style={{ fontFamily: "'Inter', sans-serif" }}
            className="flex-1 bg-[#1B3A5C] text-white py-3 px-6 rounded-lg text-base font-medium hover:bg-[#002444] transition-colors disabled:opacity-50"
          >
            {isPending ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Wish'}
          </button>
          <button
            onClick={onClose}
            disabled={isPending}
            style={{ fontFamily: "'Inter', sans-serif" }}
            className="flex-1 border border-[#c3c6cf] text-[#43474e] py-3 px-6 rounded-lg text-base font-medium hover:bg-[#f2f4f6] transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────

export default function Wishes() {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();

  const [showModal, setShowModal] = useState(false);
  const [editingWish, setEditingWish] = useState<Wish | null>(null);
  const [form, setForm] = useState<WishFormState>(emptyForm());
  const [archivedOpen, setArchivedOpen] = useState(false);

  const today = useMemo(() => new Date(), []);

  const { data: wishes = [], isLoading } = useQuery<Wish[]>({
    queryKey: ['wishes'],
    queryFn: () => apiFetch<Wish[]>('/wishes'),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['wishes'] });
    qc.invalidateQueries({ queryKey: ['dashboard-v2'] });
  };

  const createMutation = useMutation({
    mutationFn: (payload: object) => apiFetch<Wish>('/wishes', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => { invalidate(); setShowModal(false); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: object }) =>
      apiFetch<Wish>(`/wishes/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => { invalidate(); setShowModal(false); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/wishes/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(),
  });

  const openAdd = () => {
    setForm(emptyForm());
    setEditingWish(null);
    setShowModal(true);
  };

  const openEdit = (wish: Wish) => {
    setForm(wishToForm(wish));
    setEditingWish(wish);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingWish(null);
    createMutation.reset();
    updateMutation.reset();
  };

  const handleSave = () => {
    const payload = {
      name: form.name,
      target_amount: form.target_amount,
      monthly_saving: form.monthly_saving,
      current_amount: form.current_amount,
      target_date: form.target_date || undefined,
      interest_rate: form.interest_rate !== '' ? form.interest_rate : undefined,
      monthly_debit_date: form.monthly_debit_date !== '' ? form.monthly_debit_date : undefined,
    };
    if (editingWish) {
      updateMutation.mutate({ id: editingWish.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleDelete = (wish: Wish) => {
    if (!window.confirm(`Delete "${wish.name}"? This cannot be undone.`)) return;
    deleteMutation.mutate(wish.id);
  };

  const onTrackCount = wishes.filter((w) => checkOnTrack(w, today)).length;
  const isPending = createMutation.isPending || updateMutation.isPending;
  const isError = createMutation.isError || updateMutation.isError;

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-[#43474e] text-base">Loading…</span>
      </div>
    );
  }

  return (
    <div className="bg-[#f7f9fb] min-h-screen">
      {showModal && (
        <WishModal
          form={form}
          setForm={setForm}
          isEdit={editingWish !== null}
          isPending={isPending}
          isError={isError}
          onSave={handleSave}
          onClose={closeModal}
        />
      )}

      <main className="max-w-[1200px] mx-auto px-6 py-12 w-full">

        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div>
            <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-4xl font-bold text-[#191c1e] mb-2">
              Wishes
            </h1>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-lg text-[#43474e]">
              What am I saving to buy?
            </p>
          </div>
          <button
            onClick={openAdd}
            style={{ fontFamily: "'Inter', sans-serif" }}
            className="bg-[#1B3A5C] text-white hover:bg-[#002444] transition-colors duration-200 px-6 py-4 rounded-lg text-base font-medium shadow-[0_4px_12px_rgba(27,58,92,0.12)] flex items-center gap-2 w-fit"
          >
            <span className="material-symbols-outlined">add</span>
            Add Wish
          </button>
        </header>

        {/* Active Wishes */}
        <section className="mb-12">
          <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#191c1e] mb-6 flex items-center gap-3">
            Active Wishes
            {wishes.length > 0 && (
              <span
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="text-sm font-normal text-[#43474e] bg-[#eceef0] py-1 px-3 rounded-full"
              >
                {onTrackCount} of {wishes.length} on track
              </span>
            )}
          </h2>

          {wishes.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#c3c6cf]/30 p-12 text-center shadow-[0_4px_12px_rgba(27,58,92,0.12)]">
              <span className="material-symbols-outlined text-[48px] text-[#c3c6cf] block mb-4">favorite</span>
              <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-xl font-semibold text-[#191c1e] mb-2">
                No wishes yet
              </p>
              <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#43474e] mb-6">
                Add something you're saving toward — a trip, a gadget, anything.
              </p>
              <button
                onClick={openAdd}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="bg-[#1B3A5C] text-white px-6 py-3 rounded-lg text-base font-medium hover:bg-[#002444] transition-colors"
              >
                + Add Wish
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
              {wishes.map((wish) => (
                <WishCard
                  key={wish.id}
                  wish={wish}
                  onTrack={checkOnTrack(wish, today)}
                  today={today}
                  isAdmin={isAdmin}
                  onEdit={() => openEdit(wish)}
                  onDelete={() => handleDelete(wish)}
                />
              ))}
            </div>
          )}
        </section>

        {/* Archived Wishes (UI toggle, no archived status in DB) */}
        <section className="border-t border-[#c3c6cf] pt-8">
          <button
            onClick={() => setArchivedOpen((o) => !o)}
            className="w-full flex items-center justify-between p-6 bg-[#f2f4f6] hover:bg-[#eceef0] transition-colors rounded-xl border border-[#c3c6cf] border-dashed"
          >
            <div className="flex items-center gap-4">
              <span className="material-symbols-outlined text-[#73777f]">inventory_2</span>
              <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#43474e]">
                Archived Wishes
              </h2>
            </div>
            <span className="material-symbols-outlined text-[#73777f] transition-transform duration-200" style={{ transform: archivedOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
              expand_more
            </span>
          </button>

          {archivedOpen && (
            <div className="mt-4 bg-white rounded-xl p-8 text-center border border-[#c3c6cf]/30">
              <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#43474e]">
                No archived wishes.
              </p>
            </div>
          )}
        </section>

      </main>

      <footer className="bg-[#f2f4f6] border-t border-[#c3c6cf] mt-12">
        <div className="w-full max-w-[1200px] mx-auto px-8 py-12 flex flex-col md:flex-row justify-between items-center gap-6">
          <div style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#002444] uppercase">
            © 2024 Money Journey v2. All rights reserved.
          </div>
          <nav className="flex gap-6 flex-wrap justify-center">
            {['Privacy Policy', 'Terms of Service', 'Support', 'Security'].map((label) => (
              <span key={label} style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">{label}</span>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
