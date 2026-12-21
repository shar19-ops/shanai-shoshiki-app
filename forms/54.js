// 日報（1日・11日・21日始まりの10日分。21日始まりは月末まで最大11日）
// 元Excelは社員CDから社員一覧（社員CDシート）を引いて氏名を出すが、個人情報なので取り込まず氏名は手入力。
(function () {
  const DAYS = 11; // 21日始まりで31日まである月の最大日数
  const PER = 3;   // 1日あたりの行数
  // 開始日の選択肢：各月の1日・11日・21日だけ（2か月先〜12か月前、新しい順）。値は 'YYYY-MM-DD'
  const starts = (() => {
    const t = new Date();
    const out = [];
    for (let k = 2; k >= -12; k--) {
      const d = new Date(t.getFullYear(), t.getMonth() + k, 1);
      const y = d.getFullYear(), m = d.getMonth() + 1;
      [21, 11, 1].forEach((day) => out.push([`${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`, `${y}年 ${m}月 ${day}日`]));
    }
    return out;
  })();
  const parse = (v) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.start || '');
    return m ? { y: +m[1], mo: +m[2], s: +m[3] } : null;
  };
  // 組 g（1始まり）の日付。開始日が未選択、または月をまたぐ日は null
  const dayOf = (v, g) => {
    const p = parse(v);
    if (!p) return null;
    if (p.s < 21 && g > 10) return null; // 1日・11日始まりは10日分
    const d = new Date(p.y, p.mo - 1, p.s + g - 1);
    return d.getMonth() === p.mo - 1 ? d : null;
  };
  const groupOf = (r) => Math.floor((r - 1) / PER) + 1;
  // 所属と所属CD（2026-11-13 ユーザー指定：基幹系の部署コード。所属を選ぶと所属CDが自動で入る。並びはコードの順）
  const DEPTS = [['110', '経理部'], ['115', '情報システム部'], ['120', '工事本部'], ['121', '第一工事本部'], ['122', '第二工事本部'],
    ['125', 'RE部'], ['130', 'CAD部'], ['140', '営業本部'], ['150', '工事管理部　直営'], ['155', '工事管理部'], ['160', '設計見積部'],
    ['161', '設計部'], ['162', '見積部'], ['170', '安全品質保証部'], ['180', '購買部'], ['200', '横浜支店'], ['300', '東関東支店'],
    ['400', '北関東支店'], ['500', '大阪支店'], ['600', '仙台支店'], ['700', '名古屋支店'], ['800', '福岡支店']];
  // 件名が事業所の名前（本店・○○支店）か。内訳の件名に入れない・件名から工番を探すのに使わない（2026-12-21 ユーザー指定）
  //   「本店」「横浜支店」などで始まる件名（「本店 打合せ」なども）。現場名に「支店」を含むもの（〇〇銀行△△支店 など）は対象外
  const OFFICES = ['本店'].concat(DEPTS.map(([, n]) => n).filter((n) => /支店$/.test(n)));
  const isOffice = (s) => OFFICES.some((o) => s === o || s.startsWith(o));
  // 集計に使う行の工番：工番が空の行は、件名が同じ行（工番のある行）の工番とみなす（2026-12-21 ユーザー指定。表には書き足さない）
  const kobanOf = (v) => {
    const bySubj = {};
    for (let r = 1; r <= DAYS * PER; r++) {
      const k = String(v[`d.${r}.koban`] || '').trim(), s = String(v[`d.${r}.subject`] || '').trim();
      if (k && s && !isOffice(s) && !(s in bySubj)) bySubj[s] = k; // 本店・○○支店は現場の件名ではないので、件名から工番を探すのに使わない
    }
    const out = [];
    for (let r = 1; r <= DAYS * PER; r++) {
      const k = String(v[`d.${r}.koban`] || '').trim(), s = String(v[`d.${r}.subject`] || '').trim();
      out[r] = k || (s && bySubj[s]) || '';
    }
    return out;
  };
  // 内訳（件名ごと）の i 行目の計：表の同じ工番の行（件名で工番が分かる行も）の経費の合計。工番が空なら null（2026-12-21）
  const sumOf = (i, n, v) => {
    const kb = String(v[`uk${i}`] || '').trim();
    if (!kb) return null;
    let s = 0;
    const ko = kobanOf(v);
    for (let r = 1; r <= DAYS * PER; r++) if (ko[r] === kb) s += n(`d.${r}.cost`);
    return s;
  };
  // 工番なしの行の経費の合計（日ごとの表で工番が空・件名からも工番が分からない、経費のある行）。なければ null（2026-12-21）
  const sumNone = (n, v) => {
    let s = 0, any = false;
    const ko = kobanOf(v);
    for (let r = 1; r <= DAYS * PER; r++) if (!ko[r] && String(v[`d.${r}.cost`] || '').trim()) { s += n(`d.${r}.cost`); any = true; }
    return any ? s : null;
  };
  // 日ごとの表に出てくる工番（重複なし、出てくる順）。内訳の工番の自動入力に使う（2026-12-21）
  const kobans = (v) => {
    const out = [];
    for (let r = 1; r <= DAYS * PER; r++) { const k = String(v[`d.${r}.koban`] || '').trim(); if (k && !out.includes(k)) out.push(k); }
    return out;
  };
  const deptCdOf = (name) => (DEPTS.find(([, n]) => n === name) || [])[0] || '';
  // 期間：2026年10月21日 〜 10月31日
  const period = (v) => {
    const p = parse(v);
    if (!p) return '';
    let last = null;
    for (let g = 1; g <= DAYS; g++) { const d = dayOf(v, g); if (d) last = d; }
    return `${p.y}年${p.mo}月${p.s}日 〜 ${last.getMonth() + 1}月${last.getDate()}日`;
  };

  FORM_DEFS['54'] = {
    code: '工-02', hokan: '非管理', title: '日　報',
    selfStamp: '発行者', // 押印欄の右端（発行者）にデート印
    // 保存・PDFの名前は「日報_期間_苗字」（2026-11-13 ユーザー指定）。例：日報_2026年10月21日〜10月31日_山田
    //   苗字は氏名の欄の最初の空白まで（空白がなければ氏名全体）、氏名が空なら押した印の苗字
    fileBase: (v) => {
      const sei = String(v.name || '').trim().split(/[\s　]+/)[0] || (v._selfStamp && v._selfStamp.sei) || '';
      return ['日報', period(v), sei].filter(Boolean).join('_');
    },
    // 表題の下：開始日（各月の1日・11日・21日から選ぶ）を大きめに、その右に期間の終わりの日
    meta: [
      { label: '', key: 'start', type: 'select', options: starts, placeholder: '　　　　年　　月　　日', cls: 'big noline fixw', w: 44 },
      // 期間は開始日と同じ行に「〜 10月31日」（終わりの日だけ）。「2026年 10月 21日 〜 10月31日」と読める（内訳に工番なしの行を足して A4 1枚に収めるため。2026-12-21 ユーザー了承）
      //   保存のファイル名の期間（fileBase）はこれまでどおり period(v)
      { label: '', key: 'period', type: 'calc', align: 'left', calc: (n, v) => { const s = period(v); return s ? s.replace(/^.*〜/, '〜') : ''; }, cls: 'big noline near fixw', w: 32 },
    ],
    stamps: [{ boxes: ['承認', '確認', '確認', '発行者'] }],
    // 2026-12-07 ユーザー指定：営-01 と同じ仕組み。ツールバーの「件名の登録」で 件名（略称）・経費・費用明細 を登録し、
    //   件名（略称）の欄で選ぶと経費・費用明細を自動入力（手入力・修正可）。Excel の貼り付け・CSV の書き出し・読み込みも。共通部品 assets/dests.js
    setup: (ctx) => {
      if (window.YDests) YDests.setup(ctx, { storeKey: 'shoshiki:54:subjects', dlId: 'dl_nippo54_subjects', table: 'd', rows: DAYS * PER, keyCol: 'subject', costCol: 'cost', detailCol: 'detail',
        noun: '件名', nameLabel: '件名（略称）', headerWords: ['件名', '件名（略称）'], fileBase: '日報_件名の登録', example: '例：〇〇ビル新築' });
    },
    blocks: [
      // 区分は見出しの下に値（予定／実施）を置く
      { type: 'grid', dense: true, rowH: 7.5, rows: [ // 行の高さは通常の1.5倍
        // 所属CD：所属を選ぶと自動（一覧にない前の下書きは、前に手で入れたコードをそのまま出す）
        [{ label: '区　分', span: 3 }, { label: '所属CD', key: 'deptCdAuto', type: 'calc', align: 'left', calc: (n, v) => deptCdOf(v.dept) || v.deptCd || '', span: 11, lw: 3 },
          { label: '社員CD', key: 'empCode', span: 10, lw: 3, maxlength: 7, inputmode: 'numeric', placeholder: '7桁の数字' }],
        [{ key: 'kubun', type: 'select', options: ['予定', '実施'], default: '実施', align: 'center', span: 3 }, { label: '所　属', key: 'dept', type: 'select', options: DEPTS.map(([, n]) => n), span: 11, lw: 3 },
          { label: '氏　名', key: 'name', span: 10, lw: 3 }],
      ] },
      // 日ごとの表の行の高さ 5.3 → 5mm（件名ごとの内訳を足して A4 1枚に収めるため。2026-12-21）
      {
        type: 'table', key: 'd', rows: DAYS * PER, groupRows: PER, groupCopy: true, rowH: 5, headH: 6, dense: true,
        columns: [
          { label: '日', key: 'day', w: 3.5, grouped: true, rowCalc: (r, v) => { const d = dayOf(v, groupOf(r)); return d ? String(d.getDate()) : ''; } },
          { label: '曜', key: 'dow', w: 3.5, grouped: true, rowCalc: (r, v) => { const d = dayOf(v, groupOf(r)); return d ? '日月火水木金土'[d.getDay()] : ''; } },
          // 2026-11-13 ユーザー指定：工事番号を縮めて費用明細を広げる。入りきらない文字は小さくして表示（fit）
          { label: '工事番号', key: 'koban', w: 15, maxlength: 12, fit: true },
          { label: '件名（略称）', key: 'subject', w: 17.5, fit: true },
          { label: '行動・業務内容', key: 'work', w: 26, fit: true },
          { label: '経費', key: 'cost', w: 10.5, type: 'money' },
          { label: '費用明細', key: 'detail', w: 24, type: 'textarea', plain: true, lines: 1, fit2: true }, // 入りきらないときは2段に折り返して小さく（2026-11-13）
        ],
        // 注意書きは「計」の行の左の空き欄に（件名ごとの内訳を足して A4 1枚に収めるため。2026-12-21）
        foot: [[{ label: '※ 日付・曜日は開始日から自動。内訳は工番ごとに自動で集計', span: 4, lbl: false, cls: 'fnote' }, { label: '計' }, { sum: 'cost' }, { label: '', lbl: false }]],
      },
      // 経費の内訳（件名ごと3件＋合計。2026-12-21 ユーザー指定）
      //   工番は日ごとの表に出てくる順に自動で入る（手で入れ直せる）。工番ごとに表の同じ工番の行の経費を合計して「計」に、件名も表から自動で入れる（件名も手で直せる）
      //   その他を記入すると、交通費＝計−その他。3件の下に工番なしの行。合計の行：計は表全体の経費の計、その他は3件＋工番なしのその他の合計、交通費＝計−その他
      // 内訳の集計のしかた：画面だけに出す注意書き（印刷には出さない。2026-12-21 ユーザー指定）
      { type: 'notes', cls: 'no-print screen-note', items: [
        '内訳は日ごとの表から自動で集計します（この注意書きは印刷には出ません）。',
        '工番：表に出てくる工番を、出てくる順に 1〜3 行目へ入れます。4 つ目からは合計の行にだけ入ります（工番は手で入れ替えられます。消すと自動に戻ります）。',
        '工番が空の行：件名が工番のある行と同じなら、その工番で集計します。工番も件名からも分からない行は「（工番なし）」に入ります。',
        '件名は同じ工番の行から自動で入ります（本店・○○支店は件名に使いません。手で直せます）。その他を記入すると、交通費＝計−その他。',
        // 2026-12-21 ユーザー指定
        '本店・支店への交通費など、現場経費で精算する場合は工番を記入してください（件名が本店・○○支店だけでは工番が分からず「（工番なし）」に入ります）。',
      ] },
      { type: 'grid', dense: true, rowH: 4.9, rows: [
        [{ label: '内訳', span: 2, rs: 6 }, { label: '工　番', span: 3 }, { label: '件名（略称）', span: 5 }, { label: '交通費', span: 3 }, { label: 'その他', span: 3 }, { label: '計', span: 3 }, { label: '備　考', span: 5 }],
        ...[1, 2, 3].map((i) => [
          // 工番は表に出てくる順に自動（2026-12-21 ユーザー指定）。手で入れ直せる（消すと自動に戻る）
          { key: `uk${i}`, type: 'calc', editable: true, editText: true, align: 'center', fit: true, span: 3, calc: (n, v) => kobans(v)[i - 1] || '' },
          { key: `us${i}`, type: 'calc', align: 'left', editable: true, fit: true, span: 5,
            // 件名は同じ工番の行の件名から（本店・○○支店のような事業所の名前は飛ばす。2026-12-21 ユーザー指定）
            calc: (n, v) => { const kb = String(v[`uk${i}`] || '').trim(); if (!kb) return ''; const ko = kobanOf(v); for (let r = 1; r <= DAYS * PER; r++) { const s = String(v[`d.${r}.subject`] || '').trim(); if (ko[r] === kb && s && !isOffice(s)) return s; } return ''; } },
          { key: `ut${i}`, type: 'calc', span: 3, calc: (n, v) => { const s = sumOf(i, n, v); return s == null ? null : s - n(`uo${i}`); } },
          { key: `uo${i}`, type: 'money', span: 3 },
          { key: `ug${i}`, type: 'calc', span: 3, calc: (n, v) => sumOf(i, n, v) },
          { key: `ub${i}`, fit: true, span: 5 },
        ]),
        // 工番なし：日ごとの表で工番を書かなかった行の経費の合計（2026-12-21 ユーザー指定）。経費がなければ空
        [{ label: '（工番なし）', span: 8 }, { key: 'ut0', type: 'calc', span: 3, calc: (n, v) => { const s = sumNone(n, v); return s == null ? null : s - n('uo0'); } },
          { key: 'uo0', type: 'money', span: 3 }, { key: 'ug0', type: 'calc', span: 3, calc: (n, v) => sumNone(n, v) }, { key: 'ub0', fit: true, span: 5 }],
        // 合計（前の「内訳」の 交通費・その他 と同じ項目名）。その他は工番なしの行も足す
        [{ label: '合　計', span: 8 }, { key: 'kotsu', type: 'calc', calc: (n) => n('d.sum.cost') - (n('uo1') + n('uo2') + n('uo3') + n('uo0')), span: 3 },
          { key: 'other', type: 'calc', calc: (n) => n('uo1') + n('uo2') + n('uo3') + n('uo0'), span: 3 }, { key: 'utotal', type: 'calc', calc: (n) => n('d.sum.cost'), span: 3 }, { label: '交通費＝計−その他', span: 5, cls: 'gnote' }],
      ] },
    ],
  };
})();
