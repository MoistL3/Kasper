import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import { Icon } from '../components/UI';
import { createReview, getMyReviews } from '../api/reviews';

const CATEGORIES = [
    { value: 'general', label: 'General Feedback', description: 'Share your experience' },
    { value: 'bug', label: 'Report a Problem', description: 'Something is not working' },
    { value: 'suggestion', label: 'Suggestion', description: 'Recommend an improvement' },
];

const PAGES = [
    { value: '', label: 'Not specific to a page' },
    { value: '/', label: 'Home' },
    { value: '/profile', label: 'Profile' },
    { value: '/folders', label: 'Folders' },
    { value: '/tasks', label: 'Tasks' },
    { value: '/schedule', label: 'Schedule' },
    { value: '/gpa', label: 'GPA Calculator' },
    { value: '/math', label: 'Math AI' },
];

const formatDate = (date) =>
    new Date(date).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });

export default function Review() {
    const location = useLocation();

    const [rating, setRating] = useState(0);
    const [category, setCategory] = useState('general');
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [page, setPage] = useState('');

    const [reviews, setReviews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    useEffect(() => {
        let cancelled = false;

        const loadReviews = async () => {
            try {
                const data = await getMyReviews();

                if (!cancelled) {
                    setReviews(data);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err.response?.data?.message ||
                        'Could not load your previous reviews.'
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        loadReviews();

        return () => {
            cancelled = true;
        };
    }, []);

    async function handleSubmit(event) {
        event.preventDefault();

        setError('');
        setSuccess('');

        if (rating === 0) {
            setError('Please select a star rating.');
            return;
        }

        if (!message.trim()) {
            setError('Please tell us about your experience.');
            return;
        }

        setSubmitting(true);

        try {
            const review = await createReview({
                rating,
                category,
                title,
                message,
                page,
            });

            setReviews((prev) => [review, ...prev].slice(0, 10));

            setRating(0);
            setCategory('general');
            setTitle('');
            setMessage('');
            setPage('');

            setSuccess('Thank you! Your feedback has been submitted.');
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Could not submit your feedback. Please try again.'
            );
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <AppLayout>
            <div className="w-full space-y-8">

                {/* Page Header */}
                <section>
                    <p className="text-xs font-medium uppercase tracking-[0.14em] text-violet-400">
                        Your voice matters
                    </p>

                    <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">
                        Review & Feedback
                    </h1>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                        Help us improve Kasper. Share your experience, report
                        problems or suggest new features.
                    </p>
                </section>

                <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">

                    {/* Feedback Form */}
                    <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-5 sm:p-7">

                        <div className="mb-7">
                            <h2 className="text-lg font-semibold text-white">
                                Share Your Feedback
                            </h2>
                            <p className="mt-1 text-sm text-slate-500">
                                Tell us what you think about your experience.
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-6">

                            {/* Rating */}
                            <div>
                                <label className="text-sm font-medium text-white">
                                    How would you rate your experience?
                                </label>

                                <div className="mt-3 flex items-center gap-2">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                        <button
                                            key={star}
                                            type="button"
                                            onClick={() => setRating(star)}
                                            aria-label={`Rate ${star} out of 5`}
                                            aria-pressed={rating === star}
                                            className={`text-3xl transition hover:scale-110 ${
                                                star <= rating
                                                    ? 'text-amber-400'
                                                    : 'text-slate-600 hover:text-amber-300'
                                            }`}
                                        >
                                            ★
                                        </button>
                                    ))}

                                    <span className="ml-2 text-xs text-slate-500">
                                        {rating ? `${rating}/5` : 'Select a rating'}
                                    </span>
                                </div>
                            </div>

                            {/* Category */}
                            <div>
                                <label className="mb-3 block text-sm font-medium text-white">
                                    What would you like to share?
                                </label>

                                <div className="grid gap-2 sm:grid-cols-3">
                                    {CATEGORIES.map((item) => (
                                        <button
                                            key={item.value}
                                            type="button"
                                            onClick={() => setCategory(item.value)}
                                            className={`rounded-xl border p-3 text-left transition ${
                                                category === item.value
                                                    ? 'border-violet-400/50 bg-violet-500/10'
                                                    : 'border-white/[0.08] bg-[#0c1017] hover:border-white/20'
                                            }`}
                                        >
                                            <span className="block text-xs font-semibold text-white">
                                                {item.label}
                                            </span>

                                            <span className="mt-1 block text-[11px] leading-4 text-slate-500">
                                                {item.description}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Page */}
                            <div>
                                <label
                                    htmlFor="review-page"
                                    className="mb-2 block text-sm font-medium text-white"
                                >
                                    Which page is this about? <span className="text-slate-500">(Optional)</span>
                                </label>

                                <select
                                    id="review-page"
                                    value={page}
                                    onChange={(event) => setPage(event.target.value)}
                                    className="h-11 w-full rounded-lg border border-white/10 bg-[#0c1017] px-3 text-sm text-white outline-none transition focus:border-violet-500/70"
                                >
                                    {PAGES.map((item) => (
                                        <option key={item.value} value={item.value}>
                                            {item.label}
                                        </option>
                                    ))}
                                    <option value={location.pathname}>
                                        Current page ({location.pathname})
                                    </option>
                                </select>
                            </div>

                            {/* Title */}
                            <div>
                                <label
                                    htmlFor="review-title"
                                    className="mb-2 block text-sm font-medium text-white"
                                >
                                    Title <span className="text-slate-500">(Optional)</span>
                                </label>

                                <input
                                    id="review-title"
                                    type="text"
                                    value={title}
                                    onChange={(event) => setTitle(event.target.value)}
                                    maxLength={100}
                                    placeholder="Give your feedback a title"
                                    className="h-11 w-full rounded-lg border border-white/10 bg-[#0c1017] px-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-500/70"
                                />
                            </div>

                            {/* Message */}
                            <div>
                                <label
                                    htmlFor="review-message"
                                    className="mb-2 block text-sm font-medium text-white"
                                >
                                    Your feedback
                                </label>

                                <textarea
                                    id="review-message"
                                    value={message}
                                    onChange={(event) => setMessage(event.target.value)}
                                    maxLength={2000}
                                    rows={5}
                                    required
                                    placeholder="Describe your experience, the problem you faced or your suggestion..."
                                    className="w-full resize-y rounded-lg border border-white/10 bg-[#0c1017] p-3 text-sm leading-6 text-white outline-none transition placeholder:text-slate-600 focus:border-violet-500/70"
                                />

                                <p className="mt-1 text-right text-xs text-slate-600">
                                    {message.length}/2000
                                </p>
                            </div>

                            {/* Messages */}
                            {error && (
                                <div
                                    role="alert"
                                    className="rounded-lg border border-red-500/20 bg-red-500/[0.08] px-3 py-3 text-sm text-red-300"
                                >
                                    {error}
                                </div>
                            )}

                            {success && (
                                <div
                                    role="status"
                                    className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.08] px-3 py-3 text-sm text-emerald-300"
                                >
                                    {success}
                                </div>
                            )}

                            {/* Submit */}
                            <button
                                type="submit"
                                disabled={submitting}
                                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-5 text-sm font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {submitting ? (
                                    'Submitting...'
                                ) : (
                                    <>
                                        <Icon name="check" className="size-4" />
                                        Submit Feedback
                                    </>
                                )}
                            </button>
                        </form>
                    </section>

                    {/* Previous Reviews */}
                    <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-5 sm:p-7">

                        <div className="mb-6">
                            <h2 className="text-lg font-semibold text-white">
                                Your Previous Feedback
                            </h2>
                            <p className="mt-1 text-sm text-slate-500">
                                Feedback you have submitted before.
                            </p>
                        </div>

                        {loading ? (
                            <div className="flex justify-center py-12">
                                <div className="size-7 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
                            </div>
                        ) : reviews.length === 0 ? (
                            <div className="flex flex-col items-center rounded-xl border border-dashed border-white/10 px-5 py-12 text-center">
                                <Icon name="file" className="size-9 text-slate-600" />

                                <h3 className="mt-4 text-sm font-semibold text-white">
                                    No feedback yet
                                </h3>

                                <p className="mt-2 max-w-xs text-xs leading-5 text-slate-500">
                                    Your submitted reviews will appear here.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {reviews.map((review) => (
                                    <article
                                        key={review.id}
                                        className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-1 text-amber-400">
                                                {'★'.repeat(review.rating)}
                                                <span className="ml-1 text-xs text-slate-500">
                                                    {review.rating}/5
                                                </span>
                                            </div>

                                            <span className="rounded-full border border-violet-400/20 bg-violet-500/10 px-2.5 py-1 text-[10px] font-medium capitalize text-violet-300">
                                                {review.category}
                                            </span>
                                        </div>

                                        {review.title && (
                                            <h3 className="mt-3 text-sm font-semibold text-white">
                                                {review.title}
                                            </h3>
                                        )}

                                        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-400">
                                            {review.message}
                                        </p>

                                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-[11px] text-slate-600">
                                            <span>{review.page || 'General feedback'}</span>
                                            <span>{formatDate(review.createdAt)}</span>
                                        </div>
                                    </article>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
            </div>
        </AppLayout>
    );
}