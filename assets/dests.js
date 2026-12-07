/*
 * 行先（件名）の登録と、経費・費用明細の自動入力（共通部品）
 *   営-01 営業活動報告書（行先で選ぶ）・工-02 日報（件名（略称）で選ぶ）。2026-12-07 ユーザー指定
 *   ・ツールバーに「◯◯の登録」ボタン → 小窓（dialog。印刷しない）に 名前・経費・明細 を各自登録（max 件まで）
 *     画面の下に縦長の表を置くと、印刷で隠しても白紙の2ページ目が出る → 小窓にした
 *   ・帳票の表の欄（keyCol）に登録した名前が候補として出る。選ぶ（登録と同じ名前になる）と経費・明細を入れる。手入力・あとから修正も可
 *   ・登録はこのパソコンのブラウザ（localStorage の storeKey）に保存。帳票の下書きとは別（「クリア」でも消えない）
 *   ・Excel の3列（名前・経費・明細）の貼り付け、すべて消す、CSV の書き出し・読み込み（PC の入れ替え・バックアップ用）
 *   ※ 登録の中身（駅名・運賃など）は個人のデータなので、リポジトリには入れない
 *
 * 帳票の setup から：
 *   YDests.setup(ctx, { storeKey, dlId, table: 'd', rows: 35, keyCol: 'dest', costCol: 'cost', detailCol: 'detail',
 *     noun: '行先', nameLabel: '行　先', headerWords: ['行先'], fileBase: '営業活動報告書_行先の登録', example: '例：〇〇建設' })
 */
(function () {
  const BOM = '\ufeff';
  const BAD = '\ufffd';

  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    });
    kids.flat().forEach((c) => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return e;
  };
  // 経費の欄は「389*2」のような掛け算も入れられる（元の Excel の書き方）
  const costNum = (s) => {
    const t = String(s ?? '').replace(/[,，\s円¥￥]/g, '').replace(/[０-９]/g, (c) => String('０１２３４５６７８９'.indexOf(c)));
    const m = /^(\d+)(?:[*×xX](\d+))?$/.exec(t);
    return m ? Number(m[1]) * (m[2] ? Number(m[2]) : 1) : null;
  };
  const yen = (n) => (n == null ? '' : n.toLocaleString('ja-JP'));
  const fmtCost = (s) => { const n = costNum(s); return n != null && !/[*×xX]/.test(String(s)) ? yen(n) : String(s ?? '').trim(); };
  const csvCell = (s) => (/[",\r\n]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : String(s));
  // CSV を行ごとの配列に（"…" の中のカンマ・改行・"" に対応。タブ区切りも可）
  const parseCsv = (text) => {
    const out = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
      if (c === '"') q = true;
      else if (c === ',' || c === '\t') { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); out.push(row); row = []; cur = ''; }
      else if (c !== '\r') cur += c;
    }
    if (cur || row.length) { row.push(cur); out.push(row); }
    return out;
  };

  function setup({ inputs, setVal }, o) {
    const MAX = o.max || 30;
    const COLS = ['name', 'cost', 'detail'];
    const load = () => { try { const a = JSON.parse(localStorage.getItem(o.storeKey) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
    const store = (a) => { try { localStorage.setItem(o.storeKey, JSON.stringify(a)); } catch (e) { /* noop */ } };
    // 見出しの行（行先・件名など）は貼り付け・読み込みで飛ばす
    const isHeader = (cells) => { const t = String(cells[0] || '').replace(/\s|　/g, ''); return (o.headerWords || []).some((w) => t === w || t.startsWith(w + '（') || t.startsWith(w + '(')); };

    // 帳票の表の欄に出す候補（datalist）
    const refreshList = () => {
      let dl = document.getElementById(o.dlId);
      if (!dl) { dl = document.createElement('datalist'); dl.id = o.dlId; document.body.append(dl); }
      dl.innerHTML = '';
      load().filter((d) => d && d.name).forEach((d) => {
        const c = costNum(d.cost);
        dl.append(h('option', { value: d.name, label: [c != null ? yen(c) + '円' : '', d.detail || ''].filter(Boolean).join('　') }));
      });
    };

    // 表の keyCol に候補を出し、登録と同じ名前になったら経費・明細を入れる
    refreshList();
    for (let r = 1; r <= o.rows; r++) {
      const el = inputs[`${o.table}.${r}.${o.keyCol}`];
      if (!el) continue;
      el.setAttribute('list', o.dlId);
      const apply = () => {
        const d = load().find((x) => x && x.name && x.name === el.value.trim());
        if (!d) return; // 登録にないものは手入力のまま（経費・明細も手で入れる）
        const c = costNum(d.cost);
        const pairs = [[`${o.table}.${r}.${o.costCol}`, c == null ? '' : yen(c)], [`${o.table}.${r}.${o.detailCol}`, d.detail || '']];
        // 値を入れてから input を送る（費用明細の文字の大きさ合わせ fit2 が働くように）
        pairs.forEach(([k, v]) => { const t = inputs[k]; if (t && 'value' in t) { t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); } setVal(k, v); });
      };
      el.addEventListener('change', apply);
      el.addEventListener('input', (e) => { if (!e.inputType || e.inputType === 'insertReplacementText') apply(); }); // 候補から選んだとき
    }

    // ---------- 登録の小窓 ----------
    if (document.querySelector('.ed-dialog')) return;
    const list = load();
    while (list.length < MAX) list.push({ name: '', cost: '', detail: '' });
    const save = () => { store(list.filter((d) => d.name || d.cost || d.detail)); refreshList(); };
    const refs = []; // refs[i][j]：i 行目・j 列目（名前・経費・明細）の入力欄
    const tooMany = (n) => alert(`登録できるのは ${MAX} 件までです。入りきらなかった ${n} 件は登録していません。`);
    // Excel からの貼り付け：タブ・改行を含む文字列は、貼った欄から右・下へ順に入れる。見出しの行と空の行は飛ばす
    const onPaste = (i0, j0) => (e) => {
      const text = (e.clipboardData || window.clipboardData).getData('text');
      if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return; // 1つの値だけなら普通に貼り付け
      e.preventDefault();
      const lines = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((ln) => ln.split('\t'))
        .filter((cells) => cells.some((c) => c.trim()) && !isHeader(cells));
      let over = 0;
      lines.forEach((cells, k) => {
        const i = i0 + k;
        if (i >= list.length) { over++; return; }
        cells.forEach((v, c) => {
          const j = j0 + c;
          if (j >= COLS.length) return;
          const val = COLS[j] === 'cost' ? fmtCost(v) : v.trim();
          list[i][COLS[j]] = val;
          refs[i][j].value = val;
        });
      });
      save();
      if (over) tooMany(over);
    };
    const tb = h('tbody');
    list.forEach((d, i) => {
      const inp = (k, attrs) => h('input', { class: 'inp', type: 'text', value: d[k] || '', ...attrs, oninput: (e) => { d[k] = e.target.value; save(); } });
      const nameIn = inp('name', { placeholder: i === 0 ? (o.example || '') : '' });
      const costIn = inp('cost', { class: 'inp num', inputmode: 'decimal', placeholder: i === 0 ? '例：389*2' : '' });
      costIn.addEventListener('blur', () => { const n = costNum(costIn.value); if (n != null && !/[*×xX]/.test(costIn.value)) { costIn.value = yen(n); d.cost = costIn.value; save(); } });
      const detailIn = inp('detail', { placeholder: i === 0 ? '例：〇〇駅～〇〇駅（往復・路線）' : '' });
      refs[i] = [nameIn, costIn, detailIn];
      refs[i].forEach((el, j) => el.addEventListener('paste', onPaste(i, j)));
      tb.append(h('tr', null, h('td', { class: 'ed-no' }, String(i + 1)), h('td', null, nameIn), h('td', null, costIn), h('td', null, detailIn)));
    });
    const clearAll = () => {
      if (!confirm(`登録した${o.noun}をすべて消します。よろしいですか？`)) return;
      list.forEach((d, i) => COLS.forEach((k, j) => { d[k] = ''; refs[i][j].value = ''; }));
      save();
    };
    // 書き出し：CSV（UTF-8・BOM 付き、見出し「名前,経費,明細」）。Excel で開ける
    const exportCsv = () => {
      const rows = list.filter((d) => d.name || d.cost || d.detail);
      if (!rows.length) { alert(`登録された${o.noun}がありません。`); return; }
      const head = [String(o.nameLabel).replace(/\s|　/g, ''), '経費', '明細'];
      const text = BOM + [head, ...rows.map((d) => [d.name || '', d.cost || '', d.detail || ''])].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
      const t = new Date();
      const ymd = `${t.getFullYear()}${String(t.getMonth() + 1).padStart(2, '0')}${String(t.getDate()).padStart(2, '0')}`;
      const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: `${o.fileBase}_${ymd}.csv` });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    // 読み込み：今の登録を置き換える。Excel で保存し直した CSV（Shift_JIS）は、UTF-8 で文字化けしたら読み直す
    const importCsv = (file, enc = 'utf-8') => {
      const rd = new FileReader();
      rd.onload = () => {
        if (enc === 'utf-8' && String(rd.result).includes(BAD)) { importCsv(file, 'shift_jis'); return; }
        const rows = parseCsv(String(rd.result).replace(/^\ufeff/, '')).filter((r) => r.some((c) => c.trim()) && !isHeader(r));
        if (!rows.length) { alert(`読み込める${o.noun}がありませんでした（「${String(o.nameLabel).replace(/\s|　/g, '')},経費,明細」の CSV を選んでください）。`); return; }
        if (!confirm(`${rows.length} 件の${o.noun}を読み込みます。今の登録は置き換わります。よろしいですか？`)) return;
        list.forEach((d, i) => COLS.forEach((k, j) => {
          const v = rows[i] ? String(rows[i][j] ?? '').trim() : '';
          d[k] = k === 'cost' ? fmtCost(v) : v;
          refs[i][j].value = d[k];
        }));
        save();
        if (rows.length > list.length) tooMany(rows.length - list.length);
      };
      rd.readAsText(file, enc);
    };
    const fileIn = h('input', { type: 'file', accept: '.csv,text/csv,.txt', style: 'display:none', onchange: (e) => { if (e.target.files[0]) importCsv(e.target.files[0]); e.target.value = ''; } });
    const name = String(o.nameLabel).replace(/\s|　/g, '');
    const panel = h('div', { class: 'no-print ed-panel' },
      h('div', { class: 'ed-head' }, `${o.noun}の登録（印刷されません）`,
        h('span', { class: 'ed-tools' },
          h('button', { type: 'button', class: 'ed-io', title: `登録した${o.noun}を CSV ファイルに保存します（PC の入れ替え・バックアップ用。Excel でも開けます）`, onclick: exportCsv }, '書き出し（CSV）'),
          h('button', { type: 'button', class: 'ed-io', title: '書き出した CSV ファイルを読み込みます（今の登録は置き換わります）', onclick: () => fileIn.click() }, '読み込み'),
          h('button', { type: 'button', class: 'ed-clear', onclick: clearAll }, 'すべて消す'), fileIn)),
      h('div', { class: 'ed-note' }, `よく使う${o.noun}と、その経費・費用明細を登録してください。帳票の「${name}」の欄に登録した名前を入れる（候補から選ぶ）と、経費と費用明細が自動で入ります。登録にない${o.noun}も手入力できます。`,
        h('br'), '登録した内容はこのパソコンのブラウザに保存され、続けて使えます（「クリア」でも消えません）。経費は「389*2」のような掛け算でも入れられます。',
        h('br'), h('b', null, 'Excel からまとめて登録'), `：Excel で「${name}・経費・明細」の3列（何行でも）を選んでコピーし、1行目の「${name}」の欄をクリックして貼り付け（Ctrl＋V）。`,
        h('br'), h('b', null, 'PC の入れ替え・バックアップ'), '：「書き出し（CSV）」でファイルに保存し、新しい PC で「読み込み」。'),
      h('table', { class: 'grid dense ed-table' },
        h('colgroup', null, h('col', { style: 'width:6%' }), h('col', { style: 'width:28%' }), h('col', { style: 'width:14%' }), h('col')),
        h('thead', null, h('tr', null, h('th', null, 'No.'), h('th', null, o.nameLabel), h('th', null, '経　費'), h('th', null, '費用明細'))),
        tb));
    const dlg = h('dialog', { class: 'ed-dialog no-print' }, panel,
      h('div', { class: 'ed-btns' }, h('button', { type: 'button', onclick: () => dlg.close() }, '閉じる')));
    document.body.append(dlg);
    const btn = h('button', { type: 'button', class: 'tb-attach', title: `よく使う${o.noun}と、その経費・費用明細を登録します（印刷されません）`, onclick: () => dlg.showModal() }, `${o.noun}の登録`);
    const printBtn = document.querySelector('.toolbar button.primary');
    if (printBtn) printBtn.before(btn);
  }

  window.YDests = { setup, _test: { costNum, parseCsv } };
})();
