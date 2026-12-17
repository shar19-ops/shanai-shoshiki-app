FORM_DEFS['04'] = {
  code: '購-01', hokan: '非管理', title: '物品購入要求書',
  selfStamp: '要求者', // 本人欄（デート印を押す欄）
  meta: [
    { label: '作成日', key: 'date', type: 'date' },
    { label: '事業所名', key: 'office', type: 'select', options: LISTS.offices, default: '本店', w: 32 },
  ],
  // 承認ルートと関係ない欄は表の下（bottomStamps）
  bottomStamps: [{ label: '処理', boxes: ['発注', '納入'] }],
  stamps: [
    { boxes: ['承認', '確認', '確認', '要求者'] },
  ],
  blocks: [
    // 入力画面だけの注意書き（印刷には出ない。2026-11-25 ユーザー指定）
    { type: 'custom', render: ({ h }) => h('div', { class: 'no-print scr-note' }, '通勤用定期券購入依頼は「', h('a', { href: 'form.html?id=53', target: '_blank', title: '共-01 通勤用定期券購入申請書を新しいタブで開きます' }, '共-01　通勤用定期券購入申請書'), '」で申請してください。') },
    // 上段：工番・件名（2026-11-30 ユーザー指定）。長い件名は小さく → 2段に
    { type: 'grid', rows: [
      [{ label: '工　番', key: 'koban', span: 9, maxlength: 12, fit: true }, { label: '件　名', key: 'subject', type: 'textarea', plain: true, lines: 1, fit2: true, maxlength: 30, placeholder: '30文字以内', span: 15, lw: 3 }],
      // 送り先（2026-12-04 ユーザー指定）：郵便番号・電話は工番・件名と縦の罫線をそろえ、住所は1行いっぱい
      [{ label: '郵便番号', key: 'shipZip', type: 'zip', span: 9, maxlength: 8, prefix: '〒' }, { label: '電　話', key: 'shipTel', type: 'tel', span: 15, lw: 3, maxlength: 15 }],
      [{ label: '送り先住所', key: 'shipAddr', span: 24 }],
    ] },
    {
      type: 'table', key: 'items', rows: 15,
      columns: [
        { label: '品　名', key: 'name', w: 30 },
        { label: 'サイズ\n(書類番号)', key: 'size', w: 15 },
        { label: '数量', key: 'qty', w: 8, type: 'number' },
        { label: '単価', key: 'price', w: 12, type: 'money' },
        { label: '金　額', key: 'amount', w: 14, type: 'calc', calc: (n) => n('qty') * n('price') },
        { label: '備　考', key: 'note', w: 21 },
      ],
      foot: [[{ label: '合　計', span: 4 }, { sum: 'amount' }, { label: '', lbl: false }]],
    },
    { type: 'free', label: '購入理由・用途', key: 'reason', lines: 4 },
  ],
  // desknet's NEO の申請書へ送る（2026-12-11 試作。2026-12-17 送り先を背景版に切り替え）。左が Y-Format のキー、右が desknet の部品名
  // 背景版の明細は表部品ではなく行ごとの欄（品名1〜15 など）。数量・単価はカンマを外して送る（金額・合計は desknet で自動計算）
  // fid：desknet の申請書ID（「申請の作成」をこの申請書を選んだ状態で開く）
  desknet: (() => {
    const fields = { date: '作成日', office: '事業所名', koban: '工番', subject: '件名', shipZip: '郵便番号', shipTel: '電話', shipAddr: '送り先住所', reason: '購入理由・用途' };
    const convert = {};
    const num = (v) => v.replace(/[,，￥¥円\s]/g, '');
    const COLS = { name: '品名', size: 'サイズ', qty: '数量', price: '単価', note: '備考' };
    for (let n = 1; n <= 15; n++) {
      Object.entries(COLS).forEach(([k, label]) => { fields[`items.${n}.${k}`] = label + n; });
      convert[`items.${n}.qty`] = num; convert[`items.${n}.price`] = num;
    }
    return { form: '購-01 物品購入要求書（背景版・試作）', fid: 22, fields, convert };
  })(),
};
