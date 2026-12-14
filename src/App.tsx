import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, BookOpen, MessageSquare, Search, X } from 'lucide-react';
import { api, ApiError } from './api';
import { ArticleView } from './components/ArticleView';
import { AuthModal, ProfileModal } from './components/AuthModal';
import { CoverImage } from './components/CoverImage';
import { PostEditor } from './components/PostEditor';
import { BLOG_CATEGORIES } from './types';
import type { CommentItem, Post, User } from './types';

type ViewState =
  | { type: 'feed' }
  | { type: 'article'; postId: number }
  | { type: 'editor'; post?: Post | null };

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);

  const [view, setView] = useState<ViewState>({ type: 'feed' });
  const [onlyMine, setOnlyMine] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [posts, setPosts] = useState<Post[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);

  const [activePost, setActivePost] = useState<Post | null>(null);
  const [activeComments, setActiveComments] = useState<CommentItem[]>([]);
  const [loadingArticle, setLoadingArticle] = useState(false);
  const [articleError, setArticleError] = useState<string | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const [confirmDeleteCardId, setConfirmDeleteCardId] = useState<number | null>(null);
  const [deletingCardId, setDeletingCardId] = useState<number | null>(null);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchPosts = useCallback(async () => {
    setLoadingPosts(true);
    setFeedError(null);
    try {
      const res = await api.listPosts(
        {
          category: selectedCategory,
          search: debouncedSearch,
          mine: onlyMine,
        },
        token
      );
      setPosts(res.posts);
    } catch (err) {
      setFeedError(err instanceof ApiError ? err.message : 'Unable to load essays right now.');
    } finally {
      setLoadingPosts(false);
    }
  }, [selectedCategory, debouncedSearch, onlyMine, token]);

  useEffect(() => {
    if (view.type === 'feed') {
      void fetchPosts();
    }
  }, [view.type, fetchPosts]);

  const openArticle = useCallback(
    async (postId: number) => {
      setView({ type: 'article', postId });
      setLoadingArticle(true);
      setArticleError(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      try {
        const res = await api.getPost(postId, token);
        setActivePost(res.post);
        setActiveComments(res.comments);
      } catch (err) {
        setArticleError(err instanceof ApiError ? err.message : 'Unable to open this essay.');
        setActivePost(null);
        setActiveComments([]);
      } finally {
        setLoadingArticle(false);
      }
    },
    [token]
  );

  function openAuth(mode: 'login' | 'register') {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }

  function handleAuthSuccess(newToken: string, newUser: User) {
    setToken(newToken);
    setUser(newUser);
  }

  async function handleSignOut() {
    if (token) {
      try {
        await api.logout(token);
      } catch {
        // Proceed with client state reset even if token already expired
      }
    }
    setToken(null);
    setUser(null);
    if (onlyMine) {
      setOnlyMine(false);
    }
    if (view.type === 'editor') {
      setView({ type: 'feed' });
    }
  }

  function navigateToCategory(cat: string) {
    setOnlyMine(false);
    setSelectedCategory(cat);
    setView({ type: 'feed' });
  }

  function navigateToMyStories() {
    if (!user) {
      openAuth('login');
      return;
    }
    setOnlyMine(true);
    setSelectedCategory('All');
    setView({ type: 'feed' });
  }

  function handleStartWriting() {
    if (!user) {
      openAuth('login');
      return;
    }
    setView({ type: 'editor', post: null });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleDeleteFromCard(postId: number) {
    if (!token) return;
    setDeletingCardId(postId);
    setFeedError(null);
    try {
      await api.deletePost(token, postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setConfirmDeleteCardId(null);
    } catch (err) {
      setFeedError(err instanceof ApiError ? err.message : 'Unable to delete essay.');
    } finally {
      setDeletingCardId(null);
    }
  }

  const showHeroSplit =
    view.type === 'feed' &&
    !onlyMine &&
    selectedCategory === 'All' &&
    debouncedSearch === '' &&
    posts.length > 0;

  const leadPost = showHeroSplit ? posts[0] : null;
  const gridPosts = showHeroSplit ? posts.slice(1) : posts;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#09090B]">
      {/* Top Bar: Strict 3-Zone Contract */}
      <header className="sticky top-0 z-40 h-16 border-b border-[#E4E4E7] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => {
              setOnlyMine(false);
              setSelectedCategory('All');
              setSearchInput('');
              setView({ type: 'feed' });
            }}
            className="font-serif text-xl font-semibold tracking-tight text-[#09090B] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] rounded"
          >
            The Commonplace
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#52525B]"
          >
            <button
              type="button"
              onClick={() => navigateToCategory('All')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#09090B] hover:underline underline-offset-4 ${
                view.type === 'feed' && !onlyMine && selectedCategory === 'All'
                  ? 'text-[#09090B] underline'
                  : ''
              }`}
            >
              All Essays
            </button>
            <button
              type="button"
              onClick={() => navigateToCategory('Design')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#09090B] hover:underline underline-offset-4 ${
                view.type === 'feed' && !onlyMine && selectedCategory === 'Design'
                  ? 'text-[#09090B] underline'
                  : ''
              }`}
            >
              Design
            </button>
            <button
              type="button"
              onClick={() => navigateToCategory('Craft')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#09090B] hover:underline underline-offset-4 ${
                view.type === 'feed' && !onlyMine && selectedCategory === 'Craft'
                  ? 'text-[#09090B] underline'
                  : ''
              }`}
            >
              Craft
            </button>
            <button
              type="button"
              onClick={() => navigateToCategory('Culture')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#09090B] hover:underline underline-offset-4 ${
                view.type === 'feed' && !onlyMine && selectedCategory === 'Culture'
                  ? 'text-[#09090B] underline'
                  : ''
              }`}
            >
              Culture
            </button>
            <button
              type="button"
              onClick={navigateToMyStories}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#09090B] hover:underline underline-offset-4 ${
                view.type === 'feed' && onlyMine ? 'text-[#09090B] underline' : ''
              }`}
            >
              My Stories
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleStartWriting}
                className="min-h-[40px] rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#172554] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2"
              >
                Write Essay
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="min-h-[40px] rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#172554] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {view.type === 'editor' && token && user ? (
          <PostEditor
            token={token}
            initialPost={view.post ?? null}
            onCancel={() => {
              if (view.post) {
                void openArticle(view.post.id);
              } else {
                setView({ type: 'feed' });
              }
            }}
            onSaved={(savedPost) => {
              void openArticle(savedPost.id);
            }}
          />
        ) : view.type === 'article' ? (
          loadingArticle ? (
            <div className="mx-auto max-w-3xl px-4 py-20 text-center text-sm text-[#52525B]">
              Loading essay and reader commentary...
            </div>
          ) : articleError || !activePost ? (
            <div className="mx-auto max-w-xl px-4 py-20 text-center">
              <div className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{articleError || 'Essay could not be found.'}</span>
              </div>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => setView({ type: 'feed' })}
                  className="min-h-[40px] rounded-lg border border-[#D4D4D8] bg-white px-5 py-2 text-sm font-medium text-[#18181B] hover:bg-[#F4F4F5]"
                >
                  Return to All Essays
                </button>
              </div>
            </div>
          ) : (
            <ArticleView
              post={activePost}
              comments={activeComments}
              currentUser={user}
              token={token}
              onBack={() => setView({ type: 'feed' })}
              onEditPost={(postToEdit) => setView({ type: 'editor', post: postToEdit })}
              onDeletedPost={() => {
                setActivePost(null);
                setView({ type: 'feed' });
              }}
              onCommentsChange={(updated) => setActiveComments(updated)}
              onOpenAuth={(mode) => openAuth(mode)}
            />
          )
        ) : (
          <>
            {/* Lead Story Hero Split */}
            {leadPost && (
              <section className="border-b border-[#E4E4E7] bg-white">
                <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
                  <div className="grid gap-8 lg:grid-cols-12 lg:items-stretch lg:gap-12">
                    <div className="flex flex-col justify-between lg:col-span-6">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
                          <span className="font-semibold text-[#1E3A8A]">Featured Essay</span>
                          <span aria-hidden="true">·</span>
                          <span>{leadPost.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{leadPost.readingTime} min read</span>
                        </div>

                        <h1 className="mt-4 font-serif text-3xl font-semibold leading-[1.12] tracking-tight text-[#09090B] sm:text-4xl lg:text-[2.75rem] [text-wrap:balance]">
                          {leadPost.title}
                        </h1>

                        <p className="mt-4 text-base leading-relaxed text-[#52525B] sm:text-lg">
                          {leadPost.excerpt}
                        </p>
                      </div>

                      <div className="mt-8 space-y-5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
                          <span className="font-medium text-[#09090B]">{leadPost.authorName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDate(leadPost.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {leadPost.commentCount} {leadPost.commentCount === 1 ? 'comment' : 'comments'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-4">
                          <button
                            type="button"
                            onClick={() => void openArticle(leadPost.id)}
                            className="min-h-[44px] rounded-lg bg-[#1E3A8A] px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#172554] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2"
                          >
                            Read Essay
                          </button>
                          <a
                            href="#archive"
                            className="min-h-[44px] inline-flex items-center px-2 text-sm font-medium text-[#52525B] transition-colors hover:text-[#09090B] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                          >
                            Browse Archive
                          </a>
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-6">
                      <button
                        type="button"
                        onClick={() => void openArticle(leadPost.id)}
                        className="group block h-full w-full overflow-hidden rounded-xl border border-[#E4E4E7] bg-[#F4F4F5] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A]"
                      >
                        <CoverImage
                          src={leadPost.coverImage}
                          alt={leadPost.title}
                          title={leadPost.title}
                          category={leadPost.category}
                          className="h-64 w-full transition-transform duration-300 group-hover:scale-[1.02] lg:h-full lg:min-h-[380px]"
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Filter & Account Workspace Toolbar */}
            <section id="archive" className="border-b border-[#E4E4E7] bg-[#FAFAFA]">
              <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 lg:px-8">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Category Segmented Filter Controls */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {['All', ...BLOG_CATEGORIES].map((cat) => {
                      const active = selectedCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] ${
                            active
                              ? 'bg-[#09090B] text-white'
                              : 'bg-white text-[#52525B] border border-[#E4E4E7] hover:text-[#09090B] hover:border-[#D4D4D8]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}

                    {user && (
                      <button
                        type="button"
                        onClick={() => setOnlyMine((prev) => !prev)}
                        className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] ${
                          onlyMine
                            ? 'bg-[#1E3A8A] text-white'
                            : 'bg-white text-[#1E3A8A] border border-[#1E3A8A]/30 hover:bg-[#1E3A8A]/5'
                        }`}
                      >
                        My Stories &amp; Drafts
                      </button>
                    )}
                  </div>

                  {/* Search & Account Strip */}
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="relative flex-1 sm:w-64 sm:flex-initial">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        aria-label="Search essays or authors"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Search essays or authors..."
                        className="min-h-[38px] w-full rounded-lg border border-[#E4E4E7] bg-white pl-9 pr-8 py-1.5 text-sm text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
                      />
                      {searchInput && (
                        <button
                          type="button"
                          aria-label="Clear search"
                          onClick={() => setSearchInput('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#71717A] hover:text-[#09090B]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {user ? (
                      <div className="flex items-center gap-2.5 text-xs text-[#52525B]">
                        <span className="truncate max-w-[140px]">
                          Signed in as <strong className="font-medium text-[#09090B]">{user.name}</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => setProfileModalOpen(true)}
                          className="font-medium text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0"
                        >
                          Profile
                        </button>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => void handleSignOut()}
                          className="font-medium text-[#52525B] hover:text-[#09090B] hover:underline whitespace-nowrap shrink-0"
                        >
                          Sign Out
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-[#52525B]">
                        <span>Have an essay to share?</span>
                        <button
                          type="button"
                          onClick={() => openAuth('register')}
                          className="font-medium text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0"
                        >
                          Create account
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Editorial Archive Grid */}
            <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
              <div className="mb-8 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-serif text-2xl font-semibold tracking-tight text-[#09090B]">
                  {onlyMine
                    ? 'Your Essays & Drafts'
                    : selectedCategory === 'All' && !debouncedSearch
                    ? 'Recent Essays'
                    : debouncedSearch
                    ? `Results for "${debouncedSearch}"`
                    : `${selectedCategory} Essays`}
                </h2>
                <span className="font-mono text-xs text-[#71717A] tabular-nums">
                  {posts.length} {posts.length === 1 ? 'essay' : 'essays'}
                </span>
              </div>

              {feedError && (
                <div
                  role="alert"
                  className="mb-6 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                  <span>{feedError}</span>
                </div>
              )}

              {loadingPosts ? (
                <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3].map((item) => (
                    <div
                      key={item}
                      className="overflow-hidden rounded-xl border border-[#E4E4E7] bg-white p-5"
                    >
                      <div className="aspect-[4/3] w-full animate-pulse rounded-lg bg-[#F4F4F5]" />
                      <div className="mt-4 h-3 w-1/3 animate-pulse rounded bg-[#F4F4F5]" />
                      <div className="mt-3 h-6 w-4/5 animate-pulse rounded bg-[#F4F4F5]" />
                      <div className="mt-3 h-12 w-full animate-pulse rounded bg-[#F4F4F5]" />
                    </div>
                  ))}
                </div>
              ) : gridPosts.length === 0 && !showHeroSplit ? (
                <div className="rounded-xl border border-[#E4E4E7] bg-white px-6 py-16 text-center">
                  <BookOpen className="mx-auto h-7 w-7 text-[#A1A1AA]" aria-hidden="true" />
                  <h3 className="mt-4 font-serif text-xl font-medium text-[#09090B]">
                    {onlyMine ? 'You have not written any essays yet' : 'No matching essays found'}
                  </h3>
                  <p className="mx-auto mt-2 max-w-md text-sm text-[#52525B]">
                    {onlyMine
                      ? 'Start a draft or publish your first essay to see it listed here.'
                      : 'Try clearing your search filter or selecting another category.'}
                  </p>
                  <div className="mt-6 flex justify-center gap-3">
                    {onlyMine ? (
                      <button
                        type="button"
                        onClick={handleStartWriting}
                        className="min-h-[40px] rounded-lg bg-[#1E3A8A] px-5 py-2 text-sm font-medium text-white hover:bg-[#172554]"
                      >
                        Write First Essay
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory('All');
                          setSearchInput('');
                        }}
                        className="min-h-[40px] rounded-lg border border-[#D4D4D8] bg-white px-5 py-2 text-sm font-medium text-[#18181B] hover:bg-[#F4F4F5]"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
                  {gridPosts.map((post) => {
                    const isAuthor = Boolean(user && user.id === post.authorId);
                    const confirmingDelete = confirmDeleteCardId === post.id;

                    return (
                      <article
                        key={post.id}
                        className="flex flex-col overflow-hidden rounded-xl border border-[#E4E4E7] bg-white transition-shadow duration-200 hover:shadow-md"
                      >
                        <button
                          type="button"
                          onClick={() => void openArticle(post.id)}
                          className="group block w-full overflow-hidden border-b border-[#E4E4E7] bg-[#F4F4F5] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1E3A8A]"
                        >
                          <CoverImage
                            src={post.coverImage}
                            alt={post.title}
                            title={post.title}
                            category={post.category}
                            className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        </button>

                        <div className="flex flex-1 flex-col justify-between p-6">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
                              <span className="font-medium text-[#1E3A8A]">{post.category}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatDate(post.createdAt)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{post.readingTime} min read</span>
                              {post.status === 'draft' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-amber-800">Draft</span>
                                </>
                              )}
                            </div>

                            <h3 className="mt-3 font-serif text-xl font-semibold leading-snug tracking-tight text-[#09090B] [text-wrap:balance]">
                              <button
                                type="button"
                                onClick={() => void openArticle(post.id)}
                                className="text-left hover:text-[#1E3A8A] transition-colors focus-visible:outline-none focus-visible:underline"
                              >
                                {post.title}
                              </button>
                            </h3>

                            <p className="mt-2.5 text-sm leading-relaxed text-[#52525B] line-clamp-3">
                              {post.excerpt}
                            </p>
                          </div>

                          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#F4F4F5] pt-4 text-xs text-[#52525B]">
                            <span className="font-medium text-[#18181B]">{post.authorName}</span>

                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => void openArticle(post.id)}
                                className="inline-flex items-center gap-1.5 text-[#52525B] transition-colors hover:text-[#09090B] tabular-nums"
                                aria-label={`${post.commentCount} comments on ${post.title}`}
                              >
                                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{post.commentCount}</span>
                              </button>

                              {isAuthor && !confirmingDelete && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setView({ type: 'editor', post })}
                                    className="font-medium text-[#1E3A8A] hover:underline"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCardId(post.id)}
                                    className="font-medium text-red-700 hover:underline"
                                  >
                                    Delete
                                  </button>
                                </>
                              )}

                              {isAuthor && confirmingDelete && (
                                <span className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={deletingCardId === post.id}
                                    onClick={() => void handleDeleteFromCard(post.id)}
                                    className="font-medium text-red-700 hover:underline disabled:opacity-60"
                                  >
                                    {deletingCardId === post.id ? 'Deleting...' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCardId(null)}
                                    className="text-[#71717A] hover:text-[#09090B]"
                                  >
                                    Cancel
                                  </button>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <footer className="border-t border-[#E4E4E7] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-[#52525B] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="font-serif text-sm font-semibold text-[#09090B]">The Commonplace</span>
            <span aria-hidden="true">·</span>
            <span>Independent essays and reader commentary</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => {
                setOnlyMine(false);
                setSelectedCategory('All');
                setView({ type: 'feed' });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-[#09090B] hover:underline"
            >
              Archive
            </button>
            {user ? (
              <>
                <button
                  type="button"
                  onClick={handleStartWriting}
                  className="hover:text-[#09090B] hover:underline"
                >
                  Write Essay
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="hover:text-[#09090B] hover:underline"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => openAuth('register')}
                className="hover:text-[#09090B] hover:underline"
              >
                Create Account
              </button>
            )}
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      {user && token && (
        <ProfileModal
          isOpen={profileModalOpen}
          user={user}
          token={token}
          onClose={() => setProfileModalOpen(false)}
          onUpdated={(updatedUser) => setUser(updatedUser)}
        />
      )}
    </div>
  );
}
