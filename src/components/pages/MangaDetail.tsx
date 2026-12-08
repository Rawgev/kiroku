'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { fetchMediaDetail } from '@/api/anilist';
import { searchMangaDex, getMangaChapters, getMangaDexReadUrl, getMangaDexTitleUrl } from '@/api/mangadex';
import { addToLibrary, getLibrary, getReviews, createReview, updateEntry, deleteReview, getWatchParties, addWatchPartyItem } from '@/api/backend';
import { useAuth } from '@/context/AuthContext';
import { ConfirmDeleteModal, Modal, StarRating, Spinner } from '@/components/ui';
import { C, STATUS_LABELS, btnPrimaryStyle } from '@/constants/colors';
import type { AniListMedia, WatchStatus, MediaEntry, Review, WatchParty } from '@/types';
import type { MDManga, MDChapter } from '@/api/mangadex';

const STATUSES: WatchStatus[] = ['reading', 'completed', 'on_hold', 'dropped', 'plan_to_read'];

function getMangaType(media: AniListMedia): 'manga' | 'manhwa' | 'manhua' {
  const c = media.countryOfOrigin;
  if (c === 'KR') return 'manhwa';
  if (c === 'CN') return 'manhua';
  return 'manga';
}

export default function MangaDetail() {
  const { id } = useParams() as { id: string };
  const router = useRouter();
  const navigate = (path: string) => router.push(path);
  const { user } = useAuth();

  const [media,    setMedia]    = useState<AniListMedia | null>(null);
  const [entry,    setEntry]    = useState<MediaEntry | null>(null);
  const [mdManga,  setMdManga]  = useState<MDManga | null>(null);
  const [chapters, setChapters] = useState<MDChapter[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [modal,    setModal]    = useState(false);
  const [status,   setStatus]   = useState<WatchStatus>('plan_to_read');
  const [score,    setScore]    = useState(0);
  const [saving,   setSaving]   = useState(false);
  const [tab,      setTab]      = useState<'overview'|'chapters'|'characters'|'reviews'>('overview');

  // Reviews state
  const [reviews,        setReviews]        = useState<Review[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewModal,    setReviewModal]    = useState(false);
  const [revTitle,       setRevTitle]       = useState('');
  const [revBody,        setRevBody]        = useState('');
  const [revRating,      setRevRating]      = useState(0);
  const [revSaving,      setRevSaving]      = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);
  const [deleteReviewSaving, setDeleteReviewSaving] = useState(false);

  // Floating emojis and reaction handlers
  const [floatingEmojis, setFloatingEmojis] = useState<{ id: number; char: string; x: number; y: number; reviewId: string }[]>([]);

  // Watch Parties state
  const [parties, setParties] = useState<WatchParty[]>([]);
  const [partyModal, setPartyModal] = useState(false);
  const [addingToPartyId, setAddingToPartyId] = useState<string | null>(null);

  const handleAddToParty = async (partyId: string) => {
    if (!media) return;
    setAddingToPartyId(partyId);
    try {
      const updatedParty = await addWatchPartyItem(partyId, {
        mediaId: media.id,
        title: media.title.english || media.title.romaji,
        coverImage: media.coverImage.large,
        mediaType: 'manga',
        totalEps: media.chapters,
      });
      setParties((prev) => prev.map((p) => p._id === partyId ? updatedParty : p));
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Failed to add to watch party.');
    } finally {
      setAddingToPartyId(null);
    }
  };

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

  const handleDeleteReview = (id: string) => {
    setDeletingReviewId(id);
  };

  const handleConfirmDeleteReview = async () => {
    if (!deletingReviewId) return;
    setDeleteReviewSaving(true);
    try {
      await deleteReview(deletingReviewId);
      setReviews((prev) => prev.filter((r) => r._id !== deletingReviewId));
      setDeletingReviewId(null);
    } catch {
      alert('Failed to delete review.');
    } finally {
      setDeleteReviewSaving(false);
    }
  };

  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!id) return;
    fetchMediaDetail(Number(id), 'MANGA')
      .then(async ({ Media }) => {
        setMedia(Media);
        const title = Media.title.english || Media.title.romaji;
        const results = await searchMangaDex(title, 5).catch(() => null);
        if (results?.data?.length) {
          const md = results.data[0];
          setMdManga(md);
          const ch = await getMangaChapters(md.id).catch(() => null);
          if (ch?.data) setChapters(ch.data.slice(0, 30));
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));

    if (user) {
      getLibrary().then((entries) => {
        const found = entries.find((e) => e.mediaId === Number(id));
        if (found) { setEntry(found); setStatus(found.status); setScore(found.score); }
      }).catch(() => {});

      getWatchParties().then(setParties).catch(() => {});
    }
  }, [id, user]);

  // Fetch reviews whenever the reviews tab is opened
  useEffect(() => {
    if (tab !== 'reviews' || !id || !media) return;
    setReviewsLoading(true);
    getReviews({ mediaId: Number(id), mediaType: getMangaType(media) })
      .then((d: any) => setReviews(d.reviews || []))
      .catch(console.error)
      .finally(() => setReviewsLoading(false));
  }, [tab, id, media]);

  const handleSubmitReview = async () => {
    if (!user) { navigate('/login'); return; }
    if (!media || !revTitle.trim() || !revBody.trim() || revRating === 0) {
      alert('Please fill in all review fields and set a rating.');
      return;
    }
    setRevSaving(true);
    try {
      const newRev = await createReview({
        mediaId:    media.id,
        mediaType:  getMangaType(media),
        mediaTitle: media.title.english || media.title.romaji,
        mediaCover: media.coverImage.large,
        rating:     revRating,
        title:      revTitle,
        body:       revBody,
        spoiler:    false,
      });
      setReviews((prev) => [newRev as any, ...prev]);
      setReviewModal(false);
      setRevTitle(''); setRevBody(''); setRevRating(0);
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Failed to post review.');
    } finally {
      setRevSaving(false);
    }
  };

  const handleSave = async () => {
    if (!user || !media) { navigate('/login'); return; }
    setSaving(true);
    try {
      if (entry) {
        const updated = await updateEntry(entry._id, {
          status,
          score,
          progress: status === 'completed' && media.chapters ? media.chapters : entry.progress,
        });
        setEntry(updated);
      } else {
        const newEntry = await addToLibrary({
          mediaId:   media.id,
          mediaType: getMangaType(media),
          title:     media.title.english || media.title.romaji,
          coverImage: media.coverImage.large,
          status, score,
          progress: status === 'completed' && media.chapters ? media.chapters : 0,
          totalProgress: media.chapters,
          genres: media.genres || [],
        });
        setEntry(newEntry);
      }
      setModal(false);
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}><Spinner size={48} /></div>;
  if (!media)  return <p style={{ color: C.muted, padding: 40 }}>Manga not found.</p>;

  const title    = media.title.english || media.title.romaji;
  const score_   = media.averageScore ? (media.averageScore / 10).toFixed(1) : '—';
  const typeLabel = getMangaType(media).charAt(0).toUpperCase() + getMangaType(media).slice(1);

  return (
    <div className="w-full">
      {/* Banner */}
      <div className="relative rounded-2xl overflow-hidden h-[170px] md:h-[240px] mb-6 border border-[#F5F5F2]/10">
        {media.bannerImage ? (
          <img src={media.bannerImage} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#181C26] to-[#0B0D12]" />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, #0B0D12 0%, rgba(11,13,18,0.45) 55%, transparent 100%)',
          }}
        />
      </div>

      {/* Main Info */}
      <div
        className={`flex ${isMobile ? 'flex-col items-center -mt-12 gap-4' : 'flex-row items-start -mt-20 gap-7'} mb-8 relative z-10`}
      >
        <img
          src={media.coverImage.extraLarge || media.coverImage.large}
          alt={title}
          className="w-[140px] md:w-[168px] aspect-[2/3] rounded-2xl object-cover shrink-0 border border-[#F5F5F2]/15 shadow-2xl"
        />

        <div className={`flex-1 w-full ${isMobile ? 'pt-2 text-center' : 'pt-20 text-left'}`}>
          <div
            className={`flex gap-2 mb-3 flex-wrap items-center ${isMobile ? 'justify-center' : 'justify-start'}`}
          >
            <span className="px-3 py-1 bg-[#38BDF8]/15 border border-[#38BDF8]/35 rounded-full text-[11.5px] font-semibold text-[#38BDF8]">
              {typeLabel}
            </span>
            {media.genres?.slice(0, 4).map((g) => (
              <span
                key={g}
                className="px-3 py-1 bg-[#F5F5F2]/[0.06] border border-[#F5F5F2]/12 rounded-full text-[11.5px] font-medium text-[#F5F5F2]/80"
              >
                {g}
              </span>
            ))}
          </div>

          <h1 className="text-[24px] md:text-[30px] font-bold text-[#F5F5F2] m-0 mb-1.5 leading-tight">
            {title}
          </h1>
          {media.title.native && (
            <p className="text-[13px] text-[#F5F5F2]/55 m-0 mb-4">{media.title.native}</p>
          )}

          <div
            className={`flex gap-6 flex-wrap mb-5 ${isMobile ? 'justify-center' : 'justify-start'}`}
          >
            {[
              { label: 'Score', val: `★ ${score_}` },
              { label: 'Chapters', val: media.chapters ? String(media.chapters) : '—' },
              { label: 'Volumes', val: media.volumes ? String(media.volumes) : '—' },
              { label: 'Status', val: media.status || '—' },
              { label: 'Year', val: media.startDate?.year ? String(media.startDate.year) : '—' },
            ].map((s) => (
              <div key={s.label}>
                <p className="text-[10px] text-[#F5F5F2]/50 uppercase tracking-wider m-0 mb-0.5 font-semibold">
                  {s.label}
                </p>
                <p className="text-[14px] font-bold text-[#F5F5F2] m-0">{s.val}</p>
              </div>
            ))}
          </div>

          <div
            className={`flex gap-2.5 flex-wrap ${isMobile ? 'justify-center' : 'justify-start'}`}
          >
            <button
              onClick={() => setModal(true)}
              className="px-5 py-2.5 rounded-full bg-[#F5F5F2] hover:bg-[#38BDF8] text-[#0B0D12] text-[13px] font-bold border-none cursor-pointer transition-colors duration-150"
            >
              {entry ? `✓ ${STATUS_LABELS[entry.status]}` : '+ Add to Library'}
            </button>
            {user && (
              <button
                onClick={() => setPartyModal(true)}
                className="px-4 py-2.5 rounded-full bg-[#F5F5F2]/[0.07] hover:bg-[#F5F5F2]/14 border border-[#F5F5F2]/15 text-[#F5F5F2] text-[13px] font-semibold cursor-pointer transition-colors duration-150"
              >
                + Watch Party
              </button>
            )}
            {mdManga && (
              <a
                href={getMangaDexTitleUrl(mdManga.id)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center px-4 py-2.5 rounded-full bg-[#13161F] hover:border-[#F5F5F2]/30 border border-[#F5F5F2]/12 text-[#F5F5F2]/85 hover:text-[#F5F5F2] text-[13px] font-medium no-underline transition-colors duration-150"
              >
                Read on MangaDex
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap gap-1 bg-[#13161F]/80 border border-[#F5F5F2]/10 rounded-full p-1 mb-6">
        {(['overview', 'chapters', 'characters', 'reviews'] as const).map((t) => {
          const active = tab === t;
          return (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`relative px-4 py-1.5 rounded-full text-[13px] font-bold capitalize border-none bg-transparent cursor-pointer transition-colors duration-150 ${
                active ? 'text-[#0B0D12]' : 'text-[#F5F5F2]/65 hover:text-[#F5F5F2]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="manga-detail-tab"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-[#F5F5F2]"
                />
              )}
              <span className="relative z-10">{t}</span>
            </button>
          );
        })}
      </div>

      {tab === 'overview' && (
        <div className="bg-[#13161F]/80 border border-[#F5F5F2]/10 rounded-2xl p-5">
          <h3 className="text-[14px] font-bold text-[#F5F5F2] m-0 mb-2.5">Synopsis</h3>
          <p className="text-[13.5px] text-[#F5F5F2]/70 leading-relaxed m-0">
            {media.description?.replace(/<[^>]*>/g, '') || 'No description available.'}
          </p>
        </div>
      )}

      {tab === 'chapters' && (
        <div>
          {chapters.length === 0
            ? <p style={{ color: C.muted }}>No chapters found on MangaDex. Try searching directly.</p>
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {chapters.map((ch) => (
                  <a key={ch.id} href={getMangaDexReadUrl(ch.id)} target="_blank" rel="noreferrer"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      background: C.card, border: `1px solid ${C.border}`, borderRadius: 10,
                      padding: '11px 16px', textDecoration: 'none',
                      transition: 'border-color 0.15s' }}>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: C.accent, minWidth: 80 }}>
                        Chapter {ch.attributes.chapter || '—'}
                      </span>
                      <span style={{ fontSize: 12, color: C.text }}>
                        {ch.attributes.title || 'No title'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                      <span style={{ fontSize: 11, color: C.muted }}>{ch.attributes.pages} pages</span>
                      <span style={{ fontSize: 11, color: C.success }}>Read →</span>
                    </div>
                  </a>
                ))}
              </div>
            )}
        </div>
      )}

      {tab === 'characters' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))', gap: 12 }}>
          {media.characters?.edges.map((e, i) => (
            <div key={i} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12,
              padding: 12, display: 'flex', gap: 10, alignItems: 'center' }}>
              <img src={e.node.image.medium} alt={e.node.name.full}
                style={{ width: 46, height: 52, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />
              <div>
                <p style={{ fontSize: 12, fontWeight: 700, color: C.text, margin: '0 0 2px' }}>{e.node.name.full}</p>
                <p style={{ fontSize: 10, color: C.accent, margin: 0 }}>{e.role}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'reviews' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: C.text, margin: 0 }}>
              {reviews.length} Review{reviews.length !== 1 ? 's' : ''}
            </h3>
            {user && (
              <button onClick={() => setReviewModal(true)} style={{ ...btnPrimaryStyle, fontSize: 12, padding: '7px 14px' }}>
                ✏️ Write a Review
              </button>
            )}
          </div>

          {reviewsLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner /></div>
          ) : reviews.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0' }}>
              <p style={{ fontSize: 32, marginBottom: 8 }}>📝</p>
              <p style={{ color: C.muted }}>No reviews yet. Be the first!</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, position: 'relative' }}>
              <style>{`
                @keyframes floatUp {
                  0% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
                  100% { transform: translate(-50%, -80px) scale(1.5); opacity: 0; }
                }
              `}</style>
              {reviews.map((r: any) => (
                <div key={r._id} style={{ position: 'relative', background: C.card, border: `1px solid ${C.border}`, borderRadius: 16, padding: 18 }}>
                  {/* Floating emojis inside this review */}
                  {floatingEmojis.filter((fe) => fe.reviewId === r._id).map((fe) => (
                    <span key={fe.id} style={{
                      position: 'absolute', left: fe.x, top: fe.y,
                      fontSize: 24, pointerEvents: 'none',
                      animation: 'floatUp 0.8s forwards ease-out', zIndex: 10
                    }}>{fe.char}</span>
                  ))}
                  
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        <div style={{ width: 34, height: 34, borderRadius: '50%',
                          background: `linear-gradient(135deg,${C.accent},#06b6d4)`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>
                          {r.userId?.avatar
                            ? <img src={r.userId.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                            : '🦊'}
                        </div>
                        <div>
                          <p style={{ fontSize: 13, fontWeight: 700, color: C.accent, margin: 0 }}>{r.userId?.username || 'User'}</p>
                          <p style={{ fontSize: 11, color: C.muted, margin: 0 }}>{new Date(r.createdAt).toLocaleDateString()}</p>
                        </div>
                      </div>
                      <span style={{ fontSize: 13, color: C.warning, fontWeight: 700 }}>⭐ {r.rating}/10</span>
                    </div>
                    <h4 style={{ fontSize: 13, fontWeight: 700, color: C.text, margin: '0 0 6px' }}>{r.title}</h4>
                    <p style={{ fontSize: 12, color: C.muted, lineHeight: 1.65, margin: '0 0 16px' }}>{r.body}</p>

                    {/* Reactions row and Delete button */}
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginTop: 14 }}>
                      {/* Reddit-style Vote Pill */}
                      {(() => {
                        const isUp = user && r.upvotes?.includes(user._id);
                        const isDown = user && r.downvotes?.includes(user._id);
                        return (
                          <div 
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              height: 30,
                              background: isUp ? 'rgba(255, 69, 0, 0.08)' : (isDown ? 'rgba(90, 115, 243, 0.08)' : 'rgba(255,255,255,0.03)'),
                              border: `1px solid ${isUp ? '#FF4500' : (isDown ? '#5A73F3' : C.border)}`,
                              borderRadius: 20,
                              padding: '0 8px',
                              gap: 6,
                              boxSizing: 'border-box',
                              transition: 'all 0.15s'
                            }}
                            onMouseEnter={(e) => {
                              if (!isUp && !isDown) {
                                e.currentTarget.style.borderColor = C.accent;
                                e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
                              }
                            }}
                            onMouseLeave={(e) => {
                              if (!isUp && !isDown) {
                                e.currentTarget.style.borderColor = C.border;
                                e.currentTarget.style.background = 'rgba(255,255,255,0.03)';
                              }
                            }}
                          >
                            <button 
                              onClick={() => handleVote(r._id, 'up')}
                              style={{
                                background: 'none', border: 'none', color: isUp ? '#FF4500' : C.muted,
                                fontSize: 14, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                padding: '2px 4px', transition: 'all 0.15s', outline: 'none'
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.transform = 'scale(1.2)';
                                if (!isUp) e.currentTarget.style.color = '#FF4500';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.transform = 'scale(1)';
                                if (!isUp) e.currentTarget.style.color = C.muted;
                              }}
                            >
                              ▲
                            </button>
                            <span style={{ 
                              fontSize: 12, fontWeight: 800, minWidth: 16, textAlign: 'center',
                              color: isUp ? '#FF4500' : (isDown ? '#5A73F3' : C.text)
                            }}>
                              {r.score ?? 0}
                            </span>
                            <button 
                              onClick={() => handleVote(r._id, 'down')}
                              style={{
                                background: 'none', border: 'none', color: isDown ? '#5A73F3' : C.muted,
                                fontSize: 14, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                padding: '2px 4px', transition: 'all 0.15s', outline: 'none'
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.transform = 'scale(1.2)';
                                if (!isDown) e.currentTarget.style.color = '#5A73F3';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.transform = 'scale(1)';
                                if (!isDown) e.currentTarget.style.color = C.muted;
                              }}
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
                        const hasReacted = user && list?.includes(user._id);
                        return (
                          <button key={type}
                            onClick={(e) => {
                              spawnEmoji(emoji, r._id, e);
                              handleReact(r._id, type as 'heart' | 'fire' | 'zany');
                            }}
                            style={{
                              height: 30,
                              padding: '0 12px', background: hasReacted ? `${C.accent}20` : 'rgba(255,255,255,0.03)',
                              border: `1px solid ${hasReacted ? C.accent : C.border}`,
                              borderRadius: 20, color: hasReacted ? C.accentLight : C.text, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
                              display: 'flex', alignItems: 'center', gap: 6, boxSizing: 'border-box', transition: 'all 0.15s'
                            }}
                            onMouseEnter={(ev) => {
                              if (!hasReacted) {
                                ev.currentTarget.style.background = `${C.accent}15`;
                                ev.currentTarget.style.borderColor = C.accent;
                              }
                            }}
                            onMouseLeave={(ev) => {
                              if (!hasReacted) {
                                ev.currentTarget.style.background = 'rgba(255,255,255,0.03)';
                                ev.currentTarget.style.borderColor = C.border;
                              }
                            }}>
                            {emoji} {count}
                          </button>
                        );
                      })}
                      
                      {user && (r.userId?._id === user._id || r.userId === user._id || (typeof r.userId === 'object' && r.userId?.username === user.username)) && (
                        <button onClick={() => handleDeleteReview(r._id)}
                          style={{
                            marginLeft: 'auto', padding: '5px 12px', background: `${C.danger}15`, border: `1px solid ${C.danger}40`,
                            borderRadius: 7, color: C.danger, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600
                          }}>
                          🗑️ Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Write Review Modal */}
      <Modal open={reviewModal} onClose={() => setReviewModal(false)} title="Write a Review">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>Your Rating</label>
            <StarRating value={revRating} onChange={setRevRating} />
          </div>
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>Review Title</label>
            <input value={revTitle} onChange={(e) => setRevTitle(e.target.value)} maxLength={100}
              placeholder="e.g. A masterpiece of storytelling"
              style={{ width: '100%', padding: '9px 12px', background: C.bg2, border: `1px solid ${C.border}`,
                borderRadius: 9, color: C.text, fontSize: 13, outline: 'none', fontFamily: 'inherit' }} />
          </div>
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 6 }}>Review Body</label>
            <textarea value={revBody} onChange={(e) => setRevBody(e.target.value)} rows={5} maxLength={2000}
              placeholder="Share your thoughts..."
              style={{ width: '100%', padding: '9px 12px', background: C.bg2, border: `1px solid ${C.border}`,
                borderRadius: 9, color: C.text, fontSize: 13, outline: 'none', fontFamily: 'inherit', resize: 'vertical' }} />
          </div>
          <button onClick={handleSubmitReview} disabled={revSaving}
            style={{ padding: '10px 0', background: C.accent, border: 'none', borderRadius: 10,
              color: '#fff', fontWeight: 700, fontSize: 14, cursor: revSaving ? 'not-allowed' : 'pointer',
              opacity: revSaving ? 0.6 : 1, fontFamily: 'inherit' }}>
            {revSaving ? 'Posting…' : 'Post Review'}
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

      <Modal open={modal} onClose={() => setModal(false)} title={entry ? 'Edit Library Entry' : 'Add to Library'}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 8 }}>Status</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {STATUSES.map((s) => (
                <button key={s} onClick={() => setStatus(s)}
                  style={{ padding: '7px 12px', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit',
                    fontSize: 12, fontWeight: 600, border: '1px solid',
                    background: status === s ? C.accent : 'transparent',
                    borderColor: status === s ? C.accent : C.border,
                    color: status === s ? '#fff' : C.muted }}>
                  {STATUS_LABELS[s]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 8 }}>Score</label>
            <StarRating value={score} onChange={setScore} />
          </div>
          <button onClick={handleSave} disabled={saving}
            style={{ padding: '10px 0', background: C.accent, border: 'none', borderRadius: 10,
              color: '#fff', fontWeight: 700, fontSize: 14, cursor: saving ? 'not-allowed' : 'pointer',
              opacity: saving ? 0.6 : 1, fontFamily: 'inherit' }}>
            {saving ? 'Saving…' : entry ? 'Save Changes' : 'Save to Library'}
          </button>
        </div>
      </Modal>

      {/* Add to Watch Party Modal */}
      <Modal open={partyModal} onClose={() => setPartyModal(false)} title="Add to Watch Party">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {parties.length === 0 ? (
            <p style={{ color: C.muted, fontSize: 13, margin: 0, textAlign: 'center', padding: '10px 0' }}>
              No watch parties yet. Create one on the <span onClick={() => { setPartyModal(false); navigate('/watchparty'); }} style={{ color: C.accent, cursor: 'pointer', fontWeight: 600 }}>Watch Party page</span>!
            </p>
          ) : (
            parties.map((p) => {
              const isAlreadyIn = p.items.some((item) => item.mediaId === media?.id);
              const isLoading = addingToPartyId === p._id;
              return (
                <div key={p._id} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '12px 16px', background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 10
                }}>
                  <div>
                    <p style={{ fontWeight: 600, color: C.text, margin: 0, fontSize: 13.5 }}>{p.name}</p>
                    <p style={{ fontSize: 11, color: C.muted, margin: '2px 0 0' }}>{p.season}</p>
                  </div>
                  <button
                    disabled={isAlreadyIn || isLoading}
                    onClick={() => handleAddToParty(p._id)}
                    style={{
                      ...btnPrimaryStyle,
                      fontSize: 12,
                      padding: '6px 14px',
                      background: isAlreadyIn ? 'transparent' : C.accent,
                      border: isAlreadyIn ? `1px solid ${C.border}` : 'none',
                      color: isAlreadyIn ? C.muted : '#fff',
                      cursor: isAlreadyIn ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: 80
                    }}
                  >
                    {isLoading ? <Spinner size={12} /> : isAlreadyIn ? 'Added ✅' : 'Add'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </Modal>
    </div>
  );
}




