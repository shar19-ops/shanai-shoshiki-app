// 営業活動報告書（行先・経費）— 1週間ごとに回送
// 2026-12-07 ユーザー指定（営業から改修要望。実際に使っている Excel「【営業活動報告書】 のコピー.xlsx」を参考）：
//   ・1日分を5行に（7日 × 5行 = 35行）
//   ・行先を印刷しない表（行先の登録）に各自登録し、行先の欄で選ぶと経費と費用明細が自動で入る。手入力もできる
//   登録した行先はこのパソコンのブラウザに保存（帳票の下書きとは別。クリアしても消えない。週をまたいで使う）。仕組みは共通部品 assets/dests.js
//   ※ 登録の中身（駅名・運賃など）は個人のデータなので、このリポジトリには入れない
(function () {
  const DOW = ['月', '火', '水', '木', '金', '土', '日'];
  const PER = 5;          // 1日あたりの行数
  const DAYS = 7;
  const ROWS = DAYS * PER;
  const groupOf = (r) => Math.floor((r - 1) / PER) + 1;
  // 表の経費の合計（交通費として内訳に入る）
  const costSum = (n) => { let s = 0; for (let r = 1; r <= ROWS; r++) s += n(`d.${r}.cost`); return s; };
  // 週の開始日から g 日目（1始まり）の日付。未入力なら null
  const dayOf = (v, g) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.week || '')) return null;
    const d = new Date(v.week + 'T00:00'); d.setDate(d.getDate() + g - 1); return d;
  };

  // 前の作り（1日1行、表のキー days.1〜7）で保存した下書き・ファイルは、各日の1行目（d.1・d.6…）に引き継ぐ
  const migrate = { type: 'custom', render: ({ h, values, setVal }) => {
    const old = Object.keys(values).filter((k) => /^days\.\d+\./.test(k));
    if (old.length && !Object.keys(values).some((k) => /^d\.\d+\./.test(k))) {
      old.forEach((k) => {
        const m = /^days\.(\d+)\.(.+)$/.exec(k);
        if (+m[1] >= 1 && +m[1] <= DAYS) values[`d.${(+m[1] - 1) * PER + 1}.${m[2]}`] = values[k];
        delete values[k];
      });
      setTimeout(() => setVal('_v01', '2'), 0); // 置き換えた内容を保存
    }
    return h('div', { style: 'display:none' });
  } };

  FORM_DEFS['01'] = {
    code: '営-01', hokan: '非管理', title: '営業活動報告書', subtitle: '（行先・経費）',
    selfStamp: '発行', // 本人欄（デート印を押す欄）
    // 行先の登録（ツールバーの「行先の登録」で開く小窓）と、行先を選ぶと経費・費用明細を自動入力。共通部品 assets/dests.js（工-02 日報と同じ）
    setup: (ctx) => {
      if (window.YDests) YDests.setup(ctx, { storeKey: 'shoshiki:01:dests', dlId: 'dl_eigyo01_dests', table: 'd', rows: ROWS, keyCol: 'dest', costCol: 'cost', detailCol: 'detail',
        noun: '行先', nameLabel: '行　先', headerWords: ['行先'], fileBase: '営業活動報告書_行先の登録', example: '例：〇〇建設' });
    },
    meta: [
      { label: '週の開始日（月）', key: 'week', type: 'date' },
      { label: '氏名', key: 'name', w: 40 },
    ],
    stamps: [{ boxes: ['承認', '経理部長', '本部長', '部店長', '発行'] }],
    blocks: [
      migrate,
      {
        type: 'table', key: 'd', rows: ROWS, groupRows: PER, groupCopy: true, rowH: 5.3, headH: 6, dense: true,
        columns: [
          // 月日は週の開始日から自動記入（未入力なら空欄）。曜日は日付があれば実際の曜日、なければ月〜日。1日分（5行）をまとめて表示
          { label: '月日', key: 'md', w: 7, grouped: true, rowCalc: (r, v) => { const d = dayOf(v, groupOf(r)); return d ? `${d.getMonth() + 1}/${d.getDate()}` : ''; } },
          { label: '曜', key: 'dow', w: 4, grouped: true, rowCalc: (r, v) => { const d = dayOf(v, groupOf(r)); return d ? '日月火水木金土'[d.getDay()] : DOW[groupOf(r) - 1]; } },
          { label: '行　先', key: 'dest', w: 18, fit: true },
          { label: '実施報告', key: 'report', w: 35, fit: true },
          // 2026-12-07 ユーザー指定：経費は 10,000 円台まで入る幅にして、そのぶん費用明細を広く。入りきらない金額は文字を小さく（fit）
          { label: '経費', key: 'cost', w: 7.5, type: 'money', fit: true },
          { label: '費用明細', key: 'detail', w: 28.5, type: 'textarea', plain: true, lines: 1, fit2: true }, // 入りきらないときは2段に折り返して小さく
        ],
        // 合計 ＝ 交通費（経費の合計）＋ その他（元の Excel と同じ。2026-12-07 ユーザー指定）
        foot: [[{ label: '合　計', span: 4 }, { key: 'total', type: 'calc', fit: true, calc: (n) => costSum(n) + n('other') }, { label: '', lbl: false }]],
      },
      { type: 'row', items: [
        { type: 'notes', items: ['※ 1週間ごとに回送すること。', '※ 月日・曜日は、週の開始日から自動で入ります。',
          '※ 交通費は、経費の合計が自動で入ります。電話代など経費の欄に入れない費用は、内訳の「その他」に記入してください（合計に含まれます）。'] },
        { type: 'grid', w: 45, rows: [
          // 交通費は経費の合計（自動）。その他は手入力
          [{ label: '内訳', span: 4, rs: 2 }, { label: '交通費', key: 'kotsu', type: 'calc', calc: (n) => costSum(n), unit: '円', span: 20, lw: 6 }],
          [{ label: 'その他', key: 'other', type: 'money', unit: '円', span: 20, lw: 6 }],
        ] },
      ] },
    ],
  };
})();
