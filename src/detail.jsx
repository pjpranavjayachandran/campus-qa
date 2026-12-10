import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, message, State, Status, timeAgo, useApp, useRemote } from "./shared";
import { LoginPrompt } from "./pages";

// Up and down arrows. Clicking your current vote again removes it.
function Votes({ kind, item, current, run, disabled }) {
  const { user } = useApp();
  function vote(value) {
    const url = "/" + kind + "/" + item._id + "/vote";
    run(() => (current === value ? api.delete(url) : api.put(url, { value })), "Vote saved.");
  }
  const hint = user ? "" : " (sign in to vote)";
  return (
    <span className="votes">
      <button
        aria-label={"Upvote" + hint}
        title={"Upvote" + hint}
        aria-pressed={current === 1}
        disabled={!user || disabled}
        onClick={() => vote(1)}
      >
        ↑
      </button>
      <strong aria-label={item.score + " votes"}>{item.score}</strong>
      <button
        aria-label={"Downvote" + hint}
        title={"Downvote" + hint}
        aria-pressed={current === -1}
        disabled={!user || disabled}
        onClick={() => vote(-1)}
      >
        ↓
      </button>
    </span>
  );
}

/* ---------- Question details ( /questions/:id ) ---------- */

export function Detail() {
  const { id } = useParams(),
    { user, notify } = useApp(),
    navigate = useNavigate();
  const [version, refresh] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const request = useRemote("/posts/" + id, version);

  // Every button on this page goes through run(): send the request, show a
  // message, then reload the discussion so React re-renders the new state.
  async function run(operation, success, after) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await operation();
      notify(typeof success === "function" ? success(response.data) : success);
      if (after) after();
      refresh((v) => v + 1); // reload so the page shows the saved change
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (!request.data) return <State request={request} />;
  const { post, replies, votes } = request.data,
    owner = user?.id === post.author;
  const accepted = replies.find((r) => r._id === post.acceptedReplyId);

  function remove() {
    if (window.confirm("Delete this question and its whole discussion?"))
      run(() => api.delete("/posts/" + id), "Question deleted.", () => navigate("/"));
  }
  function accept(replyId) {
    run(
      () => api.patch("/posts/" + id + "/accepted-reply", { replyId }),
      replyId ? "Answer accepted. Your question is now Solved." : "Accepted answer removed.",
    );
  }
  // Threaded replies: show a reply, then call thread() again for its children.
  function thread(reply, depth = 0) {
    return (
      <div key={reply._id} className={depth > 0 ? "thread" : ""}>
        <ReplyCard
          {...{ reply, post, owner, run, busy, accept }}
          accepted={reply._id === post.acceptedReplyId}
          vote={votes[reply._id]}
        />
        {replies.filter((r) => r.parent === reply._id).map((child) => thread(child, depth + 1))}
      </div>
    );
  }
  return (
    <section className="narrow">
      <Link to="/">← Discussion board</Link>
      <article className="panel space-y-4">
        <div className="row">
          <span className="topic">{post.topic}</span>
          <Status solved={accepted} />
        </div>
        <h1>{post.title}</h1>
        <p className="whitespace-pre-wrap">{post.body}</p>
        <small className="muted block">
          Asked by {post.authorName} · {timeAgo(post.createdAt)}
        </small>
        <div className="row">
          <Votes kind="posts" item={post} current={votes[id]} run={run} disabled={busy} />
          {owner && (
            <>
              <Link to={"/questions/" + id + "/edit"}>Edit question</Link>
              <button disabled={busy} onClick={remove}>
                Delete question
              </button>
            </>
          )}
        </div>
      </article>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {/* ENHANCEMENT 2: the accepted reply is pinned at the top. */}
      {accepted ? (
        <aside className="suggest" aria-label="Accepted answer">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>✓ Accepted answer</h2>
            <a href={"#reply-" + accepted._id} className="text-sm">
              Jump to reply in discussion ↓
            </a>
          </div>
          <p className="whitespace-pre-wrap">{accepted.body}</p>
          <small className="muted">
            Answered by {accepted.authorName} · accepted by {post.authorName}
          </small>
        </aside>
      ) : (
        owner &&
        replies.some((r) => !r.deleted) && (
          <p className="hint">
            Did a reply solve your problem? Choose <b>Accept answer</b> on it to pin it here and mark
            your question Solved.
          </p>
        )
      )}

      <h2>Discussion ({post.replies})</h2>
      {user ? <ReplyForm run={run} postId={id} busy={busy} /> : <LoginPrompt text="Sign in to reply or vote" />}
      {post.replies === 0 && <p className="muted">No replies yet. Be the first to help.</p>}
      {replies.filter((r) => !r.parent).map((r) => thread(r))}
    </section>
  );
}

function ReplyForm({ run, postId, parent = null, original = null, busy, onDone }) {
  const [body, setBody] = useState(original?.body || ""),
    [error, setError] = useState("");
  function submit(e) {
    e.preventDefault();
    if (body.trim().length < 2) {
      setError("Write at least 2 characters.");
      return;
    }
    setError("");
    run(
      () =>
        original
          ? api.patch("/replies/" + original._id, { body })
          : api.post("/posts/" + postId + "/replies", { body, parent }),
      original ? "Reply updated." : "Reply posted.",
      () => {
        setBody("");
        onDone?.();
      },
    );
  }
  const label = original ? "Edit reply" : parent ? "Reply to this comment" : "Your reply";
  return (
    <form onSubmit={submit} className="space-y-2" noValidate>
      <label>
        {label}
        <textarea
          rows={original || parent ? 2 : 3}
          maxLength={2000}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            setError("");
          }}
        />
      </label>
      {error && <p className="text-xs text-red-700">{error}</p>}
      <div className="row">
        <button className="primary" disabled={busy || !body.trim()}>
          {original ? "Save reply" : "Post reply"}
        </button>
        {onDone && (
          <button type="button" onClick={onDone}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function ReplyCard({ reply, post, owner, run, busy, vote, accepted, accept }) {
  const { user } = useApp(),
    [mode, setMode] = useState(""); // "", "reply" or "edit"
  if (reply.deleted)
    return <p className="muted my-2 rounded-xl border border-dashed border-stone-300 p-3 text-sm">Reply removed</p>;
  const mine = user?.id === reply.author;
  function remove() {
    if (window.confirm("Delete this reply?"))
      run(
        () => api.delete("/replies/" + reply._id),
        (data) => (data.reopened ? "Reply deleted. The question is Unanswered again." : "Reply deleted."),
      );
  }
  return (
    <article id={"reply-" + reply._id} className={"panel my-2 space-y-3 " + (accepted ? "reply-accepted" : "")}>
      <div className="row">
        <strong>{reply.authorName}</strong>
        {reply.author === post.author && <span className="badge bg-stone-100">Asker</span>}
        <small className="muted">{timeAgo(reply.createdAt)}</small>
        {accepted && <span className="badge done">✓ Accepted answer</span>}
      </div>
      <p className="whitespace-pre-wrap">{reply.body}</p>
      <div className="row">
        <Votes kind="replies" item={reply} current={vote} run={run} disabled={busy} />
        {user && <button onClick={() => setMode(mode === "reply" ? "" : "reply")}>Reply</button>}
        {mine && (
          <>
            <button onClick={() => setMode(mode === "edit" ? "" : "edit")}>Edit</button>
            <button disabled={busy} onClick={remove}>
              Delete
            </button>
          </>
        )}
        {/* Only the question's author sees this button. Express checks it again. */}
        {owner &&
          (accepted ? (
            <button disabled={busy} onClick={() => accept(null)}>
              Undo accept
            </button>
          ) : (
            <button className="accept" disabled={busy} onClick={() => accept(reply._id)}>
              ✓ Accept answer
            </button>
          ))}
      </div>
      {mode && (
        <ReplyForm
          key={mode}
          postId={post._id}
          parent={reply._id}
          original={mode === "edit" ? reply : null}
          run={run}
          busy={busy}
          onDone={() => setMode("")}
        />
      )}
    </article>
  );
}
