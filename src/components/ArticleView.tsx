import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, MessageSquare, Pencil, Trash2 } from 'lucide-react';
import { api, ApiError } from '../api';
import type { CommentItem, Post, User } from '../types';
import { CoverImage } from './CoverImage';
import { ProseRenderer } from './ProseRenderer';

interface ArticleViewProps {
  post: Post;
  comments: CommentItem[];
  currentUser: User | null;
  token: string | null;
  onBack: () => void;
  onEditPost: (post: Post) => void;
  onDeletedPost: (postId: number) => void;
  onCommentsChange: (comments: CommentItem[]) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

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

export function ArticleView({
  post,
  comments,
  currentUser,
  token,
  onBack,
  onEditPost,
  onDeletedPost,
  onCommentsChange,
  onOpenAuth,
}: ArticleViewProps) {
  const isPostAuthor = Boolean(currentUser && currentUser.id === post.authorId);

  const [confirmDeletePost, setConfirmDeletePost] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);
  const [postActionError, setPostActionError] = useState<string | null>(null);

  const [newComment, setNewComment] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [savingCommentId, setSavingCommentId] = useState<number | null>(null);
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<number | null>(null);
  const [deletingCommentId, setDeletingCommentId] = useState<number | null>(null);

  async function handleDeletePost() {
    if (!token) return;
    setDeletingPost(true);
    setPostActionError(null);
    try {
      await api.deletePost(token, post.id);
      onDeletedPost(post.id);
    } catch (err) {
      setPostActionError(err instanceof ApiError ? err.message : 'Unable to delete essay.');
      setDeletingPost(false);
    }
  }

  async function handleCreateComment(e: React.FormEvent) {
    e.preventDefault();
    if (!token) {
      onOpenAuth('login');
      return;
    }
    const trimmed = newComment.trim();
    if (!trimmed) return;

    setPostingComment(true);
    setCommentError(null);
    try {
      const res = await api.createComment(token, post.id, trimmed);
      onCommentsChange([...comments, res.comment]);
      setNewComment('');
    } catch (err) {
      setCommentError(err instanceof ApiError ? err.message : 'Unable to post comment.');
    } finally {
      setPostingComment(false);
    }
  }

  async function handleSaveCommentEdit(commentId: number) {
    if (!token) return;
    const trimmed = editingCommentText.trim();
    if (!trimmed) return;
    setSavingCommentId(commentId);
    setCommentError(null);
    try {
      const res = await api.updateComment(token, commentId, trimmed);
      onCommentsChange(comments.map((c) => (c.id === commentId ? res.comment : c)));
      setEditingCommentId(null);
      setEditingCommentText('');
    } catch (err) {
      setCommentError(err instanceof ApiError ? err.message : 'Unable to update comment.');
    } finally {
      setSavingCommentId(null);
    }
  }

  async function handleDeleteComment(commentId: number) {
    if (!token) return;
    setDeletingCommentId(commentId);
    setCommentError(null);
    try {
      await api.deleteComment(token, commentId);
      onCommentsChange(comments.filter((c) => c.id !== commentId));
      setConfirmDeleteCommentId(null);
    } catch (err) {
      setCommentError(err instanceof ApiError ? err.message : 'Unable to remove comment.');
    } finally {
      setDeletingCommentId(null);
    }
  }

  return (
    <article className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4E7] pb-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-[#52525B] transition-colors hover:text-[#09090B]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>All Essays</span>
        </button>

        {isPostAuthor && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onEditPost(post)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-4 py-2 text-sm font-medium text-[#18181B] transition-colors hover:bg-[#F4F4F5] whitespace-nowrap shrink-0"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit Essay</span>
            </button>

            {confirmDeletePost ? (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5">
                <span className="text-xs font-medium text-red-900">Delete permanently?</span>
                <button
                  type="button"
                  disabled={deletingPost}
                  onClick={handleDeletePost}
                  className="min-h-[32px] rounded-md bg-red-700 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-red-800 disabled:opacity-60"
                >
                  {deletingPost ? 'Deleting...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeletePost(false)}
                  className="min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium text-[#3F3F46] hover:bg-white"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeletePost(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:border-red-200 hover:bg-red-50 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            )}
          </div>
        )}
      </div>

      {postActionError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <span>{postActionError}</span>
        </div>
      )}

      <header className="mx-auto max-w-[68ch]">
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

        <h1 className="mt-4 font-serif text-3xl font-semibold leading-[1.15] tracking-tight text-[#09090B] sm:text-5xl [text-wrap:balance]">
          {post.title}
        </h1>

        <p className="mt-4 text-lg leading-relaxed text-[#52525B] sm:text-xl">
          {post.excerpt}
        </p>

        <div className="mt-6 flex items-center justify-between border-t border-[#E4E4E7] pt-5">
          <div>
            <p className="text-sm font-semibold text-[#09090B]">{post.authorName}</p>
            {post.authorBio && (
              <p className="mt-0.5 text-xs text-[#52525B]">{post.authorBio}</p>
            )}
          </div>
          <div className="text-right text-xs text-[#71717A] tabular-nums">
            <span>{comments.length} {comments.length === 1 ? 'comment' : 'comments'}</span>
          </div>
        </div>
      </header>

      {post.coverImage && (
        <figure className="mt-8 overflow-hidden rounded-xl border border-[#E4E4E7] bg-[#F4F4F5]">
          <CoverImage
            src={post.coverImage}
            alt={post.title}
            title={post.title}
            category={post.category}
            className="aspect-[16/9] max-h-[520px] w-full"
          />
        </figure>
      )}

      <div className="mx-auto mt-10 max-w-[68ch]">
        <ProseRenderer content={post.content} />
      </div>

      {/* Reader Commentary Section */}
      <section aria-labelledby="comments-heading" className="mx-auto mt-16 max-w-[68ch] border-t border-[#E4E4E7] pt-10">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="comments-heading" className="font-serif text-2xl font-semibold tracking-tight text-[#09090B]">
            Reader Commentary
          </h2>
          <span className="font-mono text-xs text-[#52525B] tabular-nums">
            {comments.length} {comments.length === 1 ? 'response' : 'responses'}
          </span>
        </div>

        {commentError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{commentError}</span>
          </div>
        )}

        {currentUser ? (
          <form onSubmit={handleCreateComment} className="mt-6 rounded-xl border border-[#E4E4E7] bg-white p-5">
            <div className="flex items-center justify-between gap-2 text-xs text-[#52525B]">
              <span>
                Commenting as <strong className="font-medium text-[#09090B]">{currentUser.name}</strong>
              </span>
              <span className="font-mono tabular-nums">{newComment.length}/2000</span>
            </div>
            <label htmlFor="new-comment-input" className="sr-only">
              Write a comment
            </label>
            <textarea
              id="new-comment-input"
              rows={3}
              required
              minLength={1}
              maxLength={2000}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Share a thoughtful response or question with the author..."
              className="mt-3 block w-full rounded-lg border border-[#D4D4D8] bg-[#FAFAFA] px-3.5 py-2.5 text-sm leading-relaxed text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
            />
            <div className="mt-3 flex justify-end">
              <button
                type="submit"
                disabled={postingComment || !newComment.trim()}
                className="min-h-[40px] rounded-lg bg-[#1E3A8A] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#172554] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {postingComment ? 'Posting...' : 'Post Comment'}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-xl border border-[#E4E4E7] bg-white p-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-medium text-[#09090B]">Join the discussion</p>
              <p className="mt-0.5 text-xs text-[#52525B]">
                Sign in or create a free writer account to post a response.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="min-h-[40px] rounded-lg border border-[#D4D4D8] bg-white px-4 py-2 text-sm font-medium text-[#18181B] transition-colors hover:bg-[#F4F4F5] whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="min-h-[40px] rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#172554] whitespace-nowrap shrink-0"
              >
                Create Account
              </button>
            </div>
          </div>
        )}

        <div className="mt-8 divide-y divide-[#E4E4E7]">
          {comments.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center text-sm text-[#71717A]">
              <MessageSquare className="mb-2 h-5 w-5 text-[#A1A1AA]" aria-hidden="true" />
              <p>No responses yet. Start the conversation above.</p>
            </div>
          ) : (
            comments.map((comment) => {
              const isCommentOwner = Boolean(currentUser && currentUser.id === comment.authorId);
              const canDelete = isCommentOwner || isPostAuthor;
              const isEdited = comment.updatedAt !== comment.createdAt;
              const isEditingThis = editingCommentId === comment.id;
              const isConfirmingDelete = confirmDeleteCommentId === comment.id;

              return (
                <div key={comment.id} className="py-6 first:pt-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-baseline gap-2 text-sm">
                      <span className="font-semibold text-[#09090B]">{comment.authorName}</span>
                      {comment.authorId === post.authorId && (
                        <span className="text-xs font-medium text-[#1E3A8A]">Author</span>
                      )}
                      <span className="text-xs text-[#71717A]" aria-hidden="true">·</span>
                      <span className="text-xs text-[#71717A]">
                        {formatDate(comment.createdAt)}
                        {isEdited ? ' (edited)' : ''}
                      </span>
                    </div>

                    {(isCommentOwner || canDelete) && !isEditingThis && (
                      <div className="flex items-center gap-3 text-xs">
                        {isCommentOwner && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCommentId(comment.id);
                              setEditingCommentText(comment.content);
                              setConfirmDeleteCommentId(null);
                            }}
                            className="font-medium text-[#52525B] transition-colors hover:text-[#09090B]"
                          >
                            Edit
                          </button>
                        )}
                        {canDelete && !isConfirmingDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCommentId(comment.id)}
                            className="font-medium text-[#52525B] transition-colors hover:text-red-700"
                          >
                            Delete
                          </button>
                        )}
                        {isConfirmingDelete && (
                          <span className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingCommentId === comment.id}
                              onClick={() => handleDeleteComment(comment.id)}
                              className="font-medium text-red-700 hover:underline disabled:opacity-60"
                            >
                              {deletingCommentId === comment.id ? 'Removing...' : 'Confirm delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCommentId(null)}
                              className="text-[#71717A] hover:text-[#09090B]"
                            >
                              Cancel
                            </button>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {isEditingThis ? (
                    <div className="mt-3 space-y-2.5">
                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={editingCommentText}
                        onChange={(e) => setEditingCommentText(e.target.value)}
                        className="block w-full rounded-lg border border-[#D4D4D8] bg-white px-3.5 py-2 text-sm text-[#09090B] focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCommentId(null);
                            setEditingCommentText('');
                          }}
                          className="min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#F4F4F5]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingCommentId === comment.id || !editingCommentText.trim()}
                          onClick={() => handleSaveCommentEdit(comment.id)}
                          className="min-h-[36px] rounded-md bg-[#1E3A8A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#172554] disabled:opacity-60"
                        >
                          {savingCommentId === comment.id ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-[#27272A]">
                      {comment.content}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </article>
  );
}
