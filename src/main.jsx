import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { AppContext } from "./shared";
import { Feed, Auth, Dashboard } from "./pages";
import { Editor } from "./ask";
import { Detail } from "./detail";
import "./style.css";
function App() {
  const [user, setUser] = useState(() =>
      JSON.parse(sessionStorage.getItem("user") || "null"),
    ),
    [notice, notify] = useState("");
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(""), 4500);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  // The Axios interceptor fires this event when the server rejects the token.
  useEffect(() => {
    function expired() {
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("user");
      setUser(null);
      notify("Your session expired. Please sign in again.");
    }
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, []);
  function login({ token, user }) {
    sessionStorage.setItem("token", token);
    sessionStorage.setItem("user", JSON.stringify(user));
    setUser(user);
  }
  function logout() {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    setUser(null);
    notify("Signed out.");
  }
  return (
    <AppContext.Provider value={{ user, login, notify }}>
      <a href="#content" className="sr-only focus:not-sr-only">
        Skip to content
      </a>
      <header>
        <nav
          aria-label="Main navigation"
          className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-3 px-4 py-4"
        >
          <Link to="/" className="brand">
            <b aria-hidden="true">Q</b> Campus Q&A
          </Link>
          <NavLink end to="/">
            Board
          </NavLink>
          <NavLink to="/ask">Ask</NavLink>
          <NavLink to="/dashboard">Dashboard</NavLink>
          {user ? (
            <button className="account" onClick={logout}>
              Sign out · {user.name}
            </button>
          ) : (
            <NavLink className="account" to="/login">
              Sign in
            </NavLink>
          )}
        </nav>
      </header>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      <main id="content" className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <Routes>
          <Route path="/" element={<Feed />} />
          <Route path="/ask" element={<Editor key="ask" />} />
          <Route path="/questions/:id/edit" element={<Editor />} />
          <Route
            path="/questions/:id"
            element={<Detail key={pathname + String(user?.id)} />}
          />
          <Route path="/login" element={<Auth />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route
            path="*"
            element={
              <section className="narrow">
                <h1>Page not found</h1>
                <Link to="/">Return to the board</Link>
              </section>
            }
          />
        </Routes>
      </main>
    </AppContext.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
