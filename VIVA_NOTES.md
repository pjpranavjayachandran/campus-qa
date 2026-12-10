# Campus Q&A: viva notes

## One-minute pitch

"We built Campus Q&A as a Reddit-inspired MERN application for students. Our two main enhancements help at different stages. Before posting, a student sees similar questions that may already contain a solution. After posting, the student can accept the reply that solved the issue. React and Tailwind provide the interface, Axios connects it to Express APIs, and MongoDB stores the discussions and their status."

## Follow one click: Accept answer

1. The question's author clicks **✓ Accept answer** (`src/detail.jsx`, `ReplyCard`). Only the author sees this button.
2. Axios sends `PATCH /api/posts/:id/accepted-reply` with the JSON body `{ "replyId": "..." }`.
3. Express (`server/index.js`) checks the token (`auth`), checks that the user owns the question (`own`), and checks that the reply belongs to this question and is not deleted.
4. The reply's ID is saved in the post's `acceptedReplyId` field in MongoDB.
5. React shows "Answer accepted", reloads the discussion, pins the reply at the top and shows **Solved**. A refresh keeps it, because MongoDB stored it.

If the accepted reply is deleted, the server clears `acceptedReplyId` in the same transaction and the question goes back to **Unanswered**. The author can also choose **Undo accept**.

## Follow one keystroke: similar questions

1. The student types in the title box. `useState` stores the title.
2. A `useEffect` in `src/ask.jsx` runs when the title changes. It starts a 400 ms timer. Each new key press runs the cleanup, which cancels the old timer, so only the pause after typing sends a request (debouncing).
3. Axios calls `GET /api/posts/similar?title=...`.
4. Express runs a MongoDB `$text` search on the title text index. It ignores common words like "why" and "my", matches stems ("connecting" matches "connection"), sorts by relevance, puts solved questions first on a tie and returns at most five.
5. React shows each title with its Solved or Unanswered badge.

## Likely viva questions

**What is the MERN stack and what does each part do here?**
MongoDB stores users, posts, replies and votes. Express defines the REST API, validation and permission checks. React builds the six screens. Node.js runs the server code.

**Why are votes and acceptance separate?**
A vote means "this is helpful" and anyone signed in can give one. Acceptance means "this fixed my problem" and only the asker can confirm it. So a question with five upvoted replies can still be Unanswered.

**How do you know a question is solved?**
`acceptedReplyId` is not null. The feed filter, the badge and the dashboard all use that one field, so they always agree.

**What are props? Show an example.**
Data passed from a parent component to a child. The feed maps over the questions and renders `<QuestionCard post={post} />`. The same component shows a different title, topic, score and status for each question.

**What is the difference between props and state?**
Props come from the parent and are read-only in the child. State belongs to the component and changes over time, like the search text or the `busy` flag, and changing it re-renders the component.

**Why does useEffect have a dependency array?**
It tells React when to run the effect again. The feed's effect lists `[q, status, sort, topic, page]`, so it refetches only when a filter changes. An empty array runs it once, like focusing the title box.

**What does the cleanup function in useEffect do?**
It runs before the effect runs again or when the component leaves. Ours clears the debounce timer and ignores the answer of an outdated request, so an old slow response cannot overwrite a newer one.

**How does React Router work here?**
`src/main.jsx` maps paths to components with `<Route>`. `/questions/:id` uses `useParams()` to read the ID. `useNavigate()` moves to the new question after publishing.

**How is a user authenticated?**
On register, bcrypt hashes the password and only the hash is stored. On login, the server compares the password with the hash and signs a JWT valid for 8 hours. Axios sends it in the `Authorization: Bearer` header. The `auth` middleware rejects requests without a valid token.

**Can a user edit someone else's question by calling the API directly?**
No. Hiding the button in React is only for the interface. Express loads the record and `own()` compares its author with the user in the token, returning 403 if they differ.

**Why validate on both client and server?**
Client validation gives instant messages. Server validation is the real protection, because anyone can send requests without our React app.

**What is CRUD in this project?**
Create: POST question or reply. Read: GET feed, question, stats. Update: PATCH question, reply, accepted reply; PUT vote. Delete: DELETE question, reply, vote.

**Why do you use transactions?**
Some actions change several documents, such as saving a vote and updating the score, or deleting a reply and clearing the accepted answer. A transaction saves all of them or none of them. MongoDB transactions need a replica set, which is why the local database starts as one.

**How do you stop someone voting twice?**
A unique index on `{ user, target, kind }` in the Vote collection. Voting again changes the existing vote, and the score changes by the difference.

**Why keep a deleted reply instead of removing it?**
Other replies may be threaded under it. We mark it `deleted`, clear its text and show "Reply removed", so the thread stays readable.

**How does the feed search differ from similar-question suggestions?**
Feed search is a case-insensitive pattern match on the title, so partial words like "mong" work while browsing. Suggestions use MongoDB's text index, which ranks whole-keyword matches by relevance.

**How is the dashboard calculated?**
`GET /api/stats` runs a MongoDB aggregation that groups posts by topic and counts total, solved and replies. React adds them up for the totals and shows a solved rate for each topic.

**How is it deployed?**
`render.yaml` builds the React app with Vite and starts Express, which serves the built files and the API from one URL. MongoDB Atlas stores the data through `MONGO_URI`.

**What would you add next?**
Tags, notifications when someone replies, Markdown in replies, and pagination for long discussions.

## What changed in this version

- Renamed the feed card to a reusable `QuestionCard` component with props, with a vote score, Solved highlight and relative time.
- Rewrote the similar-question lookup as a visible `useEffect` with a 400 ms debounce and cleanup. Suggestions show topic and reply count and open in a new tab, so the draft is not lost.
- Wrote the feed's fetching as a visible `useEffect` that depends on every filter.
- Replaced browser pop-up validation with field messages and character counters on the question and sign-in forms.
- Accepted answer: highlighted inside the discussion, jump link, hint for the asker, **Undo accept**, and a clear message when deleting the accepted reply reopens the question.
- Feed search now matches part of a title ("mong" finds "MongoDB"). Before, only whole words matched.
- Fixed: an expired sign-in blocked the public feed. Now public pages still load and the app signs the student out with a message.
- Fixed: duplicate email registration gave a generic error. It now says the account already exists.
- Mongoose schemas now declare `required`, `enum` and `maxlength`, and the unused `revision` field was removed.
- Dashboard: replies total, solved rate per topic, questions waiting for an answer, and My questions.
- Sign-in returns you to the page you came from. Added an Ask link in the navigation and Cancel buttons.
- Sample data and three demo accounts load automatically into an empty local database.
- README: demo script, demo accounts and a table of where each FSD concept lives in the code.
