export const BLOG_CATEGORIES = ['Technology', 'Design', 'Culture', 'Craft', 'Essays'] as const;
export type BlogCategory = (typeof BLOG_CATEGORIES)[number];

export interface User {
  id: number;
  name: string;
  email: string;
  bio: string;
  createdAt: string;
}

export interface Post {
  id: number;
  authorId: number;
  authorName: string;
  authorBio: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: BlogCategory | string;
  coverImage: string;
  status: 'published' | 'draft';
  readingTime: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CommentItem {
  id: number;
  postId: number;
  authorId: number;
  authorName: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export const CURATED_COVERS = [
  {
    label: 'Writing Studio',
    url: '/src/assets/images/editorial_architecture_studio_1797239166406.jpg',
  },
  {
    label: 'Letterpress & Type',
    url: '/src/assets/images/editorial_typography_press_1797239165040.jpg',
  },
  {
    label: 'Morning Platform',
    url: '/src/assets/images/editorial_urban_transit_1797239165478.jpg',
  },
  {
    label: 'Botanical Folio',
    url: '/src/assets/images/editorial_botanical_archive_1797239166264.jpg',
  },
] as const;
