'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Profile Page
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect, useState, useRef, FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Pencil,
  Trash2,
  Star,
  BookMarked,
  MessageSquare,
  Heart,
  Compass,
  User as UserIcon,
  LayoutGrid,
  List as ListIcon,
  Sparkles,
  Camera,
  ArrowUpDown,
  Upload,
} from 'lucide-react';
import { getPublicProfile, getUserLibrary, getReviews, updateProfile, uploadImage } from '@/api/backend';
import { fetchMediaDetail } from '@/api/anilist';
import { useAuth } from '@/context/AuthContext';
import { ConfirmDeleteModal, StatusBadge, Modal, Spinner } from '@/components/ui';
import { C, STATUS_COLORS, inputStyle, btnPrimaryStyle, btnGhostStyle } from '@/constants/colors';
import type { User, MediaEntry, Review } from '@/types';
export function Profile() {
  const { username } = useParams() as { username: string };
  const { user: me, refreshUser } = useAuth();
  const router = useRouter();
  const navigate = (path: string) => router.push(path);

  const [profile, setProfile] = useState<User | null>(null);
  const [entries, setEntries] = useState<MediaEntry[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [stats_, setStats_] = useState<Record<string, number>>({});
  const [tab, setTab] = useState<'library' | 'reviews' | 'favorites'>('library');
  const [libraryFilter, setLibraryFilter] = useState<string>('all');
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'all' | 'anime' | 'manga'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'score' | 'title' | 'progress'>('recent');
  const [libraryView, setLibraryView] = useState<'grid' | 'list'>('grid');
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  // Edit Profile custom states
  const [tempAvatar, setTempAvatar] = useState('');
  const [tempBanner, setTempBanner] = useState('');
  const [favoriteDetails, setFavoriteDetails] = useState<any[]>([]);
  const [loadingFavorites, setLoadingFavorites] = useState(false);

  useEffect(() => {
    if (editOpen && profile) {
      setBio(profile.bio || '');
      setTempAvatar(profile.avatar || '');
      setTempBanner(profile.banner || '');
    }
  }, [editOpen, profile]);

  useEffect(() => {
    if (!editOpen || favoriteDetails.length > 0 || entries.length === 0) return;
    const favs = entries.filter((e) => e.isFavorite);
    if (favs.length === 0) return;

    setLoadingFavorites(true);
    Promise.all(
      favs.map((f) =>
        fetchMediaDetail(f.mediaId, f.mediaType === 'manga' ? 'MANGA' : 'ANIME')
          .then((res) => res.Media)
          .catch(() => null)
      )
    )
      .then((results) => {
        setFavoriteDetails(results.filter((m) => m !== null));
      })
      .catch(console.error)
      .finally(() => setLoadingFavorites(false));
  }, [editOpen, entries, favoriteDetails.length]);

  // Review editing states
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editRating, setEditRating] = useState(10);
  const [editSaving, setEditSaving] = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);
  const [deleteReviewSaving, setDeleteReviewSaving] = useState(false);
  // Floating emojis and reaction handlers
  const [floatingEmojis, setFloatingEmojis] = useState<{ id: number; char: string; x: number; y: number; reviewId: string }[]>([]);

  const spawnEmoji = (char: string, reviewId: string, e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const newEmoji = { id: Date.now() + Math.random(), char, x, y, reviewId };
    setFloatingEmojis((prev) => [...prev, newEmoji]);
    setTimeout(() => {
      setFloatingEmojis((prev) => prev.filter((item) => item.id !== newEmoji.id));
    }, 1000);
  };

  const handleVote = async (id: string, direction: 'up' | 'down') => {
    if (!me) { navigate('/login'); return; }
    const { voteReview } = await import('@/api/backend');
    const updated = await voteReview(id, direction).catch(() => null);
    if (updated) {
      setReviews((prev) => prev.map((r) => r._id === id ? {
        ...r,
        upvotes: updated.upvotes,
        downvotes: updated.downvotes,
        score: updated.score,
        likesCount: updated.likesCount
      } : r));
    }
  };

  const handleReact = async (id: string, emoji: 'heart' | 'fire' | 'zany') => {
    if (!me) { navigate('/login'); return; }
    const { reactReview } = await import('@/api/backend');
    const updated = await reactReview(id, emoji).catch(() => null);
    if (updated) {
      setReviews((prev) => prev.map((r) => r._id === id ? {
        ...r,
        reactionHeart: updated.reactionHeart,
        reactionFire: updated.reactionFire,
        reactionZany: updated.reactionZany
      } : r));
    }
  };

  const handleDeleteReview = (id: string) => {
    setDeletingReviewId(id);
  };

  const handleConfirmDeleteReview = async () => {
    if (!deletingReviewId) return;
    setDeleteReviewSaving(true);
    try {
      const { deleteReview } = await import('@/api/backend');
      await deleteReview(deletingReviewId);
      setReviews((prev) => prev.filter((r) => r._id !== deletingReviewId));
      setDeletingReviewId(null);
    } catch {
      alert('Failed to delete review.');
    } finally {
      setDeleteReviewSaving(false);
    }
  };

  const isOwn = me?.username === username;

  useEffect(() => {
    if (!username) return;
    setLoading(true);

    // BUG FIX: Previously this Promise.all had two wasted/broken calls:
    //   1. getUserLibrary('') → hits /api/library/user/ with empty string → 400 Bad Request
    //      (Mongoose rejects '' as an invalid ObjectId)
    //   2. getReviews({ userId: undefined }) → fetches ALL reviews in the DB, no filter applied.
    //      The results were immediately discarded anyway (only [profileData] destructured).
    //
    // Fix: fetch only the profile first, then use the real userId from the response
    // to make the library + review fetches in parallel.
    getPublicProfile(username)
      .then(async (profileData) => {
        setProfile(profileData.user);
        setStats_(profileData.stats || {});
        setBio(profileData.user.bio || '');

        // Now we have the real _id — fetch library and reviews in parallel
        const [entries_, rev_] = await Promise.all([
          getUserLibrary(profileData.user._id).catch(() => []),
          getReviews({ userId: profileData.user._id }).catch(() => ({ reviews: [] })),
        ]);
        setEntries(entries_);
        setReviews((rev_ as any).reviews || []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [username]);


  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await updateProfile({ bio, avatar: tempAvatar, banner: tempBanner });
      setProfile((p) => p ? { ...p, bio: updated.bio, avatar: updated.avatar, banner: updated.banner } : p);
      if (refreshUser) {
        await refreshUser().catch(() => {});
      }
      setEditOpen(false);
    } catch { alert('Failed to update.'); }
    finally { setSaving(false); }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, field: 'avatar' | 'banner') => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('File size too large. Limit is 5MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      try {
        setSaving(true);
        const { url } = await uploadImage(base64);
        if (field === 'avatar') {
          setTempAvatar(url);
        } else {
          setTempBanner(url);
        }
      } catch (err: any) {
        alert(err?.response?.data?.message || 'Failed to upload image.');
      } finally {
        setSaving(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const openEditModal = (r: Review) => {
    setSelectedReview(r);
    setEditTitle(r.title);
    setEditBody(r.body);
    setEditRating(r.rating);
    setEditModalOpen(true);
  };

  const handleUpdateReview = async () => {
    if (!selectedReview) return;
    if (!editTitle.trim() || !editBody.trim()) {
      alert('Please fill in all review fields.');
      return;
    }
    setEditSaving(true);
    try {
      const { updateReview } = await import('@/api/backend');
      const updated = await updateReview(selectedReview._id, {
        title: editTitle,
        body: editBody,
        rating: Number(editRating),
      });
      if (updated) {
        setReviews((prev) => prev.map((r) => r._id === selectedReview._id ? { ...r, title: editTitle, body: editBody, rating: Number(editRating) } : r));
        setEditModalOpen(false);
        setSelectedReview(null);
      }
    } catch (e) {
      alert('Failed to update review.');
    } finally {
      setEditSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-24">
        <Spinner size={44} />
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="w-full py-16 text-center bg-[#13161F]/80 border border-[#F5F5F2]/10 rounded-2xl">
        <p className="text-sm text-[#F5F5F2]/65 m-0">User not found.</p>
      </div>
    );
  }

  const favorites = entries.filter((e) => e.isFavorite);
  const trackedCount = stats_?.entriesCount ?? entries.length;
  const reviewsCount = stats_?.reviewsCount ?? reviews.length;
  const favoritesCount = stats_?.favoritesCount ?? favorites.length;

  const statusCounts = entries.reduce<Record<string, number>>((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, {});
  const statusKeys = Object.keys(statusCounts);
  const animeCount = entries.filter((e) => e.mediaType === 'anime').length;
  const mangaCount = entries.filter((e) => e.mediaType !== 'anime').length;

  const filteredEntries = entries
    .filter((e) => {
      if (mediaTypeFilter === 'anime' && e.mediaType !== 'anime') return false;
      if (mediaTypeFilter === 'manga' && e.mediaType === 'anime') return false;
      if (libraryFilter !== 'all' && e.status !== libraryFilter) return false;
      return true;
    })
    .slice()
    .sort((a, b) => {
      if (sortBy === 'score') return (b.score || 0) - (a.score || 0);
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'progress') return (b.progress || 0) - (a.progress || 0);
      return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
    });

  const allCharacters = favoriteDetails.flatMap((m) =>
    m.characters?.edges?.map((edge: any) => ({
      name: edge.node.name.full,
      image: edge.node.image.large || edge.node.image.medium,
      title: m.title.english || m.title.romaji,
    })) || []
  );
  const uniqueCharacters = Array.from(new Map(allCharacters.map(c => [c.name, c])).values()).slice(0, 24);

  return (
    <div className="w-full max-w-[1140px] mx-auto space-y-6">
      {/* Banner */}
      <div
        className="w-full h-48 sm:h-64 md:h-72 rounded-2xl overflow-hidden border border-[#F5F5F2]/10 relative group"
        style={{
          background: profile.banner
            ? `url(${profile.banner}) center/cover no-repeat`
            : 'linear-gradient(135deg, rgba(56, 189, 248, 0.2) 0%, rgba(19, 22, 31, 0.94) 55%, rgba(125, 211, 252, 0.12) 100%)',
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12]/85 via-[#0B0D12]/20 to-transparent" />
        {isOwn && (
          <button
            onClick={() => setEditOpen(true)}
            className="absolute top-3.5 right-3.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B0D12]/70 backdrop-blur-md border border-[#F5F5F2]/15 text-[#F5F5F2]/90 hover:text-[#38BDF8] hover:border-[#38BDF8]/40 text-xs font-semibold cursor-pointer transition-all opacity-90 sm:opacity-0 sm:group-hover:opacity-100"
          >
            <Camera size={13} />
            Change Wallpaper
          </button>
        )}
      </div>

      {/* Profile Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-14 sm:-mt-20 px-4 sm:px-6 relative z-10">
        <div className="flex items-end gap-4 sm:gap-6 min-w-0">
          <div
            onClick={() => isOwn && setEditOpen(true)}
            className={`relative w-24 h-24 sm:w-32 sm:h-32 rounded-full shrink-0 border-4 border-[#0B0D12] bg-[#13161F] overflow-hidden flex items-center justify-center shadow-2xl group ${
              isOwn ? 'cursor-pointer' : ''
            }`}
          >
            {profile.avatar ? (
              <img src={profile.avatar} alt={profile.username} className="w-full h-full object-cover" />
            ) : (
              <UserIcon size={40} className="text-[#38BDF8]" />
            )}
            {isOwn && (
              <div className="absolute inset-0 bg-[#0B0D12]/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera size={22} className="text-[#F5F5F2]" />
              </div>
            )}
          </div>
          <div className="pb-1.5 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F5F5F2] tracking-tight truncate m-0">
                {profile.username}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-[#7DD3FC] text-[11px] font-bold">
                <Sparkles size={11} />
                Lv. {profile.level}
              </span>
            </div>
            <p className="text-sm text-[#F5F5F2]/65 mt-1 mb-0 line-clamp-2">
              {profile.bio || 'No bio yet.'}
            </p>
          </div>
        </div>
        {isOwn && (
          <button
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#F5F5F2] text-[#0B0D12] hover:bg-[#38BDF8] font-bold text-xs sm:text-sm cursor-pointer transition-colors border-none shrink-0 self-start sm:self-end"
          >
            <Pencil size={14} />
            Edit Profile
          </button>
        )}
      </div>

      {/* Integrated Metrics & Library Breakdown Strip */}
      <div className="bg-[#13161F]/80 backdrop-blur-md border border-[#F5F5F2]/10 rounded-2xl p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-center flex-wrap gap-6 sm:gap-8">
          <button
            onClick={() => setTab('library')}
            className="bg-transparent border-none p-0 cursor-pointer flex items-center gap-3 text-left group"
          >
            <div className="w-9 h-9 rounded-xl bg-[#38BDF8]/15 text-[#38BDF8] flex items-center justify-center shrink-0">
              <BookMarked size={17} />
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#F5F5F2] group-hover:text-[#38BDF8] transition-colors m-0 leading-tight">
                {trackedCount}
              </p>
              <p className="text-[11px] font-medium text-[#F5F5F2]/55 m-0">Titles Tracked</p>
            </div>
          </button>

          <div className="h-7 w-px bg-[#F5F5F2]/10 hidden sm:block" />

          <button
            onClick={() => setTab('reviews')}
            className="bg-transparent border-none p-0 cursor-pointer flex items-center gap-3 text-left group"
          >
            <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 text-[#10B981] flex items-center justify-center shrink-0">
              <MessageSquare size={17} />
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#F5F5F2] group-hover:text-[#10B981] transition-colors m-0 leading-tight">
                {reviewsCount}
              </p>
              <p className="text-[11px] font-medium text-[#F5F5F2]/55 m-0">Reviews</p>
            </div>
          </button>

          <div className="h-7 w-px bg-[#F5F5F2]/10 hidden sm:block" />

          <button
            onClick={() => setTab('favorites')}
            className="bg-transparent border-none p-0 cursor-pointer flex items-center gap-3 text-left group"
          >
            <div className="w-9 h-9 rounded-xl bg-[#EC4899]/15 text-[#EC4899] flex items-center justify-center shrink-0">
              <Heart size={17} />
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#F5F5F2] group-hover:text-[#EC4899] transition-colors m-0 leading-tight">
                {favoritesCount}
              </p>
              <p className="text-[11px] font-medium text-[#F5F5F2]/55 m-0">Favorites</p>
            </div>
          </button>
        </div>

        {/* Status Distribution Bar */}
        {entries.length > 0 && (
          <div className="lg:w-[340px] shrink-0 space-y-2">
            <div className="h-2 w-full rounded-full bg-[#F5F5F2]/10 overflow-hidden flex">
              {statusKeys.map((status) => {
                const pct = (statusCounts[status] / entries.length) * 100;
                return (
                  <div
                    key={status}
                    style={{
                      width: `${pct}%`,
                      backgroundColor: STATUS_COLORS[status] || '#38BDF8',
                    }}
                    title={`${status.replace(/_/g, ' ')}: ${statusCounts[status]}`}
                  />
                );
              })}
            </div>
            <div className="flex items-center flex-wrap gap-x-3 gap-y-1">
              {statusKeys.map((status) => (
                <span key={status} className="inline-flex items-center gap-1.5 text-[11px] text-[#F5F5F2]/65 capitalize">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: STATUS_COLORS[status] || '#38BDF8' }}
                  />
                  {status.replace(/_/g, ' ')} ({statusCounts[status]})
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Segmented Pill Tabs */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#13161F]/80 border border-[#F5F5F2]/10">
          {([
            { id: 'library', label: 'Library', count: entries.length },
            { id: 'reviews', label: 'Reviews', count: reviews.length },
            { id: 'favorites', label: 'Favorites', count: favorites.length },
          ] as const).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-4 py-1.5 rounded-lg border-none cursor-pointer text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 ${
                  active
                    ? 'bg-[#38BDF8] text-[#0B0D12] shadow-sm'
                    : 'bg-transparent text-[#F5F5F2]/65 hover:text-[#F5F5F2]'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded-md font-bold ${
                    active ? 'bg-[#0B0D12]/15 text-[#0B0D12]' : 'bg-[#F5F5F2]/10 text-[#F5F5F2]/70'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        {tab === 'library' && entries.length > 0 && (
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Anime / Manga Type Filter */}
            <div className="inline-flex items-center p-1 rounded-xl bg-[#13161F]/80 border border-[#F5F5F2]/10">
              {([
                { id: 'all', label: 'All', count: entries.length },
                { id: 'anime', label: 'Anime', count: animeCount },
                { id: 'manga', label: 'Manga', count: mangaCount },
              ] as const).map((mt) => (
                <button
                  key={mt.id}
                  onClick={() => setMediaTypeFilter(mt.id)}
                  className={`px-2.5 py-1 rounded-lg border-none cursor-pointer text-xs font-semibold transition-colors ${
                    mediaTypeFilter === mt.id
                      ? 'bg-[#F5F5F2]/15 text-[#F5F5F2]'
                      : 'bg-transparent text-[#F5F5F2]/55 hover:text-[#F5F5F2]'
                  }`}
                >
                  {mt.label} ({mt.count})
                </button>
              ))}
            </div>

            {/* Sort Dropdown */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#13161F]/80 border border-[#F5F5F2]/10">
              <ArrowUpDown size={13} className="text-[#38BDF8]" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'recent' | 'score' | 'title' | 'progress')}
                aria-label="Sort library"
                className="bg-transparent border-none text-xs font-semibold text-[#F5F5F2] outline-none cursor-pointer pr-1"
              >
                <option value="recent" className="bg-[#13161F] text-[#F5F5F2]">Recently Updated</option>
                <option value="score" className="bg-[#13161F] text-[#F5F5F2]">Highest Score</option>
                <option value="title" className="bg-[#13161F] text-[#F5F5F2]">Title A–Z</option>
                <option value="progress" className="bg-[#13161F] text-[#F5F5F2]">Most Progress</option>
              </select>
            </div>

            <div className="inline-flex items-center p-1 rounded-xl bg-[#13161F]/80 border border-[#F5F5F2]/10">
              <button
                onClick={() => setLibraryView('grid')}
                aria-label="Grid view"
                className={`p-1.5 rounded-lg border-none cursor-pointer transition-colors ${
                  libraryView === 'grid'
                    ? 'bg-[#F5F5F2]/15 text-[#F5F5F2]'
                    : 'bg-transparent text-[#F5F5F2]/50 hover:text-[#F5F5F2]'
                }`}
              >
                <LayoutGrid size={15} />
              </button>
              <button
                onClick={() => setLibraryView('list')}
                aria-label="List view"
                className={`p-1.5 rounded-lg border-none cursor-pointer transition-colors ${
                  libraryView === 'list'
                    ? 'bg-[#F5F5F2]/15 text-[#F5F5F2]'
                    : 'bg-transparent text-[#F5F5F2]/50 hover:text-[#F5F5F2]'
                }`}
              >
                <ListIcon size={15} />
              </button>
            </div>
          </div>
        )}
      </div>

      {tab === 'library' && (
        <div className="space-y-4">
          {/* Status filter pills */}
          {entries.length > 0 && statusKeys.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setLibraryFilter('all')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer border transition-colors ${
                  libraryFilter === 'all'
                    ? 'bg-[#F5F5F2] text-[#0B0D12] border-[#F5F5F2]'
                    : 'bg-[#13161F]/80 text-[#F5F5F2]/65 border-[#F5F5F2]/10 hover:border-[#F5F5F2]/25'
                }`}
              >
                All ({entries.length})
              </button>
              {statusKeys.map((status) => (
                <button
                  key={status}
                  onClick={() => setLibraryFilter(status)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold capitalize cursor-pointer border transition-colors ${
                    libraryFilter === status
                      ? 'bg-[#F5F5F2] text-[#0B0D12] border-[#F5F5F2]'
                      : 'bg-[#13161F]/80 text-[#F5F5F2]/65 border-[#F5F5F2]/10 hover:border-[#F5F5F2]/25'
                  }`}
                >
                  {status.replace(/_/g, ' ')} ({statusCounts[status]})
                </button>
              ))}
            </div>
          )}

          {filteredEntries.length > 0 ? (
            libraryView === 'grid' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {filteredEntries.slice(0, 30).map((e) => (
                  <div
                    key={e._id}
                    onClick={() => navigate(`/${e.mediaType === 'anime' ? 'anime' : 'manga'}/${e.mediaId}`)}
                    className="group relative aspect-[2/3] rounded-2xl overflow-hidden bg-[#13161F] border border-[#F5F5F2]/10 hover:border-[#38BDF8]/50 cursor-pointer transition-all"
                  >
                    <img
                      src={e.coverImage}
                      alt={e.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-[#0B0D12]/35 to-transparent" />

                    {/* Top badges */}
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-1.5">
                      <StatusBadge status={e.status} />
                      {e.score > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0B0D12]/80 backdrop-blur-md border border-[#F5F5F2]/15 text-[11px] font-bold text-[#F59E0B] shrink-0">
                          <Star size={10} className="fill-[#F59E0B]" />
                          {e.score}
                        </span>
                      )}
                    </div>

                    {/* Bottom title & meta */}
                    <div className="absolute bottom-0 left-0 right-0 p-3">
                      <p className="text-xs sm:text-sm font-bold text-[#F5F5F2] line-clamp-2 m-0 leading-snug">
                        {e.title}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-1.5 text-[10px] font-semibold text-[#F5F5F2]/60 uppercase tracking-wider">
                        <span>{e.mediaType}</span>
                        {e.progress > 0 && (
                          <span>
                            {e.mediaType === 'anime' ? 'Ep' : 'Ch'} {e.progress}
                            {e.totalProgress ? `/${e.totalProgress}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {filteredEntries.slice(0, 30).map((e) => (
                  <div
                    key={e._id}
                    onClick={() => navigate(`/${e.mediaType === 'anime' ? 'anime' : 'manga'}/${e.mediaId}`)}
                    className="bg-[#13161F]/80 border border-[#F5F5F2]/10 hover:border-[#38BDF8]/40 rounded-xl p-3 flex items-center gap-3.5 cursor-pointer transition-colors"
                  >
                    <img
                      src={e.coverImage}
                      alt={e.title}
                      className="w-11 h-[60px] rounded-lg object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[#F5F5F2] truncate m-0 mb-1">
                        {e.title}
                      </p>
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusBadge status={e.status} />
                        <span className="text-[11px] font-medium text-[#F5F5F2]/50 uppercase">
                          {e.mediaType}
                        </span>
                        {e.progress > 0 && (
                          <span className="text-[11px] text-[#F5F5F2]/55">
                            • {e.mediaType === 'anime' ? 'Ep' : 'Ch'} {e.progress}
                            {e.totalProgress ? `/${e.totalProgress}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    {e.score > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/20 text-xs font-bold text-[#F59E0B] shrink-0">
                        <Star size={12} className="fill-[#F59E0B]" />
                        {e.score}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="bg-[#13161F]/80 border border-[#F5F5F2]/10 rounded-2xl py-12 px-4 text-center">
              <p className="text-sm text-[#F5F5F2]/60 m-0 mb-3">
                {entries.length === 0 ? 'No entries yet.' : 'No entries match this filter.'}
              </p>
              {isOwn && entries.length === 0 && (
                <Link
                  href="/search"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-[#38BDF8] text-xs font-semibold hover:bg-[#38BDF8]/25 transition-colors"
                >
                  <Compass size={14} />
                  Discover Titles
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'reviews' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative">
          <style>{`
            @keyframes floatUpProfile {
              0% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
              100% { transform: translate(-50%, -80px) scale(1.5); opacity: 0; }
            }
          `}</style>
          {reviews.map((r) => (
            <div
              key={r._id}
              className="relative bg-[#13161F]/80 border border-[#F5F5F2]/10 rounded-2xl p-5 flex flex-col justify-between"
            >
              {/* Floating emojis inside this review */}
              {floatingEmojis.filter((fe) => fe.reviewId === r._id).map((fe) => (
                <span
                  key={fe.id}
                  style={{
                    position: 'absolute',
                    left: fe.x,
                    top: fe.y,
                    fontSize: 24,
                    pointerEvents: 'none',
                    animation: 'floatUpProfile 0.8s forwards ease-out',
                    zIndex: 10,
                  }}
                >
                  {fe.char}
                </span>
              ))}

              <div>
                <div className="flex justify-between items-center gap-2 mb-2">
                  <span className="text-sm font-bold text-[#F5F5F2] truncate">{r.mediaTitle}</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F59E0B]/10 border border-[#F59E0B]/25 text-xs font-bold text-[#F59E0B] shrink-0">
                    <Star size={12} className="fill-[#F59E0B]" />
                    {r.rating}/10
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#7DD3FC] m-0 mb-1.5">{r.title}</h4>
                <p className="text-xs sm:text-sm text-[#F5F5F2]/65 leading-relaxed m-0 mb-4">
                  {r.body.slice(0, 200)}…
                </p>
              </div>

              <div className="flex gap-2 items-center flex-wrap pt-2 border-t border-[#F5F5F2]/5">
                {/* Reddit-style Vote Pill */}
                {(() => {
                  const isUp = me && r.upvotes?.includes(me._id);
                  const isDown = me && r.downvotes?.includes(me._id);
                  return (
                    <div
                      className={`flex items-center h-8 rounded-full px-2.5 gap-1.5 border transition-colors ${
                        isUp
                          ? 'bg-[#FF4500]/10 border-[#FF4500]/60'
                          : isDown
                          ? 'bg-[#5A73F3]/10 border-[#5A73F3]/60'
                          : 'bg-[#F5F5F2]/[0.03] border-[#F5F5F2]/10 hover:border-[#38BDF8]/40'
                      }`}
                    >
                      <button
                        onClick={() => handleVote(r._id, 'up')}
                        className={`bg-transparent border-none text-xs cursor-pointer px-1 transition-transform hover:scale-125 ${
                          isUp ? 'text-[#FF4500]' : 'text-[#F5F5F2]/60 hover:text-[#FF4500]'
                        }`}
                      >
                        ▲
                      </button>
                      <span
                        className={`text-xs font-extrabold min-w-[16px] text-center ${
                          isUp ? 'text-[#FF4500]' : isDown ? 'text-[#5A73F3]' : 'text-[#F5F5F2]'
                        }`}
                      >
                        {r.score ?? 0}
                      </span>
                      <button
                        onClick={() => handleVote(r._id, 'down')}
                        className={`bg-transparent border-none text-xs cursor-pointer px-1 transition-transform hover:scale-125 ${
                          isDown ? 'text-[#5A73F3]' : 'text-[#F5F5F2]/60 hover:text-[#5A73F3]'
                        }`}
                      >
                        ▼
                      </button>
                    </div>
                  );
                })()}

                {/* Emoji Reaction buttons */}
                {[
                  { emoji: '❤️', type: 'heart', list: r.reactionHeart },
                  { emoji: '🔥', type: 'fire', list: r.reactionFire },
                  { emoji: '🤪', type: 'zany', list: r.reactionZany }
                ].map(({ emoji, type, list }) => {
                  const count = list?.length || 0;
                  const hasReacted = me && list?.includes(me._id);
                  return (
                    <button
                      key={type}
                      onClick={(e) => {
                        spawnEmoji(emoji, r._id, e);
                        handleReact(r._id, type as 'heart' | 'fire' | 'zany');
                      }}
                      className={`h-8 px-2.5 rounded-full text-xs cursor-pointer flex items-center gap-1 border transition-colors ${
                        hasReacted
                          ? 'bg-[#38BDF8]/15 border-[#38BDF8]/50 text-[#7DD3FC]'
                          : 'bg-[#F5F5F2]/[0.03] border-[#F5F5F2]/10 text-[#F5F5F2]/80 hover:border-[#38BDF8]/40 hover:bg-[#38BDF8]/10'
                      }`}
                    >
                      {emoji} {count}
                    </button>
                  );
                })}

                {isOwn && (
                  <div className="ml-auto flex gap-1.5">
                    <button
                      onClick={() => openEditModal(r)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F5F5F2]/5 border border-[#F5F5F2]/10 text-[#7DD3FC] hover:bg-[#F5F5F2]/10 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Pencil size={12} />
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteReview(r._id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#EF4444] hover:bg-[#EF4444]/20 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Trash2 size={12} />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {reviews.length === 0 && (
            <div className="md:col-span-2 bg-[#13161F]/80 border border-[#F5F5F2]/10 rounded-2xl py-12 px-4 text-center">
              <p className="text-sm text-[#F5F5F2]/60 m-0">No reviews yet.</p>
            </div>
          )}
        </div>
      )}

      {tab === 'favorites' && (
        <>
          {favorites.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {favorites.map((e) => (
                <div
                  key={e._id}
                  onClick={() => navigate(`/${e.mediaType === 'anime' ? 'anime' : 'manga'}/${e.mediaId}`)}
                  className="group relative aspect-[2/3] rounded-2xl overflow-hidden bg-[#13161F] border border-[#F5F5F2]/10 hover:border-[#EC4899]/50 cursor-pointer transition-all"
                >
                  <img
                    src={e.coverImage}
                    alt={e.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-[#0B0D12]/30 to-transparent" />
                  <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[#0B0D12]/75 backdrop-blur-md border border-[#F5F5F2]/15 flex items-center justify-center text-[#EC4899]">
                    <Heart size={13} className="fill-[#EC4899]" />
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 p-3">
                    <p className="text-xs sm:text-sm font-bold text-[#F5F5F2] line-clamp-2 m-0 leading-snug">
                      {e.title}
                    </p>
                    <p className="text-[10px] font-semibold text-[#F5F5F2]/60 uppercase tracking-wider mt-1 mb-0">
                      {e.mediaType}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-[#13161F]/80 border border-[#F5F5F2]/10 rounded-2xl py-12 px-4 text-center">
              <p className="text-sm text-[#F5F5F2]/60 m-0">No favorites yet.</p>
            </div>
          )}
        </>
      )}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Profile">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 500, margin: '0 auto' }}>
          {/* File Inputs (hidden) */}
          <input
            type="file"
            ref={avatarInputRef}
            onChange={(e) => handleFileChange(e, 'avatar')}
            accept="image/*"
            style={{ display: 'none' }}
          />
          <input
            type="file"
            ref={bannerInputRef}
            onChange={(e) => handleFileChange(e, 'banner')}
            accept="image/*"
            style={{ display: 'none' }}
          />

          {/* Profile Preview Block */}
          <div>
            <span style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>Live Preview</span>
            
            {/* Banner Preview */}
            <div
              className="relative w-full h-28 rounded-xl border border-[#F5F5F2]/15 overflow-hidden group cursor-pointer"
              style={{
                background: tempBanner
                  ? `url(${tempBanner}) center/cover no-repeat`
                  : 'linear-gradient(135deg, rgba(56, 189, 248, 0.2) 0%, rgba(19, 22, 31, 0.94) 55%, rgba(125, 211, 252, 0.12) 100%)',
              }}
              onClick={() => bannerInputRef.current?.click()}
            >
              <div className="absolute inset-0 bg-[#0B0D12]/50 flex items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity text-[#F5F5F2] text-xs font-semibold">
                <Camera size={14} />
                Change Wallpaper
              </div>
            </div>

            {/* Avatar & Info Preview Header */}
            <div className="flex gap-3 items-end -mt-8 mb-3 pl-4 relative z-10">
              {/* Avatar Preview */}
              <div
                onClick={() => avatarInputRef.current?.click()}
                className="relative w-16 h-16 rounded-full bg-[#13161F] border-[3px] border-[#0B0D12] overflow-hidden flex items-center justify-center cursor-pointer shrink-0 group shadow-lg"
              >
                {tempAvatar ? (
                  <img src={tempAvatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  <UserIcon size={24} className="text-[#38BDF8]" />
                )}
                <div className="absolute inset-0 bg-[#0B0D12]/55 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[#F5F5F2]">
                  <Camera size={16} />
                </div>
              </div>
              <div style={{ flex: 1, paddingBottom: 2, overflow: 'hidden' }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: '#F5F5F2', display: 'block' }}>{profile.username}</span>
                <span style={{ fontSize: 11, color: 'rgba(245,245,242,0.6)', display: 'block', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                  {bio || 'No bio yet.'}
                </span>
              </div>
            </div>
            
            {/* Quick action upload buttons */}
            <div className="flex gap-2.5 mt-2">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#13161F] border border-[#F5F5F2]/15 text-[#F5F5F2]/85 hover:border-[#38BDF8]/50 hover:text-[#38BDF8] text-xs font-semibold cursor-pointer transition-colors"
              >
                <Upload size={13} />
                Upload PFP
              </button>
              <button
                type="button"
                onClick={() => bannerInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#13161F] border border-[#F5F5F2]/15 text-[#F5F5F2]/85 hover:border-[#38BDF8]/50 hover:text-[#38BDF8] text-xs font-semibold cursor-pointer transition-colors"
              >
                <Upload size={13} />
                Upload Wallpaper
              </button>
            </div>
          </div>

          {/* Bio Input */}
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>Bio</label>
            <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} rows={3}
              style={{ ...inputStyle, resize: 'vertical', padding: '8px 12px' }} />
          </div>

          {/* Favorite Banners Grid Selector */}
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>
              Select Banner from Favorites
            </label>
            {loadingFavorites ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0' }}>
                <Spinner size={20} />
              </div>
            ) : favoriteDetails.filter(m => m.bannerImage).length > 0 ? (
              <div style={{
                display: 'flex',
                gap: 8,
                overflowX: 'auto',
                paddingBottom: 6,
                scrollbarWidth: 'thin',
                WebkitOverflowScrolling: 'touch'
              }}>
                {favoriteDetails
                  .filter((m) => m.bannerImage)
                  .map((m) => (
                    <div
                      key={m.id}
                      onClick={() => setTempBanner(m.bannerImage)}
                      style={{
                        position: 'relative',
                        width: 120,
                        height: 54,
                        borderRadius: 8,
                        overflow: 'hidden',
                        cursor: 'pointer',
                        flexShrink: 0,
                        border: tempBanner === m.bannerImage ? `3px solid ${C.accent}` : `1px solid ${C.border}`,
                        transition: 'border-color 0.15s, transform 0.15s'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(0.98)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; }}
                    >
                      <img src={m.bannerImage} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <div style={{
                        position: 'absolute', bottom: 0, left: 0, right: 0,
                        background: 'linear-gradient(to top, rgba(0,0,0,0.8), transparent)',
                        padding: '4px 6px 2px',
                        fontSize: 8, color: '#fff', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap',
                        fontWeight: 600
                      }}>
                        {m.title.english || m.title.romaji}
                      </div>
                    </div>
                  ))}
              </div>
            ) : (
              <p style={{ fontSize: 11, color: C.muted, margin: '4px 0' }}>
                No favorite title banners available. Mark anime/manga as favorites to see them here!
              </p>
            )}
          </div>

          {/* Favorite Characters Grid Selector */}
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>
              Select Character Avatar from Favorites
            </label>
            {loadingFavorites ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0' }}>
                <Spinner size={20} />
              </div>
            ) : uniqueCharacters.length > 0 ? (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(48px, 1fr))',
                gap: 8,
                maxHeight: 120,
                overflowY: 'auto',
                paddingRight: 4,
                scrollbarWidth: 'thin'
              }}>
                {uniqueCharacters.map((char: any) => (
                  <div
                    key={char.name}
                    onClick={() => setTempAvatar(char.image)}
                    title={`${char.name} (${char.title})`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      cursor: 'pointer',
                      textAlign: 'center'
                    }}
                  >
                    <div style={{
                      width: 44,
                      height: 44,
                      borderRadius: '50%',
                      overflow: 'hidden',
                      border: tempAvatar === char.image ? `3px solid ${C.accent}` : `1px solid ${C.border}`,
                      boxSizing: 'border-box',
                      transition: 'border-color 0.15s, transform 0.15s',
                      background: C.bg
                    }}
                      onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.05)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; }}
                    >
                      <img src={char.image} alt={char.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                    <span style={{
                      fontSize: 8,
                      color: tempAvatar === char.image ? C.accentLight : C.muted,
                      marginTop: 3,
                      width: '100%',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      fontWeight: tempAvatar === char.image ? 600 : 400
                    }}>
                      {char.name.split(' ')[0]}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: 11, color: C.muted, margin: '4px 0' }}>
                No favorite characters available. Add favorite titles with characters to choose from!
              </p>
            )}
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              style={{ ...btnGhostStyle, flex: 1, padding: '10px 0', fontSize: 13, fontWeight: 700 }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              style={{
                ...btnPrimaryStyle,
                flex: 1,
                padding: '10px 0',
                fontSize: 13,
                fontWeight: 700,
                opacity: saving ? 0.6 : 1,
                cursor: saving ? 'not-allowed' : 'pointer'
              }}
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Edit Review Modal */}
      <Modal open={editModalOpen} onClose={() => { setEditModalOpen(false); setSelectedReview(null); }} title="Edit Review">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>Rating (1-10)</label>
            <select value={editRating} onChange={(e) => setEditRating(Number(e.target.value))}
              style={{ width: '100%', padding: '9px 12px', background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 10, color: C.text, fontSize: 13, outline: 'none', fontFamily: 'inherit' }}>
              {Array.from({ length: 10 }, (_, i) => 10 - i).map((n) => (
                <option key={n} value={n}>{n} / 10</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>Review Title</label>
            <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} placeholder="Summary..."
              style={{ width: '100%', padding: '9px 12px', background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 10, color: C.text, fontSize: 13, outline: 'none', fontFamily: 'inherit' }} />
          </div>
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>Review</label>
            <textarea value={editBody} onChange={(e) => setEditBody(e.target.value)} placeholder="Thoughts..." rows={5}
              style={{ width: '100%', padding: '9px 12px', background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 10, color: C.text, fontSize: 13, outline: 'none', fontFamily: 'inherit', resize: 'vertical' }} />
          </div>
          <button onClick={handleUpdateReview} disabled={editSaving}
            style={{ padding: '10px 0', background: C.accent, border: 'none', borderRadius: 10, color: '#fff', fontWeight: 700, fontSize: 14, cursor: editSaving ? 'not-allowed' : 'pointer', opacity: editSaving ? 0.6 : 1, fontFamily: 'inherit' }}>
            {editSaving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </Modal>

      <ConfirmDeleteModal
        open={!!deletingReviewId}
        title="Delete Review?"
        message="Are you sure you want to delete this review?"
        detail="Your rating, title, and review text will be permanently removed."
        confirmLabel="Delete Review"
        loading={deleteReviewSaving}
        onCancel={() => setDeletingReviewId(null)}
        onConfirm={handleConfirmDeleteReview}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Community Feed Page
// ─────────────────────────────────────────────────────────────────────────────
export function Community() {
  const { user } = useAuth();
  const router = useRouter();
  const navigate = (path: string) => router.push(path);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  // Floating emojis and reaction handlers
  const [floatingEmojis, setFloatingEmojis] = useState<{ id: number; char: string; x: number; y: number; reviewId: string }[]>([]);

  const spawnEmoji = (char: string, reviewId: string, e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const newEmoji = { id: Date.now() + Math.random(), char, x, y, reviewId };
    setFloatingEmojis((prev) => [...prev, newEmoji]);
    setTimeout(() => {
      setFloatingEmojis((prev) => prev.filter((item) => item.id !== newEmoji.id));
    }, 1000);
  };

  const handleDeleteReview = (id: string) => {
    setDeletingReviewId(id);
  };

  const handleConfirmDeleteReview = async () => {
    if (!deletingReviewId) return;
    setDeleteReviewSaving(true);
    try {
      const { deleteReview } = await import('@/api/backend');
      await deleteReview(deletingReviewId);
      setReviews((prev) => prev.filter((r) => r._id !== deletingReviewId));
      setDeletingReviewId(null);
    } catch {
      alert('Failed to delete review.');
    } finally {
      setDeleteReviewSaving(false);
    }
  };

  // Review editing states & filter states
  const [filter, setFilter] = useState<'all' | 'my'>('all');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'anime' | 'manga'>('all');
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editRating, setEditRating] = useState(10);
  const [editSaving, setEditSaving] = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);
  const [deleteReviewSaving, setDeleteReviewSaving] = useState(false);

  useEffect(() => {
    getReviews({ page: 1 }).then((d) => setReviews(d.reviews || [])).catch(console.error).finally(() => setLoading(false));
  }, []);

  const openEditModal = (r: Review) => {
    setSelectedReview(r);
    setEditTitle(r.title);
    setEditBody(r.body);
    setEditRating(r.rating);
    setEditModalOpen(true);
  };

  const handleUpdateReview = async () => {
    if (!selectedReview) return;
    if (!editTitle.trim() || !editBody.trim()) {
      alert('Please fill in all review fields.');
      return;
    }
    setEditSaving(true);
    try {
      const { updateReview } = await import('@/api/backend');
      const updated = await updateReview(selectedReview._id, {
        title: editTitle,
        body: editBody,
        rating: Number(editRating),
      });
      if (updated) {
        setReviews((prev) => prev.map((r) => r._id === selectedReview._id ? { ...r, title: editTitle, body: editBody, rating: Number(editRating) } : r));
        setEditModalOpen(false);
        setSelectedReview(null);
      }
    } catch (e) {
      alert('Failed to update review.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleVote = async (id: string, direction: 'up' | 'down') => {
    if (!user) { navigate('/login'); return; }
    const { voteReview } = await import('@/api/backend');
    const updated = await voteReview(id, direction).catch(() => null);
    if (updated) {
      setReviews((prev) => prev.map((r) => r._id === id ? {
        ...r,
        upvotes: updated.upvotes,
        downvotes: updated.downvotes,
        score: updated.score,
        likesCount: updated.likesCount
      } : r));
    }
  };

  const handleReact = async (id: string, emoji: 'heart' | 'fire' | 'zany') => {
    if (!user) { navigate('/login'); return; }
    const { reactReview } = await import('@/api/backend');
    const updated = await reactReview(id, emoji).catch(() => null);
    if (updated) {
      setReviews((prev) => prev.map((r) => r._id === id ? {
        ...r,
        reactionHeart: updated.reactionHeart,
        reactionFire: updated.reactionFire,
        reactionZany: updated.reactionZany
      } : r));
    }
  };

  const displayedReviews = reviews.filter((r) => {
    if (filter === 'my' && user) {
      const isMine = r.userId?._id === user._id || r.userId?.username === user.username;
      if (!isMine) return false;
    }
    if (mediaFilter === 'anime' && r.mediaType !== 'anime') return false;
    if (mediaFilter === 'manga' && r.mediaType === 'anime') return false;
    return true;
  });

  return (
    <div className="w-full max-w-[920px] mx-auto">
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-bold text-[#F5F5F2] m-0">Community</h1>
          <p className="text-[14px] text-[#F5F5F2]/60 mt-1 mb-0">
            Reviews, ratings, and hot takes from Kiroku members.
          </p>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2">
          {user && (
            <div className="flex items-center gap-1 bg-[#13161F]/80 border border-[#F5F5F2]/10 rounded-full p-1">
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'my', label: 'My Reviews' },
                ] as const
              ).map((tab) => {
                const active = filter === tab.key;
                return (
                  <button
                    key={tab.key}
                    onClick={() => setFilter(tab.key)}
                    className={`relative px-3.5 py-1.5 rounded-full text-[12px] font-bold border-none bg-transparent cursor-pointer transition-colors duration-150 ${
                      active ? 'text-[#0B0D12]' : 'text-[#F5F5F2]/65 hover:text-[#F5F5F2]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="community-owner-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[#F5F5F2]"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-1 bg-[#13161F]/80 border border-[#F5F5F2]/10 rounded-full p-1">
            {(
              [
                { key: 'all', label: 'All Media' },
                { key: 'anime', label: 'Anime' },
                { key: 'manga', label: 'Manga' },
              ] as const
            ).map((tab) => {
              const active = mediaFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setMediaFilter(tab.key)}
                  className={`relative px-3.5 py-1.5 rounded-full text-[12px] font-bold border-none bg-transparent cursor-pointer transition-colors duration-150 ${
                    active ? 'text-[#0B0D12]' : 'text-[#F5F5F2]/65 hover:text-[#F5F5F2]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="community-media-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#38BDF8]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : (
        <div className="flex flex-col gap-4 relative">
          <style>{`
            @keyframes floatUpComm {
              0% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
              100% { transform: translate(-50%, -80px) scale(1.5); opacity: 0; }
            }
          `}</style>

          {displayedReviews.map((r) => {
            const isOwnReview =
              user && (r.userId?._id === user._id || r.userId?.username === user.username);
            const mediaHref = `/${r.mediaType === 'anime' ? 'anime' : 'manga'}/${r.mediaId}`;
            const avatarBroken = brokenAvatars[r._id] || !r.userId?.avatar;
            const spoilerHidden = r.spoiler && !revealedSpoilers[r._id];

            return (
              <motion.div
                key={r._id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="relative bg-[#13161F]/80 hover:border-[#F5F5F2]/20 border border-[#F5F5F2]/10 rounded-2xl p-5 transition-colors duration-150"
              >
                {/* Floating emojis inside this review */}
                {floatingEmojis
                  .filter((fe) => fe.reviewId === r._id)
                  .map((fe) => (
                    <span
                      key={fe.id}
                      style={{
                        position: 'absolute',
                        left: fe.x,
                        top: fe.y,
                        fontSize: 24,
                        pointerEvents: 'none',
                        animation: 'floatUpComm 0.8s forwards ease-out',
                        zIndex: 10,
                      }}
                    >
                      {fe.char}
                    </span>
                  ))}

                <div className="flex gap-4 items-start">
                  {/* Media Cover Thumbnail */}
                  {r.mediaCover && (
                    <img
                      src={r.mediaCover}
                      alt={r.mediaTitle}
                      onClick={() => navigate(mediaHref)}
                      className="hidden sm:block w-[62px] aspect-[2/3] rounded-xl object-cover shrink-0 border border-[#F5F5F2]/12 cursor-pointer hover:opacity-90 transition-opacity"
                    />
                  )}

                  <div className="flex-1 min-w-0">
                    {/* Top Meta Row */}
                    <div className="flex items-center justify-between gap-3 mb-2.5 flex-wrap">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => r.userId?.username && navigate(`/user/${r.userId.username}`)}
                          className="w-8 h-8 rounded-full shrink-0 bg-[#181C26] border border-[#F5F5F2]/15 flex items-center justify-center overflow-hidden text-[12px] font-bold text-[#F5F5F2] cursor-pointer p-0"
                        >
                          {!avatarBroken ? (
                            <img
                              src={r.userId.avatar}
                              alt=""
                              onError={() =>
                                setBrokenAvatars((prev) => ({ ...prev, [r._id]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            (r.userId?.username?.[0] || 'U').toUpperCase()
                          )}
                        </button>

                        <div className="min-w-0 text-[13px] truncate">
                          <span
                            onClick={() => r.userId?.username && navigate(`/user/${r.userId.username}`)}
                            className="font-bold text-[#38BDF8] hover:underline cursor-pointer"
                          >
                            {r.userId?.username || 'User'}
                          </span>
                          <span className="text-[#F5F5F2]/55"> reviewed </span>
                          <span
                            onClick={() => navigate(mediaHref)}
                            className="font-bold text-[#F5F5F2] hover:text-[#38BDF8] cursor-pointer transition-colors duration-150"
                          >
                            {r.mediaTitle}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {r.createdAt && (
                          <span className="text-[11px] text-[#F5F5F2]/45">
                            {new Date(r.createdAt).toLocaleDateString()}
                          </span>
                        )}
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F59E0B]/12 border border-[#F59E0B]/25 text-[#F59E0B] text-[12px] font-bold">
                          ★ {r.rating}/10
                        </span>
                      </div>
                    </div>

                    {/* Review Title & Body */}
                    <h4 className="text-[15px] font-bold text-[#F5F5F2] m-0 mb-1.5">{r.title}</h4>

                    {spoilerHidden ? (
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedSpoilers((prev) => ({ ...prev, [r._id]: true }))
                        }
                        className="mb-4 px-3.5 py-2 rounded-xl bg-[#0B0D12]/80 border border-[#F5F5F2]/12 text-[#F5F5F2]/70 hover:text-[#F5F5F2] text-[12px] font-semibold cursor-pointer transition-colors duration-150"
                      >
                        Spoiler warning — click to reveal
                      </button>
                    ) : (
                      <p className="text-[13.5px] text-[#F5F5F2]/70 leading-relaxed m-0 mb-4">
                        {r.body.slice(0, 320)}
                        {r.body.length > 320 ? '…' : ''}
                      </p>
                    )}

                    {/* Actions Row: Vote Pill, Reactions, Edit/Delete */}
                    <div className="flex items-center gap-2.5 flex-wrap">
                      {/* Vote Pill */}
                      {(() => {
                        const isUp = user && r.upvotes?.includes(user._id);
                        const isDown = user && r.downvotes?.includes(user._id);
                        return (
                          <div
                            className={`flex items-center h-8 rounded-full px-2.5 gap-1.5 border transition-colors duration-150 ${
                              isUp
                                ? 'bg-[#FF4500]/10 border-[#FF4500]/50'
                                : isDown
                                  ? 'bg-[#38BDF8]/10 border-[#38BDF8]/50'
                                  : 'bg-[#0B0D12]/70 border-[#F5F5F2]/12 hover:border-[#F5F5F2]/25'
                            }`}
                          >
                            <button
                              onClick={() => handleVote(r._id, 'up')}
                              className={`bg-transparent border-none text-[12px] cursor-pointer px-1 transition-transform hover:scale-110 ${
                                isUp ? 'text-[#FF4500]' : 'text-[#F5F5F2]/55 hover:text-[#FF4500]'
                              }`}
                            >
                              ▲
                            </button>
                            <span
                              className={`text-[12px] font-bold min-w-[16px] text-center ${
                                isUp
                                  ? 'text-[#FF4500]'
                                  : isDown
                                    ? 'text-[#38BDF8]'
                                    : 'text-[#F5F5F2]'
                              }`}
                            >
                              {r.score ?? 0}
                            </span>
                            <button
                              onClick={() => handleVote(r._id, 'down')}
                              className={`bg-transparent border-none text-[12px] cursor-pointer px-1 transition-transform hover:scale-110 ${
                                isDown ? 'text-[#38BDF8]' : 'text-[#F5F5F2]/55 hover:text-[#38BDF8]'
                              }`}
                            >
                              ▼
                            </button>
                          </div>
                        );
                      })()}

                      {/* Emoji Reaction buttons */}
                      {[
                        { emoji: '❤️', type: 'heart', list: r.reactionHeart },
                        { emoji: '🔥', type: 'fire', list: r.reactionFire },
                        { emoji: '🤪', type: 'zany', list: r.reactionZany },
                      ].map(({ emoji, type, list }) => {
                        const count = list?.length || 0;
                        const hasReacted = user && list?.includes(user._id);
                        return (
                          <button
                            key={type}
                            onClick={(e) => {
                              spawnEmoji(emoji, r._id, e);
                              handleReact(r._id, type as 'heart' | 'fire' | 'zany');
                            }}
                            className={`h-8 px-3 rounded-full text-[12px] font-semibold cursor-pointer flex items-center gap-1.5 border transition-colors duration-150 ${
                              hasReacted
                                ? 'bg-[#38BDF8]/15 border-[#38BDF8]/50 text-[#38BDF8]'
                                : 'bg-[#0B0D12]/70 border-[#F5F5F2]/12 hover:border-[#F5F5F2]/25 text-[#F5F5F2]/80'
                            }`}
                          >
                            <span>{emoji}</span>
                            <span>{count}</span>
                          </button>
                        );
                      })}

                      {isOwnReview && (
                        <div className="ml-auto flex items-center gap-2">
                          <button
                            onClick={() => openEditModal(r)}
                            className="px-3 py-1 rounded-full bg-[#F5F5F2]/[0.07] hover:bg-[#F5F5F2]/14 border border-[#F5F5F2]/12 text-[#F5F5F2]/85 text-[12px] font-semibold cursor-pointer transition-colors duration-150"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeleteReview(r._id)}
                            className="px-3 py-1 rounded-full bg-[#EF4444]/12 hover:bg-[#EF4444]/22 border border-[#EF4444]/30 text-[#EF4444] text-[12px] font-semibold cursor-pointer transition-colors duration-150"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}

          {displayedReviews.length === 0 && (
            <div className="text-center py-16 bg-[#13161F]/50 border border-[#F5F5F2]/10 rounded-2xl">
              <p className="text-[#F5F5F2]/60 m-0">No reviews found.</p>
            </div>
          )}
        </div>
      )}

      {/* Edit Review Modal */}
      <Modal
        open={editModalOpen}
        onClose={() => {
          setEditModalOpen(false);
          setSelectedReview(null);
        }}
        title="Edit Review"
      >
        <div className="flex flex-col gap-3.5">
          <div>
            <label className="text-[12px] text-[#F5F5F2]/65 block mb-1.5">Rating (1-10)</label>
            <select
              value={editRating}
              onChange={(e) => setEditRating(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 bg-[#0B0D12] border border-[#F5F5F2]/15 rounded-xl text-[#F5F5F2] text-[13px] outline-none"
            >
              {Array.from({ length: 10 }, (_, i) => 10 - i).map((n) => (
                <option key={n} value={n}>
                  {n} / 10
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[12px] text-[#F5F5F2]/65 block mb-1.5">Title</label>
            <input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="Summary..."
              className="w-full px-3.5 py-2.5 bg-[#0B0D12] border border-[#F5F5F2]/15 rounded-xl text-[#F5F5F2] text-[13px] outline-none"
            />
          </div>
          <div>
            <label className="text-[12px] text-[#F5F5F2]/65 block mb-1.5">Body</label>
            <textarea
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              placeholder="Thoughts..."
              rows={5}
              className="w-full px-3.5 py-2.5 bg-[#0B0D12] border border-[#F5F5F2]/15 rounded-xl text-[#F5F5F2] text-[13px] outline-none resize-y"
            />
          </div>
          <button
            onClick={handleUpdateReview}
            disabled={editSaving}
            className="py-2.5 rounded-full bg-[#F5F5F2] hover:bg-[#38BDF8] text-[#0B0D12] font-bold text-[14px] border-none cursor-pointer disabled:opacity-60 transition-colors duration-150"
          >
            {editSaving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </Modal>

      <ConfirmDeleteModal
        open={!!deletingReviewId}
        title="Delete Review?"
        message="Are you sure you want to delete this review?"
        detail="Your rating, title, and review text will be permanently removed."
        confirmLabel="Delete Review"
        loading={deleteReviewSaving}
        onCancel={() => setDeletingReviewId(null)}
        onConfirm={handleConfirmDeleteReview}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Watch Party Page
// ─────────────────────────────────────────────────────────────────────────────
import { getWatchParties, createWatchParty, updateWatchPartyItem, deleteWatchParty, addWatchPartyItem, deleteWatchPartyItem } from '@/api/backend';
import { searchMedia } from '@/api/anilist';
import type { WatchParty } from '@/types';

export function WatchPartyPage() {
  const { user } = useAuth();
  const router = useRouter();
  const navigate = (path: string) => router.push(path);
  const [parties, setParties] = useState<WatchParty[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [name, setName] = useState('');
  const [season, setSeason] = useState('Spring 2026');
  const [saving, setSaving] = useState(false);
  const [deletingPartyId, setDeletingPartyId] = useState<string | null>(null);


  // Search & Items states
  const [searchQueries, setSearchQueries] = useState<Record<string, string>>({});
  const [searchTypes, setSearchTypes] = useState<Record<string, 'ANIME' | 'MANGA'>>({});
  const [searchResults, setSearchResults] = useState<Record<string, any[]>>({});
  const [searchingParties, setSearchingParties] = useState<Record<string, boolean>>({});
  const searchTimeoutsRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    return () => {
      // Cleanup all timeouts
      Object.values(searchTimeoutsRef.current).forEach(clearTimeout);
    };
  }, []);

  const handleInputChange = (partyId: string, queryText: string) => {
    // 1. Update the query text state instantly so the input box stays responsive
    setSearchQueries((prev) => ({ ...prev, [partyId]: queryText }));

    // 2. Clear the previous timer (if any) since the user typed a new character
    if (searchTimeoutsRef.current[partyId]) {
      clearTimeout(searchTimeoutsRef.current[partyId]);
    }

    if (!queryText.trim()) {
      setSearchResults((prev) => ({ ...prev, [partyId]: [] }));
      return;
    }

    searchTimeoutsRef.current[partyId] = setTimeout(() => handleSearch(partyId, queryText), 350);
  };
  const handleSearch = async (partyId: string, queryText: string, overrideType?: 'ANIME' | 'MANGA') => {
    if (!queryText.trim()) return;
    setSearchingParties((prev) => ({ ...prev, [partyId]: true }));
    try {
      const type = overrideType || searchTypes[partyId] || 'ANIME';
      const { search } = await searchMedia({ query: queryText, type, perPage: 5 });
      setSearchResults((prev) => ({ ...prev, [partyId]: search.media || [] }));
    } catch (err) {
      console.error(err);
    } finally {
      setSearchingParties((prev) => ({ ...prev, [partyId]: false }));
    }
  };

  const handleSearchTypeChange = (partyId: string, type: 'ANIME' | 'MANGA') => {
    setSearchTypes((prev) => ({ ...prev, [partyId]: type }));
    const query = searchQueries[partyId] || '';
    if (query.trim()) {
      handleSearch(partyId, query, type);
    } else {
      setSearchResults((prev) => ({ ...prev, [partyId]: [] }));
    }
  };

  const handleAddItem = async (partyId: string, media: any) => {
    try {
      const isManga = media.type === 'MANGA';
      const updatedParty = await addWatchPartyItem(partyId, {
        mediaId: media.id,
        title: media.title.english || media.title.romaji,
        coverImage: media.coverImage.large,
        mediaType: isManga ? 'manga' : 'anime',
        totalEps: isManga ? media.chapters : media.episodes,
      });
      setParties((prev) => prev.map((p) => p._id === partyId ? updatedParty : p));
      setSearchQueries((prev) => ({ ...prev, [partyId]: '' }));
      setSearchResults((prev) => ({ ...prev, [partyId]: [] }));
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Failed to add item.');
    }
  };

  const handleDeleteItem = async (partyId: string, itemId: string) => {
    try {
      await deleteWatchPartyItem(partyId, itemId);
      setParties((prev) => prev.map((p) => {
        if (p._id === partyId) {
          return { ...p, items: p.items.filter((item) => item._id !== itemId) };
        }
        return p;
      }));
    } catch {
      alert('Failed to remove item.');
    }
  };

  useEffect(() => {
    if (!user) { navigate('/login'); return; }
    getWatchParties().then(setParties).catch(console.error).finally(() => setLoading(false));
  }, [user]);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const p = await createWatchParty({ name, season });
      setParties((prev) => [p, ...prev]);
      setModal(false); setName('');
    } catch { alert('Failed.'); }
    finally { setSaving(false); }
  };

  const handleEp = async (partyId: string, itemId: string, delta: number, currentEp: number) => {
    const updated = await updateWatchPartyItem(partyId, itemId, { currentEp: Math.max(0, currentEp + delta) }).catch(() => null);
    if (updated) setParties((prev) => prev.map((p) => p._id === partyId ? updated : p));
  };

  const handleDelete = (id: string) => {
    setDeletingPartyId(id);
  };

  const handleConfirmDelete = async () => {
    if (!deletingPartyId) return;
    await deleteWatchParty(deletingPartyId).catch(() => { });
    setParties((prev) => prev.filter((p) => p._id !== deletingPartyId));
    setDeletingPartyId(null);
  };

  if (!user) return null;

  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: C.text, margin: 0 }}>📅 Watch Parties</h1>
        <button onClick={() => setModal(true)} style={{ ...btnPrimaryStyle }}>+ New Watch Party</button>
      </div>

      {loading ? <Spinner /> : parties.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 0' }}>
          <p style={{ fontSize: 40, marginBottom: 12 }}>📅</p>
          <p style={{ color: C.muted }}>No watch parties yet. Create one to track seasonal anime!</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {parties.map((p) => (
            <div key={p._id} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 16, padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: C.text, margin: 0 }}>{p.name}</h3>
                  <p style={{ fontSize: 12, color: C.accent, margin: '3px 0 0' }}>{p.season}</p>
                </div>
                <button onClick={() => handleDelete(p._id)}
                  style={{
                    padding: '5px 10px', background: `${C.danger}15`, border: `1px solid ${C.danger}40`,
                    borderRadius: 7, color: C.danger, fontSize: 11, cursor: 'pointer', fontFamily: 'inherit'
                  }}>
                  Delete
                </button>
              </div>
              {p.items.length === 0 ? (
                <p style={{ fontSize: 12, color: C.muted }}>No anime in this watch party yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {p.items.map((item) => (
                    <div key={item._id} style={{
                      display: 'flex', gap: 12, alignItems: 'center',
                      background: C.bg2, borderRadius: 10, padding: '10px 14px'
                    }}>
                      {item.coverImage && (
                        <img src={item.coverImage} alt={item.title}
                          style={{ width: 38, height: 52, borderRadius: 7, objectFit: 'cover', flexShrink: 0 }} />
                      )}
                      <div style={{ flex: 1 }}>
                        <p style={{ fontSize: 13, fontWeight: 600, color: C.text, margin: '0 0 4px' }}>{item.title}</p>
                        <p style={{ fontSize: 11, color: C.muted, margin: 0 }}>
                          {item.mediaType === 'manga' ? 'Ch' : 'Ep'} {item.currentEp}{item.totalEps ? `/${item.totalEps}` : ''}
                        </p>
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <button onClick={() => handleEp(p._id, item._id, -1, item.currentEp)}
                          style={{
                            width: 28, height: 28, borderRadius: 7, background: C.bg, border: `1px solid ${C.border}`,
                            color: C.text, cursor: 'pointer', fontSize: 14, fontFamily: 'inherit'
                          }}>−</button>
                        <span style={{ fontSize: 13, fontWeight: 700, color: C.text, minWidth: 28, textAlign: 'center' }}>
                          {item.currentEp}
                        </span>
                        <button onClick={() => handleEp(p._id, item._id, 1, item.currentEp)}
                          style={{
                            width: 28, height: 28, borderRadius: 7, background: C.accent, border: 'none',
                            color: '#fff', cursor: 'pointer', fontSize: 14, fontFamily: 'inherit'
                          }}>+</button>
                        <button onClick={() => handleDeleteItem(p._id, item._id)}
                          style={{
                            marginLeft: 8, background: 'none', border: 'none', color: C.danger,
                            cursor: 'pointer', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center'
                          }}
                          title="Remove from Party"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Inline Search and Add Section */}
              <div style={{ marginTop: 16, borderTop: `1px solid ${C.border}`, paddingTop: 16 }}>
                <p style={{ fontSize: 12, fontWeight: 700, color: C.muted, margin: '0 0 8px' }}>🔍 Add Anime or Manga to watchlist</p>
                <div style={{
                  display: 'inline-flex',
                  background: 'rgba(0, 0, 0, 0.25)',
                  padding: 3,
                  borderRadius: 10,
                  border: `1px solid rgba(255, 255, 255, 0.04)`,
                  marginBottom: 12,
                  gap: 2
                }}>
                  {(['ANIME', 'MANGA'] as const).map((t) => {
                    const isActive = (searchTypes[p._id] || 'ANIME') === t;
                    return (
                      <button
                        key={t}
                        onClick={() => handleSearchTypeChange(p._id, t)}
                        style={{
                          padding: '6px 14px',
                          borderRadius: 8,
                          fontSize: 11.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: 'none',
                          background: isActive ? C.accent : 'transparent',
                          color: isActive ? '#fff' : C.muted,
                          transition: 'all 0.2s ease',
                          fontFamily: 'inherit',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          outline: 'none',
                          boxShadow: isActive ? '0 2px 8px rgba(0, 0, 0, 0.4)' : 'none',
                        }}
                        onMouseEnter={(e) => {
                          if (!isActive) e.currentTarget.style.color = C.text;
                        }}
                        onMouseLeave={(e) => {
                          if (!isActive) e.currentTarget.style.color = C.muted;
                        }}
                      >
                        {t === 'ANIME' ? '📺 Anime' : '📖 Manga'}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    placeholder={searchTypes[p._id] === 'MANGA' ? "Search manga title..." : "Search anime title..."}
                    value={searchQueries[p._id] || ''}
                    onChange={(e) => handleInputChange(p._id, e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleSearch(p._id, searchQueries[p._id] || ''); }}
                    style={{ ...inputStyle, flex: 1, padding: '8px 12px', fontSize: 12.5 }}
                  />
                  <button
                    disabled={searchingParties[p._id]}
                    onClick={() => handleSearch(p._id, searchQueries[p._id] || '')}
                    style={{
                      ...btnPrimaryStyle,
                      fontSize: 12,
                      padding: '8px 16px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: 70
                    }}
                  >
                    {searchingParties[p._id] ? <Spinner size={12} /> : 'Search'}
                  </button>
                </div>

                {/* Results dropdown list */}
                {searchResults[p._id] && searchResults[p._id].length > 0 && (
                  <div style={{
                    marginTop: 10, background: C.bg2, border: `1px solid ${C.border}`,
                    borderRadius: 10, overflow: 'hidden', display: 'flex', flexDirection: 'column'
                  }}>
                    {searchResults[p._id].map((m) => {
                      const isAlreadyIn = p.items.some((item) => item.mediaId === m.id);
                      return (
                        <div key={m.id} style={{
                          display: 'flex', gap: 10, alignItems: 'center', padding: '8px 12px',
                          borderBottom: `1px solid ${C.border}`, background: 'rgba(255,255,255,0.01)'
                        }}>
                          <img src={m.coverImage?.large} alt="" style={{ width: 28, height: 38, borderRadius: 4, objectFit: 'cover' }} />
                          <span style={{ flex: 1, fontSize: 12, fontWeight: 600, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {m.title.english || m.title.romaji}
                          </span>
                          <button
                            disabled={isAlreadyIn}
                            onClick={() => handleAddItem(p._id, m)}
                            style={{
                              ...btnPrimaryStyle,
                              fontSize: 11,
                              padding: '4px 10px',
                              background: isAlreadyIn ? 'transparent' : C.accent,
                              border: isAlreadyIn ? `1px solid ${C.border}` : 'none',
                              color: isAlreadyIn ? C.muted : '#fff',
                              cursor: isAlreadyIn ? 'not-allowed' : 'pointer'
                            }}
                          >
                            {isAlreadyIn ? 'Added' : '+ Add'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title="New Watch Party">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Spring 2026 Watchlist"
              style={{ ...inputStyle }} />
          </div>
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>Season</label>
            <input value={season} onChange={(e) => setSeason(e.target.value)} placeholder="Spring 2026"
              style={{ ...inputStyle }} />
          </div>
          <button onClick={handleCreate} disabled={saving}
            style={{
              padding: '10px 0', background: C.accent, border: 'none', borderRadius: 10,
              color: '#fff', fontWeight: 700, fontSize: 14, cursor: saving ? 'not-allowed' : 'pointer',
              opacity: saving ? 0.6 : 1, fontFamily: 'inherit'
            }}>
            {saving ? 'Creating…' : 'Create'}
          </button>
        </div>
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal open={!!deletingPartyId} onClose={() => setDeletingPartyId(null)} title="Delete Watch Party?" width={360}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ fontSize: 13, color: C.muted, margin: 0, lineHeight: 1.5 }}>
            Are you sure you want to delete this watch party? All seasonal tracking entries inside it will be lost.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
            <button onClick={() => setDeletingPartyId(null)}
              style={{
                padding: '8px 16px', background: 'transparent', border: `1px solid ${C.border}`,
                borderRadius: 9, color: C.muted, fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit'
              }}>
              Cancel
            </button>
            <button onClick={handleConfirmDelete}
              style={{
                padding: '8px 16px', background: C.danger, border: 'none',
                borderRadius: 9, color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit'
              }}>
              Confirm
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Login Page
// ─────────────────────────────────────────────────────────────────────────────
export function Login() {
  const { login } = useAuth();
  const router = useRouter();
  const navigate = (path: string) => router.push(path);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true); setError('');
    try { await login(email, password); navigate('/'); }
    catch (err: any) { setError(err?.response?.data?.message || 'Login failed.'); }
    finally { setLoading(false); }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: C.bg
    }}>
      <div style={{ width: '100%', maxWidth: 420, padding: 24 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>⛩️</div>
          <h1 style={{ fontSize: 28, fontWeight: 800, color: C.text, margin: 0 }}>
            Kiroku<span style={{ color: C.accent }}>Vault</span>
          </h1>
          <p style={{ fontSize: 13, color: C.muted, margin: '6px 0 0' }}>Welcome back, Senpai</p>
        </div>

        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 18, padding: 28 }}>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {error && (
              <div style={{
                padding: '10px 14px', background: `${C.danger}15`, border: `1px solid ${C.danger}30`,
                borderRadius: 9, fontSize: 13, color: C.danger
              }}>{error}</div>
            )}
            <div>
              <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
                style={{ ...inputStyle }} placeholder="you@example.com" />
            </div>
            <div>
              <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
                style={{ ...inputStyle }} placeholder="••••••••" />
            </div>
            <button type="submit" disabled={loading}
              style={{ ...btnPrimaryStyle, padding: '11px 0', fontSize: 14, opacity: loading ? 0.7 : 1 }}>
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '18px 0' }}>
            <div style={{ flex: 1, height: 1, background: C.border }} />
            <span style={{ fontSize: 12, color: C.muted }}>or</span>
            <div style={{ flex: 1, height: 1, background: C.border }} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <a href="/api/auth/google"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                padding: '10px 0', background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 10,
                color: C.text, fontSize: 13, fontWeight: 600, textDecoration: 'none'
              }}>
              🔴 Continue with Google
            </a>
          </div>

          <p style={{ textAlign: 'center', fontSize: 12, color: C.muted, marginTop: 18, marginBottom: 0 }}>
            No account?{' '}
            <span onClick={() => navigate('/register')}
              style={{ color: C.accent, cursor: 'pointer', fontWeight: 600 }}>Sign up free</span>
          </p>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Register Page
// ─────────────────────────────────────────────────────────────────────────────
export function Register() {
  const { register } = useAuth();
  const router = useRouter();
  const navigate = (path: string) => router.push(path);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true); setError('');
    try { await register(username, email, password); navigate('/'); }
    catch (err: any) { setError(err?.response?.data?.message || 'Registration failed.'); }
    finally { setLoading(false); }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.bg }}>
      <div style={{ width: '100%', maxWidth: 420, padding: 24 }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>⛩️</div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: C.text, margin: 0 }}>
            Join Kiroku<span style={{ color: C.accent }}>Vault</span>
          </h1>
        </div>
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 18, padding: 28 }}>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {error && (
              <div style={{
                padding: '10px 14px', background: `${C.danger}15`, border: `1px solid ${C.danger}30`,
                borderRadius: 9, fontSize: 13, color: C.danger
              }}>{error}</div>
            )}
            {[
              { label: 'Username', val: username, set: setUsername, type: 'text', ph: 'KirokuUser' },
              { label: 'Email', val: email, set: setEmail, type: 'email', ph: 'you@example.com' },
              { label: 'Password', val: password, set: setPassword, type: 'password', ph: '6+ characters' },
            ].map((f) => (
              <div key={f.label}>
                <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>{f.label}</label>
                <input type={f.type} value={f.val} onChange={(e) => f.set(e.target.value)} required
                  placeholder={f.ph} style={{ ...inputStyle }} />
              </div>
            ))}
            <button type="submit" disabled={loading}
              style={{ ...btnPrimaryStyle, padding: '11px 0', fontSize: 14, opacity: loading ? 0.7 : 1 }}>
              {loading ? 'Creating account…' : 'Create Account'}
            </button>
          </form>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '18px 0' }}>
            <div style={{ flex: 1, height: 1, background: C.border }} />
            <span style={{ fontSize: 12, color: C.muted }}>or</span>
            <div style={{ flex: 1, height: 1, background: C.border }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <a href="/api/auth/google" style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
              padding: '10px 0', background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 10,
              color: C.text, fontSize: 13, fontWeight: 600, textDecoration: 'none'
            }}>
              🔴 Continue with Google
            </a>
          </div>
          <p style={{ textAlign: 'center', fontSize: 12, color: C.muted, marginTop: 18, marginBottom: 0 }}>
            Already have an account?{' '}
            <span onClick={() => navigate('/login')} style={{ color: C.accent, cursor: 'pointer', fontWeight: 600 }}>Sign in</span>
          </p>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// OAuth Callback — reads token from URL, stores it, redirects to /
// ─────────────────────────────────────────────────────────────────────────────
export function OAuthCallback() {
  const { setTokenFromOAuth } = useAuth();
  const router = useRouter();
  const navigate = (path: string) => router.push(path);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    if (token) {
      setTokenFromOAuth(token).then(() => navigate('/')).catch(() => navigate('/login?error=oauth_failed'));
    } else {
      navigate('/login?error=no_token');
    }
  }, []);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.bg }}>
      <div style={{ textAlign: 'center' }}>
        <Spinner size={48} />
        <p style={{ color: C.muted, marginTop: 16 }}>Signing you in…</p>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Admin Dashboard
// ─────────────────────────────────────────────────────────────────────────────
import { adminGetUsers, adminGetReviews, adminDeleteUser, adminSetRole } from '@/api/backend';

export function Admin() {
  const { user } = useAuth();
  const router = useRouter();
  const navigate = (path: string) => router.push(path);
  const [users, setUsers] = useState<User[]>([]);
  const [reviews, setAdminRev] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'users' | 'reviews'>('users');
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) { navigate('/login'); return; }
    if (user.role !== 'admin') { navigate('/'); return; }
    Promise.all([adminGetUsers(), adminGetReviews()])
      .then(([u, r]) => { setUsers(u.users || []); setAdminRev(r.reviews || []); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user]);

  const handleDeleteUser = (id: string) => {
    setDeletingUserId(id);
  };

  const handleConfirmDeleteUser = async () => {
    if (!deletingUserId) return;
    await adminDeleteUser(deletingUserId).catch(() => { });
    setUsers((prev) => prev.filter((u) => u._id !== deletingUserId));
    setDeletingUserId(null);
  };

  const handleRole = async (id: string, role: string) => {
    await adminSetRole(id, role).catch(() => { });
    setUsers((prev) => prev.map((u) => u._id === id ? { ...u, role: role as 'user' | 'admin' } : u));
  };

  if (!user || user.role !== 'admin') return null;

  return (
    <div style={{ maxWidth: 1100 }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: C.text, margin: 0 }}>🛡 Admin Dashboard</h1>
        <div style={{ display: 'flex', gap: 12, marginLeft: 'auto' }}>
          {[
            { label: 'Total Users', val: users.length },
            { label: 'Total Reviews', val: reviews.length },
          ].map((s) => (
            <div key={s.label} style={{
              background: C.card, border: `1px solid ${C.border}`,
              borderRadius: 10, padding: '8px 16px', textAlign: 'center'
            }}>
              <p style={{ fontSize: 20, fontWeight: 800, color: C.accent, margin: 0 }}>{s.val}</p>
              <p style={{ fontSize: 10, color: C.muted, margin: '2px 0 0' }}>{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 4, borderBottom: `1px solid ${C.border}`, marginBottom: 20 }}>
        {(['users', 'reviews'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            style={{
              padding: '9px 18px', background: 'none', border: 'none', cursor: 'pointer',
              fontFamily: 'inherit', fontSize: 13, fontWeight: 600, textTransform: 'capitalize',
              color: tab === t ? C.accent : C.muted,
              borderBottom: `2px solid ${tab === t ? C.accent : 'transparent'}`, marginBottom: -1
            }}>
            {t}
          </button>
        ))}
      </div>

      {loading ? <Spinner /> : tab === 'users' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {users.map((u) => (
            <div key={u._id} style={{
              background: C.card, border: `1px solid ${C.border}`, borderRadius: 11,
              padding: '12px 16px', display: 'flex', gap: 12, alignItems: 'center'
            }}>
              <div style={{
                width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                background: `${C.accent}30`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16
              }}>
                {u.avatar ? <img src={u.avatar} alt="" style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} /> : '🦊'}
              </div>
              <div style={{ flex: 1 }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: C.text, margin: 0 }}>{u.username}</p>
                <p style={{ fontSize: 11, color: C.muted, margin: '2px 0 0' }}>{u.email} · {u.provider}</p>
              </div>
              <span style={{
                fontSize: 11, padding: '3px 9px', borderRadius: 20,
                background: u.role === 'admin' ? `${C.warning}20` : `${C.accent}15`,
                color: u.role === 'admin' ? C.warning : C.accent, fontWeight: 600
              }}>
                {u.role}
              </span>
              <select value={u.role} onChange={(e) => handleRole(u._id, e.target.value)}
                style={{
                  padding: '5px 8px', background: C.bg2, border: `1px solid ${C.border}`,
                  borderRadius: 7, color: C.text, fontSize: 11, cursor: 'pointer', fontFamily: 'inherit'
                }}>
                <option value="user">user</option>
                <option value="admin">admin</option>
              </select>
              <button onClick={() => handleDeleteUser(u._id)}
                style={{
                  padding: '5px 10px', background: `${C.danger}15`, border: `1px solid ${C.danger}40`,
                  borderRadius: 7, color: C.danger, fontSize: 11, cursor: 'pointer', fontFamily: 'inherit'
                }}>
                Delete
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {reviews.map((r: any) => (
            <div key={r._id} style={{
              background: C.card, border: `1px solid ${C.border}`, borderRadius: 11,
              padding: '12px 16px', display: 'flex', gap: 12, alignItems: 'center'
            }}>
              <div style={{ flex: 1 }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: C.text, margin: 0 }}>{r.mediaTitle}</p>
                <p style={{ fontSize: 11, color: C.muted, margin: '2px 0 0' }}>
                  by {r.userId?.username || '—'} · Rating: {r.rating}/10
                </p>
              </div>
              <span style={{ fontSize: 11, color: C.muted }}>{new Date(r.createdAt).toLocaleDateString()}</span>
            </div>
          ))}
        </div>
      )}

      {/* Confirm Delete User Modal */}
      <Modal open={!!deletingUserId} onClose={() => setDeletingUserId(null)} title="Delete User?" width={360}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ fontSize: 13, color: C.muted, margin: 0, lineHeight: 1.5 }}>
            Are you sure you want to delete this user and all their library data? This action is permanent.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
            <button onClick={() => setDeletingUserId(null)}
              style={{
                padding: '8px 16px', background: 'transparent', border: `1px solid ${C.border}`,
                borderRadius: 9, color: C.muted, fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit'
              }}>
              Cancel
            </button>
            <button onClick={handleConfirmDeleteUser}
              style={{
                padding: '8px 16px', background: C.danger, border: 'none',
                borderRadius: 9, color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit'
              }}>
              Confirm
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}



