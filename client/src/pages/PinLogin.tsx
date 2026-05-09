import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';

interface ContributorInfo {
  id: number;
  name: string;
  role: 'admin' | 'contributor';
}

interface LoginResponse {
  id: number;
  name: string;
  role: 'admin' | 'contributor';
}

export default function PinLogin() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [selected, setSelected] = useState<ContributorInfo | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [pinVisible, setPinVisible] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const { data: contributors, isLoading } = useQuery<ContributorInfo[]>({
    queryKey: ['contributors-list'],
    queryFn: async () => {
      const res = await fetch('/api/setup/contributors');
      if (!res.ok) throw new Error('Failed to fetch contributors');
      return res.json();
    },
  });

  useEffect(() => {
    if (contributors && contributors.length > 0 && !selected) {
      const admin = contributors.find((c) => c.role === 'admin');
      setSelected(admin ?? contributors[0]);
    }
  }, [contributors, selected]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [dropdownOpen]);

  const loginMutation = useMutation({
    mutationFn: async (payload: { contributorId: number; pin: string }) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Invalid credentials');
      }
      return res.json() as Promise<LoginResponse>;
    },
    onSuccess: (data) => {
      login({ id: data.id, name: data.name, role: data.role });
      navigate('/', { replace: true });
    },
    onError: (error: Error) => {
      setErrorMsg(error.message);
      setPin('');
      pinInputRef.current?.focus();
    },
  });

  const submit = useCallback(
    (pinValue: string) => {
      if (!selected || loginMutation.isPending) return;
      setErrorMsg(null);
      loginMutation.mutate({ contributorId: selected.id, pin: pinValue });
    },
    [selected, loginMutation],
  );

  const handlePinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 6);
    setPin(val);
    setErrorMsg(null);
    if (val.length === 6) submit(val);
  };

  const focusPin = () => pinInputRef.current?.focus();

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length < 6) {
      setErrorMsg('PIN must be exactly 6 digits.');
      return;
    }
    submit(pin);
  };

  return (
    <div className="min-h-screen bg-[#1B3A5C] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.12)] w-full max-w-[480px] overflow-hidden">

        {/* Header */}
        <div className="px-6 pt-6 pb-5 text-center">
          <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#1B3A5C]">
            Money Journey v2
          </h1>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e] mt-2">
            Your financial journey, all in one place.
          </p>
        </div>
        <hr className="border-t border-[#e0e3e5] mx-6" />

        {/* Body */}
        <div className="px-6 py-6 flex flex-col gap-8">
          <div className="text-center">
            <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-3xl font-semibold text-[#191c1e]">
              Welcome back
            </h2>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#43474e] mt-2">
              Select your name and enter your PIN to continue.
            </p>
          </div>

          <form onSubmit={handleFormSubmit} className="flex flex-col gap-6">

            {/* Contributor picker */}
            <div className="flex flex-col gap-2">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#191c1e] uppercase">
                Who are you?
              </label>
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setDropdownOpen((o) => !o)}
                  disabled={isLoading}
                  className="w-full flex items-center justify-between p-4 border border-[#e0e3e5] rounded-lg bg-white hover:bg-[#f2f4f6] transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[#1B3A5C] focus:border-transparent disabled:opacity-50"
                >
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[#43474e] text-xl">person</span>
                    <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">
                      {isLoading ? 'Loading…' : (selected?.name ?? 'Select profile')}
                    </span>
                  </div>
                  <span className="material-symbols-outlined text-[#43474e] text-xl">expand_more</span>
                </button>

                {dropdownOpen && contributors && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#e0e3e5] rounded-lg shadow-lg z-10 overflow-hidden">
                    {contributors.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="w-full flex items-center gap-3 p-4 hover:bg-[#f2f4f6] transition-colors text-left"
                        onClick={() => {
                          setSelected(c);
                          setDropdownOpen(false);
                          setPin('');
                          setErrorMsg(null);
                          setTimeout(focusPin, 50);
                        }}
                      >
                        <span className="material-symbols-outlined text-[#43474e] text-xl">person</span>
                        <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">
                          {c.name}
                        </span>
                        {c.id === selected?.id && (
                          <span className="material-symbols-outlined text-[#1B3A5C] ml-auto text-xl">check</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* PIN boxes */}
            <div className="flex flex-col gap-2">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#191c1e] uppercase">
                Enter your PIN
              </label>
              <div className="flex items-center gap-2 relative">
                {/* Visible OTP boxes */}
                <div className="flex gap-2 w-full justify-between cursor-text" onClick={focusPin}>
                  {Array.from({ length: 6 }).map((_, i) => {
                    const filled = i < pin.length;
                    const active = i === pin.length;
                    return (
                      <div
                        key={i}
                        className={[
                          'w-12 h-12 rounded-lg flex items-center justify-center select-none relative',
                          active
                            ? 'border-2 border-[#1B3A5C] bg-white shadow-[0_0_0_2px_rgba(27,58,92,0.1)]'
                            : filled
                            ? 'border border-[#e0e3e5] bg-white'
                            : 'border border-[#e0e3e5] bg-[#f2f4f6]',
                        ].join(' ')}
                      >
                        {active && (
                          <span className="absolute h-5 w-0.5 bg-[#1B3A5C] animate-pulse" />
                        )}
                        {filled && (
                          <span
                            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                            className="text-xl font-semibold text-[#191c1e]"
                          >
                            {pinVisible ? pin[i] : '●'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Visibility toggle */}
                <button
                  type="button"
                  aria-label="Toggle PIN visibility"
                  onClick={() => setPinVisible((v) => !v)}
                  className="absolute -right-1 translate-x-full text-[#43474e] hover:text-[#1B3A5C] transition-colors p-2"
                >
                  <span className="material-symbols-outlined text-xl">
                    {pinVisible ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>

              {/* Screen-reader / keyboard capture input — visually hidden */}
              <input
                ref={pinInputRef}
                type="text"
                inputMode="numeric"
                autoComplete="current-password"
                value={pin}
                onChange={handlePinChange}
                className="sr-only"
                aria-label="PIN"
                autoFocus
              />
            </div>

            {/* Error message */}
            {errorMsg && (
              <div
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="px-4 py-3 text-sm text-[#ba1a1a] bg-[#ffdad6] border border-[#ba1a1a]/30 rounded-lg flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px] flex-shrink-0">error</span>
                {errorMsg}
              </div>
            )}

            {/* Submit */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loginMutation.isPending || !selected || pin.length < 6}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="w-full bg-[#1B3A5C] text-white text-base font-medium py-4 px-6 rounded-lg flex items-center justify-center gap-2 hover:bg-[#002444] transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loginMutation.isPending ? 'Authenticating…' : 'Login'}
                {!loginMutation.isPending && (
                  <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 text-center">
          <span
            style={{ fontFamily: "'Inter', sans-serif" }}
            className="text-sm text-[#43474e]"
          >
            Forgot your PIN?{' '}
            <span className="text-[#1B3A5C] font-medium">Contact your Admin</span>
          </span>
        </div>

      </div>
    </div>
  );
}
