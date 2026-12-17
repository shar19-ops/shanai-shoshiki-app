// 得意先コード登録（変更）票
FORM_DEFS['27'] = {
  code: '経-01', hokan: '経理部', title: '得意先コード登録（変更）票',
  selfStamp: '発行', // 本人欄（デート印を押す欄）
  meta: [{ label: '作成日', key: 'date', type: 'date' }],
  bottomStamps: ['登録済検印'], // 下部（フッターの上）に置く押印欄
  stamps: [
    { boxes: ['承認', '確認', '確認', '確認', '発行'] },
  ],
  // desknet's NEO の申請書へ送る（2026-12-17 試作、背景版）。左が Y-Format のキー、右が desknet の部品名。fid：desknet の申請書ID
  desknet: {
    form: '経-01 得意先コード登録（変更）票（背景版・試作）', fid: 26,
    fields: { date: '作成日', kubun: '登録の区分', mokuteki: '登録の目的', code: '得意先コード',
      name: '1. 正式名称（漢字）', abbr: '2. 略称（漢字）', kana1: '3. 呼出名称（カナ）1', kana2: '3. 呼出名称（カナ）2',
      pref: '4. 都道府県コード', area: '5. 地区番号', addr1: '6. 所在地1', addr2: '6. 所在地2', zip: '7. 郵便番号',
      tel: '8. TEL番号', fax: '9. FAX番号', kigyotai: '10. 企業体コード', kanmin: '11. 官民識別',
      dekidaka: '12. 出来高締日', seikyu: '13. 請求締日', shiharai: '14. 支払日', genkin: '15. 現金', tegata: '16. 手形', site: '17. サイト',
      chosa: '有無の選択', shoryaku: '省略理由識別', yoteiGaku: '受注予定額', riyu: '省略理由' },
  },
  blocks: [
    { type: 'grid', lalign: 'left', lw: 6, rows: [
      [{ label: '登録の区分', key: 'kubun', type: 'select', options: ['1：追加', '2：変更', '3：削除', '4：少額受注の解除'], span: 12 }, { span: 12 }],
      [{ label: '登録の目的', key: 'mokuteki', type: 'select', options: ['0：契約先ではない登録（物件情報など）', '1：契約先としての登録（新規は事前承認が必要）'] }],
      // 2026-12-04 ユーザー指定：見出し「業者コード」→「得意先コード」
      [{ label: '得意先コード', key: 'code', span: 12 }, { text: '※変更、削除を除いて経理部記入', span: 12, note: true }],
      [{ label: '1. 正式名称（漢字）', key: 'name', placeholder: '30文字以内', maxlength: 30 }],
      [{ label: '2. 略称（漢字）', key: 'abbr', placeholder: '30文字以内　＊5', maxlength: 30 }],
      [{ label: '3. 呼出名称（カナ）', span: 6, rs: 2 }, { key: 'kana1', placeholder: '30文字以内', maxlength: 30, span: 18 }],
      [{ key: 'kana2', placeholder: '30文字以内', maxlength: 30, span: 18 }],
      [{ label: '4. 都道府県コード', key: 'pref', span: 14, placeholder: 'コード・都道府県名' }, { text: '※都道府県コード、都道府県名称を記入', span: 10, note: true }],
      [{ label: '5. 地区番号', key: 'area', span: 14, placeholder: '番号・地区名' }, { text: '※地区番号、地区名称を記入', span: 10, note: true }],
      [{ label: '6. 所在地1', key: 'addr1', placeholder: '30文字以内', maxlength: 30 }],
      [{ label: '　 所在地2', key: 'addr2', placeholder: '30文字以内', maxlength: 30 }],
      [{ label: '7. 郵便番号', key: 'zip', type: 'zip', placeholder: '000-0000', span: 12 }, { span: 12 }],
      [{ label: '8. TEL番号', key: 'tel', type: 'tel', span: 14 }, { text: '※市外局番と、局番の区切り(－)を必ず記入', span: 10, note: true }],
      [{ label: '9. FAX番号', key: 'fax', type: 'tel', span: 14 }, { text: '※市外局番と、局番の区切り(－)を必ず記入', span: 10, note: true }],
      [{ label: '10. 企業体コード', key: 'kigyotai', span: 14 }, { text: '※経理部記入', span: 10, note: true }],
      [{ label: '11. 官民識別', key: 'kanmin', type: 'select', options: ['1：官庁', '2：民間'], span: 12 }, { span: 12 }],
      [{ label: '12. 出来高締日', key: 'dekidaka', unit: '日', span: 12 }, { label: '15. 現金', key: 'genkin', unit: '％', span: 12, lw: 4 }],
      [{ label: '13. 請求締日', key: 'seikyu', unit: '日', span: 12 }, { label: '16. 手形', key: 'tegata', unit: '％', span: 12, lw: 4 }],
      [{ label: '14. 支払日', key: 'shiharai', unit: '日', span: 12 }, { label: '17. サイト', key: 'site', unit: '日', span: 12, lw: 4 }],
      [{ label: '18. 業態調査\n＊登録目的＝契約先として\n　登録のときは必須', span: 6, rs: 3 }, { label: '有無の選択', key: 'chosa', type: 'select', options: ['0：有（調査票添付）', '1：無（省略の時）'], lw: 4, span: 18 }],
      [{ label: '省略理由識別', key: 'shoryaku', type: 'select', options: ['1：少額受注予定額100万円≧', '2：その他'], lw: 4, span: 10 }, { label: '受注予定額', key: 'yoteiGaku', type: 'money', unit: '円', lw: 3, span: 8 }],
      // 省略理由は3行まで書ける（2026-12-04 ユーザー指定：2段以上）。それより長いときは文字を小さくして全部収める
      [{ label: '省略理由', key: 'riyu', type: 'textarea', lines: 3, plain: true, fitBox: true, lw: 4, span: 18 }],
    ] },
    { type: 'notes', items: [
      '※1　受注先でない登録済コードを契約として使用する場合は、記載内容を充実して本票を再発行すること。',
      '※2　業態調査＝無（省略）の場合は、省略理由識別、省略理由を記入すること。',
      '※3　受注予定額が契約限度額（100万円）以下の時は、業態調査の省略理由識別＝「1：少額受注予定額」を選択し受注予定額と省略理由を記入すること。',
      '※4　登録得意先が一部上場企業などによる業態調査を省略するときは、省略理由識別＝「2：その他」を選択し、省略理由を記入すること。',
      '※5　検認後は経理部に回送し、登録を依頼すること。',
    ] },
    { type: 'spacer' },
  ],
};
