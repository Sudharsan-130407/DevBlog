import type { CommentItem, Post, User } from './types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg = typeof data.error === 'string' ? data.error : 'Request failed. Please try again.';
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export const api = {
  register(payload: { name: string; email: string; password: string; bio?: string }) {
    return request<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  me(token: string) {
    return request<{ user: User }>('/api/auth/me', {}, token);
  },

  updateProfile(token: string, payload: { name: string; bio: string }) {
    return request<{ user: User }>(
      '/api/auth/profile',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    );
  },

  logout(token: string) {
    return request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, token);
  },

  listPosts(
    params: { category?: string; search?: string; mine?: boolean },
    token?: string | null
  ) {
    const query = new URLSearchParams();
    if (params.category && params.category !== 'All') {
      query.set('category', params.category);
    }
    if (params.search && params.search.trim()) {
      query.set('search', params.search.trim());
    }
    if (params.mine) {
      query.set('mine', '1');
    }
    const qs = query.toString();
    return request<{ posts: Post[]; total: number }>(
      `/api/posts${qs ? `?${qs}` : ''}`,
      {},
      token
    );
  },

  getPost(id: number, token?: string | null) {
    return request<{ post: Post; comments: CommentItem[] }>(`/api/posts/${id}`, {}, token);
  },

  createPost(
    token: string,
    payload: {
      title: string;
      excerpt: string;
      content: string;
      category: string;
      coverImage: string;
      status: 'published' | 'draft';
    }
  ) {
    return request<{ post: Post }>(
      '/api/posts',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    );
  },

  updatePost(
    token: string,
    id: number,
    payload: {
      title: string;
      excerpt: string;
      content: string;
      category: string;
      coverImage: string;
      status: 'published' | 'draft';
    }
  ) {
    return request<{ post: Post }>(
      `/api/posts/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    );
  },

  deletePost(token: string, id: number) {
    return request<{ deletedId: number }>(
      `/api/posts/${id}`,
      {
        method: 'DELETE',
      },
      token
    );
  },

  createComment(token: string, postId: number, content: string) {
    return request<{ comment: CommentItem }>(
      `/api/posts/${postId}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ content }),
      },
      token
    );
  },

  updateComment(token: string, commentId: number, content: string) {
    return request<{ comment: CommentItem }>(
      `/api/comments/${commentId}`,
      {
        method: 'PUT',
        body: JSON.stringify({ content }),
      },
      token
    );
  },

  deleteComment(token: string, commentId: number) {
    return request<{ deletedId: number }>(
      `/api/comments/${commentId}`,
      {
        method: 'DELETE',
      },
      token
    );
  },
};
