import Link from 'next/link';
import { formatDate } from '../utils/date-formatter';

export default function BlogPost({ post }) {
  return (
    <div className="my-8 p-6 bg-gray-950 rounded-lg shadow-md max-w-4xl center mx-auto">
      <h2 className="text-2xl font-semibold mb-2">
        <Link href={`/posts/${post.slug}`} className="text-accent hover:underline">
          {post.title}
        </Link>
      </h2>
      <div className="flex gap-4 text-sm text-muted mb-4">
        <span>{formatDate(post.date)}</span>
        <span>{post.readingTime} min read</span>
      </div>
      {post.tags && (
        <div className="flex flex-wrap gap-2 mb-4">
          {post.tags.map(tag => (
            <span 
              key={tag} 
              className="px-3 py-1 bg-gray-700 rounded-full text-sm"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
      <p className="mb-4 text-muted">{post.excerpt}</p>
      <Link href={`/posts/${post.slug}`} className="text-accent hover:underline">
        Read more →
      </Link>
    </div>
  );
}
