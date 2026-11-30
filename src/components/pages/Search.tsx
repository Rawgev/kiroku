'use client';

import { useEffect, useState, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Search as SearchIcon } from 'lucide-react';
import { searchMedia, fetchGenres } from '@/api/anilist';
import { AnimeCard, SkeletonCard, Spinner, Modal } from '@/components/ui';
import { C, inputStyle, STATUS_LABELS } from '@/constants/colors';
import type { AniListMedia, WatchStatus } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { addToLibrary } from '@/api/backend';

const TYPE_OPTIONS = [
  { key: 'ALL', label: 'All Media' },
  { key: 'ANIME', label: 'Anime' },
  { key: 'MANGA', label: 'Manga' },
  { key: 'MANHWA', label: 'Manhwa' },
  { key: 'MANHUA', label: 'Manhua' },
];

const QUICK_GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Horror',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Thriller',
];

const FORMATS = ['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'MANGA', 'ONE_SHOT', 'NOVEL'];
const SORTS = [
  { val: 'POPULARITY_DESC', label: 'Most Popular' },
  { val: 'SCORE_DESC', label: 'Highest Rated' },
  { val: 'TRENDING_DESC', label: 'Trending' },
  { val: 'START_DATE_DESC', label: 'Newest' },
];

export default function Search() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const navigate = (path: string) => router.push(path);
  const { user } = useAuth();

  const q = searchParams.get('q') || '';
  const type = (searchParams.get('type') || 'ALL') as 'ALL' | 'ANIME' | 'MANGA' | 'MANHWA' | 'MANHUA';
  const genre = searchParams.get('genre') || '';
  const sort = searchParams.get('sort') || 'POPULARITY_DESC';
  const format = searchParams.get('format') || '';

  const [queryInput, setQueryInput] = useState(q);
  const [results, setResults] = useState<AniListMedia[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);

  const [addModal, setAddModal] = useState<AniListMedia | null>(null);
  const [status, setStatus] = useState<WatchStatus>('plan_to_watch');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    setQueryInput(q);
  }, [q]);

  useEffect(() => {
    fetchGenres().then((d) => setGenres(d.GenreCollection)).catch(() => {});
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const openAdd = (m: AniListMedia) => {
    setStatus(m.type === 'MANGA' ? 'plan_to_read' : 'plan_to_watch');
    setAddModal(m);
  };

  const handleAdd = async () => {
    if (!user || !addModal) {
      navigate('/login');
      return;
    }
    setSaving(true);
    try {
      const totalProg = addModal.type === 'MANGA' ? addModal.chapters : addModal.episodes;
      await addToLibrary({
        mediaId: addModal.id,
        mediaType: addModal.type === 'MANGA' ? 'manga' : 'anime',
        title: addModal.title.english || addModal.title.romaji,
        coverImage: addModal.coverImage.large,
        status,
        progress: status === 'completed' && totalProg ? totalProg : 0,
        totalProgress: totalProg,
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

  const doSearch = useCallback(
    async (p = 1) => {
      setLoading(true);
      try {
        const apiType = type === 'ALL' ? undefined : type === 'ANIME' ? 'ANIME' : 'MANGA';
        const countryOfOrigin = type === 'MANHWA' ? 'KR' : type === 'MANHUA' ? 'CN' : undefined;
        const { search } = await searchMedia({
          query: q || undefined,
          type: apiType,
          genre: genre || undefined,
          sort,
          format: format || undefined,
          page: p,
          perPage: 24,
          countryOfOrigin,
        });
        if (p === 1) setResults(search.media);
        else setResults((prev) => [...prev, ...search.media]);
        setHasMore(search.pageInfo.hasNextPage);
        setTotal(search.pageInfo.total);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    },
    [q, type, genre, sort, format],
  );

  useEffect(() => {
    setPage(1);
    doSearch(1);
  }, [doSearch]);

  const setParam = (key: string, val: string) => {
    const p = new URLSearchParams(searchParams.toString());
    if (val && !(key === 'type' && val === 'ALL')) p.set(key, val);
    else p.delete(key);
    router.replace('/search' + (p.toString() ? `?${p.toString()}` : ''));
  };

  const handleQuerySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setParam('q', queryInput.trim());
  };

  const loadMore = () => {
    const np = page + 1;
    setPage(np);
    doSearch(np);
  };

  return (
    <div>
      {/* Header + Search Bar */}
      <div className="mb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-bold text-[#F5F5F2] m-0">Discover</h1>
          <p className="text-[14px] text-[#F5F5F2]/65 mt-1 mb-0">
            Explore all anime, manga, manhwa, and light novels in one place.
          </p>
        </div>

        <form
          onSubmit={handleQuerySubmit}
          className="w-full md:w-[380px] flex items-center gap-2.5 bg-[#13161F] border border-[#F5F5F2]/14 rounded-full px-4 py-2"
        >
          <SearchIcon size={16} className="text-[#F5F5F2]/60 shrink-0" />
          <input
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Search titles across all media..."
            className="flex-1 bg-transparent border-none outline-none text-[#F5F5F2] text-[13.5px]"
          />
          {queryInput && (
            <button
              type="button"
              onClick={() => {
                setQueryInput('');
                setParam('q', '');
              }}
              className="bg-transparent border-none text-[#F5F5F2]/55 hover:text-[#F5F5F2] text-[12px] cursor-pointer"
            >
              Clear
            </button>
          )}
        </form>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#13161F] border border-[#F5F5F2]/12 rounded-2xl p-4 mb-5 flex flex-wrap gap-3 items-center">
        {/* Media Type Pills */}
        <div className="flex flex-wrap bg-[#0B0D12] rounded-full p-1 border border-[#F5F5F2]/12 gap-1">
          {TYPE_OPTIONS.map((opt) => {
            const active = type === opt.key;
            return (
              <button
                key={opt.key}
                onClick={() => setParam('type', opt.key)}
                className={`px-4 py-1.5 rounded-full text-[12px] font-bold border-none cursor-pointer transition-colors ${
                  active ? 'bg-[#F5F5F2] text-[#0B0D12]' : 'bg-transparent text-[#F5F5F2]/65 hover:text-[#F5F5F2]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Genre select */}
        <select
          value={genre}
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

        {/* Sort */}
        <select
          value={sort}
          onChange={(e) => setParam('sort', e.target.value)}
          style={{ ...inputStyle, width: 155, padding: '7px 12px', borderRadius: 999 }}
        >
          {SORTS.map((s) => (
            <option key={s.val} value={s.val}>
              {s.label}
            </option>
          ))}
        </select>

        {/* Format */}
        <select
          value={format}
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
          <span className="ml-auto text-[12px] text-[#F5F5F2]/55 font-medium">
            {total.toLocaleString()} results
          </span>
        )}
      </div>

      {/* Quick Genre Chips */}
      <div className="flex flex-wrap gap-2 mb-7">
        <button
          onClick={() => setParam('genre', '')}
          className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold border cursor-pointer transition-colors ${
            !genre
              ? 'bg-[#38BDF8]/15 border-[#38BDF8]/50 text-[#38BDF8]'
              : 'bg-[#13161F] border-[#F5F5F2]/10 text-[#F5F5F2]/65 hover:text-[#F5F5F2]'
          }`}
        >
          All
        </button>
        {QUICK_GENRES.map((g) => {
          const active = genre === g;
          return (
            <button
              key={g}
              onClick={() => setParam('genre', active ? '' : g)}
              className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold border cursor-pointer transition-colors ${
                active
                  ? 'bg-[#38BDF8]/15 border-[#38BDF8]/50 text-[#38BDF8]'
                  : 'bg-[#13161F] border-[#F5F5F2]/10 text-[#F5F5F2]/65 hover:text-[#F5F5F2]'
              }`}
            >
              {g}
            </button>
          );
        })}
      </div>

      {/* Results */}
      {q && <h2 className="text-[16px] font-semibold text-[#F5F5F2] mb-4">Results for &ldquo;{q}&rdquo;</h2>}

      <div className="grid grid-cols-[repeat(auto-fill,minmax(165px,1fr))] gap-[18px]">
        {loading && page === 1
          ? Array(24)
              .fill(0)
              .map((_, i) => <SkeletonCard key={i} w={165} h={232} />)
          : results.map((m) => <AnimeCard key={m.id} media={m} w={165} h={232} onAdd={openAdd} />)}
      </div>

      {results.length === 0 && !loading && (
        <div className="text-center py-16">
          <p className="text-[#F5F5F2]/60">No results found. Try different filters.</p>
        </div>
      )}

      {hasMore && !loading && (
        <div className="text-center mt-8">
          <button
            onClick={loadMore}
            className="px-8 py-2.5 bg-[#13161F] hover:bg-[#1C202D] border border-[#F5F5F2]/15 rounded-full text-[#F5F5F2] text-[13px] font-bold cursor-pointer transition-colors"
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
              {(addModal?.type === 'MANGA'
                ? (['reading', 'plan_to_read', 'completed', 'on_hold', 'dropped'] as WatchStatus[])
                : (['watching', 'plan_to_watch', 'completed', 'on_hold', 'dropped'] as WatchStatus[])
              ).map((s) => (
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
              ))}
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
