import Image from "next/image";
import Link from "next/link";
import { photoUrl, type NewsPost } from "@/lib/website";

/** A news post as a pinned photo print. Without a photo, the date takes its place. */
export function NewsNote({ post }: { post: NewsPost }) {
  const date = new Date(post.event_date ?? post.published_at);
  const day = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", day: "numeric" }).format(date);
  const month = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", month: "short" }).format(date);
  return (
    <Link className="note" href={`/news/${post.id}`}>
      <div className="photo">
        {post.image_path ? (
          <Image src={photoUrl(post.image_path)} alt={post.image_alt ?? ""} fill sizes="(min-width: 860px) 33vw, 100vw" className="object-cover" />
        ) : (
          <span className="date-badge" aria-hidden>
            <b>{day}</b>
            <span>{month}</span>
          </span>
        )}
      </div>
      <span className="date">
        {post.event_date ? "Event: " : ""}
        {day} {month}
      </span>
      <h3>{post.title}</h3>
    </Link>
  );
}
