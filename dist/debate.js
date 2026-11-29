// Firebase는 학생이 방에 들어갈 때 불러온다. 지도와 비교 자료는 독립적으로 열린다.
const firebaseConfig = {
  apiKey: "AIzaSyDLJ-eYqzun1J3yoXwxqI_HQ-Fn1FEKUDQ",
  authDomain: "chungbuk-1a89d.firebaseapp.com",
  projectId: "chungbuk-1a89d",
  storageBucket: "chungbuk-1a89d.firebasestorage.app",
  messagingSenderId: "283760398321",
  appId: "1:283760398321:web:870534c771c0fc92773e50"
};

const el = name => document.getElementById("debate-" + name);
const joinForm = el("join");
const voteForm = el("vote");
const sides = ["agree", "disagree"];
const labels = { agree: "찬성", disagree: "반대" };
let connection;
let session;

async function connect(name) {
  const base = "https://www.gstatic.com/firebasejs/11.10.0/";
  const [appSdk, authSdk, dbSdk] = await Promise.all([
    import(base + "firebase-app.js"), import(base + "firebase-auth.js"), import(base + "firebase-firestore.js")
  ]);
  const app = appSdk.getApps().find(app => app.name === (name || "[DEFAULT]")) || appSdk.initializeApp(firebaseConfig, name);
  const auth = authSdk.getAuth(app);
  await auth.authStateReady();
  if (name) await authSdk.setPersistence(auth, authSdk.browserSessionPersistence);
  else if (!auth.currentUser) await authSdk.signInAnonymously(auth);
  return { auth, authSdk, db: dbSdk.getFirestore(app), sdk: dbSdk };
}

function message(text) {
  el("status").textContent = text;
}

function leave(text = "") {
  if (session) {
    clearTimeout(session.timer);
    for (const stop of session.listeners) stop();
    session = null;
  }
  joinForm.hidden = false;
  joinForm.querySelector("button").disabled = false;
  el("room").hidden = el("results").hidden = true;
  el("fields").disabled = false;
  voteForm.reset();
  message(text);
}

function errorMessage(error) {
  if (error.code === "permission-denied") return "토론방에 접근할 수 없어요. 선생님께 방 상태와 접근 권한을 확인해 주세요.";
  if (error.code === "auth/operation-not-allowed") return "익명 로그인이 꺼져 있어요. 선생님께 알려 주세요.";
  return "토론방에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.";
}

function drawVotes(snapshot, root = el("results")) {
  const counts = { agree: 0, disagree: 0 };
  snapshot.forEach(doc => {
    const side = doc.data().side;
    if (sides.includes(side)) counts[side]++;
  });
  const total = counts.agree + counts.disagree;
  root.querySelector("[data-vote-total]").textContent = "총 " + total + "표";
  const bars = root.querySelectorAll(".debate-bar i");
  const agreePercent = total ? Math.round(counts.agree * 100 / total) : 0;
  const percentages = { agree: agreePercent, disagree: total ? 100 - agreePercent : 0 };
  sides.forEach((side, index) => {
    const percent = percentages[side];
    bars[index].style.width = percent + "%";
    root.querySelector(`[data-count="${side}"]`).textContent = labels[side] + " " + counts[side] + "표 (" + percent + "%)";
  });
}

function drawReasons(snapshot) {
  const lists = { agree: [], disagree: [] };
  snapshot.forEach(doc => {
    const { side, text } = doc.data();
    if (sides.includes(side)) lists[side].push(text);
  });
  for (const side of sides) {
    const texts = lists[side].length ? lists[side] : ["아직 공개된 이유가 없어요."];
    el(side + "-list").replaceChildren(...texts.map(text => {
      const item = document.createElement("li");
      item.textContent = text;
      return item;
    }));
  }
}

async function join(code, current) {
  connection ??= connect().catch(error => { connection = null; throw error; });
  const { auth, db, sdk } = await connection;
  if (session !== current) return;
  const room = sdk.doc(db, "debateRooms", code);
  const votes = sdk.collection(room, "votes");
  const reasons = sdk.collection(room, "reasons");
  const ownVote = sdk.doc(votes, auth.currentUser.uid);
  const ownReason = sdk.doc(reasons, auth.currentUser.uid);
  const roomSnap = await sdk.getDocFromServer(room);
  if (session !== current) return;
  if (!roomSnap.exists()) return leave("이 코드로 열린 방이 없어요. 네 자리 숫자를 다시 확인해 주세요.");
  const [vote, reason] = await Promise.all([sdk.getDocFromServer(ownVote), sdk.getDocFromServer(ownReason)]);
  if (session !== current) return;
  Object.assign(current, { sdk, db, room, ownVote, ownReason, instance: roomSnap.data().instance });
  if (vote.exists()) voteForm.elements.side.value = vote.data().side;
  if (reason.exists()) el("reason").value = reason.data().text;
  el("submit").textContent = vote.exists() ? "내 의견 수정" : "내 의견 제출";
  el("room-title").textContent = "토론방 " + code;

  const pending = new Set(["room", "votes", "reasons"]);
  const cached = new Set();
  function listen(key, ref, render) {
    const stop = sdk.onSnapshot(ref, { includeMetadataChanges: true }, snapshot => {
      if (session !== current) return;
      if (snapshot.metadata.fromCache) cached.add(key);
      else cached.delete(key);
      if (snapshot.metadata.fromCache && pending.has(key)) return;
      render(snapshot);
      if (session !== current) return;
      const opening = pending.size > 0;
      pending.delete(key);
      if (pending.size) return;
      clearTimeout(current.timer);
      joinForm.hidden = true;
      el("room").hidden = el("results").hidden = false;
      el("fields").disabled = !current.open || current.saving || cached.size > 0;
      if (cached.size) message("연결을 기다리고 있어요. 결과는 마지막으로 받은 내용이에요.");
      else if (!current.open) message("닫힌 방이에요. 투표 결과를 살펴보세요.");
      else if (opening || current.wasOffline || current.wasClosed) message("같은 브라우저에서 다시 내면 내 표가 바뀌어요.");
      current.wasOffline = cached.size > 0;
      current.wasClosed = !current.open;
    }, error => { if (session === current) leave(errorMessage(error)); });
    current.listeners.push(stop);
  }
  listen("room", room, snap => {
    if (!snap.exists()) return leave("선생님이 이 토론방을 지웠어요.");
    if (snap.data().instance !== current.instance) return leave("새 토론방이에요. 방 코드를 다시 입력해 주세요.");
    current.open = snap.data().open === true;
  });
  listen("votes", votes, drawVotes);
  listen("reasons", sdk.query(reasons, sdk.where("visible", "==", true)), drawReasons);
}

joinForm.addEventListener("submit", async event => {
  event.preventDefault();
  const code = el("code").value.trim();
  if (!/^[0-9]{4}$/.test(code)) {
    message("방 코드는 숫자 네 자리예요.");
    el("code").focus();
    return;
  }
  leave("방을 찾고 있어요…");
  const current = { listeners: [], saving: false, open: false };
  session = current;
  joinForm.querySelector("button").disabled = true;
  current.timer = setTimeout(() => {
    if (session === current) leave("연결이 늦어지고 있어요. 잠시 후 다시 들어가 주세요.");
  }, 20000);
  try { await join(code, current); }
  catch (error) { if (session === current) leave(errorMessage(error)); }
});

voteForm.addEventListener("submit", async event => {
  event.preventDefault();
  const current = session;
  if (!current?.open || current.saving || el("fields").disabled) return;
  const side = voteForm.elements.side.value;
  const text = el("reason").value.trim();
  if (!sides.includes(side)) {
    message("찬성 또는 반대를 골라 주세요.");
    voteForm.querySelector("input").focus();
    return;
  }
  if (!text || text.length > 100) {
    message("이유를 1~100자로 써 주세요.");
    el("reason").focus();
    return;
  }
  current.saving = true;
  el("fields").disabled = true;
  message("의견을 저장하고 있어요…");
  try {
    const { sdk, db, room, ownVote, ownReason } = current;
    await sdk.runTransaction(db, async transaction => {
      const roomSnap = await transaction.get(room);
      if (!roomSnap.exists() || roomSnap.data().open !== true || roomSnap.data().instance !== current.instance) throw new Error("closed-room");
      const prev = await transaction.get(ownReason);
      transaction.set(ownVote, { side });
      if (prev.exists()) transaction.update(ownReason, { side, text });
      else transaction.set(ownReason, { side, text, visible: true });
    });
    if (session === current && current.open) {
      el("submit").textContent = "내 의견 수정";
      message("내 의견을 저장했어요. 다시 제출하면 내 표가 바뀌어요.");
    }
  } catch (error) {
    if (session === current) message(error.message === "closed-room" ? "닫힌 방이라 제출할 수 없어요." : errorMessage(error));
  } finally {
    current.saving = false;
    if (session === current) el("fields").disabled = !current.open || current.wasOffline;
  }
});

el("leave").addEventListener("click", () => { leave(); el("code").focus(); });
document.getElementById("compare-dialog").addEventListener("close", () => leave());

// 학생의 익명 계정을 유지하도록 선생님 로그인은 별도의 Firebase 앱에서 처리한다.
const teacherPanel = document.getElementById("teacher-panel");
let teacherController;
teacherPanel.addEventListener("toggle", async () => {
  if (!teacherPanel.open) {
    teacherController?.then(controller => controller.stop()).catch(() => {});
    return;
  }
  document.getElementById("teacher-status").textContent = "선생님 로그인을 준비하고 있어요…";
  try {
    if (!teacherController) {
      const url = new URL("debate-teacher.js", import.meta.url);
      url.search = new URL(import.meta.url).search;
      teacherController = Promise.all([import(url), connect("debate-teacher")])
        .then(([module, services]) => module.teacherControls(services, drawVotes))
        .catch(error => { teacherController = null; throw error; });
    }
    const controller = await teacherController;
    if (teacherPanel.open) controller.start();
  } catch {
    document.getElementById("teacher-status").textContent = "로그인에 연결하지 못했어요. 인터넷 연결을 확인한 후 접었다 다시 열어 주세요.";
  }
});
document.getElementById("compare-dialog").addEventListener("close", () => { teacherPanel.open = false; });
