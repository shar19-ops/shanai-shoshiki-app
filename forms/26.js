// 工期・施工部署・工事担当者変更届
FORM_DEFS['26'] = {
  code: '工-12', hokan: '工事管理部', title: '工期・施工部署・工事担当者変更届',
  selfStamp: '発行', // 本人欄（デート印を押す欄）
  meta: [{ label: '作成日', key: 'date', type: 'date' }],
  bottomStamps: ['登録済検印'], // 下部（フッターの上）に置く押印欄
  stamps: [
    { boxes: ['本店長', '承認\n工事本部長\nRE部長\n支店長', '確認', '発行'] },
  ],
  // desknet's NEO の申請書へ送る（2026-12-17 試作、背景版）。左が Y-Format のキー、右が desknet の部品名。fid：desknet の申請書ID
  desknet: {
    form: '工-12 工期・施工部署・工事担当者変更届（背景版・試作）', fid: 30,
    fields: { date: '作成日', office: '事業所', koban: '工番', subject: '件名', client: '得意先', amount: '契約金額',
      kBefFrom: '工期（変更前・開始）', kBefTo: '工期（変更前・終了）', kAftFrom: '工期（変更後・開始）', kAftTo: '工期（変更後・終了）',
      tBefCd: '工事担当者（変更前）コード', tBefName: '工事担当者（変更前）氏名', tAftCd: '工事担当者（変更後）コード', tAftName: '工事担当者（変更後）氏名',
      bBef: '部署（変更前）', bAft: '部署（変更後）', reason: '変更理由' },
    // 事業所：Y-Format は 100 などのコード、desknet のプルダウンは「100 本店」
    convert: { office: (v) => (LISTS.officeCodes.find((o) => o[0] === v) || [v, v])[1] },
  },
  blocks: [
    { type: 'grid', rows: [
      [{ label: '事業所', key: 'office', type: 'select', options: LISTS.officeCodes, span: 10 }, { span: 14 }],
      [{ label: '工　番', key: 'koban', span: 10 }, { label: '件　名', key: 'subject', span: 14, lw: 3 }],
      [{ label: '得意先', key: 'client', span: 14 }, { label: '契約金額', key: 'amount', type: 'money', unit: '円', span: 10, lw: 3 }],
      [{ label: '工　期', span: 4, rs: 2 }, { label: '変更前', key: 'kBefFrom', key2: 'kBefTo', type: 'daterange', lw: 3, span: 20 }], // 「〜」の両側に罫線なし
      [{ label: '変更後', key: 'kAftFrom', key2: 'kAftTo', type: 'daterange', lw: 3, span: 20 }],
      [{ label: '工事担当者', span: 4, rs: 2 }, { label: '変更前', span: 3 }, { label: 'コード', key: 'tBefCd', lw: 2, span: 6 }, { label: '氏名', key: 'tBefName', lw: 2, span: 11 }],
      [{ label: '変更後', span: 3 }, { label: 'コード', key: 'tAftCd', lw: 2, span: 6 }, { label: '氏名', key: 'tAftName', lw: 2, span: 11 }],
      [{ label: '部　署', span: 4, rs: 2 }, { label: '変更前', key: 'bBef', lw: 3, span: 20 }],
      [{ label: '変更後', key: 'bAft', lw: 3, span: 20 }],
    ] },
    { type: 'free', label: '変更理由', key: 'reason', lines: 14, grow: true },
    { type: 'grid', rows: [
      [{ label: '備考\n注意事項', span: 4, h: 14 }, { text: '命令書の工期・部署・工事担当者が変更となった場合は速やかに本書類を提出すること。\nまた、契約金額及び実行予算金額の変更の場合は、赤黒の工事命令書を発行すること。', span: 20, note: true }],
    ] },
  ],
};
