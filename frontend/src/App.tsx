import { useCallback, useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
    ShieldCheck,
    ShieldAlert,
    GitPullRequest,
    RefreshCw,
    CheckCircle2,
    XCircle,
    Clock,
    ExternalLink,
    Search,
    Copy,
    Check,
    Terminal,
    Activity,
    FolderGit2,
    Sparkles,
    AlertTriangle,
    FileCode2,
    ArrowLeft,
    ArrowUpRight,
    SlidersHorizontal,
    Download,
    Trash2,
    LogIn,
    LogOut,
    Lock,
} from 'lucide-react';

interface PRReview {
    id: number;
    repo_name: string;
    pr_number: number;
    pr_title: string;
    author: string;
    verdict: string;
    review_markdown: string;
    created_at: string;
}

interface Stats {
    total_reviews: number;
    approved: number;
    changes_requested: number;
}

interface GitHubUser {
    login: string;
    name: string;
    avatar_url: string;
}

const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
const TOKEN_KEY = 'diffguard_token';

export default function App() {
    const [token, setToken] = useState<string | null>(() =>
        localStorage.getItem(TOKEN_KEY)
    );
    const [user, setUser] = useState<GitHubUser | null>(null);
    const [authChecking, setAuthChecking] = useState(false);

    const [reviews, setReviews] = useState<PRReview[]>([]);
    const [stats, setStats] = useState<Stats>({
        total_reviews: 0,
        approved: 0,
        changes_requested: 0,
    });
    const [selectedReview, setSelectedReview] = useState<PRReview | null>(null);
    const [mobileShowDetail, setMobileShowDetail] = useState(false);

    const [loading, setLoading] = useState(false);
    const [justSynced, setJustSynced] = useState(false);
    const [lastSynced, setLastSynced] = useState<string>('');
    const [error, setError] = useState('');

    const [searchQuery, setSearchQuery] = useState('');
    const [verdictFilter, setVerdictFilter] = useState<
        'ALL' | 'REQUEST CHANGES' | 'APPROVE'
    >('ALL');
    const [selectedRepo, setSelectedRepo] = useState<string>('ALL');
    const [activeTab, setActiveTab] = useState<'report' | 'metadata'>('report');
    const [copied, setCopied] = useState(false);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [rereviewingId, setRereviewingId] = useState<number | null>(null);
    const [notice, setNotice] = useState('');

    // Capture ?token=... returned from GitHub OAuth callback
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const urlToken = params.get('token');
        if (urlToken) {
            localStorage.setItem(TOKEN_KEY, urlToken);
            setToken(urlToken);
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }, []);

    // Verify token & load current GitHub profile
    useEffect(() => {
        if (!token) {
            setUser(null);
            return;
        }

        let cancelled = false;
        const loadUser = async () => {
            setAuthChecking(true);
            try {
                const res = await fetch(`${API_BASE}/auth/me`, {
                    headers: { Authorization: `Bearer ${token}` },
                });
                if (!res.ok) {
                    throw new Error('Session expired');
                }
                const data: GitHubUser = await res.json();
                if (!cancelled) setUser(data);
            } catch {
                if (!cancelled) {
                    localStorage.removeItem(TOKEN_KEY);
                    setToken(null);
                    setUser(null);
                }
            } finally {
                if (!cancelled) setAuthChecking(false);
            }
        };

        loadUser();
        return () => {
            cancelled = true;
        };
    }, [token]);

    const fetchDashboardData = useCallback(
        async (isManual = false) => {
            setLoading(true);
            setError('');
            setJustSynced(false);
            const startTime = Date.now();

            const headers: HeadersInit = token
                ? { Authorization: `Bearer ${token}` }
                : {};

            try {
                const [statsRes, reviewRes] = await Promise.all([
                    fetch(`${API_BASE}/api/stats?t=${Date.now()}`, {
                        cache: 'no-store',
                        headers,
                    }),
                    fetch(`${API_BASE}/api/reviews?t=${Date.now()}`, {
                        cache: 'no-store',
                        headers,
                    }),
                ]);

                if (!statsRes.ok || !reviewRes.ok) {
                    throw new Error('Backend API se data nahi mil paaya');
                }

                const statsData: Stats = await statsRes.json();
                const reviewData: PRReview[] = await reviewRes.json();

                setStats(statsData);
                setReviews(reviewData);
                setLastSynced(
                    new Date().toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                    })
                );

                if (reviewData.length > 0) {
                    setSelectedReview((prev) =>
                        prev
                            ? reviewData.find((r) => r.id === prev.id) || reviewData[0]
                            : reviewData[0]
                    );
                } else {
                    setSelectedReview(null);
                }

                const elapsed = Date.now() - startTime;
                if (isManual && elapsed < 450) {
                    await new Promise((r) => setTimeout(r, 450 - elapsed));
                }

                if (isManual) {
                    setJustSynced(true);
                    setTimeout(() => setJustSynced(false), 1800);
                }
            } catch {
                setError(
                    'FastAPI backend (127.0.0.1:8000) unreachable hai. Check karo server aur MySQL running hain.'
                );
            } finally {
                setLoading(false);
            }
        },
        [token]
    );

    useEffect(() => {
        fetchDashboardData(false);
    }, [fetchDashboardData]);

    const handleLogin = () => {
        window.location.href = `${API_BASE}/auth/github/login`;
    };

    const handleLogout = () => {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setUser(null);
    };

    const uniqueRepos = useMemo(() => {
        const repos = Array.from(new Set(reviews.map((r) => r.repo_name)));
        return ['ALL', ...repos];
    }, [reviews]);

    const filteredReviews = useMemo(() => {
        return reviews.filter((r) => {
            const matchesRepo = selectedRepo === 'ALL' || r.repo_name === selectedRepo;
            const normalizedVerdict = r.verdict?.toUpperCase() || '';
            const matchesVerdict =
                verdictFilter === 'ALL' || normalizedVerdict.includes(verdictFilter);
            const q = searchQuery.trim().toLowerCase();
            const matchesSearch =
                !q ||
                r.pr_title.toLowerCase().includes(q) ||
                r.repo_name.toLowerCase().includes(q) ||
                r.author.toLowerCase().includes(q) ||
                `#${r.pr_number}`.includes(q);
            return matchesRepo && matchesVerdict && matchesSearch;
        });
    }, [reviews, selectedRepo, verdictFilter, searchQuery]);

    const handleCopyMarkdown = async () => {
        if (!selectedReview) return;
        try {
            await navigator.clipboard.writeText(selectedReview.review_markdown);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // ignore clipboard errors silently
        }
    };

    const handleDownloadMarkdown = () => {
        if (!selectedReview) return;
        const safeRepo = selectedReview.repo_name.replace('/', '-');
        const filename = `diffguard-${safeRepo}-pr-${selectedReview.pr_number}.md`;
        const blob = new Blob([selectedReview.review_markdown], {
            type: 'text/markdown;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const canDeleteReview = (review: PRReview) => {
        if (!user || !token) return false;
        return review.repo_name
            .toLowerCase()
            .startsWith(`${user.login.toLowerCase()}/`);
    };

    const handleDeleteReview = async (review: PRReview) => {
        if (!token || !user) {
            handleLogin();
            return;
        }

        const confirmed = window.confirm(
            `Review #${review.id} (PR #${review.pr_number}: "${review.pr_title}") ko permanently delete karna hai?`
        );
        if (!confirmed) return;

        setDeletingId(review.id);
        setError('');
        try {
            const res = await fetch(`${API_BASE}/api/reviews/${review.id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.status === 401 || res.status === 403) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.detail || 'Delete karne ki permission nahi hai.');
            }
            if (!res.ok) {
                throw new Error('Delete request fail hui.');
            }
            setMobileShowDetail(false);
            await fetchDashboardData(false);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : `Review #${review.id} delete nahi ho paaya. Backend check karo.`
            );
        } finally {
            setDeletingId(null);
        }
    };

    const handleRereview = async (review: PRReview) => {
        if (!token || !user) {
            handleLogin();
            return;
        }

        setRereviewingId(review.id);
        setError('');
        setNotice('');
        try {
            const res = await fetch(`${API_BASE}/api/reviews/${review.id}/rereview`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.status === 401 || res.status === 403) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.detail || 'Re-review karne ki permission nahi hai.');
            }
            if (!res.ok) {
                throw new Error('Re-review trigger fail hui.');
            }
            setNotice(
                `Re-review queued for ${review.repo_name} PR #${review.pr_number}. 5–10 sec mein Refresh dabao.`
            );
            setTimeout(() => fetchDashboardData(false), 8000);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : `PR #${review.pr_number} ka re-review start nahi ho paaya.`
            );
        } finally {
            setRereviewingId(null);
        }
    };

    const analytics = useMemo(() => {
        const repoCounts = new Map<string, number>();
        let approvedCount = 0;
        let changesCount = 0;
        let commentedCount = 0;

        for (const r of reviews) {
            repoCounts.set(r.repo_name, (repoCounts.get(r.repo_name) || 0) + 1);
            const v = (r.verdict || '').toUpperCase();
            if (v.includes('APPROVE')) approvedCount += 1;
            else if (v.includes('REQUEST CHANGES')) changesCount += 1;
            else commentedCount += 1;
        }

        const total = reviews.length || 1;
        const topRepos = Array.from(repoCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4);

        return {
            totalReviews: reviews.length,
            approvedPct: Math.round((approvedCount / total) * 100),
            changesPct: Math.round((changesCount / total) * 100),
            commentedPct: Math.round((commentedCount / total) * 100),
            approvedCount,
            changesCount,
            commentedCount,
            topRepos,
        };
    }, [reviews]);

    const handleSelectReview = (review: PRReview) => {
        setSelectedReview(review);
        setActiveTab('report');
        setMobileShowDetail(true);
    };

    const formatDate = (dateStr: string) => {
        const date = new Date(dateStr);
        if (Number.isNaN(date.getTime())) return dateStr;
        return date.toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const isApproved = (verdict: string) =>
        verdict?.toUpperCase().includes('APPROVE');

    const githubPrUrl = (review: PRReview) =>
        `https://github.com/${review.repo_name}/pull/${review.pr_number}`;

    const approvalRate =
        stats.total_reviews > 0
            ? Math.round((stats.approved / stats.total_reviews) * 100)
            : 0;

    return (
        <div className="min-h-screen w-full bg-[#090d16] text-slate-100 antialiased selection:bg-indigo-500/30">
            {/* Subtle Ambient Background Glow */}
            <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
                <div className="absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-indigo-600/10 blur-3xl" />
                <div className="absolute top-1/3 right-1/4 h-80 w-80 rounded-full bg-cyan-500/10 blur-3xl" />
            </div>

            {/* Top Navbar */}
            <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090d16]/85 backdrop-blur-xl">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="group flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-cyan-500 shadow-lg shadow-indigo-500/25 transition duration-300 hover:scale-105 hover:shadow-indigo-500/40">
                            <ShieldCheck className="h-5 w-5 text-white transition duration-300 group-hover:rotate-6" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h1 className="truncate text-base font-bold tracking-tight text-white sm:text-lg">
                                    DiffGuard
                                </h1>
                                <span className="hidden rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-300 sm:inline-block">
                                    AI Reviewer
                                </span>
                            </div>
                            <p className="truncate text-[11px] text-slate-400 sm:text-xs">
                                Automated GitHub PR Security &amp; Code Review Console
                            </p>
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
                        <div className="hidden items-center gap-2 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs text-slate-300 transition hover:border-slate-700 lg:flex">
                            <span
                                className={`h-2 w-2 rounded-full ${
                                    error ? 'bg-rose-500' : 'animate-pulse bg-emerald-400'
                                }`}
                            />
                            <span>
                                {error
                                    ? 'Backend Offline'
                                    : lastSynced
                                        ? `Synced ${lastSynced}`
                                        : 'Live • 8000'}
                            </span>
                        </div>

                        <button
                            type="button"
                            onClick={() => fetchDashboardData(true)}
                            disabled={loading}
                            title="Refresh PR reviews & stats"
                            className={`group inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all duration-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70 ${
                                justSynced
                                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 shadow-lg shadow-emerald-500/10'
                                    : 'border-slate-700/90 bg-slate-900/90 text-slate-200 hover:-translate-y-0.5 hover:border-indigo-400/60 hover:bg-slate-800 hover:text-white hover:shadow-lg hover:shadow-indigo-500/15'
                            }`}
                        >
                            {justSynced ? (
                                <>
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                    <span className="hidden sm:inline">Synced</span>
                                </>
                            ) : (
                                <>
                                    <RefreshCw
                                        className={`h-3.5 w-3.5 transition-transform duration-300 ${
                                            loading ? 'animate-spin text-indigo-400' : 'group-hover:rotate-90'
                                        }`}
                                    />
                                    <span className="hidden sm:inline">
                                        {loading ? 'Syncing...' : 'Refresh'}
                                    </span>
                                </>
                            )}
                        </button>

                        {user ? (
                            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 p-1 pl-2">
                                {user.avatar_url && (
                                    <img
                                        src={user.avatar_url}
                                        alt={user.login}
                                        className="h-6 w-6 rounded-full ring-1 ring-indigo-500/40"
                                    />
                                )}
                                <span className="hidden max-w-[110px] truncate text-xs font-medium text-slate-200 sm:inline">
                                    @{user.login}
                                </span>
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    title="Logout"
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-800 px-2 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-rose-500/20 hover:text-rose-300"
                                >
                                    <LogOut className="h-3.5 w-3.5" />
                                    <span className="hidden md:inline">Logout</span>
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={handleLogin}
                                disabled={authChecking}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-500 hover:to-cyan-500 hover:shadow-indigo-500/35 active:scale-95 disabled:opacity-60"
                            >
                                <LogIn className="h-3.5 w-3.5" />
                                <span>{authChecking ? 'Checking...' : 'Login with GitHub'}</span>
                            </button>
                        )}
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
                {/* Error Banner */}
                {error && (
                    <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200 sm:flex-row sm:items-center">
                        <div className="flex items-start gap-3">
                            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                            <div>
                                <p className="font-semibold text-rose-100">Connection Error</p>
                                <p className="mt-0.5 text-xs text-rose-200/90 sm:text-sm">
                                    {error}
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => fetchDashboardData(true)}
                            className="shrink-0 cursor-pointer rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-100 transition hover:bg-rose-500/30"
                        >
                            Retry
                        </button>
                    </div>
                )}

                {/* KPI Stats Grid */}
                <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                    <div className="group relative overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 transition-all duration-300 hover:-translate-y-1 hover:border-indigo-500/40 hover:bg-slate-900/90 hover:shadow-xl hover:shadow-indigo-500/10 sm:p-5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                Total Reviews
                            </span>
                            <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/10 p-2 text-indigo-400 transition duration-300 group-hover:scale-110 group-hover:bg-indigo-500/20">
                                <Activity className="h-4 w-4" />
                            </div>
                        </div>
                        <p className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                            {stats.total_reviews}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400 sm:text-xs">
                            Across {Math.max(uniqueRepos.length - 1, 0)} repositor
                            {uniqueRepos.length - 1 === 1 ? 'y' : 'ies'}
                        </p>
                    </div>

                    <div className="group relative overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 transition-all duration-300 hover:-translate-y-1 hover:border-emerald-500/40 hover:bg-slate-900/90 hover:shadow-xl hover:shadow-emerald-500/10 sm:p-5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                Approved
                            </span>
                            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-2 text-emerald-400 transition duration-300 group-hover:scale-110 group-hover:bg-emerald-500/20">
                                <CheckCircle2 className="h-4 w-4" />
                            </div>
                        </div>
                        <p className="mt-3 text-2xl font-bold tracking-tight text-emerald-400 sm:text-3xl">
                            {stats.approved}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400 sm:text-xs">
                            Passed security checks
                        </p>
                    </div>

                    <div className="group relative overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 transition-all duration-300 hover:-translate-y-1 hover:border-rose-500/40 hover:bg-slate-900/90 hover:shadow-xl hover:shadow-rose-500/10 sm:p-5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                Changes Req.
                            </span>
                            <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-2 text-rose-400 transition duration-300 group-hover:scale-110 group-hover:bg-rose-500/20">
                                <XCircle className="h-4 w-4" />
                            </div>
                        </div>
                        <p className="mt-3 text-2xl font-bold tracking-tight text-rose-400 sm:text-3xl">
                            {stats.changes_requested}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400 sm:text-xs">
                            Flagged for fixes
                        </p>
                    </div>

                    <div className="group relative overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 transition-all duration-300 hover:-translate-y-1 hover:border-cyan-500/40 hover:bg-slate-900/90 hover:shadow-xl hover:shadow-cyan-500/10 sm:p-5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                Approval Rate
                            </span>
                            <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/10 p-2 text-cyan-400 transition duration-300 group-hover:scale-110 group-hover:bg-cyan-500/20">
                                <Sparkles className="h-4 w-4" />
                            </div>
                        </div>
                        <p className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                            {approvalRate}%
                        </p>
                        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400 transition-all duration-700"
                                style={{ width: `${approvalRate}%` }}
                            />
                        </div>
                    </div>
                </section>

                {/* Success Notice Banner */}
                {notice && (
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 sm:text-sm">
                        <div className="flex items-center gap-2.5">
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                            <span>{notice}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setNotice('')}
                            className="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
                        >
                            Dismiss
                        </button>
                    </div>
                )}

                {/* Analytics Cards */}
                {analytics.totalReviews > 0 && (
                    <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {/* Verdict Breakdown */}
                        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 sm:p-5">
                            <div className="flex items-center justify-between">
                                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                                    Verdict Breakdown
                                </h2>
                                <span className="font-mono text-[11px] text-slate-400">
                                    {analytics.totalReviews} total
                                </span>
                            </div>
                            <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                                {analytics.approvedCount > 0 && (
                                    <div
                                        className="h-full bg-emerald-400 transition-all duration-500"
                                        style={{ width: `${analytics.approvedPct}%` }}
                                    />
                                )}
                                {analytics.changesCount > 0 && (
                                    <div
                                        className="h-full bg-rose-400 transition-all duration-500"
                                        style={{ width: `${analytics.changesPct}%` }}
                                    />
                                )}
                                {analytics.commentedCount > 0 && (
                                    <div
                                        className="h-full bg-amber-400 transition-all duration-500"
                                        style={{ width: `${analytics.commentedPct}%` }}
                                    />
                                )}
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-300">
                                <span className="flex items-center gap-1.5">
                                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                                    Approved: {analytics.approvedCount} ({analytics.approvedPct}%)
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="h-2 w-2 rounded-full bg-rose-400" />
                                    Changes: {analytics.changesCount} ({analytics.changesPct}%)
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                                    Commented: {analytics.commentedCount} ({analytics.commentedPct}%)
                                </span>
                            </div>
                        </div>

                        {/* Repository Activity */}
                        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 sm:p-5">
                            <div className="flex items-center justify-between">
                                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                                    Reviews by Repository
                                </h2>
                                <span className="font-mono text-[11px] text-slate-400">
                                    Top {analytics.topRepos.length}
                                </span>
                            </div>
                            <div className="mt-3 space-y-2.5">
                                {analytics.topRepos.map(([repo, count]) => {
                                    const pct = Math.round((count / analytics.totalReviews) * 100);
                                    return (
                                        <div key={repo} className="space-y-1">
                                            <div className="flex items-center justify-between text-xs">
                                                <span className="truncate font-mono text-slate-300">
                                                    {repo}
                                                </span>
                                                <span className="ml-2 shrink-0 font-mono text-slate-400">
                                                    {count} ({pct}%)
                                                </span>
                                            </div>
                                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                                                <div
                                                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-500"
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </section>
                )}

                {/* Main Workspace Split */}
                <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
                    {/* Left Panel: PR Queue */}
                    <div
                        className={`flex flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/60 shadow-2xl shadow-black/20 backdrop-blur-sm lg:col-span-5 xl:col-span-4 ${
                            mobileShowDetail ? 'hidden lg:flex' : 'flex'
                        }`}
                    >
                        <div className="space-y-3 border-b border-slate-800/90 bg-slate-900/80 p-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                                    <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-400" />
                                    <span>Review Queue</span>
                                </div>
                                <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                                    {filteredReviews.length}
                                </span>
                            </div>

                            <div className="relative">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search PR title, #num, author..."
                                    className="w-full rounded-xl border border-slate-800 bg-[#090d16] py-2 pl-9 pr-3 text-sm text-slate-200 placeholder-slate-500 outline-none transition duration-200 hover:border-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                                />
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                                {(['ALL', 'REQUEST CHANGES', 'APPROVE'] as const).map(
                                    (filter) => (
                                        <button
                                            type="button"
                                            key={filter}
                                            onClick={() => setVerdictFilter(filter)}
                                            className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all duration-200 ${
                                                verdictFilter === filter
                                                    ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-400/50 shadow-sm shadow-indigo-500/20'
                                                    : 'bg-slate-800/60 text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                                            }`}
                                        >
                                            {filter === 'ALL'
                                                ? 'All'
                                                : filter === 'APPROVE'
                                                    ? 'Approved'
                                                    : 'Changes'}
                                        </button>
                                    )
                                )}
                            </div>

                            {uniqueRepos.length > 1 && (
                                <div className="flex items-center gap-2">
                                    <FolderGit2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                                    <select
                                        value={selectedRepo}
                                        onChange={(e) => setSelectedRepo(e.target.value)}
                                        className="w-full cursor-pointer rounded-xl border border-slate-800 bg-[#090d16] px-2.5 py-1.5 text-xs text-slate-300 outline-none transition hover:border-slate-700 focus:border-indigo-500"
                                    >
                                        {uniqueRepos.map((repo) => (
                                            <option key={repo} value={repo}>
                                                {repo === 'ALL' ? 'All Repositories' : repo}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </div>

                        <div className="max-h-[540px] flex-1 divide-y divide-slate-800/70 overflow-y-auto lg:max-h-[620px]">
                            {filteredReviews.length === 0 ? (
                                <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                                    <div className="mb-3 rounded-2xl border border-slate-800 bg-[#090d16] p-3">
                                        <GitPullRequest className="h-6 w-6 text-slate-600" />
                                    </div>
                                    <p className="text-sm font-semibold text-slate-300">
                                        No matching PR reviews
                                    </p>
                                    <p className="mt-1 text-xs text-slate-500">
                                        Search ya filter clear karke dobara try karo.
                                    </p>
                                </div>
                            ) : (
                                filteredReviews.map((review) => {
                                    const approved = isApproved(review.verdict);
                                    const active = selectedReview?.id === review.id;
                                    return (
                                        <button
                                            type="button"
                                            key={review.id}
                                            onClick={() => handleSelectReview(review)}
                                            className={`group relative w-full cursor-pointer p-4 text-left transition-all duration-200 ${
                                                active
                                                    ? 'border-l-2 border-l-indigo-400 bg-indigo-500/10'
                                                    : 'border-l-2 border-l-transparent hover:border-l-slate-600 hover:bg-slate-800/60'
                                            }`}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <span className="truncate font-mono text-[11px] text-slate-400 transition group-hover:text-slate-300">
                                                    {review.repo_name}
                                                </span>
                                                <span
                                                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                                                        approved
                                                            ? 'bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20 group-hover:bg-emerald-500/20'
                                                            : 'bg-rose-500/10 text-rose-400 ring-1 ring-rose-500/20 group-hover:bg-rose-500/20'
                                                    }`}
                                                >
                                                    {approved ? (
                                                        <CheckCircle2 className="h-3 w-3" />
                                                    ) : (
                                                        <ShieldAlert className="h-3 w-3" />
                                                    )}
                                                    {approved ? 'APPROVED' : 'CHANGES'}
                                                </span>
                                            </div>

                                            <h3 className="mt-1.5 flex items-start justify-between gap-2 text-sm font-semibold text-slate-100 transition group-hover:text-white">
                                                <span className="line-clamp-2">
                                                    <span className="mr-1.5 font-mono text-indigo-400">
                                                        #{review.pr_number}
                                                    </span>
                                                    {review.pr_title}
                                                </span>
                                                <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600 opacity-0 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-indigo-400 group-hover:opacity-100" />
                                            </h3>

                                            <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                                                <span className="truncate">by @{review.author}</span>
                                                <span className="flex shrink-0 items-center gap-1">
                                                    <Clock className="h-3 w-3" />
                                                    {formatDate(review.created_at)}
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    {/* Right Panel: Review Detail */}
                    <div
                        className={`flex flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/60 shadow-2xl shadow-black/20 backdrop-blur-sm lg:col-span-7 xl:col-span-8 ${
                            !mobileShowDetail ? 'hidden lg:flex' : 'flex'
                        }`}
                    >
                        {!selectedReview ? (
                            <div className="flex min-h-[420px] flex-col items-center justify-center p-8 text-center">
                                <div className="mb-4 rounded-2xl border border-slate-800 bg-[#090d16] p-4 shadow-inner">
                                    <Terminal className="h-8 w-8 text-indigo-400" />
                                </div>
                                <h2 className="text-base font-semibold text-slate-200">
                                    Select a Pull Request Review
                                </h2>
                                <p className="mt-1 max-w-sm text-xs text-slate-400">
                                    Left list se koi PR choose karo AI security analysis, verdict,
                                    aur metadata dekhne ke liye.
                                </p>
                            </div>
                        ) : (
                            <>
                                {/* Detail Header */}
                                <div className="border-b border-slate-800/90 bg-slate-900/70 p-4 sm:p-6">
                                    {/* Mobile Back Button */}
                                    <button
                                        type="button"
                                        onClick={() => setMobileShowDetail(false)}
                                        className="mb-3 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-[#090d16] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white lg:hidden"
                                    >
                                        <ArrowLeft className="h-3.5 w-3.5" />
                                        Back to PR list
                                    </button>

                                    <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-start">
                                        <div className="min-w-0 space-y-1.5">
                                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                                                <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#090d16] px-2 py-0.5 font-mono text-slate-300">
                                                    <FolderGit2 className="h-3.5 w-3.5 text-indigo-400" />
                                                    {selectedReview.repo_name}
                                                </span>
                                                <span className="font-mono font-medium text-indigo-300">
                                                    PR #{selectedReview.pr_number}
                                                </span>
                                            </div>
                                            <h2 className="text-lg font-bold tracking-tight text-white sm:text-xl">
                                                {selectedReview.pr_title}
                                            </h2>
                                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                                                <span>Author: @{selectedReview.author}</span>
                                                <span className="flex items-center gap-1">
                                                    <Clock className="h-3.5 w-3.5" />
                                                    {formatDate(selectedReview.created_at)}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            <span
                                                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                                                    isApproved(selectedReview.verdict)
                                                        ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                                                        : 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30'
                                                }`}
                                            >
                                                {isApproved(selectedReview.verdict) ? (
                                                    <CheckCircle2 className="h-4 w-4" />
                                                ) : (
                                                    <ShieldAlert className="h-4 w-4" />
                                                )}
                                                {selectedReview.verdict}
                                            </span>

                                            <button
                                                type="button"
                                                onClick={handleCopyMarkdown}
                                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-600 hover:bg-slate-700 hover:text-white active:scale-95"
                                            >
                                                {copied ? (
                                                    <>
                                                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                                                        Copied
                                                    </>
                                                ) : (
                                                    <>
                                                        <Copy className="h-3.5 w-3.5" />
                                                        Copy MD
                                                    </>
                                                )}
                                            </button>

                                            <button
                                                type="button"
                                                onClick={handleDownloadMarkdown}
                                                title="Download review as Markdown"
                                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-500/50 hover:bg-slate-700 hover:text-white active:scale-95"
                                            >
                                                <Download className="h-3.5 w-3.5 text-cyan-400" />
                                                .md
                                            </button>

                                            {canDeleteReview(selectedReview) ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRereview(selectedReview)}
                                                        disabled={rereviewingId === selectedReview.id}
                                                        title="Trigger a fresh AI review on this PR"
                                                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-300 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-500/60 hover:bg-indigo-500/20 hover:text-indigo-200 active:scale-95 disabled:opacity-50"
                                                    >
                                                        <RefreshCw
                                                            className={`h-3.5 w-3.5 ${
                                                                rereviewingId === selectedReview.id
                                                                    ? 'animate-spin'
                                                                    : ''
                                                            }`}
                                                        />
                                                        {rereviewingId === selectedReview.id
                                                            ? 'Queuing...'
                                                            : 'Re-review'}
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteReview(selectedReview)}
                                                        disabled={deletingId === selectedReview.id}
                                                        title="Delete this review from database"
                                                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition-all duration-200 hover:-translate-y-0.5 hover:border-rose-500/60 hover:bg-rose-500/20 hover:text-rose-200 active:scale-95 disabled:opacity-50"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                        {deletingId === selectedReview.id
                                                            ? 'Deleting...'
                                                            : 'Delete'}
                                                    </button>
                                                </>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={handleLogin}
                                                    title="Login with GitHub as repo owner to delete"
                                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:border-indigo-500/50 hover:text-slate-200"
                                                >
                                                    <Lock className="h-3.5 w-3.5" />
                                                    Owner Only
                                                </button>
                                            )}

                                            <a
                                                href={githubPrUrl(selectedReview)}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-500 hover:to-cyan-500 hover:shadow-indigo-500/35 active:scale-95"
                                            >
                                                GitHub
                                                <ExternalLink className="h-3.5 w-3.5" />
                                            </a>
                                        </div>
                                    </div>

                                    {/* Tabs */}
                                    <div className="mt-5 flex gap-2 border-t border-slate-800/80 pt-3">
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('report')}
                                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                                                activeTab === 'report'
                                                    ? 'bg-slate-800 text-white shadow-sm ring-1 ring-slate-700'
                                                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                                            }`}
                                        >
                                            <FileCode2 className="h-3.5 w-3.5" />
                                            AI Review Report
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('metadata')}
                                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                                                activeTab === 'metadata'
                                                    ? 'bg-slate-800 text-white shadow-sm ring-1 ring-slate-700'
                                                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                                            }`}
                                        >
                                            <Terminal className="h-3.5 w-3.5" />
                                            Metadata
                                        </button>
                                    </div>
                                </div>

                                {/* Tab Body */}
                                <div className="max-h-[580px] flex-1 overflow-y-auto p-4 sm:p-6">
                                    {activeTab === 'report' ? (
                                        <article className="space-y-4 text-sm leading-relaxed text-slate-300 [&_blockquote]:rounded-r-lg [&_blockquote]:border-l-2 [&_blockquote]:border-indigo-500/60 [&_blockquote]:bg-indigo-500/5 [&_blockquote]:py-2 [&_blockquote]:pl-4 [&_blockquote]:text-slate-300 [&_code]:rounded-md [&_code]:bg-slate-800/90 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_code]:text-cyan-300 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-white [&_h2]:mt-6 [&_h2]:border-b [&_h2]:border-slate-800 [&_h2]:pb-1.5 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-indigo-300 [&_h3]:mt-4 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-slate-100 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:border [&_pre]:border-slate-800 [&_pre]:bg-[#090d16] [&_pre]:p-4 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-slate-200 [&_strong]:font-semibold [&_strong]:text-white [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
                                            <ReactMarkdown>
                                                {selectedReview.review_markdown}
                                            </ReactMarkdown>
                                        </article>
                                    ) : (
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                                            {[
                                                { label: 'Review ID', value: `#${selectedReview.id}` },
                                                { label: 'Repository', value: selectedReview.repo_name },
                                                {
                                                    label: 'Pull Request',
                                                    value: `#${selectedReview.pr_number}`,
                                                },
                                                { label: 'Author', value: `@${selectedReview.author}` },
                                                { label: 'Verdict', value: selectedReview.verdict },
                                                {
                                                    label: 'Reviewed At',
                                                    value: formatDate(selectedReview.created_at),
                                                },
                                            ].map((item) => (
                                                <div
                                                    key={item.label}
                                                    className="rounded-xl border border-slate-800 bg-[#090d16] p-4 transition-all duration-200 hover:border-indigo-500/40 hover:bg-slate-900/80"
                                                >
                                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                                                        {item.label}
                                                    </p>
                                                    <p className="mt-1 break-all font-mono text-sm text-slate-200">
                                                        {item.value}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </section>
            </main>
        </div>
    );
}