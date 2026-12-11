// 本-購買-A0004-1・2 見積依頼書／注文書付属書（労務・材料労務／物品納品）の共通定義（品質記録様式。元Word：本-購買-A0004-1・2….doc）
// forms/kobai-a0004-1.js などが FORM_NEEDS でこのファイルを読み込む
// A4横の両面印刷（ユーザー指定）：表面は項目の表を左右2段、裏面は約款（見積依頼書付属書類／物品売買契約約款）
// どちらにも A4縦のβ版がある（forms/kobai-a0004-1-tate.js・kobai-a0004-2-tate.js。表の左右2段はそのまま。横版は残す。ユーザー指定）
// 業者名は左の表の上。同じ現場で多数の業者に出すので、業者ごとに表裏の1組を増やせて、JSONファイルに保存・読み込み（ユーザー指定）
// 各項目の○／✕欄はクリックで「空欄 → ○ → ✕ → 空欄」。元の様式で○・✕が入っていた項目は、最初からその印
// 注文書付属書・見積依頼書の発行の欄（元は表の右下）は、押印欄として右上に置く（ユーザー指定）
(function () {
  // 表の行：[項目名, [ 摘要, … ]]。摘要は文字列（印だけ）か { t: 文字, d: 最初の印, f: 入力欄, red: 赤字 }
  //   f：'text'（文字）・'date'・'range'（期間）・'lines'（見出しの下に書く欄）・'kyuko'（休工日）・'kensa'（検査の欄）
  const LEFT = (kind) => [
    ['工事番号', [{ d: '○', f: 'text', key: 'koban', max: 12 }]],
    ['工事名称', [{ d: '○', f: 'text', key: 'kojiName', max: 30, fit2: true, ph: '30文字以内' }]],
    ['施工場所', [{ d: '○', f: 'text', key: 'basho' }]],
    ['工事命令書工期', [{ d: '○', f: 'range', key: 'meirei' }]],
    // 工期設定確認：休工日は 4週8休・4週8閉所・□（自由入力）。下の空欄の行は除く（修正指示書）
    ...(kind === 1 ? [['工期設定確認', [{ d: '○', f: 'kyuko', key: 'kyuko', red: true }]]] : []),
    ['見積提出日', [{ d: '○', f: 'date', key: 'teishutsu' }]],
    ['見積･工事対象', [{ d: '○', f: 'text', key: 'taisho' }]],
    ['見積書工期', [{ d: '○', f: 'range', key: 'mitsuKoki' }]],
    ['設計図書\n（仕様書含む）', [{ t: '図面（名称･番号･作成日等）', f: 'lines', key: 'zumen' }, { t: '仕様書（名称･版番号等）', f: 'lines', key: 'shiyo' },
      { t: '規格（JIS･JEM等の名称･版番号）', f: 'lines', key: 'kikaku' }]],
    ['必要とする力量', ['登録電気工事基幹技能者 ⇒「登録電気工事基幹技能者業務注文付属書」を添付すること。', '第1種電気工事士、第2種電気工事士', '工事担任者資格者', '甲種第4類消防設備士']],
    ['支給品の有無', [{ f: 'text', key: 'shikyu' }]],
    ['運　搬', ['荷揚（荷揚用機器への積込、積降ろし手間）', '荷揚用機器（組立･解体･損料･使用料･オペレータ費用）', '材料等の場内水平小運搬', '材料等の現場搬入', '支給材の小運搬', '貸与機械の有資格者の配置']],
    ['足　場', ['脚立･足場板の組立、解体、移動、損料', 'ローリングタワーの移動（小規模）', 'ローリングタワーの移動（大規模）', '足場等の盛替', '高所作業車', 'ゴンドラの揚重･取付･盛替作業']],
    ['墨出し', ['基準墨', '配管･配線墨', '天井器具類墨']],
    ['養　生', ['取付中の養生', '取付完了後の養生']],
    ['片　付', ['建設廃棄物の場外搬出･処分に係る費用', '梱包材･発生材の場内指定場所への集積', { t: '作業終了後の片付･清掃', d: '○' }]],
  ];
  const RIGHT = (kind, tate) => [
    ['機　器', [{ t: '協力会社先での検証', f: 'kensa', key: 'kensa' }]],
    ['図面･書類', ['工種別施工計画書（施工要領書）･施工図･製作図', '竣工（完成）図書一式']],
    ['見　本', [{ f: 'text', key: 'mihon' }]],
    ['検査･確認', ['諸官庁･施主･設計監理者の諸検査の立会い', '使用機器の性能試験･検査（成績書提出）']],
    ['安全衛生', ['保安･警備費（入退場管理を含む）', '現場安全衛生管理用施設の確保及び維持管理', '仮設道路･通路の確保及び維持管理', '労災保険料、第三者傷害賠償保険料',
      '安全パトロール', '揚重の合図･玉掛け', '再下請負通知書･作業員名簿等の提出']],
    ['支払条件', [{ t: tate
      ? '労務業者\n　10日締め　月末支払　現金100％\n主要資器材・資材業者\n　25日締め　翌月末支払　手形60日' // 縦は幅が狭いので折り返す位置を決める
      : '労務業者　　　　　　　10日締め　月末支払　　現金100％\n主要資器材・資材業者　25日締め　翌月末支払　手形60日', d: '○' },
      { t: '振込手数料、駐車場代、安全帽代、工具類貸出費の他、発注者が立替えた費用は、支払時に支払代金より差引いたします。', d: '○' }]],
    ['その他', ['現場事務所、作業用詰所、倉庫等の仮設建物', '電灯電力設備、給排水･トイレ設備、仮設動力設備', '同上用用水光熱費', '工事用電力･用水費', '近隣対策費', '式典費',
      '工事用仮設電源設備工事費', '電力用工事負担金', '受電後の基本料金（引渡日迄）', '受電後の電気使用料（引渡日迄）',
      { t: '社会保険加入、法定福利費（事業主負担分）を内訳明示した見積書', d: kind === 1 ? '○' : '✕' }]],
  ];
  // 表の最後（項目名なし）：指定メーカ・指定業者の有無と、発行日の欄。その下の行
  const TAIL = (kind) => [
    ...(kind === 1 ? [{ t: '工事契約時は工事下請負契約約款参照', d: '○' }] : []),
    { t: '契約前「おそれ情報」通知書確認保存', d: '○', red: true },
    // 余白の行：左右の表の高さをそろえる数（ユーザー指定）
    ...Array.from({ length: 1 }, (_, i) => ({ f: 'text', key: `free${i + 1}` })), // 右の表の下に注意書きを置くので1行。残りは表の高さをそろえて各行に配分
  ];

  // 裏面の約款（元の文書のまま。段落ごと）
  const TERMS = {
    1: ['見積依頼書付属書類', [
      '［１］（材料管理）工事用材料・消耗品のうち下請負人が調達するものについては、元請負人の指示または承認を得なければならない。下請負人が万一不適格品を使用した場合は、元請負人は下請負人の負担において交換を命ずることができる。',
      '②下請負人は、元請負人から支給を受けた材料（発注者からの支給品を含む。）をその責任において保管し、下請負人の責に帰すべき理由による損耗・破損・紛失等の事実があったときは、下請負人は直ちにその損害を元請負人に賠償する。',
      '③元請負人から下請負人への支給材料および貸与品については、注文書付属書の記載による。',
      '［２］（不適合施工の改造）下請負人は、工事の施工が関係図書に適合しない場合において、元請負人の監督者がその改造を請求したときは、これに従う。',
      '②前項の不適合が元請負人の責に帰すべき理由によるときは、改造に要する費用は元請負人が負担する。ただし、その改造が軽微な場合は下請負人の負担とする。',
      '［３］（損害）工事目的物の引き渡し前に、工事目的物または工事資材その他工事の施工について生じた損害は、下請負人の負担とする。ただし、その損害のうち、元請負人の責に帰すべき事由により生じたものについては、元請負人がこれを負担する。',
      '②下請負人または再下請負人、現場員等が、工事の施工にあたり第三者（工事に関係する他の工事の請負人等を含む。以下本条において同じ。）に損害を及ぼしたときは、下請負人がその損害を負担する。ただし、その損害のうち、元請負人の責に帰すべき事由により生じたもの、および工事の施工に伴い通常避けることができない事由により生じたものについては、この限りでない。',
      '③天災その他不可抗力によって、工事の出来形部分、現場の工事仮設物、現場搬入済みの工事資材または機械器具（いずれも元請負人が確認したものに限る。）に損害を生じたときは、元請負人がこれを負担する。ただし、下請負人が善良な管理者の注意を怠ったことにより生じた損害は、下請負人の負担とする。',
      '［４］（完成検査および引渡し）下請負人は、工事を完成したときは、元請負人に通知し、元請負人は下請負人の立会のもとに遅滞なく確認検査を行う。',
      '②前項の検査に合格しないときは、下請負人は遅滞なくこれを補修して元請負人の検査を受ける。',
      '③下請負人は、完成検査に合格したときは、元請負人の指示に従ってすみやかに残材の処置・後片付け・清掃等を行い、直ちに工事目的物を元請負人に引き渡すものとする。',
      '［５］（請負代金の支払い）工事出来形の検収は、原則として月一回とし、下請負人は元請負人の定めた期日までに請求書を元請負人に提出する。',
      '②元請負人は、下請負人の請求金額のうち下請負人の施工が完全であると認定した部分につき、元請負人の定める支払日に下請負人に支払う。',
      '③元請負人が、下請負人に対して前払金、立替金、有償支給品代、弁償金等の債権を有するときは、元請負人は、それらの債権を下請負人に対する支払代金と相殺することができる。',
      '［６］（工事の変更及び中止等）元請負人は、必要があると認めるときは、書面をもって下請負人に通知し、工事内容を変更し、又は工事の全部若しくは一部の施工を一時中止させることができる。この場合において、必要があると認められるときは、元請負人と下請負人とが協議して、工期又は請負代金額を変更する。',
      '②工事用地等の確保ができない等のため、又は天災その他の不可抗力により工事目的物等に損害を生じ、若しくは工事現場の状態が変動したため、下請負人が工事を施工できないと認められるときは、元請負人は、工事の全部又は一部の施工を中止させる。この場合において、必要があると認められるときは、元請負人と下請負人とが協議して、工期又は請負代金額を変更する。',
      '③元請負人は、前2項の場合において、下請負人が工事の続行に備え工事現場を維持し、若しくは作業員、建設機械器具等を保持するための費用、その他の工事の施工の一時中止に伴う増加費用を必要とし、又は下請負人に損害を及ぼしたときは、その増加費用を負担し、又はその損害を賠償する。この場合おける負担額又は賠償額は、元請負人と下請負人とが協議して定める。',
      '［７］（下請負人の請求による工期の延長）下請負人は、天候の不良等その責めに帰することができない理由、その他の正当な理由により工期内に工事を完成することができないときは、元請負人に対して、遅滞なくその理由を明らかにした書面をもって工期の延長を求めることができる。この場合における延長日数は、元請負人と下請負人とが協議して決める。',
      '②前項の規定により工期を延長する場合において、必要があると認められるときは、元請負人と下請負人とが協議して請負代金額を変更する。',
      '［８］（元請負人の請求による工期の短縮等）元請負人は、特別の理由により工期を短縮する必要があるときは、下請負人に対して、書面をもって工期の短縮を求めることができる。この場合における短縮日数は、元請負人と下請負人とが協議して定める。',
      '②この約款の他の条項の規定により工期を延長すべき場合において、特別の理由があるときは、元請負人と下請負人とが協議の上通常必要とされる工期の延長を行わないことができる。',
      '③前2項の場合において、必要があると認められるときは、元請負人と下請負人とが協議して請負代金額を変更する。',
      '［９］（請負代金の変更）工期内に賃金または物価の変動により、請負代金が不適当となり、これを変更する必要があると認められるときは、元請負人と下請負人とが協議して請負代金を変更することができる。',
      '②元請負人と注文者との間の請負契約において、この工事を含む元請工事の部分について、賃金、または物価の変動を理由に請負代金が変更されたときは、元請負人または下請負人は、相手方に対し、前項の協議を求めることができる。',
      '［１０］（履行遅滞の場合における損害金）下請負人の責に帰すべき事由により工期内に工事を完成することができない場合において、工期経過後相当の期間内に完成する見込みがあるときは、元請負人は、元請負人と下請負人とが協議のうえ損害金を下請負人から徴収して工期を延期することができる。',
      '②元請負人の責に帰すべき理由により、請負代金の支払いが遅れた場合においては、下請負人は未受領金額につき、遅延日数に応じた遅延損害金の支払いを元請負人と下請負人とが協議のうえ、元請負人に請求することができる。',
      '［１１］（紛争の解決）この約款の各条項において元請負人と下請負人とが協議して定めるものにつき協議が整わない場合その他この契約に関して元請負人と下請負人との間に紛争を生じた場合には、建設業法による建設工事紛争審査会（以下「審査会」という。）のあっせんまたは調停により解決を図る。',
      '②元請負人または下請負人は、前項のあっせんまたは調停により紛争を解決する見込みがないと認めたときは、同項の規定にかかわらず、仲裁合意書に基づき、審査会の仲裁に付し、その仲裁判断に服する。',
    ]],
    2: ['物品売買契約約款', [
      '［１］（総則）株式会社雄電社（以下「当社」という｡）と物品納入業者（以下「納入業者」という｡）は､物品の売買に関し、当社・納入業者の合意に基づいて成立した契約条件を誠実に履行する。',
      '［２］（物品の納入）納入業者は、注文書記載の諸条項並びにこの契約約款に基づいて物品を納入しなければならない。',
      '［３］（物品の納期）納入業者は、契約納期を厳守するとともに、当社が請負工事の工程上、物品の分納または納期の変更を指示したときは、これに従うものとする。',
      '［４］（不適合物品の措置）納入業者は、物品の納入に当っては、当社の検収を受けるものとし、納入物品が不足、不良、破損または注文条件と相違しているときは、直ちに納入業者の負担で補充しまたは取り替えをしなければならない。',
      '［５］（納期遅延等）納入業者は、物品の納入が指定納期に遅延する恐れがあるときは、直ちにその理由および納入予定日等を当社に申し出て、当社の指示を受けなければならない。',
      '［６］（物品代金の支払い）当社は、検収、受け渡しを終了した物品の代金を、注文書、注文請書の定めるところにより、納入業者に支払うものとする。',
      '② 当社が納入業者に対して前払金、立替金、有償支給品代、賠償金等の債権を有するときは、当社は、それらの債権を納入業者に対する支払代金と相殺することができる。',
      '［７］（所有権の移転）納入業者は、検収、受け渡しの終了した物品の所有権が、その都度当社に移転することを承認するものとする。',
      '［８］（危険負担）所有権の移転前に生じた納入物品の滅失、毀損、減量、変質その他一切の損害は､当社の責に帰すべきものを除き、納入業者の負担とする。',
      '［９］（権利義務の譲渡禁止）当社または納入業者は、この契約によって生ずる権利または義務を第三者に譲渡し、または承継させてはならない。ただし、相手方の書面による承諾を得た場合はこの限りでない。',
      '［１０］（契約の解除）納入業者がこの契約に違反し、または正当な理由がなく、納期内に物品の納入を履行する見込みがないと当社が認めたときは、当社はこの契約を解除することができるものとする。この場合、納入業者は、当社が被った損害のすべてを賠償しなければならない。',
      '［１１］（補則）注文書、注文請書並びにこの約款に定めのない事項については、当社・納入業者協議して決める。',
      '［１２］（秘密の保持）納入業者は、本契約の履行に当たり知り得た発注者及び元請負人の工法、技術、営業等に関する企業情報の一切を、本契約期間中はもちろん、契約期間終了後といえども第三者に漏えいしてはならない。',
      '② 納入業者は、情報漏えいが発生した場合、または、そのおそれが生じた場合、速やかに元請負人に報告するとともに、被害を抑制するための適切な措置を講じる。',
      '③ 納入業者は、納入業者の責めに帰すべき事由により情報を漏えいした場合には、発注者及び元請負人に生じた損害を賠償する。',
    ]],
  };

  const MARKS = ['', '○', '✕'];
  // 同じ現場で多数の業者に出すので、業者ごとに表面・裏面の1組を増やせる（ユーザー指定）。JSONファイルに保存・読み込み
  // 現場で共通の項目（工事番号・工事名称・施工場所・工事命令書工期・休工日）はどの業者のページも同じ値。
  // それ以外（業者名・○✕・見積の欄など）は業者ごと：1社目はそのままのキー、2社目からは 'p2.' などを付ける
  const COMMON = ['koban', 'kojiName', 'basho', 'meirei', 'meireiTo', 'kyuko', 'kyukoFree'];
  const pk = (n, key) => (COMMON.includes(key) || n === 1 ? key : `p${n}.${key}`);
  const pageCount = (v) => Math.max(1, Number(v.pageCount) || 1);
  // n 社目のキーか（共通の項目と pageCount を除く）。キーの n 社目の部分を外した名前を返す
  const ownKey = (key, n) => {
    if (n === 1) return /^p\d+\./.test(key) || COMMON.includes(key) || key === 'pageCount' ? null : key;
    return key.startsWith(`p${n}.`) ? key.slice(`p${n}.`.length) : null;
  };
  // 保存のファイル名（拡張子なし）：見積依頼書／注文書付属書_業者名_見積･工事対象_保存日。空の項目は飛ばす
  const fileBaseOf = (v) => {
    const d = new Date();
    const p2 = (x) => String(x).padStart(2, '0');
    const ymd = `${p2(d.getFullYear() % 100)}${p2(d.getMonth() + 1)}${p2(d.getDate())}`;
    return ['見積依頼書／注文書付属書', v.gyosha, v.taisho, ymd].map((s) => String(s || '').trim()).filter(Boolean).join('_');
  };
  // 業者ごとに分ける：n 社目の入力（キーの p{n}. を外す）＋現場で共通の項目を、1社だけの帳票として
  const splitVendors = (v) => {
    const total = pageCount(v);
    if (total < 2) return [];
    return Array.from({ length: total }, (_, i) => i + 1).map((n) => {
      const vals = {};
      Object.keys(v).forEach((key) => {
        if (COMMON.includes(key)) { vals[key] = v[key]; return; }
        const own = ownKey(key, n);
        if (own) vals[own] = v[key];
      });
      return { values: vals, name: fileBaseOf(vals) };
    });
  };

  // 表（左右どちらか1段分）
  const table = (groups, tail, kind, vn, tate) => ({ type: 'custom', render: ({ h, field, values, setVal }) => {
    // ○／✕の欄：クリックで切り替え。値が未設定なら元の様式の印（d）
    const mark = (k0, d) => {
      const key = pk(vn, k0);
      const cur = () => (values[key] === undefined ? (d || '') : values[key]);
      const b = h('button', { type: 'button', class: 'b4-mark', title: 'クリックで ○ → ✕ → 空欄' }, cur());
      b.addEventListener('click', () => { const next = MARKS[(MARKS.indexOf(cur()) + 1) % MARKS.length]; setVal(key, next); b.textContent = next; });
      return b;
    };
    const lines = (s) => String(s).split('\n').flatMap((x, i) => (i ? [h('br'), x] : [x]));
    const body = (it) => {
      if (typeof it === 'string') it = { t: it };
      const cls = 'b4-txt' + (it.red ? ' red' : '');
      const k = (x) => pk(vn, x);
      switch (it.f) {
        // fit2：長いときは1行のまま小さく、それでも入らなければ2段に（工事名称。2026-11-24 ユーザー指定）
        case 'text': return h('td', { class: 'b4-in' }, field(it.fit2
          ? { key: k(it.key), type: 'textarea', plain: true, lines: 1, fit2: true, maxlength: it.max, placeholder: it.ph }
          : { key: k(it.key), maxlength: it.max }));
        case 'date': return h('td', { class: 'b4-in' }, field({ key: k(it.key), type: 'date', jp: true }));
        case 'range': return h('td', { class: 'b4-in' }, field({ key: k(it.key), key2: k(it.key + 'To'), type: 'daterange', jp: true }));
        case 'lines': return h('td', { class: cls + ' b4-lines' }, h('div', { class: 'b4-inline' }, h('span', { class: 'b4-lt' }, it.t), field({ key: k(it.key) })));
        case 'kyuko': return h('td', { class: cls }, h('div', { class: 'b4-inline' }, '工期設定チェックリスト添付／休工日：',
          field({ key: k(it.key), type: 'radio', options: ['4週8休', '4週8閉所', 'その他'], labels: ['4週8休', '4週8閉所', ''], nowrap: true }),
          '（', h('span', { class: 'b4-kv' }, field({ key: k('kyukoFree') })), '）'));
        // 検査の欄は2行に（検査者・検査日／検査基準・出荷許可の方法）
        case 'kensa': return h('td', { class: cls + ' b4-kensa' }, h('div', null, it.t),
          ...[[['検査者', 'kensasha'], ['検査日', 'kensabi']], [['検査基準', 'kijun'], ['出荷許可の方法', 'shukka']]].map((pair) => h('div', { class: 'b4-inline' },
            ...pair.flatMap(([l, k]) => [h('span', { class: 'b4-sub' }, l + '：'), h('span', { class: 'b4-kv' }, field({ key: pk(vn, `${it.key}.${k}`), type: k === 'kensabi' ? 'date' : 'text', jp: true }))]))));
        default: return h('td', { class: cls }, ...lines(it.t));
      }
    };
    const tb = h('tbody', null, h('tr', null, h('th', null, '項　目'), h('th', { class: 'b4-mh' }, '○✕'), h('th', null, '摘　　　　要')));
    groups.forEach(([label, items], g) => items.forEach((it, i) => {
      const key = (typeof it === 'object' && it.key) ? `m.${it.key}` : `m.${kind}.${label}.${i}`;
      // 右の表の最後の項目（その他）は、下の指定メーカ・業者などの行まで見出しの欄を続ける（間の横罫線なし。ユーザー指定）
      const extra = tail && g === groups.length - 1 ? 2 + tail.length : 0;
      tb.append(h('tr', { class: i === 0 ? 'b4-grp' : null },
        i === 0 ? h('th', { class: 'b4-lbl', rowspan: items.length + extra }, ...lines(label)) : null,
        h('td', { class: 'b4-m' }, mark(key, typeof it === 'object' ? it.d : '')), body(it)));
    }));
    if (tail) {
      // 下請等指定メーカ・業者の有無（注文書付属書・見積依頼書の発行の欄は押印欄として右上）
      tb.append(
        h('tr', null, h('td', { class: 'b4-m' }, mark('m.maker', '')), h('td', { class: 'b4-txt' }, '下請等指定メーカの有無')),
        h('tr', null, h('td', { class: 'b4-m' }, mark('m.gyosha', '')), h('td', { class: 'b4-txt' }, '下請等指定業者の有無')),
        ...tail.map((it, i) => h('tr', null, h('td', { class: 'b4-m' }, mark(`m.tail${i}`, it.d)), body(it))));
    }
    return h('table', { class: 'grid b4' + (tail ? ' b4-right' : '') },
      h('colgroup', null, h('col', { style: `width:${tate ? 16 : 23}mm` }), h('col', { style: 'width:5.5mm' }), h('col')), tb); // 縦は項目名の列を狭く
  } });

  const terms = (kind) => ({ type: 'custom', render: ({ h }) => h('div', { class: 'b4-terms' },
    h('div', { class: 'b4-terms-title' }, TERMS[kind][0]),
    ...TERMS[kind][1].map((p) => h('p', { class: /^［/.test(p) ? 'art' : 'sub' }, p)),
    h('p', { class: 'b4-ijo' }, '以　上')) });

  // 日付の順番の確認（2026-11-18 ユーザー指定）：見積依頼書（右上の押印欄の日付）＜ 見積提出日 ＜ 見積書工期（始まり）
  //   順番どおりでなければ業者名の下に警告（印刷には出ない）、その日付の欄を赤枠に。同じ日も順番どおりではないとする
  //   押印欄の日付は手書き用の文字の欄なので「11/18」「26/11/18」「2026/11/18」「11月18日」などを読む。年がなければ見積提出日に近い年
  const iso = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : '');
  const md = (s) => { const [y, m, d] = s.split('-').map(Number); return `${y}/${m}/${d}`; };
  const readDate = (s, near) => {
    const t = String(s || '').normalize('NFKC').replace(/\s/g, '');
    let m = /^(\d{2,4})[/.\-年](\d{1,2})[/.\-月](\d{1,2})日?$/.exec(t), y, mo, d;
    if (m) { y = Number(m[1]); mo = Number(m[2]); d = Number(m[3]); if (y < 100) y += 2000; }
    else if ((m = /^(\d{1,2})[/.\-月](\d{1,2})日?$/.exec(t))) {
      mo = Number(m[1]); d = Number(m[2]);
      const base = near ? Number(near.slice(0, 4)) : new Date().getFullYear();
      const cand = [base - 1, base, base + 1].map((yy) => `${yy}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
      const ref = near ? Date.parse(near) : Date.now();
      return cand.sort((a, b) => Math.abs(Date.parse(a) - ref) - Math.abs(Date.parse(b) - ref))[0];
    } else return '';
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  const dateCheck = (vn) => ({ render: ({ h, values }) => {
    const el = h('div', { class: 'b4-warn-box no-print' });
    const kIrai = `${pk(vn, '')}sdate.見積依頼書`, kTei = pk(vn, 'teishutsu'), kKoki = pk(vn, 'mitsuKoki');
    const draw = () => {
      const tei = iso(values[kTei]), koki = iso(values[kKoki]);
      const irai = readDate(values[kIrai], tei || koki);
      const msgs = [], bad = new Set();
      if (irai && tei && irai >= tei) { msgs.push(`見積依頼書の日付（${md(irai)}）が、見積提出日（${md(tei)}）より前になっていません。`); bad.add(kIrai); bad.add(kTei); }
      if (tei && koki && tei >= koki) { msgs.push(`見積提出日（${md(tei)}）が、見積書工期の始まり（${md(koki)}）より前になっていません。`); bad.add(kTei); bad.add(kKoki); }
      if (irai && !tei && koki && irai >= koki) { msgs.push(`見積依頼書の日付（${md(irai)}）が、見積書工期の始まり（${md(koki)}）より前になっていません。`); bad.add(kIrai); bad.add(kKoki); }
      el.innerHTML = '';
      if (msgs.length) el.append(h('b', null, '⚠ 日付の順番を確認してください（見積依頼書 ＜ 見積提出日 ＜ 見積書工期）'), ...msgs.map((t) => h('div', null, t)));
      el.style.display = msgs.length ? '' : 'none';
      [kIrai, kTei, kKoki].forEach((k) => document.querySelectorAll(`[data-key="${CSS.escape(k)}"], [data-dkey="${CSS.escape(k)}"]`).forEach((x) => x.classList.toggle('b4-warn', bad.has(k))));
    };
    requestAnimationFrame(draw); // 欄が画面に出てから赤枠を付ける
    document.addEventListener('input', draw); document.addEventListener('change', draw);
    return el;
  } });

  // 業者名（左の表の上。幅は左の表とそろえる）と、最後の業者のページだけ業者の追加・削除のボタン（印刷しない）
  const vendorHead = (vn) => ({ type: 'custom', render: ({ h, field, values, setVal, rebuild }) => {
    const total = pageCount(values);
    const add = (copy) => {
      const next = total + 1;
      if (copy) Object.keys(values).forEach((key) => { const own = ownKey(key, total); if (own && own !== 'gyosha' && !own.startsWith('sdate.')) values[pk(next, own)] = values[key]; /* 業者名と押印欄の日付はコピーしない */ });
      setVal('pageCount', String(next)); rebuild();
    };
    const del = () => {
      const has = Object.keys(values).some((key) => ownKey(key, total) && String(values[key] ?? '') !== '');
      if (has && !confirm(`${total}社目（${values[pk(total, 'gyosha')] || '業者名なし'}）の入力を消して、ページを減らしますか？`)) return;
      Object.keys(values).filter((key) => ownKey(key, total)).forEach((key) => delete values[key]);
      setVal('pageCount', String(total - 1)); rebuild();
    };
    return h('div', { class: 'b4-head' },
      h('table', { class: 'grid b4-vendor' }, h('tbody', null, h('tr', null, h('th', null, '業 者 名'), h('td', { class: 'b4-vname' }, field({ key: pk(vn, 'gyosha') })),
        h('td', { class: 'b4-dono' }, '殿')))),
      // 業者名の右：何社目か（画面だけ。印刷の見出しには出さない。2026-11-30 ユーザー指定）と、最後の業者のページだけ追加・削除のボタンと説明
      h('div', { class: 'b4-side no-print' },
        h('div', { class: 'b4-pages' },
          h('span', { class: 'b4-vno' }, `${vn}社目`),
          ...(vn === total ? [
            h('button', { type: 'button', onclick: () => add(false) }, '＋ 業者を追加'),
            h('button', { type: 'button', onclick: () => add(true), title: '○✕と見積の欄を前の業者からコピー（業者名は空欄）' }, '＋ コピーして追加'),
            total > 1 ? h('button', { type: 'button', onclick: del }, `${total}社目を削除`) : null] : [])),
        vn === total ? h('div', { class: 'b4-add-note' }, '同じ件名で複数の業者に発行するときは、このボタンで業者ごとの帳票を追加できます。') : null),
      dateCheck(vn).render({ h, values }));
  } });

  const make = (no, kind, tate) => {
    FORM_DEFS[`kobai-a0004-${no}${tate ? '-tate' : ''}`] = {
      code: `本-購買-A0004-${no}`, title: `見積依頼書／注文書付属書（${kind === 1 ? '労務・材料労務' : '物品納品'}）`,
      seitei: '99/01/04', kaitei: '25/07/25', // フッター：制定日は元の様式のまま、最終改訂日はユーザー指定（2026-11-27 26/11/17 → 25/07/25）
      orientation: tate ? 'portrait' : 'landscape',
      sheetClass: tate ? 'b4-sheet b4-tate' : 'b4-sheet',
      tbNote: tate ? '' : '【旧版】', // 画面の上部だけに出す（印刷には出ない）。2026-11-17 縦を正規版、横を旧版に（ユーザー指定）
      // 元は表の右下の「注文書付属書／見積依頼書 ／／ 発行」の欄 → 押印欄として右上（ユーザー指定）
      // 押印欄の上部に日付（空欄なら「/　　/」で手書き。ユーザー指定）
      stamps: [{ boxes: ['注文書付属書\n発行', '見積依頼書\n発行'], dates: true }],
      // 見積依頼書の発行の欄は、クリックで見積依頼者の三文判風の認印（苗字は「押印設定」。デート印ではない。2026-11-18 ユーザー指定）。どの業者のページも同じ印
      selfStamp: '見積依頼書', selfStampStyle: 'inkan',
      iso: '【8.4.3】外部提供者に対する情報', // 元の様式の右上の表示。ヘッダーの番号の後ろに（ユーザー指定）
      meta: [],
      fileIO: true,
      // 保存のファイル名（PDFの名前にも）：「見積依頼書／注文書付属書_業者名_見積･工事対象_保存日(yymmdd)」（括弧書きなし。-1・-2 とも。2026-12-11 ユーザー指定）
      //   業者が2社以上のときにまとめて保存すると、1社目の業者名・見積･工事対象になる
      fileBase: (v) => fileBaseOf(v),
      // 業者が2社以上なら、保存のときに業者ごとに別々のファイルにするか聞く（app.js の splitSave。2026-12-11 ユーザー指定）
      splitSave: (v) => splitVendors(v),
      splitNoun: '業者',
      printNote: '印刷の設定で「両面印刷」を選んでください。表面が項目の表、裏面が約款です。', // 修正指示書
      // 業者ごとに表面・裏面の1組（両面印刷で業者ごとに1枚）
      pages: (v) => Array.from({ length: pageCount(v) }, (_, i) => i + 1).flatMap((vn) => [
        // 見出しは（表面）（裏面）だけ。何社目か（1/2 など）は出さない（ページ数と紛らわしい。2026-11-30 ユーザー指定）
        { subtitle: '（表面）', stampKey: pk(vn, ''), headBlocks: [vendorHead(vn)], blocks: [
          // 注意書きは右の表の下（元の様式と同じ）。凡例の下に1.〜3.を縦に並べる（ユーザー指定）
          { type: 'row', gap: 4, items: [table(LEFT(kind), null, kind, vn, tate), { type: 'col', gap: 1.5, items: [table(RIGHT(kind, tate), TAIL(kind), kind, vn, tate), { type: 'notes', items: [
            '○：見積･契約に含む･条件内、✕：見積･契約に含まない･条件外（○✕の欄はクリックで ○ → ✕ → 空欄）',
            '1.　見積依頼時に、工事内容に含める場合は○、含めない場合は✕を記入して協力会社に交付する。',
            '2.　協力会社は、見積書提出時に本書を添付して提出する。',
            '3.　注文書発行時に、本書を添付して発行する。',
          ] }] }] }, // 左右の高さをそろえる（stretch）
        ] },
        // 裏面（両面印刷の2枚目）：約款
        { subtitle: '（裏面）', stamps: [], blocks: [terms(kind)] }, // 押印欄は表面だけ
      ]),
    };
  };

  make(1, 1);
  make(2, 2);
  make(1, 1, true); // A0004-1 の縦・β版
  make(2, 2, true); // A0004-2 の縦・β版
})();
