import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';

type Role = 'admin' | 'contributor';

interface ContributorDraft {
  id: string;
  name: string;
  role: Role;
  pin: string;
  pinConfirm: string;
  pinVisible: boolean;
}

function makeDraft(role: Role): ContributorDraft {
  return { id: crypto.randomUUID(), name: '', role, pin: '', pinConfirm: '', pinVisible: false };
}

export default function ContributorSetup() {
  const navigate = useNavigate();
  const [contributors, setContributors] = useState<ContributorDraft[]>([makeDraft('admin')]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const count = contributors.length;

  const setCount = (next: number) => {
    if (next < 1 || next > 6) return;
    setContributors((prev) => {
      if (next > prev.length) {
        const additions = Array.from({ length: next - prev.length }, () => makeDraft('contributor'));
        return [...prev, ...additions];
      }
      return prev.slice(0, next);
    });
  };

  const updateName = (id: string, name: string) =>
    setContributors((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)));

  const updatePin = (id: string, pin: string) =>
    setContributors((prev) => prev.map((c) => (c.id === id ? { ...c, pin } : c)));

  const updatePinConfirm = (id: string, pinConfirm: string) =>
    setContributors((prev) => prev.map((c) => (c.id === id ? { ...c, pinConfirm } : c)));

  const togglePinVisible = (id: string) =>
    setContributors((prev) => prev.map((c) => (c.id === id ? { ...c, pinVisible: !c.pinVisible } : c)));

  const mutation = useMutation({
    mutationFn: async (payload: { contributors: { name: string; role: Role; pin: string }[] }) => {
      const res = await fetch('/api/setup/contributors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to complete setup');
      }
      return res.json();
    },
    onSuccess: () => navigate('/', { replace: true }),
    onError: (error: Error) => setErrorMsg(error.message),
  });

  const handleContinue = () => {
    setErrorMsg(null);
    if (contributors.some((c) => !c.name.trim())) {
      setErrorMsg('All contributors must have a name.');
      return;
    }
    if (contributors.some((c) => c.pin.length !== 6)) {
      setErrorMsg('All PINs must be exactly 6 digits.');
      return;
    }
    if (contributors.some((c) => c.pin !== c.pinConfirm)) {
      setErrorMsg('PINs do not match. Please re-enter and confirm each PIN.');
      return;
    }
    mutation.mutate({
      contributors: contributors.map(({ name, role, pin }) => ({ name: name.trim(), role, pin })),
    });
  };

  return (
    <div className="min-h-screen bg-[#1B3A5C] flex items-center justify-center p-6">
      <main className="w-full max-w-[700px] bg-white rounded-xl shadow-[0_8px_20px_0_rgba(27,58,92,0.15)] flex flex-col p-12">

        {/* Header */}
        <header className="flex flex-col items-center mb-12">
          <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-3xl font-semibold text-[#1B3A5C] mb-8">
            Money Journey v2
          </h1>

          {/* Step indicator */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-[#1B3A5C]">
              <div className="w-6 h-6 rounded-full bg-[#1B3A5C] text-white flex items-center justify-center text-xs font-semibold">
                1
              </div>
              <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-semibold text-[#1B3A5C]">
                Contributors
              </span>
            </div>
            <div className="h-px w-8 bg-[#c3c6cf]" />
            <div className="flex items-center gap-2 text-[#73777f]">
              <div className="w-6 h-6 rounded-full border border-[#73777f] flex items-center justify-center text-xs font-semibold">
                2
              </div>
              <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#73777f]">
                PINs
              </span>
            </div>
          </div>
        </header>

        {/* Content */}
        <section className="flex flex-col gap-8 mb-12">
          <div className="text-center">
            <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#191c1e] mb-2">
              Who's using this app?
            </h2>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#43474e]">
              Add everyone who will track finances here. One person will be the Admin.
            </p>
          </div>

          {/* Count control */}
          <div className="flex items-center justify-between border border-[#c3c6cf] rounded-lg px-4 py-4">
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#191c1e]">
              How many contributors?
            </span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                aria-label="Decrease"
                onClick={() => setCount(count - 1)}
                disabled={count <= 1}
                className="w-8 h-8 rounded-full flex items-center justify-center border border-[#c3c6cf] text-[#43474e] hover:bg-[#f2f4f6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined text-base">remove</span>
              </button>
              <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e] w-4 text-center">
                {count}
              </span>
              <button
                type="button"
                aria-label="Increase"
                onClick={() => setCount(count + 1)}
                disabled={count >= 6}
                className="w-8 h-8 rounded-full flex items-center justify-center border border-[#c3c6cf] text-[#43474e] hover:bg-[#f2f4f6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined text-base">add</span>
              </button>
            </div>
          </div>

          {/* Contributor rows */}
          <div className="flex flex-col gap-6">
            {contributors.map((c) => (
              <div
                key={c.id}
                className="flex flex-col gap-4 p-4 bg-[#f2f4f6] rounded-lg border border-[#c3c6cf] shadow-[0_4px_12px_0_rgba(27,58,92,0.12)]"
              >
                {/* Name + Role pill */}
                <div className="flex items-end justify-between">
                  <div className="flex flex-col gap-1 w-1/2">
                    <label
                      style={{ fontFamily: "'Inter', sans-serif" }}
                      className="text-xs font-semibold tracking-widest text-[#43474e] uppercase"
                      htmlFor={`name-${c.id}`}
                    >
                      Name
                    </label>
                    <input
                      id={`name-${c.id}`}
                      type="text"
                      value={c.name}
                      onChange={(e) => updateName(c.id, e.target.value)}
                      placeholder="Enter name"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                      className="bg-transparent border-0 border-b border-[#c3c6cf] focus:border-[#1B3A5C] focus:outline-none py-2 text-base text-[#191c1e] placeholder:text-[#43474e]/50 w-full"
                    />
                  </div>

                  <div className="flex flex-col gap-1 items-end">
                    <span className="text-xs font-semibold tracking-widest text-[#43474e] uppercase invisible" style={{ fontFamily: "'Inter', sans-serif" }}>
                      Role
                    </span>
                    {c.role === 'admin' ? (
                      <span
                        style={{ fontFamily: "'Inter', sans-serif" }}
                        className="px-4 py-1.5 bg-[#1B3A5C] text-white rounded-full text-xs font-semibold tracking-widest uppercase"
                      >
                        Admin
                      </span>
                    ) : (
                      <span
                        style={{ fontFamily: "'Inter', sans-serif" }}
                        className="px-4 py-1.5 bg-[#e0e3e5] text-[#43474e] rounded-full text-xs font-semibold tracking-widest uppercase border border-[#c3c6cf]"
                      >
                        Contributor
                      </span>
                    )}
                  </div>
                </div>

                {/* PIN fields */}
                <div className="flex flex-col gap-3">
                  {/* PIN entry */}
                  <div className="flex flex-col gap-1">
                    <label
                      style={{ fontFamily: "'Inter', sans-serif" }}
                      className="text-xs font-semibold tracking-widest text-[#43474e] uppercase"
                    >
                      Choose PIN
                    </label>
                    <div className="flex items-center gap-2 bg-white px-4 py-3 rounded-md border border-[#c3c6cf] focus-within:border-[#1B3A5C]">
                      <input
                        type={c.pinVisible ? 'text' : 'password'}
                        inputMode="numeric"
                        autoComplete="new-password"
                        maxLength={6}
                        value={c.pin}
                        onChange={(e) => updatePin(c.id, e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="6-digit number"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                        className="flex-1 bg-transparent border-0 focus:outline-none font-mono tracking-[0.25em] text-base text-[#191c1e] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#43474e]/50"
                      />
                      <button
                        type="button"
                        aria-label="Toggle PIN visibility"
                        onClick={() => togglePinVisible(c.id)}
                        className="text-[#43474e] hover:text-[#1B3A5C] transition-colors flex-shrink-0"
                      >
                        <span className="material-symbols-outlined text-xl">
                          {c.pinVisible ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* PIN confirm */}
                  <div className="flex flex-col gap-1">
                    <label
                      style={{ fontFamily: "'Inter', sans-serif" }}
                      className="text-xs font-semibold tracking-widest text-[#43474e] uppercase"
                    >
                      Confirm PIN
                    </label>
                    <div className={[
                      'flex items-center bg-white px-4 py-3 rounded-md border focus-within:border-[#1B3A5C]',
                      c.pinConfirm.length > 0 && c.pin !== c.pinConfirm
                        ? 'border-[#ba1a1a]'
                        : 'border-[#c3c6cf]',
                    ].join(' ')}>
                      <input
                        type={c.pinVisible ? 'text' : 'password'}
                        inputMode="numeric"
                        autoComplete="new-password"
                        maxLength={6}
                        value={c.pinConfirm}
                        onChange={(e) => updatePinConfirm(c.id, e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Re-enter PIN"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                        className="flex-1 bg-transparent border-0 focus:outline-none font-mono tracking-[0.25em] text-base text-[#191c1e] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#43474e]/50"
                      />
                    </div>
                    {c.pinConfirm.length > 0 && c.pin !== c.pinConfirm && (
                      <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#ba1a1a]">
                        PINs do not match
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Info note */}
          <div className="flex gap-4 bg-[#eceef0] rounded-lg px-4 py-4 items-start">
            <span className="material-symbols-outlined text-[#73777f] flex-shrink-0">lock</span>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">
              Choose a 6-digit numeric PIN for each person. Avoid obvious sequences like 123456. Share each PIN only with the respective person.
            </p>
          </div>

          {/* Error */}
          {errorMsg && (
            <div
              style={{ fontFamily: "'Inter', sans-serif" }}
              className="px-4 py-3 text-sm text-[#ba1a1a] bg-[#ffdad6] border border-[#ba1a1a]/30 rounded-lg flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px] flex-shrink-0">error</span>
              {errorMsg}
            </div>
          )}
        </section>

        {/* Footer CTA */}
        <footer className="mt-auto">
          <button
            type="button"
            onClick={handleContinue}
            disabled={mutation.isPending}
            style={{ fontFamily: "'Inter', sans-serif" }}
            className="w-full bg-[#1B3A5C] text-white py-4 px-6 rounded-lg text-lg font-medium flex items-center justify-center gap-2 hover:bg-[#002444] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {mutation.isPending ? 'Saving…' : 'Continue'}
            {!mutation.isPending && (
              <span className="material-symbols-outlined text-xl">arrow_forward</span>
            )}
          </button>
        </footer>

      </main>
    </div>
  );
}
