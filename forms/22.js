// 受注報告登録メモ（簡易版）
// 本来の受注登録メモアプリ（juchu-touroku-webapp、別アプリとして継続）は社内共有フォルダの得意先・担当者マスタを読み込む。
// ここでは BOX の同じマスタ（customers.json / staff.json）を「マスタ」ボタンで読み込み、コード・名称の一部から候補を選べる。
// 読み込まなくても、コード・名称は手入力できる。検印の流れ・添付書類・CSV出力は持たない（紙で回送）。
// 項目・選択肢・計算は受注登録メモアプリの form-fields.js に合わせる。
(function () {
  const C = CODES;
  const it = (no, label, key, o = {}) => ({ label: `${no}. ${label}`, key, span: 12, req: true, ...o });

  // ---------- 得意先・担当者マスタ（2026-11-23 ユーザー指定。2026-11-27 共通部品 assets/master.js に移した） ----------
  // マスタから選べる欄：コードと名称のどちらに入力しても候補が出る。選ぶと両方に入る
  const MASTER_FIELDS = [['keiyaku', 'customers'], ['seshu', 'customers'], ['sekkei', 'customers'], ['kenchiku', 'customers'],
    ['eigyo', 'staff'], ['koji', 'staff']];
  const MASTER_NOTE = '読み込むと、02 契約先・15〜17・30 営業担当者・32 工事担当者で、コードか名称の一部を入力すると候補が出ます（↑↓で選んで Enter）。';

  // 得意先・担当者：コードと名称（マスタを読み込めば候補から選べる。手入力もできる）
  // 縦の罫線をそろえるため、見出しは全行4列、区切りは4列ごと（4・8・12・16・20列目）に置く
  //   2つ並べる行：見出し4＋入力8｜見出し4＋入力8　　3つ並べる行：(見出し4＋入力4)×3
  //   コード欄：見出し4＋コード4＋名称（残り）
  const code = (no, label, key, o = {}) => [
    { label: `${no}. ${label}`, key: key + 'Cd', placeholder: 'コード', span: 8, req: o.req !== false },
    { key: key + 'Name', placeholder: o.name || '名称', span: o.span || 16 },
  ];
  const sel = (no, label, key, options, o = {}) => it(no, label, key, { type: 'select', options, span: 8, ...o });
  const three = (label, key, o = {}) => ({ label, key, type: 'number', span: 8, ...o });
  // 部署コード（31. 受注担当部署・33. 施工担当部署）と前のコードの置き換え。営-06 と共通なので app.js の LISTS に（2026-11-27）
  const busho = LISTS.bushoCodes;
  const bushoOld = LISTS.bushoCodesOld;
  // 38. 小工事実行予算の列（見出し, keyの末尾）
  const COLS = [['材料費\n（F50）', 'Zai'], ['外注費\n（Z50）', 'Gai'], ['工料\n（K50）', 'Kou'], ['経費\n（O00）', 'Kei2']];
  const pct = (a, b) => (a ? Math.trunc(((a - b) / a) * 1000) / 10 : null); // 粗利率（小数点第2位切捨て。マイナスも 0 の方へ）

  // 03.物件略称(漢字)の入力から04.物件略称(ｶﾀｶﾅ)を自動入力（受注登録メモアプリの bindFuriganaAutoFill を移植）
  // IMEで変換確定前のかな（compositionupdate）を捕まえて全角カタカナにし、04へ追記する。英数字はそのまま追記。
  // 03の末尾を消すと対応する分を04からも消す。04を手で直した後は、04には触れない。
  const isKana = (t) => /^[぀-ゟ゠-ヿー]*$/.test(t || '');
  const isAlnum = (t) => /^[A-Za-z0-9Ａ-Ｚａ-ｚ０-９]+$/.test(t || '');
  const toKatakana = (t) => String(t ?? '').replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  function bindKana({ inputs, setVal }) {
    const kanji = inputs.nameKanji, kana = inputs.nameKana;
    if (!kanji || !kana) return;
    let composing = '';
    let auto = kana.value || '';
    let segments = []; // { kanjiLen, kana }
    let tracked = kanji.value.length;
    const intact = () => kana.value === auto;
    const apply = () => { kana.value = auto; setVal('nameKana', auto); };
    const push = (len, k) => { segments.push({ kanjiLen: len, kana: k }); tracked += len; auto += k; apply(); };
    const trim = (newLen) => {
      if (!intact()) { tracked = newLen; segments = []; return; }
      while (segments.length && tracked > newLen) {
        const seg = segments.pop();
        tracked -= seg.kanjiLen;
        auto = auto.slice(0, auto.length - seg.kana.length);
      }
      tracked = Math.min(tracked, newLen);
      apply();
    };
    kanji.addEventListener('compositionstart', () => { composing = ''; });
    kanji.addEventListener('compositionupdate', (e) => { if (isKana(e.data)) composing = e.data; });
    kanji.addEventListener('compositionend', () => {
      if (!composing || !intact()) return;
      const added = kanji.value.length - tracked;
      if (added > 0) push(added, toKatakana(composing));
    });
    kanji.addEventListener('input', (e) => {
      const newLen = kanji.value.length;
      if (newLen === 0) {
        segments = []; tracked = 0;
        if (intact()) { auto = ''; apply(); }
        return;
      }
      if (e.isComposing) return; // 変換中はcompositionendで処理
      if (newLen < tracked) { trim(newLen); return; }
      // 英数字の追記だけ04へ反映。貼り付け・途中への挿入などは追跡をやめる
      if (!e.data || !isAlnum(e.data) || newLen !== tracked + e.data.length || !intact()) { tracked = newLen; segments = []; return; }
      push(e.data.length, e.data);
    });
  }

  // 06.施工地区：都道府県・市区町村の候補（forms/data/prefectures.js）から選べるように。
  // 候補を選ぶと、07.工事場所の先頭に名称を入れる（受注登録メモアプリの applyPrefixLink を移植）。
  // 前に入れた名称（placePrefix）だけを差し替え、その後ろに入力した番地などは残す。
  function bindChiku({ inputs, values, setVal }) {
    const chiku = inputs.chiku, place = inputs.place;
    if (!chiku || !place) return;
    const s = document.createElement('script');
    s.src = 'forms/data/prefectures.js';
    s.onload = () => {
      const dl = document.createElement('datalist');
      dl.id = 'dl_chiku';
      window.PREFECTURES.forEach((p) => { const o = document.createElement('option'); o.value = p; dl.append(o); });
      document.body.append(dl);
      chiku.setAttribute('list', 'dl_chiku');
    };
    document.head.append(s);
    let last = '';
    const apply = () => {
      if (chiku.value === last || !window.PREFECTURES || window.PREFECTURES.indexOf(chiku.value) < 0) return; // 候補から選んだ時だけ
      last = chiku.value;
      const name = chiku.value.replace(/^\d+\s/, '');
      const old = values.placePrefix || '';
      const cur = place.value || '';
      const rest = cur === old ? '' : old && cur.startsWith(old) ? cur.slice(old.length) : cur;
      place.value = name + rest;
      setVal('place', place.value);
      setVal('placePrefix', name);
    };
    chiku.addEventListener('input', apply); // 候補を選ぶとすぐ反映
    chiku.addEventListener('change', apply);
    last = chiku.value;
  }

  FORM_DEFS['22'] = {
    code: '工-04', hokan: '工事管理部', title: '受注報告登録メモ',
    selfStamp: '発行者',
    meta: [{ label: '発行日', key: 'date', type: 'date' }],
    stamps: [{ boxes: ['確認', '確認', '発行者'] }],
    bottomStamps: ['登録済検印'],
    minusMark: '▲', // マイナスの金額は「▲」で表示（減額・赤伝など。2026-11-30 ユーザー指定）
    // 付属帳票（ツールバーのボタンで開く。事業所・工番・物件略称を転記。2026-11-18 ユーザー指定）
    attach: [
      { id: '49', code: '工-13', title: '工事実行金額計算書', fill: { office: 'jigyosho', koban: 'koban', subject: 'nameKanji', keiyaku: 'keiyakuName', keiyakuGaku: 'keiyakuGaku', suitei: 'suiteiGaku', eigyo: 'eigyoName', koji: 'kojiName', kFrom: 'kFrom', kTo: 'kTo', place: 'place' },
        labels: { office: '事業所', koban: '工番', subject: '件名', keiyaku: '契約先', keiyakuGaku: '契約金額', suitei: '推定金額', eigyo: '営業担当', koji: '工事担当', kFrom: '工期', place: '工事場所' } },
      { id: '56', code: '工-14', title: '工事経費計算書', fill: { office: 'jigyosho', koban: 'koban', subject: 'nameKanji' }, labels: { office: '事業所', koban: '工番', subject: '件名' } },
    ],
    setup: (ctx) => { bindKana(ctx); bindChiku(ctx); YMaster.bind(ctx, MASTER_FIELDS, MASTER_NOTE); },
    // desknet's NEO の申請書へ送る（2026-12-17 試作、背景版）。左が Y-Format のキー、右が desknet の部品名
    // 自動計算の欄（13. 推定実行金額・粗利率・14. 消費税相当額・手形・38. の合計）は desknet で計算するので送らない
    // fid：desknet の申請書ID（「申請の作成」をこの申請書を選んだ状態で開く）
    desknet: (() => {
      const fields = {
        date: '発行日', kubun: '注文区分', jigyosho: '施工事業所', koban: '工事番号', mitsuNo: '見積番号',
        keijoYm: '01. 受注計上年月', keiyakuCd: '02. 契約先コード', keiyakuName: '02. 契約先名称',
        nameKanji: '03. 物件略称(漢字)', nameKana: '04. 物件略称(ｶﾀｶﾅ)', kFrom: '05. 工期（開始）', kTo: '05. 工期（終了）',
        chiku: '06. 施工地区', place: '07. 工事場所(漢字)', suitei: '08. 推定・確定識別', chumon: '09. 注文書類識別',
        keiyakuGaku: '10. 契約金額', kettei: '11. 決定実行金額', saishu: '12. 最終見積金額', taxRate: '14. 消費税率',
        seshuCd: '15. 施主コード', seshuName: '15. 施主名称', sekkeiCd: '16. 設計事務所コード', sekkeiName: '16. 設計事務所名称',
        kenchikuCd: '17. 建築会社コード', kenchikuName: '17. 建築会社名称',
        juchuS: '18. 受注識別', nohin: '19. 納品識別', kanmin: '20. 官庁・民間', motouke: '21. 元請・下請', choku: '22. 施主直接契約',
        jv: '23. JV工事識別', keikakugai: '24. 計画外識別', shanaiJv: '25. 社内JV識別', hoshiki: '26. 施工方式識別',
        saiban: '27. 工番採番識別', setsubi: '28. 設備工事識別', youto: '29. 建物用途', youtoEtc: '29. 建物用途（その他）',
        ko: '住戸戸数', shitsu: '室数', byosho: '病床数',
        eigyoCd: '30. 営業担当者コード', eigyoName: '30. 営業担当者氏名', juchuBu: '31. 受注担当部署',
        kojiCd: '32. 工事担当者コード', kojiName: '32. 工事担当者氏名', sekoBu: '33. 施工担当部署', shiharai: '34. 支払条件',
        dekidaka: '出来高締', seikyu: '請求締', shiharaiBi: '支払日', maetoki: '前渡金', chukan: '中間払', shunko: '竣工後',
        genkin: '現金', site: 'サイト', keiyakuHoshiki: '35. 契約方式識別', yosan: '36. 予算変更', tokki: '37. 特記事項',
      };
      COLS.forEach(([l, k]) => {
        const name = l.split('\n')[0]; // 材料費（F50）→ 材料費
        fields['z' + k] = '38. 積算・' + name;
        fields['j' + k] = '38. 実行・' + name;
      });
      const convert = {
        // 施工事業所：Y-Format は 100 などのコード、desknet のプルダウンは「100 本店」
        jigyosho: (v) => (LISTS.officeCodes.find((o) => o[0] === v) || [v, v])[1],
        // 年月 2026-12 → 2026年12月
        keijoYm: (v) => (/^\d{4}-\d{2}$/.test(v) ? `${v.slice(0, 4)}年${Number(v.slice(5))}月` : v),
        taxRate: (v) => v.replace(/[,，%％\s]/g, ''),
      };
      return { form: '工-04 受注報告登録メモ（背景版・試作）', fid: 23, fields, convert };
    })(),
    blocks: [
      { type: 'grid', dense: true, lalign: 'left', lw: 4, rows: [
        [{ label: '注文区分', key: 'kubun', type: 'select', options: ['1：新規', '2：増額', '3：減額', '4：赤伝/黒伝', '5：工事取消'], span: 12, req: true },
          { label: '施工事業所', key: 'jigyosho', type: 'select', options: LISTS.officeCodes, span: 12, req: true }],
        [{ label: '工事番号', key: 'koban', placeholder: '例：26-0000（新規の時は記入しない）', maxlength: 12, span: 12 },
          { label: '見積番号', key: 'mitsuNo', placeholder: '000-00-00000-00', span: 12 }],
        '■ 基本情報',
        [it('01', '受注計上年月', 'keijoYm', { type: 'ym', span: 8 }), { label: '02. 契約先', key: 'keiyakuCd', placeholder: 'コード', span: 8, req: true }, { key: 'keiyakuName', placeholder: '名称', span: 8 }],
        [it('03', '物件略称(漢字)', 'nameKanji', { span: 24, maxlength: 30, placeholder: '30文字以内' })],
        [it('04', '物件略称(ｶﾀｶﾅ)', 'nameKana', { span: 24, maxlength: 30, placeholder: '03の入力から自動で入ります（変換が不完全な場合は修正してください）' })],
        [it('05', '工期', 'kFrom', { key2: 'kTo', type: 'daterange', span: 24 })],
        [it('06', '施工地区', 'chiku', { span: 16, placeholder: '都道府県・市区町村名の一部を入力 → 候補から選択' }),
          { text: '候補から選ぶと、07の先頭に名称が入ります', note: true, span: 8 }],
        [it('07', '工事場所(漢字)', 'place', { span: 24, maxlength: 30, placeholder: '30文字以内（06で候補を選ぶと先頭に名称が入ります。続きに番地などを入力）' })],
        [sel('08', '推定・確定識別', 'suitei', ['1：確定', '2：推定'], { span: 12 }), sel('09', '注文書類識別', 'chumon', ['1：注文書（契約書含む）', '2：承諾書'], { span: 12 })],
        '■ 金額',
        // 11. 決定実行金額は必須、13. 推定実行金額は 11. の金額を自動で入れる欄（手入力なし）（2026-12-14 ユーザー指定）
        // 12. は 2026-12-14 に「原価見積金額」（11. の金額）にしたが、2026-12-16 ユーザー指定で元の「最終見積金額」・手入力に戻した
        [it('10', '契約金額', 'keiyakuGaku', { type: 'money', unit: '円' }), it('11', '決定実行金額', 'kettei', { type: 'money', unit: '円' })],
        [it('12', '最終見積金額', 'saishu', { type: 'money', unit: '円' }),
          it('13', '推定実行金額', 'suiteiGaku', { type: 'calc', unit: '円', calc: (n, v) => (v.kettei === '' || v.kettei == null ? null : n('kettei')), showZero: true })],
        [{ label: '　　粗利率', key: 'arari', type: 'calc', unit: '％', dec: 1, calc: (n) => pct(n('keiyakuGaku'), n('suiteiGaku')), span: 12 },
          it('14', '消費税相当額', 'tax', { type: 'calc', unit: '円', labelField: { key: 'taxRate', type: 'number', default: '10', unit2: '％' },
            // 切捨て（マイナス＝減額の時も 0 の方へ。Math.floor だと ▲ の額が1円大きくなる）
            calc: (n) => Math.trunc(n('keiyakuGaku') * n('taxRate') / 100) })],
        '■ 関係者',
        [...code('15', '施主', 'seshu')],
        [...code('16', '設計事務所', 'sekkei', { req: false })],
        [...code('17', '建築会社', 'kenchiku', { req: false })],
        '■ 識別区分',
        [sel('18', '受注識別', 'juchuS', ['1：本工事', '2：追加工事']), sel('19', '納品識別', 'nohin', ['0：通常', '1：納品']), sel('20', '官庁・民間', 'kanmin', C.kanmin)],
        [sel('21', '元請・下請', 'motouke', C.motouke), sel('22', '施主直接契約', 'choku', C.chokusetsu), sel('23', 'JV工事識別', 'jv', C.jv)],
        [sel('24', '計画外識別', 'keikakugai', ['0：通常', '1：計画外']), sel('25', '社内JV識別', 'shanaiJv', ['0：通常', '1：社内JV']), sel('26', '施工方式識別', 'hoshiki', ['0：通常', '1：D式'])],
        [sel('27', '工番採番識別', 'saiban', ['1：営業（通常工番）', '2：工事（通常工番）', '3：RE(7000～)', '4：サービス(8000～)'], { span: 16 }), sel('28', '設備工事識別', 'setsubi', C.setsubi)],
        '■ 建物情報',
        [it('29', '建物用途', 'youto', { type: 'select', options: C.youto }), { label: 'その他', key: 'youtoEtc', span: 12, placeholder: '「99：その他」の場合' }],
        [three('　　住戸戸数', 'ko', { unit: '戸' }), three('室数', 'shitsu', { unit: '室' }), three('病床数', 'byosho', { unit: '床' })],
        '■ 担当者・部署',
        [...code('30', '営業担当者', 'eigyo', { span: 4, name: '氏名' }), it('31', '受注担当部署', 'juchuBu', { type: 'select', options: busho, migrate: bushoOld })],
        [...code('32', '工事担当者', 'koji', { span: 4, name: '氏名' }), it('33', '施工担当部署', 'sekoBu', { type: 'select', options: busho, migrate: bushoOld })],
        [it('34', '支払条件', 'shiharai', { type: 'select', options: ['0：通常（出来高払）', '1：特殊'] }), { span: 12 }],
        [three('　　出来高締', 'dekidaka', { unit: '日' }), three('請求締', 'seikyu', { unit: '日' }), three('支払日', 'shiharaiBi', { unit: '日' })],
        [three('　　前渡金', 'maetoki', { unit: '％' }), three('中間払', 'chukan', { unit: '回' }), three('竣工後', 'shunko', { unit: '％' })],
        [three('　　現金', 'genkin', { unit: '％', req: true }),
          three('手形', 'tegata', { type: 'calc', unit: '％', calc: (n, v) => (v.genkin === '' || v.genkin == null ? null : 100 - n('genkin')), showZero: true }),
          { label: 'サイト', key: 'site', type: 'select', options: ['15', '30', '45', '60'], unit: '日', span: 8 }],
        '■ その他',
        [sel('35', '契約方式識別', 'keiyakuHoshiki', ['0：通常', '1：コストオン工事', '2：CM'], { span: 12 }), sel('36', '予算変更', 'yosan', ['1：有り', '2：無し'], { span: 12, req: false })],
        [it('37', '特記事項', 'tokki', { span: 24, maxlength: 30, placeholder: '30文字以内', req: false })],
        // 38. 小工事実行予算：見出し・各金額・合計とも4列（百万の位まで入る）。合計は行ごとに自動計算
        [{ label: '38. 小工事実行予算', span: 4 }, ...[...COLS.map((c) => c[0]), '合　計'].map((l) => ({ label: l, span: 4, lalign: 'center' }))],
        ...[['z', '　　積算金額'], ['j', '　　実行金額']].map(([r, l]) => [{ label: l, span: 4 },
          ...COLS.map((c) => ({ key: r + c[1], type: 'money', span: 4 })),
          { key: r + 'Kei', type: 'calc', span: 4, calc: (n) => COLS.reduce((t, c) => t + n(r + c[1]), 0) }]),
      ] },
      { type: 'notes', items: [
        '(注1) 得意先はコードと名称、担当者はコードと氏名を記入（「マスタ」を読み込むと候補から選べます）。色付きの欄は必須記入項目。',
        '(注2) 36. 予算変更は、注文区分 1：新規・5：取消の時は記入しない。38. 小工事実行予算は契約金額500万円以下の時に記入。',
        '(注3) 添付書類（見積書・注文書／承諾書、500万円超は実行予算書・工事経費計算書）は紙で添付すること。',
      ] },
    ],
  };
})();
