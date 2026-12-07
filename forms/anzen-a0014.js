// 本-安全-A0014 運転月報（品質記録様式。元Excel：本-安全-A0014運転月報.xlsx、A4縦4ページ＝表紙・1〜15日・16〜31日・安全運転3訓）
// ユーザー指定：一覧に載せるが運転月報アプリとは切り離す（紙で書く・印刷する用の様式）。運転月報アプリの印刷はこの見た目に合わせる
// ここでは記入ページの2枚（1〜15日＋15日点検、16〜31日＋合計＋末日点検）を作る。表紙と安全運転3訓はユーザー指定で不要
(function () {
  // 縦に1文字ずつ並べる。括弧は縦書き用の字形（︵︶）にして横向きに見せる（修正指示書）
  const vt = (s) => s.replace(/（/g, '︵').replace(/）/g, '︶').split('').join('\n');
  // 走行距離 ＝ 次に出庫した日の出庫時メーター − その日の出庫時メーター
  //   （元Excelは「翌日 − その日」で、土日など出庫しない日をはさむと空欄になり合計にも入らなかった → 2026-11-27 ユーザー指定で次に出庫した日に）
  // 2026-11-27 ユーザー指定：月末の下に「入庫時メーター指針」の欄（endMeter）。その月の最後に出庫した日
  //   （それより後の日に出庫時メーターが無い日。月末が土日で出庫しないときも）の走行距離 ＝ 入庫時 − その日の出庫時
  const toN = (x) => { const s = String(x ?? '').replace(/[,，\s]/g, ''); return s === '' || isNaN(Number(s)) ? null : Number(s); };
  const meter = (v, d) => toN(v[d <= 15 ? `a.${d}.meter` : `b.${d - 15}.meter`]);
  const lastDay = (v) => { const ym = ymOf(v); return ym ? new Date(ym[0], ym[1], 0).getDate() : 31; };
  const distance = (v, d) => {
    const L = lastDay(v);
    if (d > L) return '';
    const m0 = meter(v, d);
    if (m0 == null) return '';
    for (let x = d + 1; x <= L; x++) { const m1 = meter(v, x); if (m1 != null) return m1 - m0; } // 次に出庫した日
    const e = toN(v.endMeter); // 月の最後の出庫 → 入庫時
    return e == null ? '' : e - m0;
  };
  const num = (s) => { const n = Number(String(s ?? '').replace(/[,，\s]/g, '')); return isNaN(n) ? 0 : n; };
  const totalDist = (v) => { let s = 0; for (let d = 1; d <= 31; d++) { const x = distance(v, d); if (x !== '') s += x; } return s; };
  const totalFuel = (v) => { let s = 0; for (let r = 1; r <= 15; r++) s += num(v[`a.${r}.fuel`]); for (let r = 1; r <= 16; r++) s += num(v[`b.${r}.fuel`]); return s; };

  // 休日（土日・祝日）。祝日は現行の祝日法どおりに計算（春分・秋分は計算式、振替休日・国民の休日も）
  const holidays = (y) => {
    const s = new Set();
    const add = (m, d) => s.add(`${m}-${d}`);
    const nthMon = (m, n) => { const w = new Date(y, m - 1, 1).getDay(); return 1 + ((8 - w) % 7) + (n - 1) * 7; };
    const k = y - 1980, leap = Math.floor(k / 4);
    add(1, 1); add(1, nthMon(1, 2)); add(2, 11); add(2, 23);
    add(3, Math.floor(20.8431 + 0.242194 * k - leap)); add(4, 29); add(5, 3); add(5, 4); add(5, 5);
    add(7, nthMon(7, 3)); add(8, 11); add(9, nthMon(9, 3)); add(9, Math.floor(23.2488 + 0.242194 * k - leap));
    add(10, nthMon(10, 2)); add(11, 3); add(11, 23);
    const has = (dt) => s.has(`${dt.getMonth() + 1}-${dt.getDate()}`);
    const base = [...s].map((md) => { const [m, d] = md.split('-').map(Number); return new Date(y, m - 1, d); });
    // 国民の休日：祝日にはさまれた平日（9月の敬老の日と秋分の日の間など）
    base.forEach((dt) => {
      const d2 = new Date(y, dt.getMonth(), dt.getDate() + 2), mid = new Date(y, dt.getMonth(), dt.getDate() + 1);
      if (has(d2) && !has(mid) && mid.getDay() !== 0) add(mid.getMonth() + 1, mid.getDate());
    });
    // 振替休日：日曜の祝日の後の、最初の祝日でない日
    base.filter((dt) => dt.getDay() === 0).forEach((dt) => {
      const n = new Date(dt); do n.setDate(n.getDate() + 1); while (has(n));
      if (n.getFullYear() === y) add(n.getMonth() + 1, n.getDate());
    });
    return s;
  };
  const ymOf = (v) => (/^\d{4}-\d{2}$/.test(v.ym || '') ? [Number(v.ym.slice(0, 4)), Number(v.ym.slice(5, 7))] : null);
  // その月にない日（2月30日など）は日付を空欄にする
  const inMonth = (v, d) => { const ym = ymOf(v); return !ym || d <= new Date(ym[0], ym[1], 0).getDate(); };
  const isHoliday = (v, d) => {
    const ym = ymOf(v);
    if (!ym || !inMonth(v, d)) return false;
    const w = new Date(ym[0], ym[1] - 1, d).getDay();
    return w === 0 || w === 6 || holidays(ym[0]).has(`${ym[1]}-${d}`);
  };

  const days = (key, start, rows, foot) => ({
    type: 'table', key, rows, rowH: 9, dense: true, headH: 12, foot, cls: foot ? 'a14-days' : null, // a14-days：月末 入庫時の行も日の行と同じ高さ（app.css）
    columns: [
      { label: '日付', key: 'day', w: 6, align: 'center', rowCalc: (r, v) => (inMonth(v, r + start - 1) ? String(r + start - 1) : '') },
      // 休日：年月を選ぶと土日・祝日に〇（クリックで付け外しできる。会社の休日など）
      { label: '休日\n〇印', key: 'hol', w: 5, type: 'mark', scope: 'ym', rowAuto: (r, v) => isHoliday(v, r + start - 1) },
      { label: '出庫時\nメーター指針\n(km)', key: 'meter', w: 13, type: 'number', dec: 0 },
      { label: '走行距離\n(km)', key: 'dist', w: 11, rowCalc: (r, v) => distance(v, r + start - 1) },
      { label: '行　先', key: 'dest', w: 25 },
      { label: '運転者', key: 'driver', w: 11 },
      { label: '運転前', key: 'alcB', w: 9, group: 'アルコール検知値\n(mg/ℓ)', align: 'center' },
      { label: '運転後', key: 'alcA', w: 9, group: 'アルコール検知値\n(mg/ℓ)', align: 'center' },
      { label: '給油\n(ℓ)', key: 'fuel', w: 11, type: 'number' },
    ],
  });

  // 日常点検（15日・末日）。結果は ○／×
  const ITEMS = [
    'ブレーキ（ききが十分か、ブレーキの液量が適正か、駐車ブレーキの引きしろが適正か）',
    'タイヤ（空気圧が適正か、亀裂損傷はないか、異常な摩耗はないか、溝の深さは十分あるか）',
    'バッテリー（液量は適正か）',
    'エンジン（冷却水・エンジンオイルの量は良いか、異音はないか、低速・加速の状態は良いか）',
    '灯火装置及び方向指示器（点灯・点滅具合は良いか、汚れ・損傷はないか）',
    'ウインド・ウォッシャー及びワイパー（噴射状態・払拭状態は良いか）',
  ];
  const checklist = (p, when) => ({ type: 'grid', cols: 25, colWidths: ['7mm', '6mm'], rowH: 5.5, dense: true, rows: [
    [{ label: vt(`点検指定日（${when}）`), span: 1, rs: ITEMS.length + 2 },
      { label: `日常点検項目（点検日${when}）`, span: 21 }, { label: '結　果', span: 3 }],
    ...ITEMS.map((t, i) => [
      { text: String(i + 1), align: 'center', span: 1 },
      { text: t, span: 20 },
      { key: `${p}${i + 1}`, type: 'select', options: ['○', '×'], align: 'center', span: 3 }]),
    [{ text: '点検結果は、異状なし〇、異常あり×、を記入し、×の場合は処置する又は自動車修理依頼書を発行する。', note: true, span: 24 }],
  ] });

  const info = { type: 'grid', lw: 3, rowH: 7, dense: true, rows: [
    [{ label: '事業所名', key: 'office', type: 'select', options: LISTS.offices, span: 7 },
      { label: '車両番号', key: 'carNo', span: 8 },
      { label: '車両管理者', key: 'kanri', lw: 4, span: 9 }],
  ] };
  // 2枚目の上：1枚目に入れた年月・車両番号・車両管理者をそのまま表示
  const ymText = (v) => (v.ym ? `${v.ym.slice(0, 4)}年 ${Number(v.ym.slice(5, 7))}月` : '');
  const info2 = { type: 'grid', lw: 3, rowH: 7, dense: true, rows: [
    [{ label: '年　月', key: 'ym2', type: 'calc', align: 'left', calc: (n, v) => ymText(v), span: 7, cls: 'a14-ym' },
      { label: '車両番号', key: 'carNo2', type: 'calc', align: 'left', calc: (n, v) => v.carNo || '', span: 8 },
      { label: '車両管理者', key: 'kanri2', type: 'calc', align: 'left', calc: (n, v) => v.kanri || '', lw: 4, span: 9 }],
  ] };

  FORM_DEFS['anzen-a0014'] = {
    code: '本-安全-A0014', title: '運転月報',
    stopped: '2026-12-03', // 使用中止（2026-12-03 ユーザー指定）。画面にマスクをかけ、入力・印刷できなくする。消せば元に戻る（catalog.js の stopped も）
    seitei: '07/08/06', kaitei: '26/11/17', // フッター：制定日は元の様式のまま、最終改訂日はユーザー指定
    selfStamp: '発行者', // 押印欄の右端（発行者）にデート印
    meta: [{ label: '年　月', key: 'ym', type: 'ym', cls: 'a14-ym' }], // 年月は大きめ（修正指示書）
    stamps: [{ boxes: ['安全運転|管理者', '副安全運転|管理者', '発行者'] }],
    pages: [
      { blocks: [info, days('a', 1, 15), checklist('mid', '15日')] },
      // 2枚目：押印欄は1枚目だけ。合計（走行距離・給油）と燃費は自動
      { stamps: [], meta: [], subtitle: '（2/2）', blocks: [info2, days('b', 16, 16, [
        // 月末の下：月末の入庫時メーター指針（出庫時メーターの列に入力。最後に出庫した日の走行距離に使う。2026-11-27 ユーザー指定）
        [{ label: '月末 入庫時', span: 2 }, { key: 'endMeter', type: 'number', dec: 0 },
          { label: '← 月末の入庫時のメーター指針（km）', lbl: false, span: 6 }]]),
        { type: 'grid', lw: 4, rowH: 7, dense: true, rows: [
          [{ label: '走行距離合計', key: 'sumDist', type: 'calc', unit: 'km', calc: (n, v) => totalDist(v), span: 8 },
            { label: '燃費≒走行距離\n合計/給油合計', key: 'nenpi', type: 'calc', unit: 'km/ℓ', dec: 1, calc: (n, v) => { const f = totalFuel(v); return f ? totalDist(v) / f : NaN; }, lw: 5, span: 9 },
            { label: '給油合計', key: 'sumFuel', type: 'calc', unit: 'ℓ', dec: 1, calc: (n, v) => totalFuel(v), lw: 3, span: 7 }],
        ] },
        checklist('end', '末日')] },
    ],
  };

  // 安-01：一般書式になった運転月報（2026-12-07 ユーザー指定）。中身は本-安全-A0014 と同じで、番号と保管部署だけ違う。
  //   一般書式なので制定日・最終改訂日は出さず、フッターは「安-01　運転月報　　保管部署：安全品質保証部」
  //   （運転月報アプリの印刷と同じ表記）。forms/59.js が FORM_NEEDS でこのファイルを読み込む。使用中止のまま（ユーザー指定）
  const an01 = Object.assign({}, FORM_DEFS['anzen-a0014'], { code: '安-01', hokan: '安全品質保証部' });
  delete an01.seitei; delete an01.kaitei;
  FORM_DEFS['59'] = an01;
})();
