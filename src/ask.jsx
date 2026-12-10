import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, message, State, Status, topics, useApp, useRemote } from "./shared";
import { Field, LoginPrompt } from "./pages";

// Used by two routes: /ask (new question) and /questions/:id/edit.
export function Editor() {
  const { id } = useParams(),
    { user } = useApp();
  const request = useRemote(id && user ? "/posts/" + id : null);
  if (!user) return <LoginPrompt text="Sign in to ask a question" />;
  if (id && !request.data) return <State request={request} />;
  if (id && request.data.post.author !== user.id)
    return <p className="error">Only the author can edit this question.</p>;
  return <QuestionForm key={id || "new"} original={request.data?.post} />;
}

const LIMITS = { title: [6, 140], body: [10, 4000] };

function QuestionForm({ original }) {
  // useState remembers what the student has typed.
  const [form, setForm] = useState({
      title: original?.title || "",
      topic: original?.topic || topics[0],
      body: original?.body || "",
    }),
    [errors, setErrors] = useState({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [similar, setSimilar] = useState([]),
    [searching, setSearching] = useState(false);
  const { notify } = useApp(),
    navigate = useNavigate(),
    titleInput = useRef(null);
  const title = form.title.trim();

  useEffect(() => {
    titleInput.current?.focus();
  }, []);

  // ENHANCEMENT 1: similar questions.
  // Runs every time the title changes, but waits 400 ms after the last key
  // press (debounce) so we do not send a request for every letter.
  useEffect(() => {
    if (original || title.length < 3) {
      setSimilar([]);
      return;
    }
    let ignore = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get("/posts/similar", { params: { title } });
        if (!ignore) setSimilar(data);
      } catch {
        if (!ignore) setSimilar([]);
      } finally {
        if (!ignore) setSearching(false);
      }
    }, 400);
    // Cleanup: a new key press cancels the waiting timer and the old answer.
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [title, original]);

  function change(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: "" });
  }
  // Client-side validation with a message under each field.
  function validate() {
    const found = {};
    for (const [name, [min, max]] of Object.entries(LIMITS)) {
      const length = form[name].trim().length;
      const label = name === "title" ? "The title" : "The description";
      if (length < min) found[name] = label + " needs at least " + min + " characters.";
      if (length > max) found[name] = label + " can have at most " + max + " characters.";
    }
    if (!topics.includes(form.topic)) found.topic = "Choose a topic.";
    setErrors(found);
    return Object.keys(found).length === 0;
  }
  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!validate()) return;
    setBusy(true);
    try {
      // Axios turns the object into JSON and Express reads it as req.body.
      const result = original
        ? await api.patch("/posts/" + original._id, form)
        : await api.post("/posts", form);
      notify(original ? "Question updated." : "Question published.");
      navigate("/questions/" + result.data._id);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const counter = (name) => form[name].trim().length + " / " + LIMITS[name][1];

  return (
    <section className="narrow">
      <h1>{original ? "Edit question" : "Ask a question"}</h1>
      <form className="panel space-y-5" onSubmit={submit} noValidate>
        <Field label="Question title" error={errors.title} hint={counter("title")}>
          <input
            ref={titleInput}
            name="title"
            maxLength={140}
            value={form.title}
            onChange={change}
            placeholder="e.g. Why is MongoDB not connecting in my FSD lab?"
            aria-invalid={Boolean(errors.title)}
          />
        </Field>

        {!original && title.length >= 3 && (
          <aside className="suggest" aria-live="polite">
            <div className="flex items-center justify-between gap-2">
              <h3>Similar questions</h3>
              {searching && <small className="muted">Searching…</small>}
            </div>
            {!searching && similar.length === 0 && (
              <p className="text-sm">No similar questions found. Go ahead and post yours.</p>
            )}
            {similar.length > 0 && (
              <>
                <p className="text-sm">
                  Your question may already have an answer. Suggestions open in a new tab, so your draft stays here.
                </p>
                <ul className="space-y-2">
                  {similar.map((p) => (
                    <li key={p._id} className="flex flex-wrap items-center gap-2">
                      <Status solved={p.solved} />
                      <Link to={"/questions/" + p._id} target="_blank" rel="noreferrer">
                        {p.title}
                      </Link>
                      <small className="muted">
                        {p.topic} · {p.replies} {p.replies === 1 ? "reply" : "replies"}
                      </small>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </aside>
        )}

        <Field label="Topic" error={errors.topic}>
          <select name="topic" value={form.topic} onChange={change}>
            {topics.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Description" error={errors.body} hint={counter("body")}>
          <textarea
            name="body"
            maxLength={4000}
            rows={6}
            value={form.body}
            onChange={change}
            placeholder="What did you try? Include any error message."
            aria-invalid={Boolean(errors.body)}
          />
        </Field>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="row">
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : original ? "Save changes" : "Publish question"}
          </button>
          <Link to={original ? "/questions/" + original._id : "/"}>Cancel</Link>
        </div>
      </form>
    </section>
  );
}
