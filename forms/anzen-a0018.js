// 本-安全-A0018 私有車使用許可願書（品質記録様式。元Excel：本-安全-A0018私有車使用許可願書.xls、A4縦1ページ）
// 一般書式の申請書（般-53）と同じ形：押印欄は右上（元は右下に横一列）、右端の申請者にデート印（本文の氏名の「印」はなし）
// 支店長は本部長・RE部長の欄を共用、工事長の欄は工事長だけ
(function () {
  const DOW = '日月火水木金土';
  // 使用期間（自・至）：年月日＋曜日＋時刻を1つの欄に
  const when = (p, head, tail) => ({ key: `${p}W`, type: 'inline', span: 20, parts: [
    head, { key: `${p}Date`, type: 'date', jp: true, w: 38 },
    { key: `${p}Dow`, type: 'calc', align: 'left', w: 10, calc: (n, v) => (v[`${p}Date`] ? `（${DOW[new Date(v[`${p}Date`] + 'T00:00').getDay()]}）` : '（　）') },
    { key: `${p}Time`, type: 'time', w: 24 }, tail] });

  FORM_DEFS['anzen-a0018'] = {
    code: '本-安全-A0018', title: '私有車使用許可願書',
    seitei: '10/04/01', kaitei: '26/12/16', // フッター：制定日は元の様式のまま、最終改訂日はユーザー指定（26/12/16 に。2026-12-21 ユーザー指定）
    selfStamp: '申請者',
    meta: [{ label: '作成日', key: 'date', type: 'date' }],
    stamps: [{ boxes: ['総括安全|衛生管理者', '安全運転|管理者\n保管', '工事本部長|RE部長\n支店は支店長', '工事長', '申請者'] }],
    // desknet's NEO の申請書へ送る（2026-12-17 試作、背景版）。左が Y-Format のキー、右が desknet の部品名。fid：desknet の申請書ID
    desknet: {
      form: '本-安全-A0018 私有車使用許可願書（背景版・試作）', fid: 31,
      fields: { date: '作成日', honbu: '部署（本部・支店名）', honbuKind: '本部・支店', bu: '部', ka: '課', name: '氏名', reason: '使用理由',
        fromDate: '使用期間（自）日付', fromTime: '使用期間（自）時刻', toDate: '使用期間（至）日付', toTime: '使用期間（至）時刻', dest: '行先き',
        kmDay: '予定走行距離（1日）', kmMonth: '予定走行距離（1ヶ月）', km: '予定走行距離（km）', carType: '使用車輌（車種）', carNo: '使用車輌（登録番号）' },
      // 1日・1ヶ月：Y-Format は1つの選択（kmUnit）、desknet はチェックボックス2つ（選択肢は ✓）
      convert: {
        kmDay: (v, vals) => (vals.kmUnit === '1日' ? '✓' : ''),
        kmMonth: (v, vals) => (vals.kmUnit === '1ヶ月' ? '✓' : ''),
      },
    },
    blocks: [
      { type: 'para', text: '総括安全衛生管理者　殿' },
      { type: 'para', text: '下記のとおり、私有車の使用許可を願い出ます。' },
      { type: 'grid', lw: 4, rowH: 11, rows: [
        [{ label: '部　署', key: 'dept', type: 'inline', span: 24, parts: [
          // 支店の場合は「本部」を「支店」に切り替える（印刷には選んだほうだけ出る）
          { key: 'honbu' }, { key: 'honbuKind', type: 'select', options: ['本部', '支店'], default: '本部', w: 11 },
          { key: 'bu' }, '部', { key: 'ka' }, '課'] }],
        [{ label: '氏　名', key: 'name', span: 24 }],
        [{ label: '使用理由', key: 'reason', type: 'textarea', plain: true, h: 45, span: 24 }],
        [{ label: '使用期間', span: 4, rs: 2 }, when('from', '自', 'から')],
        [when('to', '至', 'まで')],
        [{ label: '行先き', key: 'dest', type: 'textarea', plain: true, h: 30, span: 24 }],
        // 予定走行距離は必ず記入（元の様式の注意書き）
        [{ label: '予定走行\n距離', key: 'kmW', type: 'inline', span: 24, req: true, parts: [
          // 1日・1ヶ月・距離の間を空ける（同じキーの選択肢を2つに分けて、間に空白を置く）
          '　', { key: 'kmUnit', type: 'radio', options: ['1日'] }, '　　　', { key: 'kmUnit', type: 'radio', options: ['1ヶ月'] },
          '　　　約', { key: 'km', type: 'number', w: 13 } /* 3桁まで */, '　km　　　（予定走行km数を必ず記入する事）'] }],
        [{ label: '使用車輌', span: 4, rs: 1 }, { label: '車　種', key: 'carType', lw: 3, span: 9 }, { label: '登録番号', key: 'carNo', lw: 3, span: 11 }],
      ] },
      { type: 'notes', items: [
        '※1. 私有車許可願いの事後承認は理由を問わず認めない。',
        '　2. 運転免許証の写しを添える事。',
        '　3. 車輌検査証の写しを添える事。',
        '　4. 車輌保険証の写し『自賠責保険・任意保険（対人、対物等）』を添える事。',
        '　5. 使用に際しては安全運転に徹する事。（1ヶ月以上使用する場合は運転月報を月初めに提出する）',
      ] },
      { type: 'spacer' },
    ],
  };
})();
