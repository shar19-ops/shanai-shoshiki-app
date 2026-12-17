// 業者コード登録票
FORM_DEFS['28'] = {
  code: '経-02', hokan: '経理部', title: '業者コード登録票',
  selfStamp: '発行', // 本人欄（デート印を押す欄）
  meta: [{ label: '作成日', key: 'date', type: 'date' }],
  bottomStamps: ['登録済検印'], // 下部（フッターの上）に置く押印欄
  stamps: [
    { boxes: ['承認', '確認', '確認', '確認', '発行'] },
  ],
  // desknet's NEO の申請書へ送る（2026-12-17 試作、背景版）。左が Y-Format のキー、右が desknet の部品名。fid：desknet の申請書ID
  // 「有無の選択」は2か所あるので、desknet では頭に「12. 業態調査」「14. 建設業許可」を付けた名前
  desknet: {
    form: '経-02 業者コード登録票（背景版・試作）', fid: 27,
    fields: { date: '作成日', kubun: '登録の区分', shubetsu: '業者の種別', mokuteki: '登録の目的', code: '業者コード',
      kana: '1. 呼出名称（半角ｶﾅ）', abbr: '2. 業者名称（略称）', name1: '3. 正式名称（漢字）1', name2: '3. 正式名称（漢字）2',
      zip: '4. 郵便番号', addr: '5. 住所', tel: '6. TEL番号', bank: '7. 振込銀行名', bankCd: '銀行コード', branch: '上記支店名', branchCd: '支店コード',
      yokin: '8. 預金種別', koza: '9. 口座番号', meigi1: '10. 口座名義（半角ｶﾅ）1', meigi2: '10. 口座名義（半角ｶﾅ）2', tegata: '11. 手形名義（漢字）',
      chosa: '12. 業態調査 有無の選択', shoryaku: '省略理由識別', yoteiGaku: '発注予定額', riyu: '省略理由', invoice: '13. インボイス登録番号',
      kyoka: '14. 建設業許可 有無の選択', toroku1: '①登録電気工事業者登録証', toroku2: '②登録電気工事業者届出済証' },
  },
  blocks: [
    { type: 'grid', lalign: 'left', lw: 6, rows: [
      [{ label: '登録の区分', key: 'kubun', type: 'select', options: ['1：追加', '2：変更', '3：削除', '4：少額発注業者の再発注 ※5'], span: 12 }, { label: '業者の種別', key: 'shubetsu', type: 'select', options: ['1：経費', '2：工料', '3：外注品', '4：一般資材'], span: 12, lw: 4 }],
      [{ label: '登録の目的', key: 'mokuteki', type: 'select', options: ['1：発注先登録', '2：代行支払先登録（業者の種別＝工料のみ）'] }],
      [{ label: '業者コード', key: 'code', span: 12, placeholder: '※5' }, { span: 12 }],
      [{ label: '1. 呼出名称（半角ｶﾅ）', key: 'kana', placeholder: '※1 小文字・記号は使用しない' }],
      [{ label: '2. 業者名称（略称）', key: 'abbr', placeholder: '※5' }],
      [{ label: '3. 正式名称（漢字）', span: 6, rs: 2 }, { key: 'name1', span: 18 }],
      [{ key: 'name2', span: 18 }],
      [{ label: '4. 郵便番号', key: 'zip', type: 'zip', placeholder: '000-0000', span: 12 }, { span: 12 }],
      [{ label: '5. 住所', key: 'addr' }],
      [{ label: '6. TEL番号', key: 'tel', type: 'tel', span: 14 }, { text: '※市外局番と、局番の区切り(－)を必ず記入', span: 10, note: true }],
      [{ label: '7. 振込銀行名', key: 'bank', span: 14 }, { label: '銀行コード', key: 'bankCd', span: 10, lw: 4, placeholder: '経理部記入' }],
      [{ label: '　 上記支店名', key: 'branch', span: 14 }, { label: '支店コード', key: 'branchCd', span: 10, lw: 4, placeholder: '経理部記入' }],
      [{ label: '8. 預金種別', key: 'yokin', type: 'select', options: ['1：当座', '2：普通'], span: 12 }, { span: 12 }],
      [{ label: '9. 口座番号', key: 'koza', span: 12 }, { span: 12 }],
      [{ label: '10. 口座名義（半角ｶﾅ）', span: 6, rs: 2 }, { key: 'meigi1', span: 18, placeholder: '※1 小文字・記号は使用しない' }],
      [{ key: 'meigi2', span: 18 }],
      [{ label: '11. 手形名義（漢字）', key: 'tegata', span: 16 }, { text: '※業者名と同じ場合は記入不要', span: 8, note: true }],
      [{ label: '12. 業態調査', span: 6, rs: 3 }, { label: '有無の選択', key: 'chosa', type: 'select', options: ['0：有（調査票添付）', '1：無（省略の時）'], lw: 4, span: 18 }],
      [{ label: '省略理由識別', key: 'shoryaku', type: 'select', options: ['1：少額発注予定額100万≧', '2：その他'], lw: 4, span: 10 }, { label: '発注予定額', key: 'yoteiGaku', type: 'money', unit: '円', lw: 3, span: 8 }],
      [{ label: '省略理由', key: 'riyu', lw: 4, span: 18 }],
      [{ label: '13. インボイス登録番号', key: 'invoice', prefix: 'T', placeholder: '13桁', maxlength: 13, span: 14 }, { span: 10 }],
      [{ label: '14. 建設業許可\n＊工料の新規登録業者で「建設業許可」のある会社はその写しと②の写しを添付、無い会社は①の写しを添付', span: 6, rs: 3, h: 9 },
        { label: '有無の選択', key: 'kyoka', type: 'select', options: ['1：有', '2：無'], lw: 7, span: 18 }],
      [{ label: '①登録電気工事業者登録証', key: 'toroku1', type: 'select', options: ['1：有', '2：無'], lw: 7, span: 18 }],
      [{ label: '②登録電気工事業者届出済証', key: 'toroku2', type: 'select', options: ['1：有', '2：無'], lw: 7, span: 18 }],
    ] },
    { type: 'notes', items: [
      '※1　呼出名称（半角ｶﾅ）と口座名義（半角ｶﾅ）は小文字を使用しない。また、ｶﾅ文字の「・、＄、＊、＆」は使用しない。',
      '※2　業態調査＝無（省略）の場合は省略理由識別、省略理由を記入すること。',
      '※3　発注予定額が発注限度額（450万円）以下の時は、業態調査の省略理由識別＝「1：少額発注予定額」を選択し、発注予定額と省略理由を記入すること。',
      '※4　登録業者が一部上場企業などによる業態調査を省略するときは、省略理由識別＝「2：その他」を選択し、省略理由を記入すること。',
      '※5　少額発注で一旦登録済の業者は、450万円を超えて再度発注したい場合は「4：少額発注業者の再発注」を選び、業者コード・業者名称・少額発注予定額の3ヶ所（※5）のみを記入して登録申請してください。',
    ] },
  ],
};
