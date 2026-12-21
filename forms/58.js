// 総-05 代表者印（本店長）・会社印使用届（2026-12-04 新規追加。元Excel：代表者印（本店長）、会社印使用届（支店用）.xlsx）
// 総-04（社長用）と同じ作りで A4 縦・Y-Format の書式。違い：押印欄に本店長の欄がない（承認印だけ）、印鑑は本店長印・会社印
// 押印欄は右上：承認印｜発行者（支店長印・部・課長・発行者）。右端の発行者にデート印
// 元の下部にあった総務部の欄（部長・処理・受付）は表の下（bottomStamps）
FORM_DEFS['58'] = {
  // 帳票名は「本店長（本店印）使用届」（2026-12-21 ユーザー指定。前は「代表者印（本店長）・会社印使用届」）
  code: '総-05', hokan: '発行部署', // フッターの保管部署は「発行部署」（原本は発行部署で保管。2026-12-21 ユーザー指定。前は総務部）
  title: '本店長（本店印）使用届',
  selfStamp: '発行者', // 本人欄（デート印を押す欄）
  // 保存のファイル名（PDFで保存するときの名前にも）：「本店長印_提出日(yymmdd)_提出先_件名_書類名」。空の項目は飛ばす（2026-12-09 ユーザー指定）
  fileBase: (v) => {
    const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(v.date || '');
    const ymd = d ? d[1].slice(2) + d[2] + d[3] : '';
    const shorui = String(v.shorui || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean).join('・');
    return ['本店長印', ymd, v.teishutsu, v.subject, shorui].map((s) => String(s || '').trim()).filter(Boolean).join('_');
  },
  // 提出日の下に事業所（本店・各支店から選ぶ。本店は 2026-12-09 追加）と発行者（2026-12-08 ユーザー指定。総-04 と同じ）
  meta: [
    // 3つの入力欄は同じ幅（fixw）にして、左右の端をそろえる
    { label: '提出日', key: 'date', type: 'date', w: 40, cls: 'fixw' },
    // 事業所・発行者は押印欄の下（under。2026-12-21 ユーザー指定）
    // 事業所は1つ目で本店・支店を選び、本店のときだけ2つ目で部署を選ぶ（sub.showIf）
    { label: '事業所', key: 'office', type: 'select', options: ['本店', '横浜支店', '東関東支店', '北関東支店', '大阪支店', '仙台支店', '名古屋支店'], w: 28, cls: 'fixw', under: true,
      sub: [{ key: 'dept', type: 'select', options: ['営業本部', '第1工事本部', '第2工事本部', 'RE部', '経理部', '見積部', '設計部', 'CAD部', '情報システム部', '安全品質保証部', '購買部', '総務部'], w: 38, showIf: { key: 'office', is: '本店' } }] },
    // 見出しは「発行者」（事業所と同じ3文字で入力欄の位置をそろえる。2026-12-08 ユーザー指定）
    { label: '発行者', key: 'issuer', w: 68, cls: 'fixw', under: true },
  ],
  stamps: [
    { boxes: ['承認印'] },
    // 支店長印 → 確認（押印部に本部長・支店長・RE部長を薄く）、部・課長 → 確認（2026-12-21 ユーザー指定）
    { label: '発行者', boxes: ['確認\n本部長\n支店長\nRE部長', '確認', '発行者'] },
  ],
  // 総務部の欄は取扱者の1マスだけ（2026-12-21 ユーザー指定。前は部長・処理・受付）
  bottomStamps: [{ label: '総務部', boxes: ['取扱者'] }],
  blocks: [
    // 宛先は大きく太く（埋もれて分かりにくいので。2026-12-08 ユーザー指定）。「殿」は付けない（2026-12-21 ユーザー指定）
    { type: 'para', text: '総務部長', style: 'font-size:13pt;font-weight:bold;letter-spacing:.15em;margin:1mm 0 2mm' },
    // 「」内は帳票名に合わせる（2026-12-21 ユーザー指定）
    { type: 'para', text: '次のとおり「本店長（本店印）」の使用を届け出します。' },
    // A4 にしたので行を高めに（手書きもしやすいように）
    { type: 'grid', lw: 4, rowH: 15, rows: [
      // 元は「本店長印・会社印」の使う方に〇 → 使う印にチェック（両方も可）
      // 会社印の表示は「本店印」（2026-12-21 ユーザー指定）。値は '会社印' のまま（前に保存したファイルもチェックが残る）
      [{ label: '印　鑑', key: 'inkan', type: 'checks', options: ['本店長印', '会社印'], labels: ['本店長印', '本店印'], span: 24 }],
      [{ label: '提出先', key: 'teishutsu', span: 24 }],
      [{ label: '件　名', key: 'subject', span: 24 }],
      [{ label: '書類名', key: 'shorui', type: 'textarea', plain: true, fitBox: true, h: 32, span: 24 }],
      [{ label: '部　数', key: 'busu', type: 'number', unit: '部', span: 10 }, { span: 14 }],
      [{ label: '控保管者', key: 'hikae', span: 24 }],
      // 印鑑証明書：要（　部）・不要
      [{ label: '印鑑証明書', key: 'shomeiW', type: 'inline', span: 24, parts: [
        '　', { key: 'shomei', type: 'radio', options: ['要'] }, '（', { key: 'shomeiBusu', type: 'number', w: 13 }, '部）　　・　　',
        { key: 'shomei', type: 'radio', options: ['不要'] }] }],
    ] },
    // 表の下の注意書き（2026-12-21 ユーザー指定）
    { type: 'notes', items: [
      '１．本店にて使用届の回送の際には、必ず指定の赤いファイルに同封して回送する。',
      '２．書類捺印後、使用届原本は発行部署にて保管する。', // 総-05 は「又、コピーを総務部で保管する。」は付けない（総-04 だけ。2026-12-21 ユーザー指定）
    ] },
    { type: 'spacer' },
  ],
};
