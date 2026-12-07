// 営業活動報告書（行先・経費）— 1週間ごとに回送
// 2026-12-07 ユーザー指定（営業から改修要望。実際に使っている Excel「【営業活動報告書】 のコピー.xlsx」を参考）：
//   ・1日分を5行に（7日 × 5行 = 35行）
//   ・行先を印刷しない表（行先の登録）に各自登録し、行先の欄で選ぶと経費と費用明細が自動で入る。手入力もできる
//   登録した行先はこのパソコンのブラウザに保存（帳票の下書きとは別。クリアしても消えない。週をまたいで使う）
//   ※ 登録の中身（駅名・運賃など）は個人のデータなので、このリポジトリには入れない
(function () {
  const DOW = ['月', '火', '水', '木', '金', '土', '日'];
  const PER = 5;          // 1日あたりの行数
  const DAYS = 7;
  const ROWS = DAYS * PER;
  const groupOf = (r) => Math.floor((r - 1) / PER) + 1;
  // 表の経費の合計（交通費として内訳に入る）
  const costSum = (n) => { let s = 0; for (let r = 1; r <= ROWS; r++) s += n(`d.${r}.cost`); return s; };
  // 週の開始日から g 日目（1始まり）の日付。未入力なら null
  const dayOf = (v, g) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.week || '')) return null;
    const d = new Date(v.week + 'T00:00'); d.setDate(d.getDate() + g - 1); return d;
  };

  // ---------- 行先の登録（印刷しない。このパソコンのブラウザに保存） ----------
  const DEST_KEY = 'shoshiki:01:dests';
  const DEST_ROWS = 30;
  const loadDests = () => {
    try { const a = JSON.parse(localStorage.getItem(DEST_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  };
  const saveDests = (a) => { try { localStorage.setItem(DEST_KEY, JSON.stringify(a)); } catch (e) { /* noop */ } };
  // 経費の欄は「389*2」のような掛け算も入れられる（元の Excel の書き方）
  const costNum = (s) => {
    const t = String(s ?? '').replace(/[,，\s円¥￥]/g, '').replace(/[０-９]/g, (c) => String('０１２３４５６７８９'.indexOf(c)));
    const m = /^(\d+)(?:[*×xX](\d+))?$/.exec(t);
    return m ? Number(m[1]) * (m[2] ? Number(m[2]) : 1) : null;
  };
  const yen = (n) => (n == null ? '' : n.toLocaleString('ja-JP'));
  const DL_ID = 'dl_eigyo01_dests';
  const refreshList = () => {
    let dl = document.getElementById(DL_ID);
    if (!dl) { dl = document.createElement('datalist'); dl.id = DL_ID; document.body.append(dl); }
    dl.innerHTML = '';
    loadDests().filter((d) => d && d.name).forEach((d) => {
      const o = document.createElement('option');
      o.value = d.name;
      o.label = [d.cost !== '' && costNum(d.cost) != null ? yen(costNum(d.cost)) + '円' : '', d.detail || ''].filter(Boolean).join('　');
      dl.append(o);
    });
  };

  // 行先の欄に、登録した行先を候補として出し、選ぶ（登録と同じ名前になる）と経費・費用明細を入れる
  function bindDests({ inputs, setVal }) {
    refreshList();
    for (let r = 1; r <= ROWS; r++) {
      const el = inputs[`d.${r}.dest`];
      if (!el) continue;
      el.setAttribute('list', DL_ID);
      const apply = () => {
        const d = loadDests().find((x) => x && x.name && x.name === el.value.trim());
        if (!d) return; // 登録にない行先は手入力のまま（経費・明細も手で入れる）
        const c = costNum(d.cost);
        const pairs = [[`d.${r}.cost`, c == null ? '' : yen(c)], [`d.${r}.detail`, d.detail || '']];
        // 値を入れてから input を送る（費用明細の文字の大きさ合わせ fit2 が働くように）
        pairs.forEach(([k, v]) => { const t = inputs[k]; if (t && 'value' in t) { t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); } setVal(k, v); });
      };
      el.addEventListener('change', apply);
      el.addEventListener('input', (e) => { if (!e.inputType || e.inputType === 'insertReplacementText') apply(); }); // 候補から選んだとき
    }
  }

  // 小さな要素作成（setup では app.js の h を受け取らないので）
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
  // 行先の登録の表（印刷しない。元の Excel の「印刷範囲の外の表」にあたる）。小窓（dialog）の中に置く
  const destPanel = () => {
    const list = loadDests();
    while (list.length < DEST_ROWS) list.push({ name: '', cost: '', detail: '' });
    const save = () => { saveDests(list.filter((d) => d.name || d.cost || d.detail)); refreshList(); };
    const COLS = ['name', 'cost', 'detail'];
    const refs = []; // refs[i][j]：i 行目・j 列目（行先・経費・明細）の入力欄
    const fmtCost = (s) => { const n = costNum(s); return n != null && !/[*×xX]/.test(String(s)) ? yen(n) : String(s ?? '').trim(); };
    // Excel からの貼り付け（2026-12-07 ユーザー指定）：タブ・改行を含む文字列は、貼った欄から右・下へ順に入れる
    //   元の Excel の「行先・経費・明細」の3列をそのままコピーして貼れる。見出しの行（行先・経費…）と空の行は飛ばす
    const onPaste = (i0, j0) => (e) => {
      const text = (e.clipboardData || window.clipboardData).getData('text');
      if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return; // 1つの値だけなら普通に貼り付け
      e.preventDefault();
      const lines = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n')
        .map((ln) => ln.split('\t'))
        .filter((cells) => cells.some((c) => c.trim()) && !(cells[0] || '').trim().match(/^行\s*先$/));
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
      if (over) alert(`登録できるのは ${DEST_ROWS} 件までです。入りきらなかった ${over} 行は登録していません。`);
    };
    const tb = h('tbody');
    list.forEach((d, i) => {
      const inp = (k, attrs) => h('input', { class: 'inp', type: 'text', value: d[k] || '', ...attrs,
        oninput: (e) => { d[k] = e.target.value; save(); } });
      const costIn = inp('cost', { class: 'inp num', inputmode: 'decimal', placeholder: i === 0 ? '例：389*2' : '' });
      costIn.addEventListener('blur', () => { const n = costNum(costIn.value); if (n != null && !/[*×xX]/.test(costIn.value)) { costIn.value = yen(n); d.cost = costIn.value; save(); } });
      const nameIn = inp('name', { placeholder: i === 0 ? '例：〇〇建設' : '' });
      const detailIn = inp('detail', { placeholder: i === 0 ? '例：〇〇駅～〇〇駅（往復・路線）' : '' });
      refs[i] = [nameIn, costIn, detailIn];
      refs[i].forEach((el, j) => el.addEventListener('paste', onPaste(i, j)));
      tb.append(h('tr', null,
        h('td', { class: 'ed-no' }, String(i + 1)),
        h('td', null, nameIn), h('td', null, costIn), h('td', null, detailIn)));
    });
    // すべて消す（貼り直す前など）
    const clearAll = () => {
      if (!confirm('登録した行先をすべて消します。よろしいですか？')) return;
      list.forEach((d, i) => { COLS.forEach((k, j) => { d[k] = ''; refs[i][j].value = ''; }); });
      save();
    };
    // 書き出し・読み込み（2026-12-07 ユーザー指定：PC の入れ替えやバックアップ用）
    //   CSV（UTF-8・BOM 付き、見出し「行先,経費,明細」）。Excel で開ける。読み込みは今の登録を置き換える
    const csvCell = (s) => (/[",\r\n]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : String(s));
    const exportCsv = () => {
      const rows = list.filter((d) => d.name || d.cost || d.detail);
      if (!rows.length) { alert('登録された行先がありません。'); return; }
      const text = '﻿' + [['行先', '経費', '明細'], ...rows.map((d) => [d.name || '', d.cost || '', d.detail || ''])]
        .map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
      const t = new Date();
      const ymd = `${t.getFullYear()}${String(t.getMonth() + 1).padStart(2, '0')}${String(t.getDate()).padStart(2, '0')}`;
      const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: `営業活動報告書_行先の登録_${ymd}.csv` });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    // CSV を行ごとの配列に（"…" の中のカンマ・改行・"" に対応）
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
    // Excel で開いて保存し直した CSV は Shift_JIS になる → UTF-8 で読んで文字化け（�）があれば Shift_JIS で読み直す
    const importCsv = (file, enc = 'utf-8') => {
      const rd = new FileReader();
      rd.onload = () => {
        if (enc === 'utf-8' && String(rd.result).includes('�')) { importCsv(file, 'shift_jis'); return; }
        const rows = parseCsv(String(rd.result).replace(/^﻿/, ''))
          .filter((r) => r.some((c) => c.trim()) && !(r[0] || '').trim().match(/^行\s*先$/));
        if (!rows.length) { alert('読み込める行先がありませんでした（「行先,経費,明細」の CSV を選んでください）。'); return; }
        if (!confirm(`${rows.length} 件の行先を読み込みます。今の登録は置き換わります。よろしいですか？`)) return;
        list.forEach((d, i) => COLS.forEach((k, j) => {
          const v = rows[i] ? String(rows[i][j] ?? '').trim() : '';
          d[k] = k === 'cost' ? fmtCost(v) : v;
          refs[i][j].value = d[k];
        }));
        save();
        if (rows.length > list.length) alert(`登録できるのは ${DEST_ROWS} 件までです。入りきらなかった ${rows.length - list.length} 件は読み込んでいません。`);
      };
      rd.readAsText(file, enc);
    };
    const fileIn = h('input', { type: 'file', accept: '.csv,text/csv,.txt', style: 'display:none', onchange: (e) => { if (e.target.files[0]) importCsv(e.target.files[0]); e.target.value = ''; } });
    return h('div', { class: 'no-print ed-panel' },
      h('div', { class: 'ed-head' }, '行先の登録（印刷されません）',
        h('span', { class: 'ed-tools' },
          h('button', { type: 'button', class: 'ed-io', title: '登録した行先を CSV ファイルに保存します（PC の入れ替え・バックアップ用。Excel でも開けます）', onclick: exportCsv }, '書き出し（CSV）'),
          h('button', { type: 'button', class: 'ed-io', title: '書き出した CSV ファイルを読み込みます（今の登録は置き換わります）', onclick: () => fileIn.click() }, '読み込み'),
          h('button', { type: 'button', class: 'ed-clear', onclick: clearAll }, 'すべて消す'), fileIn)),
      h('div', { class: 'ed-note' }, 'よく行く行先と、その経費・費用明細を登録してください。帳票の「行先」の欄に登録した名前を入れる（候補から選ぶ）と、経費と費用明細が自動で入ります。登録にない行先も手入力できます。',
        h('br'), '登録した内容はこのパソコンのブラウザに保存され、週をまたいで使えます（「クリア」でも消えません）。経費は「389*2」のような掛け算でも入れられます。',
        h('br'), h('b', null, 'Excel からまとめて登録'), '：Excel で「行先・経費・明細」の3列（何行でも）を選んでコピーし、1行目の「行先」の欄をクリックして貼り付け（Ctrl＋V）。',
        h('br'), h('b', null, 'PC の入れ替え・バックアップ'), '：「書き出し（CSV）」でファイルに保存し、新しい PC で「読み込み」。'),
      h('table', { class: 'grid dense ed-table' },
        h('colgroup', null, h('col', { style: 'width:6%' }), h('col', { style: 'width:28%' }), h('col', { style: 'width:14%' }), h('col')),
        h('thead', null, h('tr', null, h('th', null, 'No.'), h('th', null, '行　先'), h('th', null, '経　費'), h('th', null, '費用明細'))),
        tb));
  };

  // 前の作り（1日1行、表のキー days.1〜7）で保存した下書き・ファイルは、各日の1行目（d.1・d.6…）に引き継ぐ
  const migrate = { type: 'custom', render: ({ h, values, setVal }) => {
    const old = Object.keys(values).filter((k) => /^days\.\d+\./.test(k));
    if (old.length && !Object.keys(values).some((k) => /^d\.\d+\./.test(k))) {
      old.forEach((k) => {
        const m = /^days\.(\d+)\.(.+)$/.exec(k);
        if (+m[1] >= 1 && +m[1] <= DAYS) values[`d.${(+m[1] - 1) * PER + 1}.${m[2]}`] = values[k];
        delete values[k];
      });
      setTimeout(() => setVal('_v01', '2'), 0); // 置き換えた内容を保存
    }
    return h('div', { style: 'display:none' });
  } };

  FORM_DEFS['01'] = {
    code: '営-01', hokan: '非管理', title: '営業活動報告書', subtitle: '（行先・経費）',
    selfStamp: '発行', // 本人欄（デート印を押す欄）
    // 行先の登録は、ツールバーの「行先の登録」ボタンで開く小窓（dialog）に置く
    //   画面の下に縦長の表を置くと、印刷では隠していても白紙の2ページ目が出た（2026-12-07）→ 小窓なら紙面に影響しない
    setup: (ctx) => {
      bindDests(ctx);
      if (document.querySelector('.ed-dialog')) return;
      const dlg = h('dialog', { class: 'ed-dialog no-print' }, destPanel(),
        h('div', { class: 'ed-btns' }, h('button', { type: 'button', onclick: () => dlg.close() }, '閉じる')));
      document.body.append(dlg);
      const btn = h('button', { type: 'button', class: 'tb-attach', title: 'よく行く行先と、その経費・費用明細を登録します（印刷されません）', onclick: () => dlg.showModal() }, '行先の登録');
      const printBtn = document.querySelector('.toolbar button.primary');
      if (printBtn) printBtn.before(btn);
    },
    meta: [
      { label: '週の開始日（月）', key: 'week', type: 'date' },
      { label: '氏名', key: 'name', w: 40 },
    ],
    stamps: [{ boxes: ['承認', '経理部長', '本部長', '部店長', '発行'] }],
    blocks: [
      migrate,
      {
        type: 'table', key: 'd', rows: ROWS, groupRows: PER, groupCopy: true, rowH: 5.3, headH: 6, dense: true,
        columns: [
          // 月日は週の開始日から自動記入（未入力なら空欄）。曜日は日付があれば実際の曜日、なければ月〜日。1日分（5行）をまとめて表示
          { label: '月日', key: 'md', w: 7, grouped: true, rowCalc: (r, v) => { const d = dayOf(v, groupOf(r)); return d ? `${d.getMonth() + 1}/${d.getDate()}` : ''; } },
          { label: '曜', key: 'dow', w: 4, grouped: true, rowCalc: (r, v) => { const d = dayOf(v, groupOf(r)); return d ? '日月火水木金土'[d.getDay()] : DOW[groupOf(r) - 1]; } },
          { label: '行　先', key: 'dest', w: 18, fit: true },
          { label: '実施報告', key: 'report', w: 35, fit: true },
          // 2026-12-07 ユーザー指定：経費は 10,000 円台まで入る幅にして、そのぶん費用明細を広く。入りきらない金額は文字を小さく（fit）
          { label: '経費', key: 'cost', w: 7.5, type: 'money', fit: true },
          { label: '費用明細', key: 'detail', w: 28.5, type: 'textarea', plain: true, lines: 1, fit2: true }, // 入りきらないときは2段に折り返して小さく
        ],
        // 合計 ＝ 交通費（経費の合計）＋ その他（元の Excel と同じ。2026-12-07 ユーザー指定）
        foot: [[{ label: '合　計', span: 4 }, { key: 'total', type: 'calc', fit: true, calc: (n) => costSum(n) + n('other') }, { label: '', lbl: false }]],
      },
      { type: 'row', items: [
        { type: 'notes', items: ['※ 1週間ごとに回送すること。', '※ 月日・曜日は、週の開始日から自動で入ります。',
          '※ 交通費は、経費の合計が自動で入ります。電話代など経費の欄に入れない費用は、内訳の「その他」に記入してください（合計に含まれます）。'] },
        { type: 'grid', w: 45, rows: [
          // 交通費は経費の合計（自動）。その他は手入力
          [{ label: '内訳', span: 4, rs: 2 }, { label: '交通費', key: 'kotsu', type: 'calc', calc: (n) => costSum(n), unit: '円', span: 20, lw: 6 }],
          [{ label: 'その他', key: 'other', type: 'money', unit: '円', span: 20, lw: 6 }],
        ] },
      ] },
    ],
  };
})();
