import React, { createContext, useContext, useEffect, useState } from "react";
import axios from "axios";

export const topics = ["FSD Lab", "Exams", "Projects", "Campus"];

// One Axios instance for the whole app. Requests go to /api, which Vite
// forwards to Express on port 4000. Axios sends and receives JSON.
export const api = axios.create({ baseURL: "/api", timeout: 15000 });

// Attach the signed-in student's token to every request.
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("token");
  if (token && !config.url.startsWith("/auth/"))
    config.headers.Authorization = "Bearer " + token;
  return config;
});

// If the server says the token is no longer valid, sign the student out.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && error.config.headers.Authorization)
      window.dispatchEvent(new Event("session-expired"));
    return Promise.reject(error);
  },
);

// Shared app state: the signed-in user, login() and notify() for messages.
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

// Turns an Axios error into a message we can show.
export const message = (e) =>
  e.response?.data?.message || "Could not reach the server. Please retry.";

// Custom hook: fetch JSON from the API whenever the path or version changes.
// Changing "version" reloads the same path, e.g. after a vote.
export function useRemote(path, version = 0) {
  const [state, setState] = useState({ data: null, error: "", loading: true });
  useEffect(() => {
    if (!path) {
      setState({ data: null, error: "", loading: false });
      return;
    }
    let ignore = false; // set when the component leaves or path changes
    setState((old) => ({ ...old, error: "", loading: true }));
    api
      .get(path)
      .then(({ data }) => !ignore && setState({ data, error: "", loading: false }))
      .catch((e) => !ignore && setState({ data: null, error: message(e), loading: false }));
    return () => {
      ignore = true;
    };
  }, [path, version]);
  return state;
}

// Shows "Loading…" or an error for any request object from useRemote.
export function State({ request }) {
  if (request.error)
    return (
      <p role="alert" className="error">
        {request.error}
      </p>
    );
  return request.loading && !request.data ? (
    <p role="status" className="muted">
      Loading…
    </p>
  ) : null;
}

export function Status({ solved }) {
  return (
    <span className={"badge " + (solved ? "done" : "open")}>
      {solved ? "✓ Solved" : "○ Unanswered"}
    </span>
  );
}

export function timeAgo(date) {
  const seconds = Math.round((Date.now() - new Date(date)) / 1000);
  for (const [unit, size] of [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ]) {
    const n = Math.floor(seconds / size);
    if (n >= 1) return n + " " + unit + (n > 1 ? "s" : "") + " ago";
  }
  return "just now";
}
