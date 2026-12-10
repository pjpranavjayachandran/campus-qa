import path from "node:path";
import "dotenv/config";
import mongoose from "mongoose";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";

export async function connect() {
  let uri = process.env.MONGO_URI;
  let secret = process.env.JWT_SECRET;
  if (
    process.env.NODE_ENV === "production" &&
    (!uri || !secret || secret.length < 32)
  )
    throw Error("Set MONGO_URI and a JWT_SECRET of at least 32 characters.");
  if (!uri || !secret) await mkdir(".local", { recursive: true });
  if (!secret) {
    try {
      await writeFile(".local/session-key", randomBytes(48).toString("hex"), {
        flag: "wx",
        mode: 0o600,
      });
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
    secret = await readFile(".local/session-key", "utf8");
  }
  if (!uri) {
    const { MongoMemoryReplSet } = await import("mongodb-memory-server");
    const dbPath = path.resolve(process.env.LOCAL_MONGO_DIR || ".local/mongo");
    await mkdir(dbPath, { recursive: true });
    const repl = await MongoMemoryReplSet.create({
      instanceOpts: [
        {
          dbPath,
          port: 27137,
          args: process.platform === "win32" ? [] : ["--nounixsocket"],
        },
      ],
      replSet: { count: 1, storageEngine: "wiredTiger", ip: "127.0.0.1" },
    });
    uri = repl.getUri("campus_qa");
    for (const signal of ["SIGINT", "SIGTERM"])
      process.once(signal, async () => {
        await mongoose.disconnect();
        await repl.stop({ doCleanup: false });
        process.exit(0);
      });
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid")
    throw Error(
      "Use MongoDB Atlas or a replica set. For automatic local MongoDB, leave MONGO_URI empty.",
    );
  return secret;
}
