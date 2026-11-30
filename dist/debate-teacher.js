const teacherEmails = ["sjgma678@gmail.com", "youe2019@cberi.go.kr"];
const ui = name => document.getElementById("teacher-" + name);
const sideLabel = { agree: "찬성", disagree: "반대" };

function isTeacher(user) {
  return user?.emailVerified && teacherEmails.includes(user.email?.toLowerCase()) &&
    user.providerData.some(provider => provider.providerId === "google.com");
}

function explain(error) {
  const messages = {
    "auth/unauthorized-domain": "Firebase 승인된 도메인에 youe2019-commits.github.io를 추가해 주세요.",
    "auth/operation-not-allowed": "Firebase Authentication에서 Google 로그인을 켜 주세요.",
    "auth/popup-blocked": "로그인 창이 차단됐어요. 팝업을 허용하고 다시 눌러 주세요.",
    "auth/popup-closed-by-user": "Google 로그인을 취소했어요.",
    "permission-denied": "선생님 계정이 토론방에 접근할 수 없어요. Firestore 보안 규칙을 확인해 주세요.",
    "room-changed": "이 방이 닫혔거나 다른 방으로 바뀌었어요. 목록을 다시 확인해 주세요."
  };
  return messages[error.code] || "연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.";
}

function downloadCsv(code, snapshot) {
  const rows = [["입장", "이유", "학생 화면 공개 여부"]];
  snapshot.forEach(doc => {
    const reason = doc.data();
    rows.push([sideLabel[reason.side], reason.text, reason.visible ? "공개" : "숨김"]);
  });
  function cell(value) {
    const text = String(value ?? "");
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  const csv = rows.map(row => row.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "충북지도-토론방-" + code + ".csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function teacherControls({ auth, authSdk, db, sdk }, drawVotes) {
  const rooms = sdk.collection(db, "debateRooms");
  let stopAuth, stopRooms, stopReasons;
  let roomList = [], selected, reasons, confirmation, preferredCode;
  let busy = false;
  let listOnline = false;
  let reasonsOnline = false;
  const say = text => { ui("status").textContent = text; };

  function controls() {
    ui("create").disabled = busy || !listOnline;
    ui("rooms").disabled = busy || !listOnline;
    ui("logout").disabled = busy;
    ui("close").hidden = !selected?.data().open;
    ui("delete").hidden = !selected || selected.data().open === true;
    for (const name of ["close", "delete", "accept", "cancel"]) ui(name).disabled = busy || !listOnline;
    ui("confirm").hidden = !confirmation;
    ui("csv").disabled = busy || !listOnline || !reasonsOnline;
    for (const button of ui("reasons").querySelectorAll("button")) button.disabled = ui("csv").disabled;
  }

  function clearRoom() {
    stopReasons?.();
    stopReasons = null;
    selected = reasons = confirmation = null;
    reasonsOnline = false;
    ui("room").hidden = ui("results").hidden = true;
    ui("reasons").replaceChildren();
  }

  function reset() {
    stopRooms?.();
    stopRooms = null;
    clearRoom();
    roomList = [];
    listOnline = false;
    preferredCode = null;
    ui("rooms").replaceChildren(new Option("방을 선택하세요", ""));
    ui("tools").hidden = true;
    ui("login").hidden = false;
  }

  function showReasons(snapshot) {
    reasons = snapshot;
    drawVotes(snapshot, ui("results"));
    const items = snapshot.docs.map(doc => {
      const { side, text, visible } = doc.data();
      const item = document.createElement("li");
      const body = document.createElement("div");
      const label = document.createElement("b");
      label.dataset.side = side;
      label.textContent = sideLabel[side] + (visible ? "" : " · 학생 화면에서 숨김");
      body.append(label, document.createTextNode(text));
      item.append(body);
      if (visible) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "숨기기";
        button.addEventListener("click", () => act(async () => {
          const room = selected;
          await changeRoom(room, transaction => transaction.update(doc.ref, { visible: false }));
          return "학생 화면에서 이유를 숨겼어요. 표는 집계에 포함돼요.";
        }));
        item.append(button);
      }
      return item;
    });
    if (!items.length) {
      const empty = document.createElement("li");
      empty.textContent = "아직 제출된 의견이 없어요.";
      items.push(empty);
    }
    ui("reasons").replaceChildren(...items);
    ui("results").hidden = false;
    controls();
  }

  function selectRoom(next) {
    const same = next && selected && selected.id === next.id && selected.data().instance === next.data().instance;
    if (!same) clearRoom();
    selected = next;
    ui("rooms").value = next?.id || "";
    if (!next) { controls(); return; }
    ui("code").textContent = next.id;
    ui("state").textContent = next.data().open ? "투표 진행 중" : "투표 마감";
    ui("room").hidden = false;
    if (confirmation === "close" && !next.data().open) confirmation = null;
    if (!same || !stopReasons) {
      stopReasons = sdk.onSnapshot(sdk.collection(next.ref, "reasons"), { includeMetadataChanges: true }, snap => {
        reasonsOnline = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
        if (reasonsOnline) showReasons(snap);
        else controls();
      }, error => {
        stopReasons = null;
        reasonsOnline = false;
        ui("results").hidden = true;
        say(explain(error));
        controls();
      });
    }
    controls();
  }

  function watchRooms() {
    stopRooms = sdk.onSnapshot(rooms, { includeMetadataChanges: true }, snapshot => {
      const wasOnline = listOnline;
      listOnline = !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites;
      if (!listOnline) {
        say("토론방 목록을 서버에서 확인하고 있어요…");
        controls();
        return;
      }
      roomList = snapshot.docs.sort((a, b) => (b.data().createdAt?.toMillis() || 0) - (a.data().createdAt?.toMillis() || 0));
      const code = preferredCode || selected?.id;
      const options = roomList.map(doc => new Option(doc.id + (doc.data().open ? " · 진행 중" : " · 마감"), doc.id));
      ui("rooms").replaceChildren(new Option("방을 선택하세요", ""), ...options);
      const next = roomList.find(doc => doc.id === code) || roomList[0];
      if (next?.id === preferredCode) preferredCode = null;
      if (!wasOnline) say(roomList.length ? "" : "새 방을 만들면 학생에게 알려 줄 네 자리 코드가 나와요.");
      selectRoom(next);
    }, error => {
      listOnline = false;
      clearRoom();
      say(explain(error));
      controls();
    });
  }

  async function act(work) {
    if (busy || !isTeacher(auth.currentUser) || !listOnline) return;
    busy = true;
    say("처리하고 있어요…");
    controls();
    try {
      const text = await work();
      if (stopAuth && isTeacher(auth.currentUser)) say(text);
    } catch (error) { if (stopAuth) say(explain(error)); }
    finally { busy = false; controls(); }
  }

  // 닫거나 지우는 동안 같은 네 자리 코드가 재사용돼도 다른 방은 건드리지 않는다.
  async function changeRoom(room, change) {
    return sdk.runTransaction(db, async transaction => {
      const fresh = await transaction.get(room.ref);
      if (!fresh.exists() || fresh.data().instance !== room.data().instance) {
        throw Object.assign(new Error(), { code: "room-changed" });
      }
      return change(transaction, fresh);
    });
  }

  async function createRoom() {
    const instance = crypto.randomUUID();
    for (let attempt = 0; attempt < 32; attempt++) {
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0");
      const room = sdk.doc(rooms, code);
      const created = await sdk.runTransaction(db, async transaction => {
        if ((await transaction.get(room)).exists()) return false;
        transaction.set(room, { open: true, instance, createdAt: sdk.serverTimestamp() });
        return true;
      });
      if (created) {
        preferredCode = code;
        const listed = roomList.find(doc => doc.id === code);
        if (listed) { preferredCode = null; selectRoom(listed); }
        return "학생에게 방 코드 " + code + "을 알려 주세요.";
      }
    }
    return "빈 방 코드를 찾지 못했어요. 다시 눌러 주세요.";
  }

  async function deleteRoom(room) {
    for (const name of ["votes", "reasons"]) {
      const page = sdk.query(sdk.collection(room.ref, name), sdk.limit(200));
      while (true) {
        const snapshot = await sdk.getDocsFromServer(page);
        if (snapshot.empty) break;
        await changeRoom(room, (transaction, fresh) => {
          if (fresh.data().open) throw Object.assign(new Error(), { code: "room-changed" });
          for (const doc of snapshot.docs) transaction.delete(doc.ref);
        });
      }
    }
    await changeRoom(room, (transaction, fresh) => {
      if (fresh.data().open) throw Object.assign(new Error(), { code: "room-changed" });
      transaction.delete(room.ref);
    });
    return "방 " + room.id + "과 학생 의견을 지웠어요.";
  }

  function ask(action) {
    confirmation = action;
    const closing = action === "close";
    ui("confirm").querySelector("p").textContent = closing
      ? "방 " + selected.id + "의 투표를 마칠까요? 학생들은 결과를 계속 볼 수 있어요."
      : "방 " + selected.id + "의 표와 이유를 모두 지울까요? 지운 뒤에는 복구할 수 없어요.";
    ui("accept").textContent = closing ? "투표 마감하기" : "방과 의견 지우기";
    controls();
    ui("cancel").focus();
  }

  ui("create").onclick = () => act(createRoom);
  ui("rooms").onchange = () => { say(""); selectRoom(roomList.find(doc => doc.id === ui("rooms").value)); };
  ui("csv").onclick = () => { if (selected && reasons && reasonsOnline) downloadCsv(selected.id, reasons); };
  ui("close").onclick = () => ask("close");
  ui("delete").onclick = () => ask("delete");
  ui("cancel").onclick = () => { confirmation = null; controls(); };
  ui("accept").onclick = () => act(async () => {
    const room = selected;
    const action = confirmation;
    confirmation = null;
    if (action === "delete") return deleteRoom(room);
    await changeRoom(room, transaction => transaction.update(room.ref, { open: false }));
    return "투표를 마쳤어요. 결과를 보거나 CSV로 내려받을 수 있어요.";
  });
  ui("login").onclick = async () => {
    ui("login").disabled = true;
    say("Google 계정을 선택해 주세요.");
    try {
      const provider = new authSdk.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await authSdk.signInWithPopup(auth, provider);
    } catch (error) { say(explain(error)); }
    finally { ui("login").disabled = false; }
  };
  ui("logout").onclick = async () => {
    try { await authSdk.signOut(auth); } catch (error) { say(explain(error)); }
  };
  return {
    start() {
      if (stopAuth) return;
      stopAuth = authSdk.onAuthStateChanged(auth, user => {
        reset();
        ui("login").disabled = false;
        if (!isTeacher(user)) {
          say(user ? "이 계정에는 선생님 권한이 없어요. 지정한 Google 계정으로 다시 로그인해 주세요." : "선생님 Google 계정으로 로그인해 주세요.");
          return;
        }
        ui("login").hidden = true;
        ui("tools").hidden = false;
        say("내 토론방을 불러오고 있어요…");
        controls();
        watchRooms();
      });
    },
    stop() {
      stopAuth?.();
      stopAuth = null;
      reset();
      say("");
    }
  };
}
