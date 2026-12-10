import React from "react";
import { Link } from "react-router-dom";
import { Status, timeAgo } from "./shared";

// Reusable component. The feed and the dashboard render one QuestionCard per
// question and pass that question's data in through the "post" prop.
// "compact" hides the description, for shorter lists.
export function QuestionCard({ post, compact = false }) {
  const solved = Boolean(post.acceptedReplyId);
  return (
    <article className={"panel card " + (solved ? "card-solved" : "")}>
      <div className="score" aria-label={post.score + " votes"}>
        <strong>{post.score}</strong>
        <span>votes</span>
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="topic">{post.topic}</span>
          <Status solved={solved} />
        </div>
        <h2 className="text-xl sm:text-2xl">
          <Link to={"/questions/" + post._id}>{post.title}</Link>
        </h2>
        {!compact && <p className="line-clamp-2 text-stone-600">{post.body}</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
          <span>Asked by {post.authorName}</span>
          <span>{timeAgo(post.createdAt)}</span>
          <span>
            {post.replies} {post.replies === 1 ? "reply" : "replies"}
          </span>
        </div>
      </div>
    </article>
  );
}
