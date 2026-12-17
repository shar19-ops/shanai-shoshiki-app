// Y-ORDER新規現場登録申請書（元のExcelなし。新規に作成した帳票）
// 資材発注アプリ Y-ORDER に新しい現場を登録してもらうための申請書
FORM_DEFS['55'] = {
  code: '工-09', hokan: '工事管理部', title: 'Y-ORDER新規現場登録申請書',
  selfStamp: '起票者', // 押印欄の右端（起票者）にデート印
  meta: [{ label: '申請日', key: 'date', type: 'date' }],
  stamps: [{ boxes: ['承認', '確認', '確認', '起票者'] }],
  bottomStamps: ['検印'], // 承認ルート外の検印は表の下
  // desknet's NEO の申請書へ送る（2026-12-17 試作、背景版）。左が Y-Format のキー、右が desknet の部品名。fid：desknet の申請書ID
  desknet: {
    form: '工-09 Y-ORDER新規現場登録申請書（背景版・試作）', fid: 25,
    fields: { date: '申請日', koban: '工番', subject: '件名', kFrom: '工期（開始）', kTo: '工期（終了）', siteAddr: '現場住所',
      officeAddr: '事務所住所', tanto: '担当者', tel: '連絡先', mail: 'メールアドレス', note: '備考' },
  },
  blocks: [
    { type: 'para', text: '下記のとおり、Y-ORDER への新規現場の登録を申請します。' },
    // 見出しは全行4列。工番・件名／担当者・連絡先は10列目で区切ってそろえる（工番は12桁まで入る幅）
    { type: 'grid', lw: 4, rowH: 12, rows: [
      [{ label: '工　番', key: 'koban', span: 10, maxlength: 12 }, { label: '件　名', key: 'subject', span: 14 }],
      [{ label: '工　期', key: 'kFrom', key2: 'kTo', type: 'daterange' }], // 「〜」の両側に罫線なし
      [{ label: '現場住所', key: 'siteAddr' }],
      [{ label: '事務所住所', key: 'officeAddr' }],
      [{ label: '担当者', key: 'tanto', span: 10 }, { label: '連絡先', key: 'tel', type: 'tel', span: 14 }],
      [{ label: 'メールアドレス', key: 'mail', inputmode: 'email' }], // 担当者のメールアドレス
    ] },
    // 備考：罫線なしが初期値。画面の「罫線 なし／あり」であとから罫線ありにもできる。下の検印欄まで伸ばす
    { type: 'free', label: '備　考', key: 'note', plain: true, lineToggle: true, grow: true },
  ],
};
