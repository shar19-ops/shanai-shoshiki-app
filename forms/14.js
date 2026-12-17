// 工料発注承認メモ（A4横）と、その縦の版（id '14v'。中身は同じ、内訳明細は左右2段をやめて14行の1つの表）
(function () {
  // 区分データ（元Excelの「区分データ」シート）
  const KUBUN = [
    ['A00', '電線'], ['B00', '電線管'], ['E00', '配線器具'], ['F01', 'レースウエー・モール'], ['F02', 'ケーブルラック'],
    ['F03', 'フロアーダクト'], ['F04', '架空地中線材'], ['F05', 'ハンドホール'], ['F06', '変電設備用資材'], ['F07', '避雷針用資材'],
    ['F09', 'コンクリート材'], ['F10', '耐火処理材'], ['F20', '機器取付用木板'], ['F4X', 'ハンドホール'], ['F50', '材料費'],
    ['FXX', '仮設足場費'], ['G00', '電線管用付属品'], ['H00', '位置ボックス'], ['H01', 'プルボックス'], ['K02', '掘削費'],
    ['K10', 'ケーブル整端費'], ['K16', '高所作業足場費'], ['K18', 'ＡＬＣ開口費'], ['K31', 'Ｄ式管理費'], ['K50', '工料'],
    ['K51', '住戸工料'], ['K55', '土工費'], ['K60', '雑工事費'], ['KXX', 'コンクリート舗装費'], ['L00', '場内運搬費'], // 土工費は K53 → K55（2026-11-26 ユーザー指定）
    ['L01', '重量物運搬費'], ['L03', 'バスダクト運搬費'], ['M00', '消耗費'], ['M01', '雑材料'], ['M02', '予備線・接地材'],
    ['O00', '現場経費'], ['O16', '先行工事費'], ['O17', '予備費'], ['O6Y', '労務予備費'], ['O7Y', '検査予備費'],
    ['S00', '接地工事材料'], ['T00', '塗装費'], ['U00', '仮枠材'], ['U01', '天井切込補強費'], ['U03', '天井切込費'],
  ];
  const kubunName = (code) => (KUBUN.find((k) => k[0] === String(code || '').trim().toUpperCase()) || [])[1] || '';
  // 区分を入れたら区分名を自動で入れる。区分名が空か、前の区分の名前のままのときだけ（手で直した区分名は残す）
  function bindKubun({ inputs, setVal }) {
    Object.keys(inputs).filter((k) => /\.kubun$/.test(k)).forEach((k) => {
      const nk = k.replace(/kubun$/, 'name'), ki = inputs[k], ni = inputs[nk];
      if (!ki || !ni) return;
      let prev = ki.value;
      if (!ni.value && kubunName(prev)) { ni.value = kubunName(prev); setVal(nk, ni.value); } // 区分だけ入っている下書き
      const upd = () => {
        const nm = kubunName(ki.value), was = kubunName(prev);
        if (nm && ki.value !== ki.value.trim().toUpperCase()) { ki.value = ki.value.trim().toUpperCase(); setVal(k, ki.value); } // k50 → K50
        if (nm && (!ni.value || ni.value === was)) { ni.value = nm; setVal(nk, nm); ni.dispatchEvent(new Event('blur')); }
        else if (!nm && was && ni.value === was) { ni.value = ''; setVal(nk, ''); }
        prev = ki.value;
      };
      ki.addEventListener('input', upd);
      ki.addEventListener('change', upd);
    });
  }
  const ROWS = 7;
  const detail = (key, start, rows = ROWS) => ({
    type: 'table', key, rows, rowNoStart: start, rowH: 7.5,
    columns: [
      { label: '№', key: 'no', w: 8, rowNo: true },
      // 区分・区分名は自由に入力できる（2026-11-26 ユーザー指定。前は選択と自動表示）。
      //   区分は候補の一覧からも選べ、一覧にあるコードを入れると区分名が自動で入る（区分名は書き換え可）。前に保存した K53 は K55 に
      { label: '区分', key: 'kubun', w: 16, align: 'center', suggest: KUBUN, migrate: { K53: 'K55' } },
      { label: '区分名', key: 'name', w: 30, align: 'left' },
      { label: '実行額', key: 'jikko', w: 23, type: 'money' },
      { label: '発注額', key: 'hachu', w: 23, type: 'money' },
    ],
  });
  const sumBoth = (k) => (n) => {
    let s = 0;
    for (let r = 1; r <= ROWS * 2; r++) s += n(`a.${r}.${k}`) + (r <= ROWS ? n(`b.${r}.${k}`) : 0); // 縦の版は a の14行
    return s;
  };
  // 消費税 ＝ 電気工事（発注額の合計）× 税率（taxRate、％）
  const taxOf = (n) => Math.floor(sumBoth('hachu')(n) * n('taxRate') / 100);
  // 代表区分：K50 があれば K50、無ければ1行目の区分
  const daihyo = (n, v) => {
    const codes = [];
    for (let r = 1; r <= ROWS * 2; r++) codes.push(v[`a.${r}.kubun`], r <= ROWS ? v[`b.${r}.kubun`] : undefined);
    return codes.includes('K50') ? 'K50' : (v['a.1.kubun'] || '');
  };

  const FOOT = [[
    { label: '合　計', span: 3 },
    { key: 'sumJ', type: 'calc', calc: sumBoth('jikko') },
    { key: 'sumH', type: 'calc', calc: sumBoth('hachu') },
  ]];

  // desknet's NEO の申請書へ送る（2026-12-17 試作、背景版。desknet の背景は縦の版）。左が Y-Format のキー、右が desknet の部品名
  // 自動計算の欄（代表区分・電気工事・消費税・注文金額・内訳 手形・合計）は desknet で計算するので送らない
  // 内訳明細は desknet では 1〜14 行目の欄（区分1・区分名1・実行額1・発注額1 …）。横の版は a の7行が 1〜7、b の7行が 8〜14
  const desknetOf = (portrait) => {
    const fields = {
      date: '発行日', orderNo: '注文番号', officeCd: '事業所', koban: '工番', subject: '件名', vendorCd: '発注先CD', vendor: '発注先名',
      kFrom: '見積書工期（開始）', kTo: '見積書工期（終了）', invoice: 'インボイス登録番号', rosai: '労災保険', hoshiki: '発注方式',
      yuwa: '雄和会費', site: 'サイト', taxRate: '消費税率', cash: '内訳（現金）', fukuri: '法定福利費',
    };
    const money = (v) => String(v).replace(/[,，￥¥円\s]/g, ''); // 表の金額はカンマを外して送る
    const convert = {
      // 事業所：Y-Format は 100 などのコード、desknet のプルダウンは「100 本店」
      officeCd: (v) => (LISTS.officeCodes.find((o) => o[0] === v) || [v, v])[1],
    };
    for (let r = 1; r <= ROWS * 2; r++) {
      const pre = portrait || r <= ROWS ? `a.${r}.` : `b.${r - ROWS}.`;
      fields[pre + 'kubun'] = '区分' + r; fields[pre + 'name'] = '区分名' + r;
      fields[pre + 'jikko'] = '実行額' + r; fields[pre + 'hachu'] = '発注額' + r;
      convert[pre + 'jikko'] = money; convert[pre + 'hachu'] = money;
    }
    return { form: '工-11 工料発注承認メモ（背景版・試作）', fid: 29, fields, convert };
  };

  const make = (id, portrait) => {
  FORM_DEFS[id] = {
    code: '工-11', hokan: '非管理', title: '工料発注承認メモ', orientation: portrait ? 'portrait' : 'landscape',
    tbNote: portrait ? '' : '【旧版】', // 画面の上部だけに出す（印刷には出ない）。2026-11-17 縦を正規版、横を旧版に（ユーザー指定）
    selfStamp: '発行者', // 本人欄（デート印を押す欄）
    setup: bindKubun,
    desknet: desknetOf(portrait), // desknet へ送る（2026-12-17 試作、背景版の申請書 fid 29）
    meta: [
      { label: '発行日', key: 'date', type: 'date' },
      { label: '注文番号 ※2', key: 'orderNo', w: 40, right: true }, // 発行日と同じ行で押印欄側に寄せる
    ],
    stamps: [{ boxes: ['承認', '確認', '確認', '確認', '発行者'] }],
    blocks: [
      // 1項目＝6列（ラベル3列＋入力3列）を基本単位にそろえる。件名・発注先名・工期は幅広
      { type: 'grid', lw: 3, rows: [
        // 工番は12桁まで（入りきらなければ文字を小さく）。件名は30文字まで、長いときは小さく、それでも入らなければ2段に（2026-11-24 ユーザー指定）
        [{ label: '事業所', key: 'officeCd', type: 'select', options: LISTS.officeCodes, span: 6 }, { label: '工　番', key: 'koban', maxlength: 12, fit: true, span: 6 },
          { label: '件　名', key: 'subject', type: 'textarea', plain: true, lines: 1, fit2: true, maxlength: 30, placeholder: '30文字以内', span: 12 }],
        [{ label: '発注先CD', key: 'vendorCd', span: 6 }, { label: '発注先名', key: 'vendor', span: 18 }],
        // 縦は幅が狭いので、工期とインボイス登録番号を1行に、残りの4項目を2行に組み替える
        ...(portrait ? [
          [{ label: '見積書工期', key: 'kFrom', key2: 'kTo', type: 'daterange', span: 13 },
            { label: 'インボイス登録番号', key: 'invoice', prefix: 'T', placeholder: '13桁', maxlength: 13, lw: 5, span: 11 }],
          [{ label: '労災保険', key: 'rosai', type: 'select', options: ['0:発注者加入', '1:受注者加入', '2:なし'], span: 8 },
            { label: '発注方式', key: 'hoshiki', type: 'select', options: ['A', 'B', 'C', 'D', 'E'], align: 'center', span: 8 },
            { label: '雄和会費', key: 'yuwa', type: 'select', options: ['0:徴収', '1:免除'], span: 8 }],
          [{ label: '代表区分 ※1', key: 'daihyo', type: 'calc', align: 'center', calc: daihyo, span: 8 },
            { label: 'サイト', key: 'site', type: 'select', options: ['60', '30'], unit: '日（通常60日）', span: 16 }],
        ] : [
          [{ label: '労災保険', key: 'rosai', type: 'select', options: ['0:発注者加入', '1:受注者加入', '2:なし'], span: 6 },
            { label: '見積書工期', key: 'kFrom', key2: 'kTo', type: 'daterange', span: 12 },
            { label: 'インボイス登録番号', key: 'invoice', prefix: 'T', placeholder: '13桁', maxlength: 13, span: 6 }],
          [{ label: '発注方式', key: 'hoshiki', type: 'select', options: ['A', 'B', 'C', 'D', 'E'], align: 'center', span: 6 },
            { label: '雄和会費', key: 'yuwa', type: 'select', options: ['0:徴収', '1:免除'], span: 6 },
            { label: '代表区分 ※1', key: 'daihyo', type: 'calc', align: 'center', calc: daihyo, span: 6 },
            { label: 'サイト', key: 'site', type: 'select', options: ['60', '30'], unit: '日（通常60日）', span: 6 }],
        ]),
      ] },
      // 金額の欄は別の表にして入力欄を広くとる（1項目＝ラベル3列＋入力5列）
      { type: 'grid', lw: 3, rows: [
        [{ label: '電気工事', key: 'denki', type: 'calc', calc: sumBoth('hachu'), unit: '円', span: 8 },
          // 消費税は般-29と同じ仕組み：見出しの中で税率を指定（初期値10％）、1円未満切り捨て
          { label: '消費税', labelField: { key: 'taxRate', type: 'number', default: '10', unit2: '％' }, key: 'tax', type: 'calc', calc: taxOf, unit: '円', span: 8 },
          { label: '注文金額', key: 'total', type: 'calc', calc: (n) => sumBoth('hachu')(n) + taxOf(n), unit: '円', span: 8 }],
        [{ label: '内訳　現金', key: 'cash', type: 'money', unit: '円', span: 8 },
          { label: '内訳　手形', key: 'tegata', type: 'calc', unit: '円', span: 8, calc: (n, v) => (v.cash ? sumBoth('hachu')(n) - n('cash') : '') },
          { label: '法定福利費', key: 'fukuri', type: 'money', unit: '円', span: 8 }],
      ] },
      // 内訳明細：横は7行ずつ左右2段、縦は14行の1つの表（ユーザー指定）
      // 縦は余白があるので行を少し高く
      portrait ? { ...detail('a', 1, ROWS * 2), rowH: 8.5, title: '内訳明細', foot: FOOT } : { type: 'row', gap: 3, items: [
        { ...detail('a', 1), title: '内訳明細' },
        { ...detail('b', 8), title: '　', foot: FOOT },
      ] },
      { type: 'notes', items: [
        '※1　代表区分は「K50」があるときは「K50」を使用し、なければ内訳明細より1区分選択する。（自動表示）',
        '※2　注文番号は、増減処理を行うときのみ発行者が記入すること。',
      ] },
    ],
  };
  };
  make('14', false);
  make('14v', true);
})();
