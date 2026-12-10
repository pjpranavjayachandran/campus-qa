import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, message, State, topics, useApp, useRemote } from "./shared";
import { QuestionCard } from "./QuestionCard";

/* ---------- Discussion feed ( / ) ---------- */

export function Feed() {
  // useState remembers the search text and every filter the student picks.
  const [q, setQ] = useState(""),
    [status, setStatus] = useState(""),
    [sort, setSort] = useState("new"),
    [topic, setTopic] = useState(""),
    [page, setPage] = useState(1);
  const [data, setData] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");

  // useEffect fetches questions when the feed opens and again whenever a
  // filter changes. Search waits 300 ms after the last key press.
  useEffect(() => {
    let ignore = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const params = { q, status, sort, topic, page };
        const res = await api.get("/posts", { params });
        if (!ignore) {
          setData(res.data);
          setError("");
        }
      } catch (e) {
        if (!ignore) setError(message(e));
      } finally {
        if (!ignore) setLoading(false);
      }
    }, 300);
    return () => {
      ignore = true; // ignore the answer of an outdated request
      clearTimeout(timer);
    };
  }, [q, status, sort, topic, page]);

  // Changing a filter also returns to page 1.
  function update(setter, value) {
    setter(value);
    setPage(1);
  }
  const pages = data ? Math.ceil(data.total / data.pageSize) : 1;
  const filtered = q || status || topic;
  return (
    <>
      <div className="heading">
        <div>
          <p className="eyebrow">Campus Q&A</p>
          <h1>Discussion board</h1>
          <p className="muted mt-2">
            Ask, answer and find the replies that actually solved a problem.
          </p>
        </div>
        <Link className="primary" to="/ask">
          + Ask a question
        </Link>
      </div>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_15rem]">
        <section className="min-w-0 space-y-4">
          <label className="block">
            Search questions
            <input
              type="search"
              placeholder="Search by question title, e.g. MongoDB"
              value={q}
              onChange={(e) => update(setQ, e.target.value)}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {[
              ["", "All"],
              ["unanswered", "Unanswered"],
              ["solved", "Solved"],
            ].map(([value, label]) => (
              <button
                className={status === value ? "tab active" : "tab"}
                aria-pressed={status === value}
                key={label}
                onClick={() => update(setStatus, value)}
              >
                {label}
              </button>
            ))}
            {data && (
              <span className="muted ml-auto text-sm" aria-live="polite">
                {loading ? "Searching…" : data.total + " question" + (data.total === 1 ? "" : "s")}
              </span>
            )}
          </div>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {!data && loading && <p className="muted">Loading…</p>}
          {/* The same QuestionCard component, given different props each time */}
          {data?.items.map((post) => (
            <QuestionCard key={post._id} post={post} />
          ))}
          {data?.total === 0 && (
            <div className="panel space-y-2">
              <p>{filtered ? "No questions match these filters." : "No questions yet."}</p>
              <Link to="/ask">Ask the first one →</Link>
            </div>
          )}
          {pages > 1 && (
            <div className="row justify-center">
              <button className="tab" disabled={page === 1} onClick={() => setPage(page - 1)}>
                ← Previous
              </button>
              <span>
                Page {page} of {pages}
              </span>
              <button className="tab" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next →
              </button>
            </div>
          )}
        </section>
        <aside className="panel h-fit space-y-4 md:sticky md:top-4">
          <h2>Filter and sort</h2>
          <label>
            Topic
            <select value={topic} onChange={(e) => update(setTopic, e.target.value)}>
              <option value="">All topics</option>
              {topics.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Sort by
            <select value={sort} onChange={(e) => update(setSort, e.target.value)}>
              <option value="new">Newest first</option>
              <option value="top">Top voted</option>
            </select>
          </label>
          {filtered && (
            <button
              className="text-sm"
              onClick={() => {
                setQ("");
                setStatus("");
                setTopic("");
                setPage(1);
              }}
            >
              Clear filters
            </button>
          )}
          <Link className="block text-sm" to="/dashboard">
            View activity dashboard →
          </Link>
        </aside>
      </div>
    </>
  );
}

/* ---------- Sign in / Register ( /login ) ---------- */

export function Auth() {
  const [register, setRegister] = useState(false),
    [form, setForm] = useState({ name: "", email: "", password: "" }),
    [errors, setErrors] = useState({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const { login, notify } = useApp(),
    navigate = useNavigate(),
    location = useLocation();

  function change(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: "" });
  }
  // Client-side validation gives instant feedback. Express checks again.
  function validate() {
    const found = {};
    if (register && form.name.trim().length < 2)
      found.name = "Enter a display name of at least 2 characters.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      found.email = "Enter a valid email address.";
    if (form.password.length < 8)
      found.password = "Use at least 8 characters.";
    setErrors(found);
    return Object.keys(found).length === 0;
  }
  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!validate()) return;
    setBusy(true);
    try {
      const body = register ? form : { email: form.email, password: form.password };
      const { data } = await api.post("/auth/" + (register ? "register" : "login"), body);
      login(data);
      notify(register ? "Account created. Welcome, " + data.user.name + "!" : "Signed in as " + data.user.name + ".");
      navigate(location.state?.from || "/");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="narrow max-w-md">
      <h1>{register ? "Create an account" : "Sign in"}</h1>
      <form className="panel space-y-4" onSubmit={submit} noValidate>
        {register && (
          <Field label="Display name" error={errors.name}>
            <input name="name" value={form.name} onChange={change} maxLength={40} autoComplete="nickname" />
          </Field>
        )}
        <Field label="Email" error={errors.email}>
          <input type="email" name="email" value={form.email} onChange={change} maxLength={254} autoComplete="email" />
        </Field>
        <Field label="Password" error={errors.password}>
          <input
            type="password"
            name="password"
            value={form.password}
            onChange={change}
            maxLength={72}
            autoComplete={register ? "new-password" : "current-password"}
          />
        </Field>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="primary w-full" disabled={busy}>
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
        </button>
      </form>
      <button
        onClick={() => {
          setRegister(!register);
          setError("");
          setErrors({});
        }}
      >
        {register ? "Already registered? Sign in" : "New here? Create an account"}
      </button>
    </section>
  );
}

// A label, its input and its validation message.
export function Field({ label, error, hint, children }) {
  return (
    <label className="block">
      {label}
      {children}
      {(error || hint) && (
        <span className={"mt-1 block text-xs font-normal " + (error ? "text-red-700" : "text-stone-500")}>
          {error || hint}
        </span>
      )}
    </label>
  );
}

export function LoginPrompt({ text = "Sign in to join the discussion" }) {
  const { pathname } = useLocation();
  return (
    <section className="panel space-y-2">
      <h2>{text}</h2>
      <Link to="/login" state={{ from: pathname }}>
        Sign in or create an account →
      </Link>
    </section>
  );
}

/* ---------- Activity dashboard ( /dashboard ) ---------- */

export function Dashboard() {
  const { user } = useApp();
  const stats = useRemote("/stats"),
    waiting = useRemote("/posts?status=unanswered&sort=new"),
    mine = useRemote(user ? "/posts?author=" + user.id : null);
  const rows = stats.data || [];
  const total = rows.reduce((a, r) => a + r.total, 0),
    solved = rows.reduce((a, r) => a + r.solved, 0),
    replies = rows.reduce((a, r) => a + r.replies, 0);
  const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
  return (
    <>
      <div className="heading">
        <div>
          <p className="eyebrow">Live from MongoDB</p>
          <h1>Activity dashboard</h1>
        </div>
      </div>
      <State request={stats} />
      {stats.data && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Questions", total, ""],
              ["Solved", solved, "text-emerald-800"],
              ["Unanswered", total - solved, "text-amber-800"],
              ["Replies", replies, ""],
            ].map(([label, value, color]) => (
              <div className="panel" key={label}>
                <p className="eyebrow">{label}</p>
                <strong className={"text-4xl " + color}>{value}</strong>
              </div>
            ))}
          </div>
          <div className="panel overflow-x-auto">
            <h2>Activity by topic</h2>
            <table className="mt-3 w-full text-left text-sm">
              <thead>
                <tr>
                  {["Topic", "Questions", "Solved", "Replies", "Solved rate"].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {topics.map((t) => {
                  const row = rows.find((r) => r._id === t) || { total: 0, solved: 0, replies: 0 };
                  const rate = percent(row.solved, row.total);
                  return (
                    <tr key={t}>
                      <td className="font-semibold">{t}</td>
                      <td>{row.total}</td>
                      <td>{row.solved}</td>
                      <td>{row.replies}</td>
                      <td className="min-w-[8rem]">
                        <div className="bar" aria-label={rate + "% solved"}>
                          <span style={{ width: rate + "%" }} />
                        </div>
                        <small className="muted">{rate}%</small>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="space-y-3">
              <h2>Waiting for an accepted answer</h2>
              <State request={waiting} />
              {waiting.data?.items.slice(0, 3).map((post) => (
                <QuestionCard key={post._id} post={post} compact />
              ))}
              {waiting.data?.total === 0 && <p className="muted">Every question is solved.</p>}
            </section>
            <section className="space-y-3">
              <h2>My questions</h2>
              {!user && <LoginPrompt text="Sign in to see your questions" />}
              {user && <State request={mine} />}
              {mine.data?.items.slice(0, 3).map((post) => (
                <QuestionCard key={post._id} post={post} compact />
              ))}
              {mine.data?.total === 0 && (
                <p className="muted">
                  You have not asked anything yet. <Link to="/ask">Ask a question</Link>
                </p>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
