/* 움짤 만들기 (방송 도구): 영상을 브라우저 안에서 GIF로 바꿔요. 영상은 서버로 올라가지 않아요.
   GIF 만들기는 js/vendor/gifenc.esm.js (MIT) 를 씁니다. */
(function(){
  const root = document.getElementById("gifMaker"); if(!root) return;
  const { esc, toast, url } = window.CM;
  const $ = id => document.getElementById(id);
  const MAX_FILE = 200 * 1024 * 1024, MAX_SEC = 15, BOARD_MAX = 3 * 1024 * 1024;
  const mb = n => n < 1048576 ? Math.round(n / 1024) + "KB" : (n / 1048576).toFixed(1) + "MB";
  const sec = n => (Math.round(n * 10) / 10).toFixed(1) + "초";
  let lib = null;
  const loadLib = () => lib || (lib = import(url("js/vendor/gifenc.esm.js")));
  let items = [], seq = 0, busy = false;

  /* ── 영상 넣기 ── */
  function addFiles(files){
    for(const f of files){
      if(!/^video\//.test(f.type) && !/\.(mp4|mov|webm|m4v)$/i.test(f.name)){ toast(f.name + ": 영상 파일만 넣을 수 있어요"); continue; }
      if(f.size > MAX_FILE){ toast(f.name + ": 200MB 보다 작은 영상만 돼요"); continue; }
      const it = { id: ++seq, file: f, src: URL.createObjectURL(f), start: 0, end: 0, dur: 0, out: null, state: "ready" };
      items.push(it);
    }
    draw();
  }
  $("gmInput").addEventListener("change", e => { addFiles(e.target.files); e.target.value = ""; });
  $("gmPick").addEventListener("click", () => $("gmInput").click());
  const drop = $("gmDrop");
  ["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", e => addFiles(e.dataTransfer.files));

  /* ── 목록 ── */
  function draw(){
    $("gmCount").textContent = items.length;
    $("gmAll").disabled = !items.length || busy;
    $("gmList").innerHTML = items.length ? items.map(it => '<div class="gm-item" data-id="' + it.id + '">'
      + '<div class="gm-src"><video src="' + it.src + '" muted playsinline preload="metadata" controls></video></div>'
      + '<div class="gm-body"><div class="gm-name"><b>' + esc(it.file.name) + '</b><span class="sec-sub num">' + mb(it.file.size) + '</span><button type="button" class="text-btn" data-rm>빼기</button></div>'
      + '<div class="gm-range"><label>시작 <input class="field num" type="number" step="0.1" min="0" data-k="start" value="' + it.start.toFixed(1) + '"></label>'
      + '<button type="button" class="btn light" data-set="start">지금 위치</button>'
      + '<label>끝 <input class="field num" type="number" step="0.1" min="0" data-k="end" value="' + it.end.toFixed(1) + '"></label>'
      + '<button type="button" class="btn light" data-set="end">지금 위치</button><span class="sec-sub num gm-len"></span></div>'
      + '<div class="gm-out">' + outHtml(it) + '</div></div></div>').join("")
      : '<p class="empty">넣은 영상이 없어요</p>';
    items.forEach(it => {
      const row = root.querySelector('.gm-item[data-id="' + it.id + '"]'), v = row.querySelector("video");
      v.addEventListener("loadedmetadata", () => {
        if(it.dur) return;
        it.dur = v.duration || 0;
        it.end = Math.min(it.dur, MAX_SEC); row.querySelector('[data-k="end"]').value = it.end.toFixed(1);
        lenText(it, row);
      });
      lenText(it, row);
    });
  }
  function lenText(it, row){
    const len = Math.max(0, it.end - it.start);
    row.querySelector(".gm-len").textContent = it.dur ? "길이 " + sec(len) + (len > MAX_SEC ? " · " + MAX_SEC + "초까지만 돼요" : "") : "";
  }
  function outHtml(it){
    if(it.state === "work") return '<div class="gm-prog"><div class="bar"><i style="width:' + Math.round((it.pct || 0) * 100) + '%"></i></div><span class="sec-sub num">' + (it.msg || "만드는 중…") + '</span></div>';
    if(it.state === "fail") return '<p class="sec-sub">' + esc(it.msg || "만들지 못했어요") + '</p>';
    if(!it.out) return "";
    return '<div class="gm-result"><img src="' + it.out.url + '" alt="만든 움짤"><div class="gm-acts"><span class="num">' + it.out.w + '×' + it.out.h + ' · ' + mb(it.out.blob.size) + '</span>'
      + '<a class="btn cherry" href="' + it.out.url + '" download="' + esc(it.file.name.replace(/\.[^.]+$/, "")) + '.gif">내려받기</a>'
      + (it.out.blob.size <= BOARD_MAX ? '<button type="button" class="btn light" data-board>게시판에 올리기</button>' : '<span class="sec-sub">게시판엔 3MB까지 올릴 수 있어요. 크기를 줄이거나 구간을 짧게 해 보세요</span>')
      + '</div></div>';
  }
  function refresh(it){ const row = root.querySelector('.gm-item[data-id="' + it.id + '"] .gm-out'); if(row) row.innerHTML = outHtml(it); }

  $("gmList").addEventListener("input", e => {
    const inp = e.target.closest("[data-k]"); if(!inp) return;
    const row = inp.closest(".gm-item"), it = items.find(x => x.id === Number(row.dataset.id));
    it[inp.dataset.k] = Math.max(0, Math.min(it.dur || 9999, Number(inp.value) || 0));
    lenText(it, row);
  });
  $("gmList").addEventListener("click", e => {
    const row = e.target.closest(".gm-item"); if(!row) return;
    const it = items.find(x => x.id === Number(row.dataset.id));
    if(e.target.closest("[data-rm]")){
      if(busy && it.state === "work") return;
      URL.revokeObjectURL(it.src); if(it.out) URL.revokeObjectURL(it.out.url);
      items = items.filter(x => x !== it); draw(); return;
    }
    const s = e.target.closest("[data-set]");
    if(s){
      const t = row.querySelector("video").currentTime;
      it[s.dataset.set] = t; row.querySelector('[data-k="' + s.dataset.set + '"]').value = t.toFixed(1);
      lenText(it, row); return;
    }
    if(e.target.closest("[data-board]")) toBoard(it);
  });

  /* ── 설정 ── */
  const seg = (id, key) => {
    const el = $(id);
    el.addEventListener("click", e => { const b = e.target.closest("button"); if(!b) return; el.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); });
    return () => el.querySelector('[aria-pressed="true"]').dataset[key];
  };
  const getQ = seg("gmQuality", "q"), getSpeed = seg("gmSpeed", "s");

  /* ── 변환 ── */
  const wait = (el, ev) => new Promise((ok, no) => { const f = () => { el.removeEventListener(ev, f); ok(); }; el.addEventListener(ev, f); setTimeout(() => no(new Error("영상을 읽지 못했어요")), 8000); });
  const tick = () => new Promise(r => setTimeout(r, 0));

  async function make(it){
    const { GIFEncoder, quantize, applyPalette } = await loadLib();
    const maxW = Number($("gmWidth").value), fps = Number($("gmFps").value), speed = Number(getSpeed()), sharp = getQ() === "sharp";
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = it.src;
    await wait(v, "loadeddata");
    const dur = v.duration || it.dur;
    let start = Math.max(0, Math.min(it.start, dur)), end = Math.min(dur, it.end || dur);
    if(end <= start) throw new Error("끝 시간이 시작보다 뒤여야 해요");
    if(end - start > MAX_SEC) end = start + MAX_SEC;
    const scale = Math.min(1, maxW / v.videoWidth);
    const w = Math.max(2, Math.round(v.videoWidth * scale)), h = Math.max(2, Math.round(v.videoHeight * scale));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const step = speed / fps;                   /* 영상에서 몇 초마다 한 장씩 */
    const delay = Math.round(1000 / fps);       /* GIF 한 장 보여주는 시간 */
    const total = Math.max(1, Math.floor((end - start) / step));
    const gif = GIFEncoder();
    const fmt = sharp ? "rgb565" : "rgb444", colors = sharp ? 256 : 128;
    for(let i = 0; i < total; i++){
      v.currentTime = Math.min(end - 0.001, start + i * step);
      await wait(v, "seeked");
      ctx.drawImage(v, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      const palette = quantize(data, colors, { format: fmt });
      gif.writeFrame(applyPalette(data, palette, fmt), w, h, { palette, delay });
      it.pct = (i + 1) / total; it.msg = (i + 1) + " / " + total + "장";
      if(i % 2 === 0){ refresh(it); await tick(); }
    }
    gif.finish();
    v.removeAttribute("src"); v.load();
    const blob = new Blob([gif.bytes()], { type: "image/gif" });
    return { blob, url: URL.createObjectURL(blob), w, h };
  }

  $("gmAll").addEventListener("click", async () => {
    if(busy) return;
    const todo = items.filter(it => it.state !== "work");
    if(!todo.length) return;
    busy = true; $("gmAll").disabled = true;
    for(const it of todo){
      if(it.out){ URL.revokeObjectURL(it.out.url); it.out = null; }
      it.state = "work"; it.pct = 0; it.msg = "준비 중…"; refresh(it);
      try{ it.out = await make(it); it.state = "done"; }
      catch(err){ it.state = "fail"; it.msg = err.message || "만들지 못했어요"; }
      refresh(it);
    }
    busy = false; $("gmAll").disabled = false;
    toast("움짤을 다 만들었어요");
  });

  /* ── 게시판으로 보내기: 이 기기 안(IndexedDB)에 잠깐 넣어 두고 글쓰기에서 꺼내 씀 ── */
  function toBoard(it){
    const req = indexedDB.open("marune-handoff", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onerror = () => toast("게시판으로 보내지 못했어요. 내려받아서 올려 주세요");
    req.onsuccess = () => {
      const tx = req.result.transaction("files", "readwrite");
      tx.objectStore("files").put({ blob: it.out.blob, name: it.file.name.replace(/\.[^.]+$/, "") + ".gif", at: Date.now() }, "gif");
      tx.oncomplete = () => { location.href = url("write.html?cat=free&gif=1"); };
      tx.onerror = req.onerror;
    };
  }
})();
