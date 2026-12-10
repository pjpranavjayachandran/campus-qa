import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import path from "node:path";
import { connect } from "./db.js";
import { User, Post, Reply, Vote, topics } from "./models.js";
import { seedDemo } from "./seed.js";

const secret = await connect();
await Promise.all([User, Post, Reply, Vote].map((model) => model.init()));
await seedDemo();

const app = express(),
  api = express.Router();
app.use(express.json({ limit: "24kb" })); // parse JSON request bodies
app.use("/api", api);
api.use((req, res, next) => {
  req.body ??= {};
  next();
});

/* ---------- Validation and permission helpers ---------- */

// Throwing an error with a status is caught by the error handler at the
// bottom of this file, which sends { message } as JSON.
function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
function field(value, label, min, max) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max
  )
    fail(400, label + " must contain " + min + " to " + max + " characters.");
  return value.trim();
}
function question(body) {
  const title = field(body.title, "Title", 6, 140),
    description = field(body.body, "Description", 10, 4000);
  if (!topics.includes(body.topic)) fail(400, "Choose a valid topic.");
  return { title, body: description, topic: body.topic };
}
function id(value) {
  if (!mongoose.isObjectIdOrHexString(value)) fail(400, "Invalid record ID.");
  return value;
}
// Ownership check: only the author may edit, delete or accept.
function own(record, user) {
  if (String(record.author) !== user.id)
    fail(403, "Only the author can do that.");
}
function found(record) {
  if (!record) fail(404, "Record not found.");
  return record;
}
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ---------- Authentication (JWT) ---------- */

// Reads "Authorization: Bearer <token>". A valid token sets req.user.
// An expired token does not block public pages; protected routes reply 401.
api.use((req, res, next) => {
  const token = req.get("Authorization")?.split(" ")[1];
  if (token) {
    try {
      req.user = jwt.verify(token, secret);
    } catch {
      req.expired = true;
    }
  }
  next();
});
function auth(req, res, next) {
  if (!req.user)
    return res.status(401).json({
      message: req.expired
        ? "Your session expired. Sign in again."
        : "Sign in to continue.",
    });
  next();
}

api.get("/health", (req, res) =>
  res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({
    database: mongoose.connection.readyState === 1 ? "connected" : "offline",
  }),
);

for (const mode of ["register", "login"]) {
  api.post("/auth/" + mode, async (req, res) => {
    const email = field(req.body.email, "Email", 3, 254).toLowerCase(),
      password = req.body.password;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      fail(400, "Enter a valid email.");
    if (
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password) > 72
    )
      fail(400, "Use a password of 8 to 72 characters.");
    let user;
    if (mode === "register") {
      const name = field(req.body.name, "Display name", 2, 40);
      if (await User.exists({ email }))
        fail(409, "An account with this email already exists.");
      user = await User.create({
        name,
        email,
        hash: await bcrypt.hash(password, 12),
      });
    } else {
      user = await User.findOne({ email });
      if (!user || !(await bcrypt.compare(password, user.hash)))
        fail(401, "Email or password is incorrect.");
    }
    const profile = { id: String(user._id), name: user.name };
    res.status(mode === "register" ? 201 : 200).json({
      user: profile,
      token: jwt.sign(profile, secret, { expiresIn: "8h" }),
    });
  });
}

/* ---------- Enhancement 1: similar questions while typing ---------- */

// GET /api/posts/similar?title=... returns up to five questions whose titles
// share keywords with what the student is typing. MongoDB's text index
// ignores common words ("why", "is", "my") and matches word stems, so
// "connecting" also matches "connection". Best match first, solved first on a tie.
api.get("/posts/similar", async (req, res) => {
  const title = String(req.query.title || "").slice(0, 140);
  const words = title.match(/[\p{L}\p{N}]+/gu)?.join(" ");
  if (!words) return res.json([]);
  const rows = await Post.aggregate([
    { $match: { $text: { $search: words } } },
    {
      $project: {
        title: 1,
        topic: 1,
        replies: 1,
        acceptedReplyId: 1,
        rank: { $meta: "textScore" },
        solved: { $ne: ["$acceptedReplyId", null] },
      },
    },
    { $sort: { rank: -1, solved: -1, _id: -1 } },
    { $limit: 5 },
  ]);
  res.json(rows);
});

/* ---------- Questions: Read (list with search, filter, sort, pages) ---------- */

const PAGE_SIZE = 10;
api.get("/posts", async (req, res) => {
  const { status, topic, q, sort, author } = req.query,
    filter = {};
  if (status === "solved") filter.acceptedReplyId = { $ne: null };
  if (status === "unanswered") filter.acceptedReplyId = null;
  if (topics.includes(topic)) filter.topic = topic;
  if (author && mongoose.isObjectIdOrHexString(author)) filter.author = author;
  // Feed search matches any part of the title, so "Mong" finds "MongoDB".
  const text = String(q || "").trim().slice(0, 140);
  if (text) filter.title = { $regex: escapeRegex(text), $options: "i" };
  const page = Math.max(1, Math.min(100000, parseInt(req.query.page) || 1));
  const [items, total] = await Promise.all([
    Post.find(filter)
      .sort(sort === "top" ? { score: -1, _id: -1 } : { _id: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    Post.countDocuments(filter),
  ]);
  res.json({ items, total, page, pageSize: PAGE_SIZE });
});

/* ---------- Dashboard analytics ---------- */

api.get("/stats", async (req, res) => {
  const rows = await Post.aggregate([
    {
      $group: {
        _id: "$topic",
        total: { $sum: 1 },
        solved: {
          $sum: { $cond: [{ $ne: ["$acceptedReplyId", null] }, 1, 0] },
        },
        replies: { $sum: "$replies" },
      },
    },
    { $sort: { total: -1, _id: 1 } },
  ]);
  res.json(rows);
});

/* ---------- Questions: Create, Read one, Update ---------- */

api.post("/posts", auth, async (req, res) =>
  res.status(201).json(
    await Post.create({
      ...question(req.body),
      author: req.user.id,
      authorName: req.user.name,
    }),
  ),
);
api.get("/posts/:id", async (req, res) => {
  const post = found(await Post.findById(id(req.params.id)).lean());
  const replies = await Reply.find({ post: post._id })
    .sort({ createdAt: 1 })
    .lean();
  // The signed-in student's own votes, so React can highlight the arrows.
  const votes = req.user
    ? await Vote.find({
        user: req.user.id,
        target: { $in: [post._id, ...replies.map((r) => r._id)] },
      }).lean()
    : [];
  res.json({
    post,
    replies,
    votes: Object.fromEntries(votes.map((v) => [v.target, v.value])),
  });
});
api.patch("/posts/:id", auth, async (req, res) => {
  const post = found(await Post.findById(id(req.params.id)));
  own(post, req.user);
  post.set(question(req.body));
  res.json(await post.save());
});

/* ---------- Changes that touch several documents ---------- */

// Each of these runs inside a MongoDB transaction, so a vote and the new
// score, or a deleted reply and the question's status, are saved together.
function change(method, route, operation) {
  api[method](route, auth, async (req, res) => {
    id(req.params.id);
    const result = await mongoose.connection.transaction((session) =>
      operation(req, session),
    );
    res.json(result || { ok: true });
  });
}

// Delete a question with its replies and votes (author only).
change("delete", "/posts/:id", async (req, s) => {
  const post = found(await Post.findById(req.params.id).session(s));
  own(post, req.user);
  const ids = await Reply.find({ post: post._id }).distinct("_id").session(s);
  await Vote.deleteMany({ target: { $in: [post._id, ...ids] } }).session(s);
  await Reply.deleteMany({ post: post._id }).session(s);
  await post.deleteOne({ session: s });
});

// Add a reply. An optional parent reply ID makes it a threaded reply.
change("post", "/posts/:id/replies", async (req, s) => {
  const post = found(await Post.findById(req.params.id).session(s));
  const body = field(req.body.body, "Reply", 2, 2000),
    parent = req.body.parent || null;
  if (parent)
    found(
      await Reply.findOne({
        _id: id(parent),
        post: post._id,
        deleted: false,
      }).session(s),
    );
  await Reply.create(
    [
      {
        post: post._id,
        body,
        parent,
        author: req.user.id,
        authorName: req.user.name,
      },
    ],
    { session: s },
  );
  post.replies++;
  await post.save({ session: s });
});

/* ---------- Enhancement 2: accepted answer and Solved status ---------- */

// PATCH /api/posts/:id/accepted-reply  { replyId }
// Only the question's author may accept, and the reply must belong to
// this question. Sending replyId: null un-accepts it.
change("patch", "/posts/:id/accepted-reply", async (req, s) => {
  const post = found(await Post.findById(req.params.id).session(s));
  own(post, req.user);
  if (req.body.replyId === null) {
    post.acceptedReplyId = null;
  } else {
    const reply = found(
      await Reply.findOne({
        _id: id(req.body.replyId),
        post: post._id,
        deleted: false,
      }).session(s),
    );
    post.acceptedReplyId = reply._id;
  }
  await post.save({ session: s });
  return { acceptedReplyId: post.acceptedReplyId };
});

// Edit or delete your own reply. Deleting the accepted reply clears
// acceptedReplyId, so the question goes back to Unanswered.
for (const method of ["patch", "delete"]) {
  change(method, "/replies/:id", async (req, s) => {
    const reply = found(
      await Reply.findOne({ _id: req.params.id, deleted: false }).session(s),
    );
    own(reply, req.user);
    let reopened = false;
    if (method === "patch") reply.body = field(req.body.body, "Reply", 2, 2000);
    else {
      reply.deleted = true;
      reply.body = "";
      reply.score = 0;
      const post = found(await Post.findById(reply.post).session(s));
      post.replies--;
      if (String(post.acceptedReplyId) === req.params.id) {
        post.acceptedReplyId = null;
        reopened = true;
      }
      await post.save({ session: s });
      await Vote.deleteMany({ target: reply._id }).session(s);
    }
    await reply.save({ session: s });
    return { ok: true, reopened };
  });
}

/* ---------- Voting on questions and replies ---------- */

// PUT sets an upvote (1) or downvote (-1); DELETE removes the vote.
// The score changes by the difference from the student's previous vote.
for (const [kind, model] of [
  ["posts", Post],
  ["replies", Reply],
]) {
  for (const method of ["put", "delete"]) {
    change(method, "/" + kind + "/:id/vote", async (req, s) => {
      const record = found(await model.findById(req.params.id).session(s));
      if (record.deleted) fail(404, "Reply removed.");
      const value = method === "delete" ? 0 : req.body.value;
      if (![-1, 1].includes(value) && method === "put")
        fail(400, "Choose an upvote or downvote.");
      const filter = { kind, target: record._id, user: req.user.id };
      const old = await Vote.findOne(filter).session(s);
      if (value)
        await Vote.updateOne(
          filter,
          { $set: { value } },
          { upsert: true, session: s },
        );
      else await Vote.deleteOne(filter).session(s);
      record.score += value - (old?.value || 0);
      await record.save({ session: s });
      return { score: record.score, vote: value };
    });
  }
}

api.use((req, res) =>
  res.status(404).json({ message: "API endpoint not found." }),
);

// In production, Express also serves the built React app from dist/.
app.use(express.static(path.resolve("dist")));
app.get("/{*path}", (req, res) =>
  res.sendFile(path.resolve("dist/index.html")),
);

// One error handler turns every thrown error into a JSON { message }.
app.use((err, req, res, next) => {
  const code = err.code === 11000 ? 409 : err.status || 500;
  if (code === 500) console.error(err);
  res.status(code).json({
    message:
      code === 409 && err.code === 11000
        ? "That record already exists."
        : code === 500
          ? "Server error. Please try again."
          : err.message,
  });
});
app.listen(process.env.PORT || 4000, () =>
  console.log("Campus Q&A listening on port " + (process.env.PORT || 4000)),
);
