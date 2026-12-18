// 作図依頼書（共用・住戸）
// 2026-11-10：事業所・CAD欄を追加、注意書きを修正（JSONファイルをBOXの【現場→CAD】に格納 → CAD部の作図予定表アプリが取り込む）
FORM_DEFS['39'] = {
  code: '工-10', hokan: 'CAD部', title: '作図依頼書',
  selfStamp: '依頼者', // 本人欄（デート印を押す欄）
  // 保存は .json のまま（ほかの帳票は .yfmt。CAD部の作図予定表アプリが .json を取り込むため。2026-12-08）
  fileExt: 'json',
  // 保存のファイル名（PDFで保存するときの名前にも）：「作図依頼書_共用 or 専有部_現場名(件名)_発行日(yymmdd)」（2026-12-18 ユーザー指定）
  //   区分は表示名（住戸 → 専有部）。両方なら「共用・専有部」。空の項目は飛ばす。発行日が空なら今日の日付
  //   作図予定表アプリは名前に関係なく .json を取り込むので、名前を変えても取り込める
  fileBase: (v) => {
    const kb = Array.isArray(v.kubun) ? v.kubun : (v.kubun ? [v.kubun] : []);
    const kubun = ['共用', '住戸'].filter((o) => kb.includes(o)).map((o) => (o === '住戸' ? '専有部' : o)).join('・');
    const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(v.date || '');
    const now = new Date();
    const p2 = (x) => String(x).padStart(2, '0');
    const ymd = d ? d[1].slice(2) + d[2] + d[3] : p2(now.getFullYear() % 100) + p2(now.getMonth() + 1) + p2(now.getDate());
    return ['作図依頼書', kubun, v.subject, ymd].map((s) => String(s || '').trim()).filter(Boolean).join('_');
  },
  meta: [
    // 区分の表示は 住戸 → 専有部（2026-12-16 ユーザー指定）。値は '住戸' のまま（作図予定表アプリが '住戸' で取り込むため・保存済みの JSON もそのまま開ける）
    { label: '区分', key: 'kubun', type: 'checks', options: ['共用', '住戸'], labels: ['共用', '専有部'], w: 34 },
    { label: '発行日', key: 'date', type: 'date' },
  ],
  stamps: [{ boxes: ['承認\n工事本部長\nRE部長', '支店長', '確認\n工事長\n工事部長', '依頼者'] }],
  blocks: [
    { type: 'notes', items: [
      '【注意事項】　1　期限ごとに1枚ずつ『作図依頼書』を作成すること。　2　CAD部は『作図依頼書』を受け取ってから作図を開始する。',
      '3　作図を依頼した際は CAD部まで必ず連絡し、ここで保存したJSONファイル（上の「ファイルに保存」）を BOX内の「ＣＡＤ部\\【受渡しフォルダ】\\【現場→CAD】」の下の、共用は「[共用]\\♪作図依頼書(共用)」、専有部は「[住戸]\\【作図依頼書】\\回送前の受領」に格納すること。',
    ] },
    { type: 'grid', rows: [
      [{ label: '事業所', key: 'officeCd', type: 'select', options: LISTS.officeCodes, span: 6, lw: 2 }, { label: '工　番', key: 'koban', span: 6, lw: 2 }, { label: '件　名', key: 'subject', span: 12, lw: 2 }],
      [{ label: '担当者', key: 'person', span: 8 }, { label: 'TEL', key: 'tel', type: 'tel', span: 7, lw: 2 }, { label: '完成希望日', key: 'kibo', type: 'date', span: 9 }],
      [{ label: '施　主', key: 'seshu', span: 12 }, { label: '建築会社', key: 'kensetsu', span: 12 }],
    ] },
    { type: 'grid', rows: [
      [{ label: '依頼種別', span: 6, lw: 6 }, { label: '図面種別', span: 10, lw: 10 }, { label: 'CAD', span: 4, lw: 4 }, { label: '枚数', span: 4, lw: 4 }],
      [{ key: 'irai', type: 'radio', options: ['新規', '修正'], span: 6 }, { key: 'zumen', type: 'checks', options: ['総合図', '施工図', '竣工図'], span: 10 },
        { key: 'cad', type: 'select', options: ['T-fas', 'Rebro', 'CADEWA', 'その他'], align: 'center', span: 4 }, { key: 'maisu', type: 'number', unit: '枚', span: 4 }],
    ] },
    // fitBox：長文で欄に入りきらないときは文字を自動で小さくする（2026-12-18 ユーザー指定）
    { type: 'free', label: '工事部依頼内容　［使用データ、作成方法、要望事項］', key: 'naiyo', lines: 12, grow: true, fitBox: true },
    { type: 'free', label: '打合せ欄', key: 'uchiawase', lines: 9, fitBox: true },
  ],
};
