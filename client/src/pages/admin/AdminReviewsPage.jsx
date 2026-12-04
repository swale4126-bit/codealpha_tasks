import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Flag, MessageSquare, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import { getAdminReviews, moderateAdminReview } from '../../services/adminService.js';
import useToast from '../../hooks/useToast.js';
import useDebounce from '../../hooks/useDebounce.js';
import { extractApiError, formatDateTime } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Button from '../../components/common/Button.jsx';
import { Input, Select, Textarea } from '../../components/common/FormField.jsx';
import Pagination from '../../components/common/Pagination.jsx';
import StarRating from '../../components/common/StarRating.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

const STATUS_TABS = ['all', 'approved', 'pending', 'flagged', 'hidden'];

const REVIEW_STATUS_META = {
  approved: { label: 'Approved', variant: 'success' },
  pending: { label: 'Pending', variant: 'warning' },
  flagged: { label: 'Flagged', variant: 'danger' },
  hidden: { label: 'Hidden', variant: 'neutral' },
};

export default function AdminReviewsPage() {
  const toast = useToast();

  const [statusFilter, setStatusFilter] = useState('all');
  const [ratingFilter, setRatingFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 300);
  const [page, setPage] = useState(1);

  const [reviews, setReviews] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [replyTarget, setReplyTarget] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState('approved');
  const [saving, setSaving] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminReviews({
        status: statusFilter !== 'all' ? statusFilter : undefined,
        rating: ratingFilter || undefined,
        search: debouncedSearch || undefined,
        page,
        limit: 12,
      });
      setReviews(res.reviews || []);
      setMeta(res.meta || { page: 1, limit: 12, total: 0, totalPages: 1 });
    } catch (err) {
      setError(extractApiError(err, 'Failed to load customer reviews.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, ratingFilter, debouncedSearch, page]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleQuickModeration = async (review, nextStatus) => {
    try {
      const updated = await moderateAdminReview(review.id, { status: nextStatus });
      setReviews((prev) => prev.map((r) => (r.id === review.id ? updated : r)));
      toast.success(`Review #${review.id} marked as "${nextStatus}".`);
    } catch (err) {
      toast.error(extractApiError(err, 'Could not moderate review.'));
    }
  };

  const openReplyModal = (review) => {
    setReplyTarget(review);
    setReplyText(review.adminReply || '');
    setReplyStatus(review.status || 'approved');
  };

  const handleSaveModeration = async (e) => {
    e.preventDefault();
    if (!replyTarget) return;
    setSaving(true);
    try {
      const updated = await moderateAdminReview(replyTarget.id, {
        status: replyStatus,
        adminReply: replyText.trim() || null,
      });
      setReviews((prev) => prev.map((r) => (r.id === replyTarget.id ? updated : r)));
      toast.success(`Saved moderation update for review #${replyTarget.id}.`);
      setReplyTarget(null);
    } catch (err) {
      toast.error(extractApiError(err, 'Could not save review response.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Reviews &amp; Feedback
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Moderate product reviews, hide spam/flagged posts, and publish official store responses.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadReviews} className="w-fit">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1 rounded-xl border border-stone-200 bg-white p-1 shadow-xs w-fit">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setStatusFilter(tab);
                setPage(1);
              }}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                statusFilter === tab
                  ? 'bg-brand-500 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-stone-100 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={ratingFilter}
            aria-label="Filter by rating"
            onChange={(e) => {
              setRatingFilter(e.target.value);
              setPage(1);
            }}
            selectClassName="h-9 text-xs font-semibold"
          >
            <option value="">All Ratings</option>
            <option value="5">5 Stars</option>
            <option value="4">4 Stars</option>
            <option value="3">3 Stars</option>
            <option value="2">2 Stars</option>
            <option value="1">1 Star</option>
          </Select>

          <Input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Search product, reviewer, text..."
            leftIcon={<Search className="h-4 w-4" />}
            className="w-full sm:w-64"
            inputClassName="h-9 text-xs shadow-xs"
          />
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading customer reviews..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadReviews} />
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No reviews match current filters"
          description="Product reviews submitted by shoppers will appear here for moderation."
        />
      ) : (
        <div className="space-y-3">
          {reviews.map((rev) => {
            const metaInfo = REVIEW_STATUS_META[rev.status] || REVIEW_STATUS_META.approved;
            return (
              <div
                key={rev.id}
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StarRating rating={rev.rating} size="sm" />
                      <Badge variant={metaInfo.variant}>{metaInfo.label}</Badge>
                      {rev.productSlug ? (
                        <Link
                          to={`/products/${rev.productSlug}`}
                          className="text-xs font-bold text-brand-700 hover:underline"
                        >
                          {rev.productName}
                        </Link>
                      ) : (
                        <span className="text-xs font-bold text-slate-800">{rev.productName}</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      By <strong className="text-slate-800">{rev.reviewerName}</strong>{' '}
                      {rev.reviewerEmail ? `(${rev.reviewerEmail})` : ''} &bull;{' '}
                      {formatDateTime(rev.createdAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {rev.status !== 'approved' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleQuickModeration(rev, 'approved')}
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        Approve
                      </Button>
                    )}
                    {rev.status !== 'hidden' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleQuickModeration(rev, 'hidden')}
                      >
                        <EyeOff className="h-3.5 w-3.5 text-slate-600" />
                        Hide
                      </Button>
                    )}
                    {rev.status !== 'flagged' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleQuickModeration(rev, 'flagged')}
                      >
                        <Flag className="h-3.5 w-3.5 text-red-500" />
                        Flag
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => openReplyModal(rev)}>
                      <Eye className="h-3.5 w-3.5" />
                      {rev.adminReply ? 'Edit Reply' : 'Reply'}
                    </Button>
                  </div>
                </div>

                {rev.title && (
                  <h3 className="mt-2.5 text-sm font-bold text-slate-900">{rev.title}</h3>
                )}
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{rev.comment}</p>

                {rev.adminReply && (
                  <div className="mt-3 rounded-xl border border-brand-200 bg-brand-50/50 px-3.5 py-2.5 text-xs">
                    <p className="font-bold text-brand-800">Store Response</p>
                    <p className="mt-0.5 text-slate-700">{rev.adminReply}</p>
                  </div>
                )}
              </div>
            );
          })}

          <Pagination
            page={meta.page}
            totalPages={meta.totalPages}
            total={meta.total}
            itemLabel="reviews"
            onPageChange={setPage}
          />
        </div>
      )}

      {replyTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveModeration}
            className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Moderate Review &amp; Store Reply
              </h2>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl bg-stone-50 p-3">
                <p className="font-bold text-slate-900">{replyTarget.productName}</p>
                <p className="mt-1 text-slate-600">{replyTarget.comment}</p>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Visibility Status
                </label>
                <Select
                  value={replyStatus}
                  onChange={(e) => setReplyStatus(e.target.value)}
                  selectClassName="h-9 text-xs"
                >
                  <option value="approved">Approved (Public on Storefront)</option>
                  <option value="pending">Pending Review</option>
                  <option value="flagged">Flagged for Investigation</option>
                  <option value="hidden">Hidden from Storefront</option>
                </Select>
              </div>

              <Textarea
                id="review-admin-reply"
                label="Public Store Response (optional)"
                rows={3}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Thank the customer or share support follow-up details..."
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => setReplyTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={saving}>
                Save Moderation
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
