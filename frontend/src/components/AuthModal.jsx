import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { X, Eye, EyeOff, ShieldCheck, Mail, Lock, User, Wallet } from 'lucide-react';
import Button from './ui/Button';
import Input from './ui/Input';
import SegmentedControl from './ui/SegmentedControl';
import { useApp } from '../contexts/useApp';
import { cn } from '../utils/cn';

function getPasswordStrength(pw) {
    if (!pw) return { score: 0, label: '', color: 'bg-line' };
    let score = 0;
    if (pw.length >= 8) score += 1;
    if (pw.length >= 12) score += 1;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
    if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;
    if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-rose-500' };
    if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-500' };
    if (score === 3) return { score: 3, label: 'Good', color: 'bg-teal-500' };
    return { score: 4, label: 'Strong', color: 'bg-emerald-500' };
}

export const AuthModal = ({ open, initialMode = 'signin', onClose }) => {
    const { signIn, signUp } = useApp();
    const titleId = useId();
    const prevFocusRef = useRef(null);
    const dialogRef = useRef(null);
    const [mode, setMode] = useState(initialMode);
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open) return undefined;
        prevFocusRef.current = document.activeElement;
        const onKey = (e) => {
            if (e.key === 'Escape') {
                onClose();
                return;
            }
            if (e.key === 'Tab' && dialogRef.current) {
                const focusables = dialogRef.current.querySelectorAll(
                    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
                );
                if (!focusables.length) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        };
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('keydown', onKey);
            if (prevFocusRef.current && typeof prevFocusRef.current.focus === 'function') {
                prevFocusRef.current.focus();
            }
        };
    }, [open, onClose]);

    const strength = useMemo(() => getPasswordStrength(password), [password]);

    if (!open) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        try {
            setSubmitting(true);
            if (mode === 'signup') {
                await signUp({ name: name.trim(), email: email.trim(), password });
            } else {
                await signIn({ email: email.trim(), password });
            }
            setName('');
            setEmail('');
            setPassword('');
            onClose();
        } catch (err) {
            setError(err.message || 'Authentication failed. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/65 backdrop-blur-[4px] animate-fade-in" onClick={onClose} aria-hidden="true" />
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="relative z-10 w-full max-w-md rounded-3xl liquid-panel overflow-hidden animate-fade-up"
            >
                <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-2xl btn-liquid-primary flex items-center justify-center shrink-0">
                            <Wallet className="w-5 h-5 text-white" />
                        </div>
                        <div>
                            <h2 id={titleId} className="text-lg font-bold font-display text-t1">
                                {mode === 'signup' ? 'Create your private tracker' : 'Welcome back'}
                            </h2>
                            <p className="text-xs text-t3">
                                {mode === 'signup'
                                    ? 'Your own clean workspace — no sample data.'
                                    : 'Sign in to access your real expenses.'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-8 w-8 rounded-full bg-hover flex items-center justify-center text-t2 hover:text-t1 cursor-pointer"
                        aria-label="Close"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="px-6 pb-2">
                    <SegmentedControl
                        aria-label="Authentication mode"
                        value={mode}
                        onChange={(m) => {
                            setMode(m);
                            setError('');
                        }}
                        options={[
                            { value: 'signin', label: 'Sign In' },
                            { value: 'signup', label: 'Create Account' },
                        ]}
                        className="w-full"
                    />
                </div>

                <form onSubmit={handleSubmit} className="p-6 pt-4 space-y-4">
                    {error && (
                        <div
                            role="alert"
                            className="rounded-xl bg-rose-500/12 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-500 font-medium"
                        >
                            {error}
                        </div>
                    )}

                    {mode === 'signup' && (
                        <div className="relative">
                            <Input
                                label="Full Name"
                                autoComplete="name"
                                placeholder="e.g. Anjani Pandey"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="pl-10"
                                required
                                autoFocus
                            />
                            <User className="w-4 h-4 text-t3 absolute left-3.5 bottom-3 pointer-events-none" />
                        </div>
                    )}

                    <div className="relative">
                        <Input
                            label="Email Address"
                            type="email"
                            autoComplete="email"
                            placeholder="you@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="pl-10"
                            required
                            autoFocus={mode === 'signin'}
                        />
                        <Mail className="w-4 h-4 text-t3 absolute left-3.5 bottom-3 pointer-events-none" />
                    </div>

                    <div className="space-y-2">
                        <div className="relative">
                            <Input
                                label="Password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                                placeholder={mode === 'signup' ? 'At least 8 characters' : 'Enter your password'}
                                minLength={mode === 'signup' ? 8 : undefined}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="pl-10 pr-10"
                                required
                            />
                            <Lock className="w-4 h-4 text-t3 absolute left-3.5 bottom-3 pointer-events-none" />
                            <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                className="absolute right-3 bottom-2.5 text-t3 hover:text-t1 cursor-pointer"
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                            >
                                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                        </div>

                        {mode === 'signup' && password.length > 0 && (
                            <div className="space-y-1">
                                <div className="grid grid-cols-4 gap-1">
                                    {[1, 2, 3, 4].map((idx) => (
                                        <span
                                            key={idx}
                                            className={cn(
                                                'h-1 rounded-full transition-colors',
                                                idx <= strength.score ? strength.color : 'bg-line',
                                            )}
                                        />
                                    ))}
                                </div>
                                <p aria-live="polite" className="text-[11px] text-t3">
                                    Password strength: <span className="font-semibold text-t1">{strength.label}</span>
                                </p>
                            </div>
                        )}
                    </div>

                    <Button type="submit" pill size="lg" className="w-full justify-center" isLoading={submitting}>
                        {mode === 'signup' ? 'Create Free Account' : 'Sign In'}
                    </Button>

                    <div className="pt-2 flex items-center gap-2 text-[11px] text-t3 justify-center text-center">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>
                            {import.meta.env.VITE_DEMO_MODE === 'true'
                                ? 'Your account data stays private in this browser.'
                                : 'Encrypted password · Your data stays private to your account.'}
                        </span>
                    </div>
                </form>
            </div>
        </div>
    );
};
