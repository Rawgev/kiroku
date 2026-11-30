'use client';

import { useEffect, useState, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { searchMedia, fetchGenres, fetchSeasonal, getCurrentSeason } from '@/api/anilist';
import { AnimeCard, SkeletonCard, Spinner, Modal } from '@/components/ui';
import { C, inputStyle, STATUS_LABELS } from '@/constants/colors';
import type { AniListMedia, WatchStatus } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { addToLibrary } from '@/api/backend';

const TABS = [
  { key: 'popular', label: 'Popular' },
  { key: 'trending', label: 'Trending Now' },
  { key: 'top-rated', label: 'Top Rated' },
  { key: 'seasonal', label: 'This Season' },
  { key: 'movies', label: 'Movies' },
  { key: 'upcoming', label: 'Upcoming' },
];

const FORMATS = ['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL'];

export default function AnimeBrowse() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();

  const sortParam = searchParams.get('sort') || '';
  const statusParam = searchParams.get('status') || '';
  const tabParam = searchParams.get('tab') || '';
  const genreParam = searchParams.get('genre') || '';
  const formatParam = searchParams.get('format') || '';

  const activeTab =
    tabParam ||
    (sortParam === 'trending'
      ? 'trending'
      : sortParam === 'top-rated'
        ? 'top-rated'
        : statusParam === 'upcoming'
          ? 'upcoming'
          : 'popular');

  const [results, setResults] = useState<AniListMedia[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);

  const [addModal, setAddModal] = useState<AniListMedia | null>(null);
  const [status, setStatus] = useState<WatchStatus>('plan_to_watch');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    fetchGenres().then((d) => setGenres(d.GenreCollection)).catch(() => {});
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const openAdd = (m: AniListMedia) => {
    setStatus('plan_to_watch');
    setAddModal(m);
  };

  const handleAdd = async () => {
    if (!user || !addModal) {
      router.push('/login');
      return;
    }
    setSaving(true);
    try {
      await addToLibrary({
        mediaId: addModal.id,
        mediaType: 'anime',
        title: addModal.title.english || addModal.title.romaji,
        coverImage: addModal.coverImage.large,
        status,
        progress: status === 'completed' && addModal.episodes ? addModal.episodes : 0,
        totalProgress: addModal.episodes,
        genres: addModal.genres || [],
      });
      showToast(`Added to ${STATUS_LABELS[status]}`);
      setAddModal(null);
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'Already in library');
    } finally {
      setSaving(false);
    }
  };

  const loadAnime = useCallback(
    async (p = 1) => {
      setLoading(true);
      try {
        if (activeTab === 'seasonal' && !genreParam && !formatParam) {
          const { seasonal } = await fetchSeasonal(getCurrentSeason(), new Date().getFullYear(), p);
          setResults((prev) => (p === 1 ? seasonal.media : [...prev, ...seasonal.media]));
          setHasMore(seasonal.pageInfo.hasNextPage);
          setTotal(seasonal.pageInfo.total);
        } else {
          const sortMap: Record<string, string> = {
            popular: 'POPULARITY_DESC',
            trending: 'TRENDING_DESC',
            'top-rated': 'SCORE_DESC',
            seasonal: 'POPULARITY_DESC',
            movies: 'POPULARITY_DESC',
            upcoming: 'POPULARITY_DESC',
          };
          const effectiveFormat =
            activeTab === 'movies' && !formatParam ? 'MOVIE' : formatParam || undefined;

          const { search } = await searchMedia({
            type: 'ANIME',
            genre: genreParam || undefined,
            sort: sortMap[activeTab] || 'POPULARITY_DESC',
            format: effectiveFormat,
            page: p,
            perPage: 24,
          });
          setResults((prev) => (p === 1 ? search.media : [...prev, ...search.media]));
          setHasMore(search.pageInfo.hasNextPage);
          setTotal(search.pageInfo.total);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    },
    [activeTab, genreParam, formatParam],
  );

  useEffect(() => {
    setPage(1);
    loadAnime(1);
  }, [loadAnime]);

  const setParam = (key: string, val: string) => {
    const p = new URLSearchParams(searchParams.toString());
    p.delete('sort');
    p.delete('status');
    if (val) p.set(key, val);
    else p.delete(key);
    router.replace('/anime?' + p.toString());
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex flex-col gap-2">
        <h1 className="text-[32px] font-bold text-[#F5F5F2] m-0">Anime</h1>
        <p className="text-[14px] text-[#F5F5F2]/65 m-0">
          Browse trending series, seasonal airings, top-rated classics, and anime films.
        </p>
      </div>

      {/* Tabs & Filters */}
      <div className="bg-[#13161F] border border-[#F5F5F2]/12 rounded-2xl p-4 mb-7 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {TABS.map((t) => {
            const isActive = activeTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setParam('tab', t.key)}
                className={`px-4 py-2 rounded-full text-[12.5px] font-bold border-none cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[#F5F5F2] text-[#0B0D12]'
                    : 'bg-[#0B0D12] text-[#F5F5F2]/70 hover:text-[#F5F5F2]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 ml-auto flex-wrap">
          <select
            value={genreParam}
            onChange={(e) => setParam('genre', e.target.value)}
            style={{ ...inputStyle, width: 155, padding: '7px 12px', borderRadius: 999 }}
          >
            <option value="">All Genres</option>
            {genres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            value={formatParam}
            onChange={(e) => setParam('format', e.target.value)}
            style={{ ...inputStyle, width: 135, padding: '7px 12px', borderRadius: 999 }}
          >
            <option value="">All Formats</option>
            {FORMATS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          {total > 0 && (
            <span className="text-[12px] text-[#F5F5F2]/55 font-medium">
              {total.toLocaleString()} titles
            </span>
          )}
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(165px,1fr))] gap-[18px]">
        {loading && page === 1
          ? Array.from({ length: 24 }).map((_, i) => <SkeletonCard key={i} w={165} h={232} />)
          : results.map((m) => <AnimeCard key={m.id} media={m} w={165} h={232} onAdd={openAdd} />)}
      </div>

      {results.length === 0 && !loading && (
        <div className="text-center py-16 text-[#F5F5F2]/60">
          No anime found for these filters.
        </div>
      )}

      {hasMore && !loading && (
        <div className="text-center mt-8">
          <button
            onClick={() => {
              const np = page + 1;
              setPage(np);
              loadAnime(np);
            }}
            className="px-8 py-2.5 rounded-full bg-[#13161F] hover:bg-[#1C202D] border border-[#F5F5F2]/15 text-[#F5F5F2] text-[13px] font-bold cursor-pointer transition-colors"
          >
            Load More
          </button>
        </div>
      )}

      {loading && page > 1 && (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      )}

      {/* Add to Library Modal */}
      <Modal
        open={!!addModal}
        onClose={() => setAddModal(null)}
        title={`Add "${addModal?.title.english || addModal?.title.romaji}" to Library`}
      >
        <div className="flex flex-col gap-3.5">
          <div>
            <label className="text-[12px] text-[#F5F5F2]/65 block mb-2">Status</label>
            <div className="flex flex-wrap gap-2">
              {(['watching', 'plan_to_watch', 'completed', 'on_hold', 'dropped'] as WatchStatus[]).map(
                (s) => (
                  <button
                    key={s}
                    onClick={() => setStatus(s)}
                    style={{
                      padding: '7px 14px',
                      borderRadius: 999,
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      fontSize: 12,
                      fontWeight: 600,
                      border: '1px solid',
                      background: status === s ? '#F5F5F2' : 'transparent',
                      borderColor: status === s ? '#F5F5F2' : C.border,
                      color: status === s ? '#0B0D12' : C.muted,
                    }}
                  >
                    {STATUS_LABELS[s]}
                  </button>
                ),
              )}
            </div>
          </div>
          <button
            onClick={handleAdd}
            disabled={saving}
            className="py-2.5 rounded-full bg-[#38BDF8] text-[#0B0D12] font-bold text-[14px] border-none cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Add to Library'}
          </button>
        </div>
      </Modal>

      {toast && (
        <div className="fixed bottom-7 right-7 bg-[#13161F] border border-[#F5F5F2]/15 rounded-xl px-5 py-3 text-[13px] font-semibold text-[#F5F5F2] z-[2000] shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
