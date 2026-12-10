# Campus Q&A

A Reddit-inspired student discussion board built with React, Tailwind CSS, React Router, Axios, Express, Mongoose and MongoDB. Students find similar questions before posting and mark the reply that solved their question. A question with replies stays unanswered until its author accepts one. See `VIVA_NOTES.md` for a walkthrough and likely viva questions.

## Run in VS Code on Windows

1. Install Node.js 22 or 24 and extract the ZIP. In VS Code, select **File → Open Folder** and open the folder containing `package.json`.
2. Open **Terminal → New Terminal** and run the commands below. If PowerShell blocks npm scripts, use `npm.cmd` in place of `npm`.
3. Open **http://localhost:5173** after Vite is ready and the terminal reports that Campus Q&A is listening on port 4000.

~~~powershell
npm ci
npm run dev
~~~

On the first run, the local database launcher downloads MongoDB and starts a real, single-node replica set on port 27137. Allow a few minutes and an internet connection for that download. Keep the terminal running during your demo. Your records persist under `.local/mongo`. In MongoDB Compass, connect to `mongodb://127.0.0.1:27137/?replicaSet=testset` and open `campus_qa`. The optional `LOCAL_MONGO_DIR` setting changes the data directory. A replica set supports transactions that keep votes, replies and accepted answers consistent. Restart with the same project and data directory to keep your records.

To use your existing Atlas database instead, copy `.env.example` to `.env` in the project root. Set `MONGO_URI` to your Atlas connection string with `/campus_qa` before any query parameters. Use a database account with read/write access to this database and allow your development machine's IP in Atlas. Restart the server.

## Demo accounts (local database only)

The first time the app starts with an empty local database, it adds six sample questions, replies and votes so the demo works straight away. Sign in with any of these accounts. The password for all three is `campus123`.

| Name | Email |
|---|---|
| Asha | asha@campus.test |
| Ravi | ravi@campus.test |
| Meera | meera@campus.test |

To start again from the sample data, stop the app, delete the `.local/mongo` folder and run `npm run dev` again. Sample data is never added when `MONGO_URI` is set (Atlas), or when `SEED_DEMO=false`.

## Exam demo script (about 5 minutes)

Use a normal window for Asha and a private window for Ravi. Each browser tab keeps its own sign-in.

1. **Feed.** Open the board. Show the QuestionCard list, then search `mong`, click **Unanswered** and **Solved**, choose a topic and **Top voted**.
2. **Enhancement 1: similar questions.** Sign in as Asha and open **Ask**. Type `Why is MongoDB not connecting in my FSD lab?`. After a short pause, suggestions appear with **Solved** or **Unanswered**. Open the solved one (it opens in a new tab, so the draft stays).
3. **Validation.** Click **Publish question** with an empty description to show the field message. Fill it in and publish. The toast says **Question published**.
4. **Votes are not acceptance.** As Ravi, reply to Asha's new question and upvote it. As Asha, refresh: the question still shows **Unanswered**. The seeded React props question shows the same thing.
5. **Enhancement 2: accepted answer.** As Asha, click **✓ Accept answer** on Ravi's reply. The reply is pinned at the top and the question becomes **Solved**. Refresh to show MongoDB saved it.
6. **Threaded reply and CRUD.** Reply to a specific comment, edit your reply, and edit the question.
7. **Consistency rule.** As Ravi, delete the accepted reply. The toast says the question is Unanswered again, and the feed and dashboard agree.
8. **Dashboard.** Show totals, solved rate by topic, questions waiting for an answer and **My questions**.

## Application map

| Screen | Browser route | Behaviour |
|---|---|---|
| Board | / | Search titles, filter by topic/status, sort by new/top, paginate |
| Ask | /ask | Validated form, live similar-question suggestions, JSON submission |
| Discussion | /questions/:id | Threaded replies, votes, pinned accepted answer, owner actions |
| Edit question | /questions/:id/edit | Load and update the existing record (author only) |
| Account | /login | Register or sign in, then return to the page you came from |
| Dashboard | /dashboard | Totals, solved rate by topic, unanswered list, my questions |

## Where each FSD concept is in the code

| Concept | File | What to point at |
|---|---|---|
| Reusable component and props | `src/QuestionCard.jsx` | `QuestionCard({ post, compact })`, used by the feed and the dashboard |
| useState | `src/pages.jsx`, `src/ask.jsx` | search text, filters, form fields, `errors`, `busy` |
| useEffect | `src/pages.jsx` (Feed) | refetches when `q`, `status`, `sort`, `topic` or `page` changes |
| useEffect with debounce | `src/ask.jsx` | waits 400 ms after typing, then calls `/api/posts/similar`; cleanup cancels the timer |
| React Router | `src/main.jsx` | `<Route path="/ask">`, `/questions/:id`, `useParams`, `useNavigate` |
| Events and re-rendering | `src/detail.jsx` | `run()` sends the request, shows a message and reloads the discussion |
| Validation and feedback | `src/ask.jsx`, `src/pages.jsx` (Auth), `server/index.js` | field messages, character counters, toasts; Express validates again |
| Axios and JSON | `src/shared.jsx` | one Axios instance, token interceptor, 401 handling |
| Express API and ownership | `server/index.js` | `auth`, `own()`, `found()`, one JSON error handler |
| Mongoose schemas | `server/models.js` | `required`, `enum`, `acceptedReplyId`, text index, unique vote index |
| Transactions | `server/index.js` | `change()` wraps multi-document updates in a MongoDB transaction |

- `server/seed.js` adds the sample data described above.
- `src/main.jsx` holds the navigation, the signed-in user and the toast messages, shared through React context.
- Tailwind classes and a few `@apply` components in `src/style.css` adapt the layout to phones, tablets and desktops.

## API reference

| Method and route | Purpose |
|---|---|
| POST /api/auth/register or /api/auth/login | Return a signed token and user profile |
| GET /api/posts | List questions. Accepts q, topic, status, sort, author and page |
| POST /api/posts | Create a question with title, body and topic |
| GET, PATCH, DELETE /api/posts/:id | Read, edit or remove a question |
| GET /api/posts/similar?title=MongoDB | Return up to five related questions with their solved status |
| POST /api/posts/:id/replies | Add a reply with body and optional parent reply ID |
| PATCH, DELETE /api/replies/:id | Edit or delete your own reply |
| PATCH /api/posts/:id/accepted-reply | Accept a reply with `{ replyId }`, or send `{ replyId: null }` to undo |
| PUT, DELETE /api/posts/:id/vote | Set a vote using value 1 or -1, or remove the vote |
| PUT, DELETE /api/replies/:id/vote | Vote on a reply |
| GET /api/stats | Read topic-level question, solved and reply totals |
| GET /api/health | Check database readiness |

## Push to GitHub from VS Code

Install Git and GitHub CLI. In the project terminal, run these commands for a **new repository**. Replace the repository name if it already exists. The example creates a private repo. You can also use the **Publish Branch** action in VS Code Source Control.

~~~powershell
git init -b main
git add .
git commit -m "Build Campus Q&A MERN application"
gh auth login
gh repo create campus-qa --private --source=. --remote=origin --push
~~~

If Git asks for your author identity, set your own Git name and email in this repository, then repeat the commit. Git ignores credentials, local database files and dependencies.

## Deploy the full stack

1. Push the repository. Create an Atlas database user for `campus_qa`. Copy the connection URI privately.
2. From Render, choose **New → Blueprint** and select the repository. Render reads `render.yaml` from the root. Supply `MONGO_URI` when prompted. The blueprint generates the signing secret. Allow the service's outbound IP ranges in the Atlas network access settings.
3. Confirm deployment. One Node service serves the compiled React frontend and the API on the same origin. Open the service URL and `/api/health` to verify the database connection. Register a demo account there, as the hosted database starts separately from your local one.
4. Subsequent pushes to the connected branch can deploy through Render's Git integration. To verify the production bundle locally, stop the dev process and run `npm run build` followed by `npm start`, then open **http://localhost:4000**.

[Render Blueprint reference](https://render.com/docs/blueprint-spec)
