// Y-Format → desknet's NEO 流し込み（試作 2026-12-11）
// desknet の「ワークフロー → 申請の作成」で申請書を選んだあと、ブックマーク（bookmarklet）から実行する。
// Y-Format の「desknet へ送る」でクリップボードにコピーした内容（先頭が YFORMAT-DESKNET:）を読み、
// 申請書の入力画面（iframe）の欄に、欄名（desknet の部品名）を手がかりに値を入れる。申請の「作成」は人が押す。
(async () => {
  const PFX = 'YFORMAT-DESKNET:';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // 1. コピーした内容を読む（読めなければ貼り付けてもらう）
  let txt = window.__yfDesknetTest || '';
  if (!txt) { try { txt = await navigator.clipboard.readText(); } catch (e) { /* 許可されていない */ } }
  if (!txt || !txt.startsWith(PFX)) txt = prompt('Y-Format の「desknet へ送る」でコピーした内容を、ここに貼り付けてください（Ctrl＋V）') || '';
  if (!txt.startsWith(PFX)) { alert('Y-Format の「desknet へ送る」でコピーした内容が見つかりません。\nY-Format でもう一度「desknet へ送る」を押してから実行してください。'); return; }
  let data;
  try { data = JSON.parse(txt.slice(PFX.length)); } catch (e) { alert('コピーした内容を読み取れませんでした。'); return; }
  // 2. 申請書の入力画面（iframe）を探す。選び直すと同じ iframe が2つできるので、最後の見えているもの
  const frames = [...document.querySelectorAll('iframe')].filter((f) => /cdbbrowsedetailframe/.test(f.src || '') && f.offsetParent);
  const fr = frames[frames.length - 1];
  if (!fr) { alert('申請書の入力画面が見つかりません。\n「ワークフロー → 申請の作成」で、先に申請書「' + data.form + '」を選んでください。'); return; }
  if (data.form && !document.body.innerText.includes(data.form) && !confirm('選んでいる申請書が「' + data.form + '」ではないようです。このまま入力しますか？')) return;
  const fd = fr.contentDocument, fw = fr.contentWindow;
  // 拡張機能（content script）から動かすときは入力画面側の Event が作れないことがあるので、そのときは自分の Event を使う
  const fire = (el, types) => types.forEach((t) => { let ev; try { ev = new fw.Event(t, { bubbles: true }); } catch (e) { ev = new Event(t, { bubbles: true }); } el.dispatchEvent(ev); });
  const setText = (el, v) => { el.focus(); el.value = v; fire(el, ['input', 'change']); el.blur(); fire(el, ['blur']); };
  const hideCal = () => { const c = fd.getElementById('ui-datepicker-div'); if (c) c.style.display = 'none'; if (fd.activeElement && fd.activeElement.blur) fd.activeElement.blur(); };
  const setDate = (box, v) => {
    const iso = String(v).replace(/\//g, '-');
    const txtEl = box.querySelector('input[type=text]'), hid = box.querySelector('input[type=date]');
    if (txtEl) { txtEl.value = iso.replace(/-/g, '/'); fire(txtEl, ['input', 'change', 'blur']); }
    if (hid) { hid.value = iso; fire(hid, ['input', 'change']); }
    hideCal();
  };
  // 時刻（2026-12-17 総-01）：名前つきの hidden の input[type=time] と、「時」「分」の select（普通の select）でできている
  const setTime = (box, v) => {
    const m = String(v).match(/^(\d{1,2}):(\d{2})/);
    if (!m) return false;
    const [hs, ms] = box.querySelectorAll('select');
    const pick = (sel, n) => { if (!sel) return false; const o = [...sel.options].find((x) => x.value !== '' && Number(x.value) === n); if (!o) return false; sel.value = o.value; fire(sel, ['input', 'change']); return true; };
    const okH = pick(hs, Number(m[1])), okM = pick(ms, Number(m[2]));
    const hid = box.querySelector('input[type=time]');
    if (hid && !hid.value) { hid.value = m[1].padStart(2, '0') + ':' + m[2]; fire(hid, ['input', 'change']); }
    return okH && okM;
  };
  const setSelect = async (box, v) => {
    const a = box.querySelector('a.neo-select-menu');
    if (!a) return false;
    hideCal(); a.click(); await sleep(250);
    const item = [...fd.querySelectorAll('li a')].find((x) => x.offsetParent && x.textContent.trim() === String(v));
    if (!item) { fd.body.click(); return false; }
    item.click(); await sleep(150);
    return (box.querySelector('.neo-select-menu-text') || {}).textContent?.trim() === String(v);
  };
  const setChoice = (box, v) => {
    const vals = Array.isArray(v) ? v.map(String) : [String(v)];
    let ok = 0;
    box.querySelectorAll('input[type=radio], input[type=checkbox]').forEach((i) => {
      const want = vals.includes(i.value);
      if (want !== i.checked) (i.closest('label') || i).click();
      if (want) ok++;
    });
    return ok === vals.length;
  };
  // 欄名（label）で部品を探す。欄名を非表示にした部品も label は残っている
  const parts = [...fd.querySelectorAll('.cdb-part')];
  const partOf = (name) => parts.find((p) => { const l = p.querySelector(':scope > label'); return l && l.textContent.trim() === name; });
  const fillBox = async (box, kind, v) => {
    if (kind === 'date') { setDate(box, v); return true; }
    if (kind === 'time') return setTime(box, v);
    if (kind === 'select') return setSelect(box, v);
    if (kind === 'radio' || kind === 'checkbox') return setChoice(box, v);
    const el = box.querySelector('textarea, input[type=text], input[type=number], input:not([type])');
    if (!el) return false;
    setText(el, v); return true;
  };
  const done = [], missing = [], failed = [];
  for (const [name, v] of Object.entries(data.fields || {})) {
    if (v == null || v === '') continue;
    const p = partOf(name);
    if (!p) { missing.push(name); continue; }
    (await fillBox(p, p.dataset.kind, v)) ? done.push(name) : failed.push(name);
  }
  // 表部品：行を足してから、行ごとに列名（input の name）で入れる
  for (const [name, rows] of Object.entries(data.tables || {})) {
    const p = partOf(name);
    if (!p) { missing.push(name); continue; }
    const body = () => [...p.querySelectorAll('tbody tr')].filter((tr) => tr.querySelector('input, textarea, a.neo-select-menu'));
    for (let i = 0; i < rows.length; i++) {
      let guard = 0;
      while (body().length <= i && guard++ < 3) { const add = [...p.querySelectorAll('.cdb-record-add-button')].filter((b) => b.offsetParent).pop(); if (!add) break; add.click(); await sleep(400); }
      const tr = body()[i];
      if (!tr) { failed.push(name + ' ' + (i + 1) + '行目'); continue; }
      for (const [col, v] of Object.entries(rows[i])) {
        if (v == null || v === '') continue;
        const el = tr.querySelector(`[name="${col}"]`);
        if (!el) { if (!missing.includes(name + '・' + col)) missing.push(name + '・' + col); continue; }
        const td = el.closest('td') || tr;
        if (el.type === 'date' || td.querySelector('input.cdb-date-input')) setDate(td, v);
        else if (td.querySelector('a.neo-select-menu')) { if (!(await setSelect(td, v))) failed.push(name + ' ' + (i + 1) + '行目・' + col); }
        else setText(el, v);
      }
    }
    done.push(name + '（' + rows.length + '行）');
  }
  hideCal();
  const msg = ['Y-Format から入力しました（' + done.length + ' か所）。内容を確かめてから「作成内容の確認」へ進んでください。'];
  if (failed.length) msg.push('', '入れられなかった欄（手で入力してください）：', failed.join('、'));
  if (missing.length) msg.push('', 'desknet の申請書に見つからなかった欄：', missing.join('、'));
  if ((data.skipped || []).length) msg.push('', 'desknet の申請書に無いため送っていない Y-Format の欄：', data.skipped.join('、'));
  alert(msg.join('\n'));
})();
