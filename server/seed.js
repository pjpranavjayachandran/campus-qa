import bcrypt from "bcryptjs";
import { User, Post, Reply, Vote } from "./models.js";

// Demo data for the exam. It is added only once, when the local database is
// empty and MONGO_URI is not set, so it never touches an Atlas database.
// To start again from the demo data, stop the app and delete .local/mongo.
export async function seedDemo() {
  if (process.env.MONGO_URI || process.env.SEED_DEMO === "false") return;
  if ((await User.estimatedDocumentCount()) > 0) return;

  const hash = await bcrypt.hash("campus123", 12);
  const [asha, ravi, meera] = await User.create(
    ["Asha", "Ravi", "Meera"].map((name) => ({
      name,
      email: name.toLowerCase() + "@campus.test",
      hash,
    })),
  );
  const daysAgo = (d) => new Date(Date.now() - d * 86400000);

  async function ask(user, topic, title, body, age) {
    return Post.create({
      title,
      body,
      topic,
      author: user._id,
      authorName: user.name,
      createdAt: daysAgo(age),
    });
  }
  async function answer(post, user, body, parent = null) {
    const reply = await Reply.create({
      post: post._id,
      parent: parent?._id || null,
      author: user._id,
      authorName: user.name,
      body,
      // Replies appear a few hours after the question.
      createdAt: new Date(post.createdAt.getTime() + (post.replies + 1) * 3 * 3600000),
    });
    post.replies++;
    await post.save();
    return reply;
  }
  async function vote(user, kind, record, value) {
    await Vote.create({ user: user._id, target: record._id, kind, value });
    record.score += value;
    await record.save();
  }

  // 1. Solved: used in the demo for similar-question suggestions.
  const mongo = await ask(
    asha,
    "FSD Lab",
    "MongoDB connection error in the FSD lab",
    "My Express server prints MongooseServerSelectionError: connect ECONNREFUSED ::1:27017 when I run npm start in the lab. What am I missing?",
    6,
  );
  const fix = await answer(
    mongo,
    ravi,
    "Node 18+ resolves localhost to the IPv6 address ::1, but mongod listens on 127.0.0.1. Use mongodb://127.0.0.1:27017/yourdb in MONGO_URI and make sure the MongoDB service is running.",
  );
  await answer(mongo, meera, "Also check that the .env file is in the project root, next to package.json.");
  await answer(mongo, asha, "Changing localhost to 127.0.0.1 fixed it, thanks!", fix);
  mongo.acceptedReplyId = fix._id;
  await mongo.save();
  await vote(ravi, "posts", mongo, 1);
  await vote(meera, "posts", mongo, 1);
  await vote(asha, "replies", fix, 1);
  await vote(meera, "replies", fix, 1);

  // 2. Has replies but is still Unanswered: votes and acceptance differ.
  const props = await ask(
    ravi,
    "FSD Lab",
    "How do I pass data from a parent to a child component in React?",
    "I have a list of questions in the parent component and want each card to show its own title. Should I use props or state?",
    4,
  );
  const tip = await answer(
    props,
    asha,
    "Pass it as a prop: <QuestionCard post={post} />. Inside the child, read props.post.title. State is for data the component itself changes.",
  );
  await answer(props, meera, "Remember to give each card a key when you map over the array.");
  await vote(meera, "replies", tip, 1);
  await vote(asha, "posts", props, 1);

  // 3. Solved Express question.
  const route = await ask(
    meera,
    "FSD Lab",
    "Express POST route returns 404 but GET works",
    "My app.get('/api/notes') works in the browser, but a POST from Axios to /api/notes returns 404. Why?",
    3,
  );
  const routeFix = await answer(
    route,
    ravi,
    "You need a separate app.post('/api/notes', ...) handler. Also add app.use(express.json()) before your routes so req.body is filled.",
  );
  route.acceptedReplyId = routeFix._id;
  await route.save();
  await vote(asha, "posts", route, 1);

  // 4-6. Questions in the other topics.
  const exam = await ask(
    meera,
    "Exams",
    "Which units are important for the FSD internal exam?",
    "Has anyone heard whether the internal exam focuses more on React hooks or on Express and MongoDB?",
    2,
  );
  await answer(exam, asha, "Last year there were questions on useEffect, REST methods and Mongoose schemas.");
  await ask(
    asha,
    "Projects",
    "Ideas for a MERN mini project with a real database",
    "We need a small full-stack project for our lab record. Looking for ideas that use CRUD, authentication and a dashboard.",
    1,
  );
  const library = await ask(
    ravi,
    "Campus",
    "Is the central library open late during exam week?",
    "Does anyone know the library timings for the week before semester exams?",
    0.5,
  );
  await vote(meera, "posts", library, -1);

  console.log(
    "Demo data added. Sign in as asha@campus.test, ravi@campus.test or meera@campus.test with password campus123.",
  );
}
