/**
 * Blog: the post shape the screens use, and the categories. Posts come from
 * the blog API (cityzen_backend app/modules/blog); src/lib/blog.ts maps its
 * responses into these types.
 */

export type BlogStatus = 'draft' | 'review' | 'changes' | 'published' | 'declined';

export const BLOG_CATEGORIES = [
  'Lived experience',
  'Citizen science',
  'Field notes',
  'Hubs',
  'Cityzens for climate',
] as const;
export type BlogCategory = (typeof BLOG_CATEGORIES)[number];

export type BlogAuthor = {
  id: string;
  name: string;
  initials: string;
  /** e.g. "Run tracker" */
  role: string;
  hubId: string | null;
  /** Avatar colour. */
  color: string;
  bio: string;
};

/** A run a post is linked to: shows a "From the run" card with the story map and data. */
export type BlogRunLink = {
  id: number;
  title: string;
  date: string;
  cityzens: number;
  km: number | null;
  /** Not sent by the API yet. */
  hotspots?: number | null;
};

export type BlogPost = {
  id: string;
  slug: string;
  title: string;
  /** Short summary for cards and link previews (max 160 characters), taken from the opening words of `body`. */
  summary: string;
  /**
   * The text. Plain paragraphs separated by a blank line, plus:
   * `## Heading`, `> Quote`, `- List item`, `1. Numbered item`,
   * `![Caption](/image.jpg)`, `[link text](https://…)`, `**bold**` and
   * `*italic*`. No HTML.
   */
  body: string;
  cover: string;
  category: BlogCategory;
  tags: string[];
  hubId: string | null;
  authorId: string;
  run: BlogRunLink | null;
  status: BlogStatus;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  publishedAt: string | null;
  /** The reviewer's note when changes were requested or the post was declined. */
  reviewNote: string | null;
  reviewerName: string | null;
  featured?: boolean;
  reads?: number;
  /** The byline as the API sends it. */
  author?: Pick<BlogAuthor, 'name' | 'initials' | 'role' | 'color' | 'bio'>;
  /** From the API; list responses leave out `body`, so it can't be worked out here. */
  readMinutes?: number;
  wordCount?: number;
  consentConfirmedAt?: string | null;
  /** For the signed-in viewer (dashboard responses only). */
  canEdit?: boolean;
  canReview?: boolean;
};
