// 入札結果報告書（色付き＝必須記入項目。番号は原本どおり）
(function () {
  const C = CODES;
  const it = (no, label, key, o = {}) => ({ label: `${no}. ${label}`, key, span: 12, req: true, ...o });
  // 施主・設計事務所・建設会社・発注先・落札業者は名称の欄だけ（コード欄は 2026-12-21 ユーザー指定で削除）
  //   値は前と同じ key + 'Name' に入れる。前の下書き・ファイルで名称が空・コードだけのものはコードを名称の欄へ移す（migrateCd）
  const name = (no, label, key, span = 12) => ({ label: `${no}. ${label}`, key: key + 'Name', span, req: true });
  const NAME_KEYS = ['seshu', 'sekkei', 'kensetsu', 'hachu', 'rakusatsu'];
  function migrateCd({ inputs, values, setVal }) {
    const move = (cdKey, nmKey) => {
      const cd = String(values[cdKey] || '').trim();
      if (!cd || String(values[nmKey] || '').trim()) return;
      setVal(nmKey, cd);
      if (inputs[nmKey]) inputs[nmKey].value = cd;
    };
    NAME_KEYS.forEach((k) => move(k + 'Cd', k + 'Name'));
    for (let r = 1; r <= 15; r++) move(`b.${r}.code`, `b.${r}.name`);
  }

  FORM_DEFS['48'] = {
    code: '営-04', hokan: '営業部', title: '入札結果報告書',
    selfStamp: '発行者', // 本人欄（デート印を押す欄）
    meta: [{ label: '報告日', key: 'date', type: 'date' }],
    bottomStamps: ['登録済検印'], // 下部（フッターの上）に置く押印欄
    stamps: [{ boxes: ['社長', '本店長', '確認', '確認', '発行者'] }],
    setup: migrateCd,
    blocks: [
      // 2026-12-21 ユーザー指定：02 の文字数制限なし、03 の完成年月を「〜」に寄せる（03 の cls e04-kouki）、施工地区を削除して番号を詰める
      { type: 'grid', dense: true, lalign: 'left', lw: 5, rows: [
        [{ label: '営業事業所', key: 'office', type: 'select', options: LISTS.officeCodes, span: 10 }, { label: '見積コード', key: 'mitsuCd', span: 14, lw: 4, placeholder: '物件情報登録済みの場合のみ記入' }],
        [it('01', '物件名称', 'name', { span: 24, placeholder: '30文字以内', maxlength: 30 })],
        [it('02', '物件略称(ｶﾀｶﾅ)', 'kana', { span: 24 })],
        [it('03', '予想工期', 'kFrom', { key2: 'kTo', type: 'daterange', span: 24, cls: 'e04-kouki' })],
        [it('04', '工事場所', 'place', { span: 24, placeholder: '漢字・30文字以内' })],
        [name('05', '施主', 'seshu'), name('06', '設計事務所', 'sekkei')],
        [name('07', '建設会社', 'kensetsu'), it('08', '請負形態', 'ukeoi', { type: 'select', options: ['単体', 'JV'], span: 6 }),
          { label: 'S', key: 'jvS', unit: '％', lw: 1, span: 3 }, { label: 'P', key: 'jvP', unit: '％', lw: 1, span: 3 }],
        [it('09', '設備工事識別', 'setsubi', { type: 'select', options: C.setsubi }), it('10', '建物用途', 'youto', { suggest: C.youto })],
        [it('11', '主要構造', 'kozo', { suggest: C.kozo }), { label: '地上', key: 'fUp', unit: '階', lw: 2, span: 4 }, { label: '地下', key: 'fDown', unit: '階', lw: 2, span: 4 }, { label: '塔屋', key: 'fPh', unit: '階', lw: 2, span: 4 }],
        [{ label: '　　棟数', key: 'tou', unit: '棟', span: 7 }, { label: '住宅戸数', key: 'ko', unit: '戸', lw: 3, span: 6 }, { label: '室数', key: 'shitsu', unit: '室', lw: 2, span: 5 }, { label: '病床数', key: 'byosho', unit: '床', lw: 3, span: 6 }],
        [{ label: '　　延床面積', key: 'menseki', type: 'number', unit: '㎡', span: 12 }, { label: '施工路長', key: 'rocho', type: 'number', unit: '㎞', span: 12 }],
        [it('12', '備考（物件説明）', 'biko', { span: 24, placeholder: '漢字・30文字以内', maxlength: 30 })],
        '■ 入札結果',
        [name('13', '発注先', 'hachu'), it('14', '入札日時', 'nyuD', { type: 'date', span: 9 }), { key: 'nyuT', type: 'time', span: 3 }],
        [it('14', '入札回数', 'kaisu', { unit: '回', span: 6, lw: 4 }), { label: '15. 入札業者数', key: 'gyoshaSu', unit: '社', span: 6, lw: 4, req: true }, it('16', '開札日時', 'kaiD', { type: 'date', span: 9 }), { key: 'kaiT', type: 'time', span: 3 }],
        [name('17', '落札業者', 'rakusatsu'), { span: 12 }],
      ] },
      {
        type: 'table', key: 'b', rows: 15, rowH: 6, title: '18. 入札業者・入札金額',
        columns: [
          { label: 'No', key: 'no', w: 5, rowNo: true },
          // 入札業者コードの列は削除（2026-12-21）、入札業者を 17 → 34 に広げる
          { label: '入札業者', key: 'name', w: 34 },
          { label: '第1回\n入札金額', key: 'a1', w: 17, type: 'money' },
          { label: '第2回\n入札金額', key: 'a2', w: 17, type: 'money' },
          { label: '第3回\n入札金額', key: 'a3', w: 17, type: 'money' },
          { label: '合否', key: 'result', w: 10, type: 'select', options: ['落札', '失格'], align: 'center' },
        ],
      },
      { type: 'notes', items: ['（＊注1）コード欄はコード、文字、または数字を記入。名称欄は名称を記入。選別は候補より選定。　（＊注2）色付きの欄は必須記入項目。'] },
    ],
  };
})();
