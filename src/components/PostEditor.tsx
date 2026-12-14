import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, PenLine } from 'lucide-react';
import { api, ApiError } from '../api';
import { BLOG_CATEGORIES, CURATED_COVERS } from '../types';
import type { Post } from '../types';
import { CoverImage } from './CoverImage';
import { ProseRenderer } from './ProseRenderer';

interface PostEditorProps {
  token: string;
  initialPost?: Post | null;
  onCancel: () => void;
  onSaved: (post: Post) => void;
}

export function PostEditor({ token, initialPost, onCancel, onSaved }: PostEditorProps) {
  const isEditing = Boolean(initialPost);

  const [title, setTitle] = useState(initialPost?.title ?? '');
  const [excerpt, setExcerpt] = useState(initialPost?.excerpt ?? '');
  const [category, setCategory] = useState<string>(initialPost?.category ?? BLOG_CATEGORIES[0]);
  const [coverImage, setCoverImage] = useState(initialPost?.coverImage ?? CURATED_COVERS[0].url);
  const [content, setContent] = useState(initialPost?.content ?? '');
  const [status, setStatus] = useState<'published' | 'draft'>(initialPost?.status ?? 'published');
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wordCount = useMemo(() => {
    const words = content.trim().split(/\s+/).filter(Boolean);
    return words.length;
  }, [content]);

  const readingMinutes = Math.max(1, Math.ceil(wordCount / 220));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload = {
        title,
        excerpt,
        content,
        category,
        coverImage,
        status,
      };
      const res = isEditing && initialPost
        ? await api.updatePost(token, initialPost.id, payload)
        : await api.createPost(token, payload);
      onSaved(res.post);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save essay. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4E7] pb-5">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-[#52525B] transition-colors hover:text-[#09090B]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Essays</span>
        </button>

        <div className="flex items-center gap-1 rounded-lg bg-[#F4F4F5] p-1">
          <button
            type="button"
            onClick={() => setTab('write')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'write' ? 'bg-white text-[#09090B] shadow-sm' : 'text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Write</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('preview')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'preview' ? 'bg-white text-[#09090B] shadow-sm' : 'text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Preview</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {tab === 'preview' ? (
        <article className="rounded-xl border border-[#E4E4E7] bg-white p-6 sm:p-10">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
            <span>{category}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{readingMinutes} min read</span>
            <span aria-hidden="true">·</span>
            <span>{status === 'draft' ? 'Draft preview' : 'Ready to publish'}</span>
          </div>
          <h1 className="mt-3 font-serif text-3xl font-semibold leading-tight tracking-tight text-[#09090B] sm:text-4xl [text-wrap:balance]">
            {title || 'Untitled Essay'}
          </h1>
          <p className="mt-3 text-lg leading-relaxed text-[#52525B]">
            {excerpt || 'Add a concise summary excerpt to introduce your essay.'}
          </p>
          {coverImage && (
            <div className="mt-6 overflow-hidden rounded-lg border border-[#E4E4E7]">
              <CoverImage
                src={coverImage}
                alt={title || 'Cover preview'}
                title={title || 'Untitled Essay'}
                category={category}
                className="aspect-[16/9] w-full"
              />
            </div>
          )}
          <div className="mx-auto mt-8 max-w-[68ch]">
            {content.trim() ? (
              <ProseRenderer content={content} />
            ) : (
              <p className="text-sm italic text-[#71717A]">Begin writing in the Write tab to preview your prose.</p>
            )}
          </div>
        </article>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6 rounded-xl border border-[#E4E4E7] bg-white p-6 sm:p-10">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#09090B] sm:text-3xl">
              {isEditing ? 'Edit Essay' : 'Compose New Essay'}
            </h1>
            <span className="font-mono text-xs text-[#71717A] tabular-nums">
              {wordCount} words · {readingMinutes} min read
            </span>
          </div>

          <div>
            <label htmlFor="post-title" className="block text-sm font-medium text-[#18181B]">
              Headline
            </label>
            <input
              id="post-title"
              type="text"
              required
              minLength={3}
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="A clear, compelling title for your essay"
              className="mt-1.5 block w-full rounded-lg border border-[#D4D4D8] bg-white px-4 py-3 font-serif text-xl text-[#09090B] placeholder:font-sans placeholder:text-sm placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
            />
          </div>

          <div>
            <label htmlFor="post-excerpt" className="block text-sm font-medium text-[#18181B]">
              Summary Excerpt
            </label>
            <textarea
              id="post-excerpt"
              required
              rows={2}
              minLength={10}
              maxLength={300}
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              placeholder="One or two sentences summarizing the central idea (10–300 characters)."
              className="mt-1.5 block w-full rounded-lg border border-[#D4D4D8] bg-white px-4 py-2.5 text-sm text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="post-category" className="block text-sm font-medium text-[#18181B]">
                Category
              </label>
              <select
                id="post-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 block w-full min-h-[42px] rounded-lg border border-[#D4D4D8] bg-white px-3.5 py-2 text-sm text-[#09090B] focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
              >
                {BLOG_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-sm font-medium text-[#18181B]">Publishing Status</span>
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-[#F4F4F5] p-1">
                <button
                  type="button"
                  onClick={() => setStatus('published')}
                  className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    status === 'published'
                      ? 'bg-white text-[#09090B] shadow-sm'
                      : 'text-[#52525B] hover:text-[#09090B]'
                  }`}
                >
                  Publish Live
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('draft')}
                  className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    status === 'draft'
                      ? 'bg-white text-[#09090B] shadow-sm'
                      : 'text-[#52525B] hover:text-[#09090B]'
                  }`}
                >
                  Save as Draft
                </button>
              </div>
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-[#18181B]">Cover Artwork</span>
            <p className="mt-0.5 text-xs text-[#71717A]">
              Choose from the editorial archive or provide an HTTPS image URL.
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {CURATED_COVERS.map((item) => {
                const selected = coverImage === item.url;
                return (
                  <button
                    key={item.url}
                    type="button"
                    onClick={() => setCoverImage(item.url)}
                    className={`group overflow-hidden rounded-lg border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] ${
                      selected
                        ? 'border-[#1E3A8A] ring-2 ring-[#1E3A8A]/20'
                        : 'border-[#E4E4E7] hover:border-[#A1A1AA]'
                    }`}
                  >
                    <CoverImage
                      src={item.url}
                      alt={item.label}
                      title={item.label}
                      className="aspect-[4/3] w-full"
                    />
                    <div className="px-2.5 py-1.5 text-xs font-medium text-[#27272A] truncate">
                      {item.label}
                    </div>
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              aria-label="Custom cover image URL"
              maxLength={500}
              value={coverImage}
              onChange={(e) => setCoverImage(e.target.value)}
              placeholder="Or paste an https:// image URL (leave blank for typographic header)"
              className="mt-3 block w-full rounded-lg border border-[#D4D4D8] bg-white px-3.5 py-2 text-xs text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="post-content" className="block text-sm font-medium text-[#18181B]">
                Essay Body
              </label>
              <span className="text-xs text-[#71717A]">
                Supports ## headings, &gt; pull quotes, and lists
              </span>
            </div>
            <textarea
              id="post-content"
              required
              rows={14}
              minLength={20}
              maxLength={50000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your essay here. Separate paragraphs with a blank line..."
              className="mt-1.5 block w-full rounded-lg border border-[#D4D4D8] bg-white px-4 py-3 text-[15px] leading-relaxed text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E4E4E7] pt-5">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[42px] rounded-lg border border-[#E4E4E7] px-5 py-2 text-sm font-medium text-[#3F3F46] transition-colors hover:bg-[#F4F4F5]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[42px] rounded-lg bg-[#1E3A8A] px-6 py-2 text-sm font-medium text-white transition-colors hover:bg-[#172554] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? 'Saving...'
                : isEditing
                ? 'Save Changes'
                : status === 'draft'
                ? 'Save Draft'
                : 'Publish Essay'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
