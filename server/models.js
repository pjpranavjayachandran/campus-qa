import mongoose from "mongoose";
const { Schema, model } = mongoose;
const id = Schema.Types.ObjectId;

// The four discussion topics. The React form uses the same list.
export const topics = ["FSD Lab", "Exams", "Projects", "Campus"];

// A registered student. Only the bcrypt hash of the password is stored.
const user = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    hash: { type: String, required: true },
  },
  { timestamps: true },
);

// A question. acceptedReplyId is null until the author accepts a reply,
// so "Solved" simply means acceptedReplyId is not null.
const post = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
    topic: { type: String, required: true, enum: topics },
    author: { type: id, ref: "User", required: true },
    authorName: String,
    acceptedReplyId: { type: id, ref: "Reply", default: null },
    score: { type: Number, default: 0 }, // upvotes minus downvotes
    replies: { type: Number, default: 0 }, // count of visible replies
  },
  { timestamps: true },
);
post.index({ title: "text" }); // keyword search for similar questions
post.index({ createdAt: -1 });

// A reply. parent is null for a top-level reply, or the ID of the reply
// it answers, which is how threaded replies work.
const reply = new Schema(
  {
    post: { type: id, ref: "Post", required: true },
    parent: { type: id, ref: "Reply", default: null },
    author: { type: id, ref: "User", required: true },
    authorName: String,
    body: { type: String, maxlength: 2000 },
    score: { type: Number, default: 0 },
    deleted: { type: Boolean, default: false }, // kept so child replies stay in place
  },
  { timestamps: true },
);
reply.index({ post: 1, createdAt: 1 });

// One vote per user per post or reply, enforced by a unique index.
const vote = new Schema({
  user: { type: id, ref: "User", required: true },
  target: { type: id, required: true },
  kind: { type: String, enum: ["posts", "replies"], required: true },
  value: { type: Number, enum: [1, -1], required: true },
});
vote.index({ user: 1, target: 1, kind: 1 }, { unique: true });

export const User = model("User", user),
  Post = model("Post", post),
  Reply = model("Reply", reply),
  Vote = model("Vote", vote);
