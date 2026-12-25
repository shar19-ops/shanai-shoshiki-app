/* 社内書式アプリ 共通レンダラー
 * forms/<id>.js が FORM_DEFS に定義を登録し、ここで統一レイアウトに描画する。
 * 入力値はブラウザ(localStorage)に自動保存。サーバーへの送信は一切しない。
 */
(function () {
  'use strict';

  const APP_VERSION = 'v2026.11.04';
  const STORE_PREFIX = 'shoshiki:';
  window.FORM_DEFS = window.FORM_DEFS || {};
  // 複数の帳票で使う選択肢（元Excelの入力規則から）
  window.LISTS = {
    offices: ['本店', '東関東支店', '横浜支店', '大阪支店', '名古屋支店', '仙台支店', '北関東支店'],
    // 事業所コード（2026-11-12 基幹系の変更に合わせて差し替え。ユーザー指定）
    officeCodes: [['100', '100 本店'], ['200', '200 横浜支店'], ['300', '300 東関東支店'], ['400', '400 北関東支店'], ['500', '500 大阪支店'], ['600', '600 仙台支店'], ['700', '700 名古屋支店']],
    // 前の事業所コード → 新しいコード（保存済みの下書き・JSONを開いたときに置き換える。事業所名で対応）
    officeCodesOld: { '010': '100', '030': '200', '020': '300', '090': '400', '040': '500', '060': '600', '050': '700' },
    // 部署コード（工-04 の 31・33、営-06 の 45・46）。2026-11-12 基幹系の変更で3桁に（ユーザー指定。155 工事管理部は念のため追加）
    bushoCodes: ['140：営業本部', '121：第一工事本部', '122：第二工事本部', '125：ＲＥ部', '155：工事管理部',
      '200：横浜支店', '300：東関東支店', '400：北関東支店', '500：大阪支店', '600：仙台支店', '700：名古屋支店'],
    // 前の部署コード（5桁）で保存された下書き・JSONは、開いたときに新しいコードに置き換える
    bushoCodesOld: { '01040：営業本部': '140：営業本部', '01021：第1工事本部': '121：第一工事本部', '01022：第2工事本部': '122：第二工事本部',
      '01023：ＲＥ部': '125：ＲＥ部', '03000：横浜支店': '200：横浜支店', '02000：東関東支店': '300：東関東支店', '09000：北関東支店': '400：北関東支店',
      '04000：大阪支店': '500：大阪支店', '06000：仙台支店': '600：仙台支店', '05000：名古屋支店': '700：名古屋支店' },
    depts: ['営業部', '工事部', 'RE部', '経理部', '見積部', '設計部', 'CAD部', '情報S部', '安全品質保証部', '購買部', '総務部'],
  };

  // ---------- 小物 ----------
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  };
  const toNum = (s) => {
    if (s == null) return NaN;
    // 「▲」「△」で始まる数はマイナス（minusMark の帳票の表示を読み戻すため）
    const t = String(s).replace(/[,，\s¥￥円]/g, '').replace(/^[▲△]/, '-').replace(/[０-９．－]/g, (c) => '0123456789.-'['０１２３４５６７８９．－'.indexOf(c)]);
    return t === '' ? NaN : Number(t);
  };
  // minusMark：帳票の数値（金額・自動計算）のマイナスを「-」でなく「▲」で表示（2026-11-30 ユーザー指定。工-04）
  const fmtNum = (n, dec) => (isNaN(n) ? '' : def && def.minusMark && n < 0 ? def.minusMark + fmtNum(-n, dec)
    : n.toLocaleString('ja-JP', { maximumFractionDigits: dec == null ? 2 : dec }));
  const fmtDate = (iso, style) => {
    // 未入力なら手書き用の枠を残す
    if (!iso) return { ym: '　　　年　　月', md: '　　月　　日', short: '　 /　 /', 'm/d': '　 /', 'yy/mm/dd': '　 /　 /' }[style] || '　　　年　　月　　日';
    const [y, m, d] = iso.split('-').map(Number);
    if (style === 'yy/mm/dd') return `${String(y).slice(-2)}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`; // 0埋め（本-品質-A0051 の承認印の日付）
    if (style === 'm/d') return `${m}/${d}`; // 月/日だけ（本-品質-A0020 の手直期限など、元の様式が「/」の欄）
    if (style === 'ym') return `${y}年 ${m}月`;
    if (style === 'md') return `${m}月 ${d}日`;
    if (style === 'short') return `${String(y).slice(-2)}/${m}/${d}`; // 幅の狭い欄（台帳など）
    return `${y}年 ${m}月 ${d}日`;
  };

  // ---------- 状態 ----------
  let def, values = {}, storeKey, saveTimer;
  const inputs = {};   // key -> element(s)
  let groupClip = null; // 明細表の「この日をコピー」で覚えた内容（組の行×入力列）
  const calcs = [];    // 再計算関数

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(storeKey, JSON.stringify(values));
        setSaved('下書き保存済み');
      } catch (e) { setSaved('保存できません'); }
    }, 300);
  }
  function setSaved(msg) {
    const el = document.querySelector('.saved');
    if (el) el.textContent = msg;
  }
  function setVal(key, v) {
    values[key] = v;
    // 同じ項目が複数ページにある場合（No. など）は表示を揃える
    document.querySelectorAll(`[data-key="${CSS.escape(key)}"]`).forEach((el) => {
      if (el !== document.activeElement && typeof v === 'string' && el.value !== v) el.value = v;
    });
    recalc();
    save();
  }
  function recalc() { calcs.forEach((f) => f()); }

  // ---------- 入力部品 ----------
  // f: {key, type, options, placeholder, unit, align, lines, ...}
  let fitSelectCanvas = null; // 選択リストの文字の幅を測る canvas（1つを使い回す）
  function field(f) {
    // 件名（key: 'subject'）は全帳票で、長いときは1行のまま小さく、それでも入らなければ2段に（fit2。2026-11-25 ユーザー指定）
    //   type を指定した欄（2行の textarea など）はそのまま。fit2: false で外せる
    if (f.key === 'subject' && !f.type && f.fit2 !== false) f = { ...f, type: 'textarea', plain: true, lines: 1, fit2: true };
    const key = f.key;
    if (values[key] == null && f.default != null) values[key] = f.default;
    // 事業所コードの欄：前のコード（010 など）で保存された下書き・JSONは新しいコードに置き換える（2026-11-12）
    if (f.options === LISTS.officeCodes && LISTS.officeCodesOld[values[key]]) values[key] = LISTS.officeCodesOld[values[key]];
    // migrate：{ 前の値: 新しい値 }。選択肢を差し替えた欄で、前の値の下書き・JSONを置き換える（工-04 の部署コード。2026-11-12）
    if (f.migrate && f.migrate[values[key]]) values[key] = f.migrate[values[key]];
    const v = values[key] ?? f.default ?? '';
    const type = f.type || 'text';
    let el;

    if (type === 'static') return h('div', { class: 'cell-wrap' }, f.text || '');

    if (type === 'date' || type === 'ym' || type === 'time') {
      const show = (x) => (type === 'time' ? (x ? x.replace(/^0?(\d+):(\d+)$/, '$1時$2分') : '　時　分') : fmtDate(x, type === 'ym' ? 'ym' : f.style));
      const pv = h('span', { class: 'pv' }, show(v));
      el = h('input', {
        class: 'inp', type: type === 'ym' ? 'month' : type, value: v, step: type === 'time' ? 900 : null,
        oninput: (e) => { setVal(key, e.target.value); pv.textContent = show(e.target.value); },
      });
      inputs[key] = el;
      // data-dkey：日付の欄の外枠の目印（帳票から欄を探して赤枠を付けるなど。本-購買-A0004 の日付の順番の確認。2026-11-18）
      // jp：画面でも「2026年 10月 27日」の形で見せる（入力欄の文字は隠し、クリックでカレンダーを開く）
      if (f.jp && type === 'date') {
        el.addEventListener('click', () => { try { el.showPicker(); } catch (e) { /* 古いブラウザ */ } });
        return h('div', { class: 'date-wrap jp', 'data-dkey': key }, el, pv);
      }
      return h('div', { class: 'date-wrap', 'data-dkey': key }, el, pv);
    }

    if (type === 'image') return imageField(f);

    // inkan：クリックで苗字を聞いて三文判風の認印を押す欄（欄ごとに別の人。空欄で取り消し。押せる人の制限はしない）
    //   値は苗字。前に押した苗字を次の入力の初期値にする（このPCのブラウザに保存）。本-品質-A0051・A0052
    if (type === 'inkan') {
      const LAST = STORE_PREFIX + '_inkan';
      const box = h('div', { class: 'inkan-box', title: 'クリックで押印（苗字を入力）' });
      const draw = () => { box.innerHTML = values[key] ? DateStamp.inkan({ name: values[key], color: 'red' }) : '<span class="inkan-hint no-print">クリックで押印</span>'; };
      box.addEventListener('click', () => {
        let last = '';
        try { last = localStorage.getItem(LAST) || ''; } catch (e) { /* 既定値のまま */ }
        const s = prompt('押印する苗字を入力してください（空欄で取り消し）', values[key] || last);
        if (s === null) return;
        const name = s.trim().slice(0, 4);
        setVal(key, name);
        if (name) { try { localStorage.setItem(LAST, name); } catch (e) { /* noop */ } }
        draw();
      });
      draw();
      inputs[key] = box;
      return box;
    }

    // 期間（日付〜日付、kind: 'time' なら時刻〜時刻）を1つの欄に。間に縦罫線を入れない
    // dow: true なら日付の後ろに曜日（例：（木））を自動表示
    if (type === 'daterange') {
      const kind = f.kind || 'date';
      const part = (k) => {
        const parts = [field({ key: k, type: kind, jp: f.jp, style: f.style })]; // jp・style は日付の見せ方（date と同じ）
        if (f.dow) {
          const w = h('span', { class: 'range-dow' });
          calcs.push(() => { const iso = values[k]; w.textContent = iso ? '（' + '日月火水木金土'[new Date(iso + 'T00:00').getDay()] + '）' : '（　）'; });
          parts.push(w);
        }
        return parts;
      };
      return h('div', { class: 'range-wrap' }, ...part(key), h('span', { class: 'range-sep' }, '〜'), ...part(f.key2));
    }

    // inline：1つの欄に選択肢・入力欄・文字を罫線なしで並べる。parts: [文字 | 入力部品の定義（w で幅mm）]
    //   例：作業区分「□単独作業 □共同作業 [　]名」、雇用区分「…□その他（[　　]）」
    //   stack: true なら上下に積む（例：届出警察署の名称とTELを、間に横罫線を入れずに2段で）
    if (type === 'inline') {
      return h('div', { class: 'cell-wrap inline-wrap' + (f.stack ? ' stack' : '') }, f.parts.map((p) => (typeof p === 'string'
        ? h('span', { class: 'unit' }, p)
        // 選択肢は中身の幅、入力欄は残りの幅（w を指定すればその幅mm）
        : h('span', { class: 'iw', style: p.w ? `width:${p.w}mm;flex-shrink:0` : (p.type === 'radio' || p.type === 'checks') ? 'flex:none' : 'flex:1;min-width:0' }, field(p)))));
    }

    // mark：クリックで印（既定は〇）を付け外しする欄。auto(values) が true の日は自動で印（例：休日）
    //   値は '1'（手で付けた）・'0'（手で外した）・''（自動のまま）。scope の項目（例：年月）があれば
    //   「年月|1」の形で持ち、年月を変えると手で付け外しした印は無効になる（自動に戻る）
    if (type === 'mark') {
      const mark = f.mark || '〇';
      el = h('button', { type: 'button', class: 'inp mark-btn', title: 'クリックで印を付け外し' });
      const pre = () => (f.scope ? `${values[f.scope] || ''}|` : '');
      const manual = () => { const s = String(values[key] ?? ''); return s.startsWith(pre()) ? s.slice(pre().length) : ''; };
      const on = () => (manual() === '1' || (manual() !== '0' && !!(f.auto && f.auto(values))));
      el.addEventListener('click', () => {
        const auto = !!(f.auto && f.auto(values));
        const next = !on();
        setVal(key, next === auto ? '' : pre() + (next ? '1' : '0')); // 自動と同じなら自動に戻す
      });
      calcs.push(() => { el.textContent = on() ? mark : ''; });
      inputs[key] = el;
      return el;
    }

    if (type === 'checks' || type === 'radio') {
      const multi = type === 'checks';
      const cur = new Set(multi ? (Array.isArray(v) ? v : []) : [v]);
      const name = 'r_' + key;
      // nowrap：選択肢を折り返さず1行に（性別など幅の狭い欄）
      const wrap = h('div', { class: 'checks', style: (f.vertical ? 'flex-direction:column;align-items:flex-start' : f.nowrap ? 'flex-wrap:nowrap;gap:0 2mm;padding:1mm 1.5mm' : '') + (f.align === 'center' ? ';justify-content:center' : '') },
        // labels：選択肢の表示（値と別にするとき。'' なら箱だけ）
        f.options.map((o, i) => {
          const cb = h('input', {
            type: multi ? 'checkbox' : 'radio', name, value: o, checked: cur.has(o),
            onchange: () => {
              if (multi) setVal(key, [...wrap.querySelectorAll('input:checked')].map((x) => x.value));
              else setVal(key, cb.checked ? o : '');
            },
            onclick: (e) => { // ラジオも再クリックで解除できるように
              if (!multi && values[key] === o && cb.dataset.was === '1') { cb.checked = false; setVal(key, ''); }
              cb.dataset.was = cb.checked ? '1' : '0';
            },
          });
          cb.dataset.was = cur.has(o) ? '1' : '0';
          return h('label', null, cb, h('span', { class: 'box' }), f.labels ? f.labels[i] : o);
        }));
      inputs[key] = wrap;
      return wrap;
    }

    if (type === 'select') {
      // options は 'A' または ['値', '表示名']。codeOnly なら選んだ後は値（コード）だけを表示し、一覧を開いたときだけ表示名を出す
      const opts = f.options.map((o) => (Array.isArray(o) ? o : [o, o]));
      const labels = (full) => [...el.options].slice(1).forEach((op, i) => { op.textContent = full ? opts[i][1] : opts[i][0]; });
      el = h('select', {
        class: 'inp' + (f.align === 'center' ? ' center' : ''),
        onchange: (e) => { setVal(key, e.target.value); if (f.codeOnly) labels(false); },
        onmousedown: f.codeOnly ? () => labels(true) : null,
        onkeydown: f.codeOnly ? () => labels(true) : null,
        onblur: f.codeOnly ? () => labels(false) : null,
      }, h('option', { value: '' }, f.placeholder || ''), opts.map(([ov, ol]) => h('option', { value: ov, selected: ov === v }, f.codeOnly ? ov : ol)));
      if (f.codeOnly) window.addEventListener('beforeprint', () => labels(false)); // 印刷は必ずコードだけ
      // 選んだ文字が欄に入りきらないときは文字を小さくする（下限 5.5pt。文字の欄の自動 fit と同じ。fit: false で外す。2026-11-27 ユーザー指摘）
      //   select は scrollWidth で測れないので、選んだ文字の幅を canvas で測る
      if (f.fit !== false) {
        const sel = el;
        let done = null;
        const fit = (force) => {
          const op = sel.options[sel.selectedIndex];
          const text = op ? op.textContent : '';
          if (force !== true && text === done) return;
          if (!sel.clientWidth) { done = null; return; }
          done = text;
          sel.style.fontSize = '';
          if (!text) return;
          const cs = getComputedStyle(sel);
          const avail = sel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
          const ctx = (fitSelectCanvas = fitSelectCanvas || document.createElement('canvas')).getContext('2d');
          let px = parseFloat(cs.fontSize);
          const width = () => { ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${px}px ${cs.fontFamily}`; return ctx.measureText(text).width; };
          let pt = px * 0.75;
          while (width() > avail && pt > (f.fitMin || 5.5)) { pt -= 0.25; px = pt / 0.75; }
          if (pt < parseFloat(cs.fontSize) * 0.75) sel.style.fontSize = pt + 'pt';
        };
        sel.addEventListener('change', () => fit(true));
        calcs.push(() => requestAnimationFrame(fit)); // 開いたとき・ファイルを開いたとき
        requestAnimationFrame(fit);
        if (document.fonts) document.fonts.ready.then(() => fit(true)); // 字形が読み込まれてから測り直す
      }
    } else if (type === 'textarea') {
      const lines = f.lines || 4;
      el = h('textarea', {
        class: 'inp' + (f.plain ? ' plain' : '') + (f.align === 'center' ? ' center' : ''), rows: lines,
        style: f.plain && !f.fitBox ? '' : `height:calc(${lines} * 7mm + 2mm)`,
        placeholder: f.placeholder || '',
        maxlength: f.maxlength || null, // 文字数の上限（工-11 の件名など）
        oninput: (e) => setVal(key, e.target.value),
      });
      el.value = v;
      // fit2：1行の欄で、入りきらないときはまず1行のまま小さく（7ptまで）、それでも入らなければ2段に折り返して
      //   2段が欄に収まるまで小さくする（下限 4.5pt）。Enter で改行して2段目に書くこともできる（工-02 日報の費用明細。2026-11-13 ユーザー指定）
      if (f.fit2) {
        const ta = el;
        ta.classList.add('fit2');
        const over = () => ta.scrollWidth > ta.clientWidth + 1 || ta.scrollHeight > ta.clientHeight + 1;
        const fit = () => {
          ta.style.fontSize = ''; ta.style.whiteSpace = 'pre'; ta.style.paddingTop = '';
          // 行の高さを欄の高さに合わせる前に、いったん元に戻してから測る（前に付けた行の高さで欄が押し広げられ、
          //   それをまた測って…と伸び続けるのを防ぐ。押印欄の横に引き伸ばされる表の件名など。2026-11-25）
          ta.style.lineHeight = '1';
          ta.style.lineHeight = ta.clientHeight ? `${ta.clientHeight}px` : '';
          ta.classList.remove('two');
          if (!ta.value || !ta.clientWidth) return;
          let pt = parseFloat(getComputedStyle(ta).fontSize) * 0.75; // px → pt
          if (!ta.value.includes('\n')) {
            while (over() && pt > 7) { pt -= 0.25; ta.style.fontSize = pt + 'pt'; }
            if (!over()) return;
          }
          ta.classList.add('two'); ta.style.whiteSpace = 'pre-wrap'; ta.style.lineHeight = '1.12';
          while (over() && pt > 4.5) { pt -= 0.25; ta.style.fontSize = pt + 'pt'; }
          // vcenter：2段のときも縦の中央に（欄が高いとき上に寄らないように。本-工務-A0070 の追加の見出し。2026-11-25 ユーザー指定）
          if (f.vcenter) {
            const H = ta.clientHeight;
            ta.style.height = '0px';
            const ch = ta.scrollHeight; // 文字の高さ（上下の余白を含む）
            ta.style.height = '';
            if (H > ch) ta.style.paddingTop = `calc(.1mm + ${(H - ch) / 2}px)`;
          }
          ta.scrollTop = 0;
        };
        ta.addEventListener('input', fit);
        ta.addEventListener('blur', () => { ta.scrollLeft = 0; fit(); });
        calcs.push(() => requestAnimationFrame(fit)); // 開いたとき・貼り付けやコピーで値が変わったとき
        requestAnimationFrame(fit);
      }
      // fitBox：複数行の欄で、長い文章は欄の高さに収まるまで文字を小さくする（下限 4pt。印刷で切れないように。
      //   罫線なし（plain: true と一緒に使う）。本-安全-A0001 の検査時の作業内容。2026-11-30 ユーザー指定）
      //   罫線ありの欄でも使える：収まるうちは罫線のまま、はみ出すときだけ罫線を消して行を詰め、小さくする（本-総務-A0012。2026-12-11）
      if (f.fitBox) {
        const ta = el;
        ta.classList.add('fit-box');
        const fit = () => {
          // data-pt：利用者が選んだ文字の大きさ（pt）。そこから始めて、入りきらなければ小さくする（本-安全-A0015。2026-12-14）
          ta.style.fontSize = ta.dataset.pt ? ta.dataset.pt + 'pt' : ''; ta.style.lineHeight = ''; ta.style.minHeight = '';
          ta.classList.remove('shrunk');
          const H = ta.clientHeight; // 元の文字の大きさでの欄の高さ
          if (!ta.value || !H) return;
          if (ta.scrollHeight <= H) return; // 入りきるならそのまま
          // 高さが文字の大きさで決まる欄（所見などの grow）は、文字を小さくすると欄も縮んでしまうので、元の高さを下限に
          ta.style.minHeight = H + 'px';
          let pt = parseFloat(getComputedStyle(ta).fontSize) * 0.75; // px → pt
          // 罫線のある欄（plain なし）は、小さくするときだけ罫線を消す（行の間隔を詰めると罫線と文字がずれるため。本-総務-A0012。2026-12-11）
          ta.classList.add('shrunk');
          ta.style.lineHeight = '1.25';
          // 1px でもはみ出すと印刷でスクロールバーが出る（A0047 の現況）ので、ぴったり収まるまで
          while (ta.scrollHeight > H && pt > 4) { pt -= 0.25; ta.style.fontSize = pt + 'pt'; }
          ta.scrollTop = 0;
        };
        ta.addEventListener('input', fit);
        ta.addEventListener('blur', fit);
        calcs.push(() => requestAnimationFrame(fit));
        requestAnimationFrame(fit);
        if (document.fonts) document.fonts.ready.then(fit);
      }
    } else if (type === 'calc') {
      // editable：自動計算のまま、手で金額を入れ直せる（経-03 の今回請求額。2026-12-04 ユーザー指定）
      //   入れた値を優先し（<key>.man に印）、欄を空にすると自動計算に戻る。手で入れた値はほかの計算（消費税など）にも使われる
      const ed = !!f.editable, manKey = `${key}.man`;
      el = h('input', { class: 'inp calc' + (ed ? ' calc-ed' : '') + (f.align === 'left' ? '' : ' num'), readonly: !ed, tabindex: ed ? null : -1,
        inputmode: ed ? 'decimal' : null, title: ed ? '自動計算です。金額を入れると手入力の金額になります（消すと自動計算に戻ります）' : null });
      if (f.align === 'center') el.classList.add('center');
      if (ed) {
        el.addEventListener('input', () => {
          const man = el.value.trim() !== '';
          values[manKey] = man ? '1' : '';
          setVal(key, el.value);
        });
        el.addEventListener('blur', () => {
          if (!values[manKey]) { recalc(); return; } // 空にした → 自動計算に戻す
          const n = toNum(el.value);
          // editText：文字の欄（工番など）は数字だけでもカンマを付けない（工-02 の内訳の工番。2026-12-21）
          if (!isNaN(n) && !f.editText) { el.value = fmtNum(n, f.dec ?? 0); setVal(key, el.value); }
        });
      }
      calcs.push(() => {
        if (ed) {
          el.classList.toggle('calc-man', !!values[manKey]);
          if (values[manKey]) { if (el !== document.activeElement) el.value = values[key] ?? ''; return; } // 手入力の金額を優先
        }
        const n = f.calc(getNum, values);
        if (typeof n === 'string') el.value = n;
        else el.value = n == null || isNaN(n) || (n === 0 && !f.showZero) ? '' : fmtNum(n, f.dec ?? 0);
        values[key] = el.value;
      });
      // fit：自動計算の値が入りきらないときは文字を小さく（下限 5.5pt。営-01 の合計。2026-12-07）
      if (f.fit) {
        const shrink = () => {
          el.style.fontSize = '';
          if (!el.value || !el.clientWidth || el.scrollWidth <= el.clientWidth + 1) return;
          let pt = parseFloat(getComputedStyle(el).fontSize) * 0.75;
          while (el.scrollWidth > el.clientWidth + 1 && pt > 5.5) { pt -= 0.25; el.style.fontSize = pt + 'pt'; }
        };
        calcs.push(() => requestAnimationFrame(shrink));
      }
    } else {
      const isNum = type === 'number' || type === 'money';
      el = h('input', {
        // 数値は右寄せ（align: 'left' なら左寄せ。例：「￥」を付けた契約金額）
        class: 'inp' + (isNum && f.align !== 'left' ? ' num' : '') + (f.align === 'center' ? ' center' : ''),
        type: 'text', value: v, placeholder: f.placeholder || '',
        inputmode: f.inputmode || (isNum ? 'decimal' : (type === 'tel' || type === 'zip' ? 'tel' : null)),
        maxlength: f.maxlength || null,
        list: f.suggest ? 'dl_' + key : null,
        oninput: (e) => setVal(key, e.target.value),
        onblur: isNum ? (e) => {
          const n = toNum(e.target.value);
          if (!isNaN(n)) { e.target.value = fmtNum(n, f.dec ?? (type === 'money' ? 0 : 2)); setVal(key, e.target.value); }
        } : null,
      });
      // fit：欄に入りきらない文字は、入りきるまで文字を小さくする（下限 5.5pt。工-02 日報の費用明細など。2026-11-13 ユーザー指定）
      //   2026-11-25 ユーザー指定：文字の欄（数字・金額以外）は指定がなくても自動で fit。入りきるあいだは今の大きさのまま。fit: false で外せる
      if (f.fit ?? !isNum) {
        const input = el;
        let done = null; // 前に合わせたときの値。同じ値なら測り直さない（欄が多い帳票で、入力のたびに全部の欄を測って重くならないように）
        const fit = (force) => {
          if (force !== true && input.value === done) return;
          if (!input.clientWidth) { done = null; return; } // 見えていない欄（隠れたページなど）は次の機会に
          done = input.value;
          if (input.style.fontSize) input.style.fontSize = '';
          // fitPh：空欄のときは案内文（placeholder）が入りきるように小さくする（印刷にも出す案内文。工-13 の備考。2026-11-30 ユーザー指定）
          //   測るあいだだけ value に案内文を入れ、すぐ空に戻す（input イベントは起きないので保存されない）
          const ph = !input.value && f.fitPh && input.placeholder;
          if (ph) input.value = input.placeholder;
          if (input.value && input.scrollWidth > input.clientWidth + 1) { // 入りきるならそのまま
            let pt = parseFloat(getComputedStyle(input).fontSize) * 0.75; // px → pt
            while (input.scrollWidth > input.clientWidth + 1 && pt > (f.fitMin || 5.5)) { pt -= 0.25; input.style.fontSize = pt + 'pt'; } // fitMin：下限を変える（狭い日付欄など）
          }
          if (ph) { input.value = ''; input.scrollLeft = 0; }
        };
        input.addEventListener('input', () => fit(true));
        input.addEventListener('blur', () => { input.scrollLeft = 0; fit(true); });
        calcs.push(() => requestAnimationFrame(fit)); // 開いたとき・貼り付けやコピーで値が変わったとき
        requestAnimationFrame(fit);
      }
    }
    inputs[key] = el;
    el.dataset.key = key;
    const parts = [el];
    // suggest：入力の候補。'値' または ['値', '説明']（説明は候補の一覧に並べて出す。工-11 の区分など）
    if (f.suggest) parts.push(h('datalist', { id: 'dl_' + key }, f.suggest.map((o) => (Array.isArray(o) ? h('option', { value: o[0], label: `${o[0]} ${o[1]}` }) : h('option', { value: o })))));
    if (f.prefix || f.unit) {
      return h('div', { class: 'cell-wrap' },
        f.prefix ? h('span', { class: 'unit' }, f.prefix) : null, ...parts,
        // unitInkan：「印」の位置に本人欄と同じ苗字の三文判風の認印（本人欄の印と一緒に押される。本-安全-A0001 の検査者＝発行者。修正指示書）
        f.unit ? (f.unitInkan ? h('span', { class: 'unit self-inkan', title: 'クリックで押印', onclick: clickSelfStamp }, f.unit)
          : f.nameInkan ? nameInkan(key, f) : h('span', { class: 'unit' }, f.unit)) : null);
    }
    return parts.length > 1 ? h('div', { style: 'height:100%' }, ...parts) : el;
  }
  const getNum = (key) => { const n = toNum(values[key]); return isNaN(n) ? 0 : n; };

  // 画像欄（案内図など）：ファイル選択 or 貼り付け。縮小してJPEGで保存する。
  function imageField(f) {
    const key = f.key;
    const img = h('img', { class: 'img-view', alt: '' });
    const hint = h('div', { class: 'img-hint no-print' },
      'クリックで画像を選択、または Ctrl+V で貼り付け（地図のスクリーンショット等）');
    const file = h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: (e) => e.target.files[0] && load(e.target.files[0]) });
    const del = h('button', { class: 'img-del no-print', onclick: (e) => { e.stopPropagation(); setVal(key, ''); show(); } }, '画像を削除');
    const box = h('div', { class: 'img-field', tabindex: 0, onclick: () => file.click(),
      onpaste: (e) => {
        const it = [...(e.clipboardData?.items || [])].find((x) => x.type.startsWith('image/'));
        if (it) { e.preventDefault(); load(it.getAsFile()); }
      } }, img, hint, del, file);
    function show() {
      const v = values[key];
      img.src = v || ''; img.style.display = v ? '' : 'none';
      hint.style.display = v ? 'none' : ''; del.style.display = v ? '' : 'none';
    }
    function load(blob) { shrinkImage(blob, 1600, 0.85, (data) => { setVal(key, data); show(); }); }
    show();
    return box;
  }

  // 画像を長辺 max px までに縮めて JPEG の data URL にする（ブラウザ内の保存容量を節約）
  function shrinkImage(blob, max, quality, done) {
    const url = URL.createObjectURL(blob);
    const im = new Image();
    im.onload = () => {
      const s = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement('canvas');
      c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // 透過PNGの背景を白に
      g.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      done(c.toDataURL('image/jpeg', quality));
    };
    im.src = url;
  }

  // ---------- 本人欄のデート印 ----------
  // 苗字・役職・色の設定は全帳票共通で1つだけ持つ。押すのは def.selfStamp の欄だけ（承認欄などは手押し）。
  const STAMP_KEY = STORE_PREFIX + '_stamp';
  const TITLES = ['', '副長', '課長', '工事長', '支店長', '部長', '本部長', '取締役', '常務', '本店長'];
  // 伝票アプリと同じ：課長以下は黒、工事長以上は朱
  const TITLE_COLOR = { '': 'black', '副長': 'black', '課長': 'black' };
  const STAMP_DEFAULT = { enabled: true, sei: '', title: '', color: 'black', office: '' };
  let stampCfg = { ...STAMP_DEFAULT };
  try { stampCfg = { ...STAMP_DEFAULT, ...JSON.parse(localStorage.getItem(STAMP_KEY) || '{}') }; } catch (e) { /* 既定値のまま */ }

  function saveStampCfg() {
    try { localStorage.setItem(STAMP_KEY, JSON.stringify(stampCfg)); } catch (e) { /* noop */ }
    renderSelfStamps();
  }
  // 押した印は values._selfStamp に残す（ファイルに保存されるので、誰が開いても同じ印が出る。2026-11 ユーザー指定）
  //   { sei, title, color, office, date }。date は押した日（帳票の日付の欄があるときはそちらを使う）
  const pressedStamp = () => { const v = values._selfStamp; return v && v.sei ? v : null; };
  // 日付は帳票の作成日・発行日（def.stampDate、既定 'date'）。未入力なら押した日、押す前（設定の見本）は今日。
  const isoParts = (iso) => { const [y, m, d] = iso.split('-').map(Number); return { year: y, month: m, day: d }; };
  function stampDate(c) {
    const iso = values[def.stampDate || 'date'];
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return isoParts(iso);
    if (c && /^\d{4}-\d{2}-\d{2}$/.test(c.date || '')) return isoParts(c.date);
    return new Date();
  }
  function stampSvg(c = stampCfg) {
    if (!c.sei || c.enabled === false) return '';
    // selfStampStyle: 'inkan'：デート印ではなく三文判風の認印（苗字だけ、朱。本-品質-A0020 の検査者。ユーザー指定）
    if (def.selfStampStyle === 'inkan') return DateStamp.inkan({ name: c.sei, color: 'red' });
    // 役職なし：苗字を上下に分割／役職あり：上に苗字・下に役職／支店長：上に事業所名（「支店」を除く）
    //   帳票の「事業所」の欄がコード（'500' など。11/12 の新コード。前のコード '040' も）なら事業所名に読み替える
    //   （読み替えないと印に「500」と出ていた。2026-11-27 ユーザー指摘）
    const officeName = (v) => {
      const s = String(v || ''), code = LISTS.officeCodesOld[s] || s;
      const hit = LISTS.officeCodes.find(([cd]) => cd === code);
      return hit ? hit[1].replace(/^\d+\s*/, '') : s;
    };
    //   事業所は押印設定で選んだもの（その支店長の支店）を優先。帳票の事業所の欄は、押印設定に事業所がないときだけ
    //   （前は帳票の欄を優先していて、案件の事業所が本店だと大阪支店長の印に「本店」と出た。2026-11-27 ユーザー指摘）
    const names = c.title === '支店長' ? { nameTop: officeName(c.office || values.office).replace(/支店$/, ''), nameBottom: '支店長' }
      : c.title ? { nameTop: c.sei, nameBottom: c.title } : { name: c.sei };
    return DateStamp.svg({ ...names, date: stampDate(c), color: c.color });
  }
  function renderSelfStamps() {
    const p = pressedStamp();
    const svg = p ? stampSvg(p) : '';
    document.querySelectorAll('.self-stamp').forEach((el) => {
      el.innerHTML = svg || (el.dataset.empty === '印' ? '<span class="stamp-mark">印</span>' : '<span class="self-hint no-print">クリックで<br>押印</span>');
      // 押していないときは、押印部に薄く印字する役職名（'見積依頼書\n発行' の「発行」など）を残す（2026-11-18 本-購買-A0004）
      if (!svg && el.dataset.roles) el.prepend(h('div', { class: 'sb-roles' }, ...el.dataset.roles.split('\n').flatMap((r, i) => (i ? [h('br'), r] : [r]))));
    });
    const inkan = p ? DateStamp.inkan({ name: p.sei, color: 'red' }) : '';
    document.querySelectorAll('.self-inkan:not(.name-inkan)').forEach((el) => { el.innerHTML = '印' + inkan; el.classList.toggle('on', !!inkan); });
  }
  // nameInkan：「印」の位置に、その欄の人の苗字で三文判風の認印（本人欄とは別の人。本-安全-A0001 の作業所長名。2026-11-30 ユーザー指定）
  //   クリックで苗字を確かめて押す（欄の名前の空白の前を苗字の候補に）。押してあればクリックで取り消し。苗字は key + 'Inkan' に保存
  function nameInkan(key, f) {
    const k = f.nameInkan === true ? key + 'Inkan' : f.nameInkan;
    const el = h('span', { class: 'unit self-inkan name-inkan', title: 'クリックで押印' });
    const draw = () => { const sei = String(values[k] || ''); el.innerHTML = '印' + (sei ? DateStamp.inkan({ name: sei, color: 'red' }) : ''); el.classList.toggle('on', !!sei); };
    el.addEventListener('click', () => {
      const cur = String(values[k] || '');
      if (cur) { if (confirm(`「${cur}」の印を取り消しますか？`)) { setVal(k, ''); draw(); } return; }
      const guess = String(values[key] || '').trim().split(/[\s　]+/)[0].slice(0, 4);
      const sei = (prompt(`${f.label || ''}の印に入れる苗字（4文字まで）`, guess) || '').trim().slice(0, 4);
      if (sei) { setVal(k, sei); draw(); }
    });
    draw();
    return el;
  }
  // 本人欄のクリック：押してあれば取り消しの確認、まだなら押す（苗字が未設定なら先に押印設定を開き、閉じたら押す）
  function clickSelfStamp() {
    const p = pressedStamp();
    if (p) {
      if (confirm(`「${p.sei}」の印を取り消しますか？`)) setVal('_selfStamp', '');
      return;
    }
    const press = () => {
      const c = stampCfg;
      if (!c.sei || !c.enabled) return;
      const d = new Date(), p2 = (x) => String(x).padStart(2, '0');
      setVal('_selfStamp', { sei: c.sei, title: c.title, color: c.color, office: c.office, date: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` });
    };
    if (stampCfg.enabled && stampCfg.sei) press(); else openStampDialog(press);
  }

  function openStampDialog(after) {
    const prev = h('div', { class: 'sd-prev' });
    const upd = () => { prev.innerHTML = stampSvg() || '<span class="sd-empty">苗字を入れると<br>表示されます</span>'; };
    const set = (k, v) => { stampCfg[k] = v; saveStampCfg(); upd(); };
    const colors = ['black', 'red'].map((c) => h('input', { type: 'radio', name: 'sd_color', value: c, checked: stampCfg.color === c, onchange: () => set('color', c) }));
    const officeRow = h('label', { style: stampCfg.title === '支店長' ? '' : 'display:none' }, '事業所',
      h('select', { onchange: (e) => set('office', e.target.value) },
        LISTS.offices.filter((o) => o !== '本店').map((o) => h('option', { value: o, selected: o === stampCfg.office }, o))));
    const dlg = h('dialog', { class: 'stamp-dialog' }, h('form', { method: 'dialog' },
      h('h3', null, def.selfStampStyle === 'inkan' ? '押印設定（本人欄の認印）' : '押印設定（本人欄のデート印）'),
      h('p', { class: 'sd-note' }, '全帳票共通の設定です（このPCのブラウザにだけ保存）。本人欄をクリックすると押され、押した印はファイルに保存されます（もう一度クリックで取り消し）。日付は帳票の作成日・発行日、未入力なら押した日になります。承認・確認欄には押されません。'),
      h('div', { class: 'sd-body' },
        h('div', { class: 'sd-fields' },
          h('label', null, h('input', { type: 'checkbox', checked: stampCfg.enabled, onchange: (e) => set('enabled', e.target.checked) }), 'デート印を使う'),
          h('label', null, '苗字', h('input', { type: 'text', value: stampCfg.sei, maxlength: 4, placeholder: '例：佐藤', oninput: (e) => set('sei', e.target.value.trim()) })),
          h('label', null, '役職', h('select', { onchange: (e) => {
            const t = e.target.value;
            stampCfg.color = TITLE_COLOR[t] || 'red';
            colors.forEach((r) => { r.checked = r.value === stampCfg.color; });
            if (t === '支店長' && !stampCfg.office) stampCfg.office = LISTS.offices[1];
            officeRow.style.display = t === '支店長' ? '' : 'none';
            set('title', t);
          } }, TITLES.map((t) => h('option', { value: t, selected: t === stampCfg.title }, t || '（なし）')))),
          officeRow,
          h('div', { class: 'sd-colors' }, '色', h('label', null, colors[0], '黒'), h('label', null, colors[1], '朱（赤）'))),
        prev),
      h('div', { class: 'sd-btns' }, h('button', { value: 'close', class: 'primary' }, '閉じる'))));
    dlg.addEventListener('close', () => { dlg.remove(); if (typeof after === 'function') after(); });
    document.body.append(dlg);
    dlg.showModal();
    upd();
  }

  // ---------- ヘッダー ----------
  // d：ページの定義（押印欄の日付のキーに stampKey を前に付ける。業者ごとのページなど）
  function stampsEl(groups, cls, d) {
    if (!groups || !groups.length) return null;
    // 文字列配列だけなら1グループ扱い
    if (typeof groups[0] === 'string') groups = [{ boxes: groups }];
    // 枠の大きさは全帳票共通。'承認\n工事本部長\nRE部長' のように2行目以降があれば、
    // 1行目を見出し、残り（兼務の役職名）を押印部に薄く印字する。
    return h('div', { class: 'stamps' + (cls ? ' ' + cls : '') },
      groups.map((g) => h('div', { class: 'stamp-group' },
        g.label ? h('div', { class: 'sg-label' }, g.label) : null,
        g.boxes.map((b) => {
          const [head, ...roles] = String(b).split('\n');
          const self = def && def.selfStamp === head;
          // 見出しの '|' は改行（'総括安全|衛生管理者' のように長い役職名を2行で）
          const hl = head.split('|');
          const prefix = g.stampKey || (d && d.stampKey) || '';
          // def.stampSlash：本人欄以外の押印欄は、クリックで枠に斜線（回送不要の部署。もう一度で消す。本-品質-A0053）
          const slashKey = `${prefix}slash.${head}`;
          const slashable = def && def.stampSlash && !self;
          const box = h('div', { class: 'stamp-box' + (slashable ? ' slashable' : '') + (slashable && values[slashKey] ? ' slashed' : ''), title: slashable ? 'クリックで斜線（回送不要）' : null },
            slashable ? h('span', { class: 'sb-slash' }) : null,
            h('div', { class: 'sb-label' + (hl.length > 1 ? ' two' : head.length >= 6 ? ' tight' : '') }, hl.flatMap((s, i) => (i ? [h('br'), s] : [s]))),
            // dates：見出しの下に日付の欄。空欄なら「/　　/」を印字して手書きできるように（押印部はその分低く、枠の高さは同じ）
            // 日付の項目名は「sdate.見出し」。同じ見出しの欄が2つあるときは groups の stampKey で分ける
            g.dates ? h('div', { class: 'sb-date' }, field({ key: `${prefix}sdate.${head}`, align: 'center', placeholder: '/　　/' })) : null,
            h('div', self ? { class: 'sb-area self-stamp' + (g.dates ? ' dated' : ''), title: 'クリックで押印', onclick: clickSelfStamp, 'data-roles': roles.join('\n') || null } : { class: 'sb-area' + (g.dates ? ' dated' : '') },
              roles.length ? h('div', { class: 'sb-roles' }, roles.flatMap((r, i) => (i ? [h('br'), r] : [r]))) : null));
          if (slashable) {
            box.addEventListener('click', (e) => {
              if (e.target.closest('input')) return; // 日付の欄の入力では切り替えない
              const on = !values[slashKey];
              setVal(slashKey, on ? '1' : '');
              box.classList.toggle('slashed', on);
            });
          }
          return box;
        }))));
  }

  // ---------- 用紙の拡大・縮小（2026-11 ユーザー指定：拡大してもツールバーは大きくしない） ----------
  // transform で見た目だけ拡大する。レイアウトは常に100%で計算されるので、折り返し・行の高さ・ページ分け・印刷は拡大率で変わらない
  const ZOOM_KEY = 'shoshiki-zoom', ZOOM_MIN = 0.5, ZOOM_MAX = 2, ZOOM_STEP = 0.1;
  let zoom = 1, zoomStage = null, zoomBox = null, zoomLabel = null;
  // 要素の100%のときの高さ（getBoundingClientRect は拡大後の値を返すので割り戻す。帳票の行の高さを測るときに使う）
  const layoutH = (el) => el.getBoundingClientRect().height / zoom;
  function fitZoomStage() {
    if (!zoomStage) return;
    zoomStage.style.width = `${zoomBox.offsetWidth * zoom}px`;
    zoomStage.style.height = `${zoomBox.offsetHeight * zoom}px`;
  }
  // at：拡大の中心（画面上の座標）。その位置に見えている内容がずれないようにスクロールする
  function setZoom(next, at) {
    const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(next * 100) / 100));
    if (zoomStage && z !== zoom) {
      const cx = at ? at.x : document.documentElement.clientWidth / 2, cy = at ? at.y : document.documentElement.clientHeight / 2;
      const r = zoomBox.getBoundingClientRect(), px = (cx - r.left) / zoom, py = (cy - r.top) / zoom;
      zoom = z;
      zoomBox.style.transform = z === 1 ? '' : `scale(${z})`;
      fitZoomStage();
      const r2 = zoomBox.getBoundingClientRect();
      window.scrollBy(r2.left + px * z - cx, r2.top + py * z - cy);
    } else zoom = z;
    if (zoomLabel) zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
    try { localStorage.setItem(ZOOM_KEY, String(zoom)); } catch (e) { /* noop */ }
  }
  const stepZoom = (dir, at) => setZoom((Math.round(zoom / ZOOM_STEP) + dir) * ZOOM_STEP, at);
  // Ctrl＋ホイール（ノートPCのピンチも同じ）・Ctrl＋キー・iPad のピンチを、画面全体の拡大の代わりに用紙の拡大にする
  function bindZoomInputs() {
    let acc = 0;
    window.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      acc += e.deltaY;
      if (Math.abs(acc) < 50) return;
      stepZoom(acc < 0 ? 1 : -1, { x: e.clientX, y: e.clientY });
      acc = 0;
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.key === '+' || e.key === ';' || e.key === '=') { e.preventDefault(); stepZoom(1); }
      else if (e.key === '-') { e.preventDefault(); stepZoom(-1); }
      else if (e.key === '0') { e.preventDefault(); setZoom(1); }
    });
    let pinchFrom = 1, pinchNext = null;
    const gesture = (fn) => (e) => { e.preventDefault(); fn(e); };
    document.addEventListener('gesturestart', gesture(() => { pinchFrom = zoom; }), { passive: false });
    document.addEventListener('gesturechange', gesture((e) => {
      const first = pinchNext === null;
      pinchNext = { z: Math.round(pinchFrom * e.scale * 20) / 20, at: { x: e.clientX, y: e.clientY } };
      if (first) requestAnimationFrame(() => { setZoom(pinchNext.z, pinchNext.at); pinchNext = null; });
    }), { passive: false });
    document.addEventListener('gestureend', gesture(() => {}), { passive: false });
  }

  // タイトルが押印欄とぶつかるときは、1行に収まるまで文字を縮める
  function fitTitles() {
    // 押印欄が2段に折り返したときは、いちばん広い段の幅まで縮めてタイトル側に場所を譲る
    document.querySelectorAll('.f-header .stamps').forEach((st) => {
      st.style.width = '';
      const rows = {};
      st.querySelectorAll(':scope > .stamp-group').forEach((g) => {
        const r = g.getBoundingClientRect(), k = Math.round(r.top);
        rows[k] = rows[k] || { l: r.left, r: r.right };
        rows[k].l = Math.min(rows[k].l, r.left); rows[k].r = Math.max(rows[k].r, r.right);
      });
      const widths = Object.values(rows).map((x) => (x.r - x.l) / zoom); // 100%のときの幅で指定する
      if (widths.length > 1) st.style.width = Math.ceil(Math.max(...widths)) + 'px';
    });
    document.querySelectorAll('.f-title').forEach((el) => {
      const box = el.parentElement;
      let pt = 20;
      el.style.fontSize = ''; el.style.letterSpacing = '';
      while (el.scrollWidth > box.clientWidth && pt > 11) {
        pt -= 0.5;
        el.style.fontSize = pt + 'pt';
        el.style.letterSpacing = pt < 16 ? '.04em' : '.15em';
      }
    });
  }

  function headerEl(d) {
    const metaLeft = (d.meta || []).filter((m) => !m.under);
    const metaUnder = (d.meta || []).filter((m) => m.under);
    return h('div', { class: 'f-header' },
      h('div', { class: 'f-head-left' },
        // iso：ISOの要求事項の表示（例：'【8.4.3】外部提供者に対する情報'）。番号の後ろに間を空けて置く（ユーザー指定）
        h('div', { class: 'f-code' }, d.code, d.iso ? h('span', { class: 'f-iso' }, d.iso) : null),
        // titleSide：表題の横に置く項目（例：年度・事故種別。紙で保管したときに探しやすいように）
        d.titleSide
          ? h('div', { class: 'f-title-row' }, h('div', { class: 'f-title' }, d.title, d.subtitle ? h('span', { class: 'f-sub' }, d.subtitle) : null),
            h('div', { class: 'title-side' }, d.titleSide.map(renderBlock)))
          : h('div', { class: 'f-title' }, d.title, d.subtitle ? h('span', { class: 'f-sub' }, d.subtitle) : null),
        // meta の right: true は押印欄側（右端）に寄せる。cls で見た目を追加（big：大きめの文字、newline：次の行に置く）
        // under: true の項目は押印欄の下に置く（総-05。2026-12-21 ユーザー指定）
        metaLeft.length ? h('div', { class: 'f-meta' }, metaLeft.map(metaItem)) : null,
        // headBlocks：タイトルの下（押印欄の左側の空き）に置く項目。下端を押印欄の下端にそろえる
        d.headBlocks ? h('div', { class: 'head-blocks' }, d.headBlocks.map(renderBlock)) : null),
      metaUnder.length
        ? h('div', { class: 'f-head-right' }, stampsEl(d.stamps, d.stampClass, d), h('div', { class: 'f-meta under' }, metaUnder.map(metaItem)))
        : stampsEl(d.stamps, d.stampClass, d));
  }
  // meta の1項目。sub：同じ行の後ろに続ける入力欄（ラベルなし）。sub.showIf {key, is}：その項目がその値のときだけ出す
  //   （総-05：事業所で本店を選んだときだけ部署を選ぶ。2026-12-21 ユーザー指定）
  function metaItem(m) {
    const val = (x) => h('span', { class: 'm-val', style: x.w ? `min-width:${x.w}mm` + ((m.cls || '').split(' ').includes('fixw') ? `;width:${x.w}mm` : '') : '' }, field(x));
    const subs = (m.sub || []).map((s) => {
      const el = val(s);
      if (s.showIf) {
        const upd = () => { el.style.display = values[s.showIf.key] === s.showIf.is ? '' : 'none'; };
        calcs.push(upd); upd();
      }
      return el;
    });
    return h('div', { class: 'm-item' + (m.right ? ' right' : '') + (m.cls ? ' ' + m.cls : '') },
      h('span', { class: 'm-label' }, m.label), val(m), ...subs);
  }

  // ---------- ブロック ----------
  // grid: 24分割の表。rows: [[item, item...], ...]
  //   item: {label, key, type, span(列数・ラベル込み), lw(ラベル列数), rs(行結合), h(高さmm), text}
  function gridBlock(b) {
    const cols = b.cols || 24;
    // grow：残りの高さいっぱいに伸ばす（col の中で隣の段と下端をそろえる）
    const tbl = h('table', { class: 'grid' + (b.dense ? ' dense' : ''), style: b.grow ? 'flex:1' : null },
      // colWidths：列幅を個別に指定（例 ['31mm', null] で見出し列だけ固定幅）。未指定なら等幅
      h('colgroup', null, Array.from({ length: cols }, (_, i) => h('col', { style: b.colWidths && b.colWidths[i] ? `width:${b.colWidths[i]}` : null }))));
    const tb = h('tbody');
    b.rows.forEach((row) => {
      // 見出し行：'■ 物件情報' のような文字列だけの行
      if (typeof row === 'string') { tb.append(h('tr', null, h('td', { class: 'lbl sec', colspan: cols }, row))); return; }
      const tr = h('tr', { class: row.thin ? 'thin' : null });
      const items = Array.isArray(row) ? row : row.items;
      items.forEach((it) => {
        const rs = it.rs || null;
        // 行の高さ：項目ごとの h、なければ表全体の rowH（行間をそろえたいとき）
        const style = it.h ? `height:${it.h}mm` : b.rowH ? `height:${b.rowH}mm` : '';
        if (it.label != null && it.label !== false) {
          // key も text も無い項目はラベル単独（span 全体がラベル）
          const labelOnly = !it.key && it.text == null;
          const lw = labelOnly ? (it.span || cols) : (it.lw ?? b.lw ?? 4);
          // labelField：見出しの中に置く小さな入力欄（例：消費税額（10 ％）の税率）
          const lf = it.labelField ? h('span', { class: 'lbl-field' }, '（', field({ ...it.labelField, align: 'center' }), it.labelField.unit2 || '', '）') : null;
          tr.append(h('td', { class: 'lbl' + ((it.lalign || b.lalign) === 'left' ? ' left' : '') + (it.req ? ' req' : '') + (it.cls ? ' ' + it.cls : ''), colspan: lw, rowspan: rs, style }, ...String(it.label).split('\n').flatMap((s, i) => i ? [h('br'), s] : [s]), lf));
          const rest = (it.span || cols) - lw;
          if (rest > 0) tr.append(valueCell(it, rest, rs, style));
        } else {
          tr.append(valueCell(it, it.span || cols, rs, style));
        }
      });
      tb.append(tr);
    });
    tbl.append(tb);
    return wrapTitle(b, tbl);
  }
  function valueCell(it, span, rs, style) {
    if (it.stampCell) {
      return h('td', { class: 'stamp-cell', colspan: span, rowspan: rs, style },
        h('div', { class: 'self-stamp', 'data-empty': '印', title: 'クリックで押印', onclick: clickSelfStamp }));
    }
    // stamps：表の中の押印欄（stamps と同じ groups。欄の右下に置く。本-品質-A0015）
    if (it.stamps) return h('td', { class: 'stamps-cell', colspan: span, rowspan: rs, style }, stampsEl(it.stamps, null, def));
    // cls：文字だけの欄の見た目を追加（例：欄の見出し）
    if (it.text != null && !it.key) return h('td', { class: (it.note ? 'note' : 'txt') + (it.cls ? ' ' + it.cls : ''), colspan: span, rowspan: rs, style: style + (it.align ? `;text-align:${it.align}` : '') }, it.text);
    if (!it.key) return h('td', { colspan: span, rowspan: rs, style });
    const td = h('td', { class: it.cls || null, colspan: span, rowspan: rs, style }, field(it)); // cls：入力欄にも見た目を追加（本-安全-A0014 の年月）
    // 表の中の記述欄：罫線は初期値なし（plain: false なら初期値あり）、右上の「罫線」ボタンで切り替え（lineToggle: false で付けない）
    if (it.type === 'textarea' && it.lineToggle !== false && !it.plain) {
      const ta = td.querySelector('textarea');
      if (ta) { td.classList.add('ln-cell'); td.append(lineButton(it.key, ta, it.plain === false ? false : true)); }
    }
    return td;
  }

  // table: 明細表。columns: [{label, key, w, type, calc, align}], rows: 行数
  //   foot: [{label, span, key(合計対象の列key) | text}]
  function tableBlock(b) {
    const cols = b.columns;
    const tbl = h('table', { class: 'grid' + (b.dense ? ' dense' : '') + (b.cls ? ' ' + b.cls : '') }, // dense：行の多い表（日報など）。cls：表の見た目を追加
      h('colgroup', null, cols.map((c) => h('col', { style: c.w ? `width:${c.w}%` : '' }))));
    const lbl = (s) => String(s).split('\n').flatMap((x, i) => (i ? [h('br'), x] : [x]));
    const hh = 'height:' + (b.headH || 8) + 'mm';
    if (cols.some((c) => c.group)) {
      // 2段見出し：group が同じ連続列をまとめる
      const r1 = h('tr'), r2 = h('tr');
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (!c.group) { r1.append(h('th', { rowspan: 2, style: hh }, ...lbl(c.label))); continue; }
        let n = 1;
        while (cols[i + n] && cols[i + n].group === c.group) n++;
        r1.append(h('th', { colspan: n, style: 'height:6mm' }, ...lbl(c.group))); // '\n' で改行（単位を次の行に）
        for (let k = 0; k < n; k++) r2.append(h('th', { style: 'height:6mm' }, ...lbl(cols[i + k].label)));
        i += n - 1;
      }
      tbl.append(h('thead', null, r1, r2));
    } else {
      tbl.append(h('thead', null, h('tr', null, cols.map((c) => h('th', { style: hh }, ...lbl(c.label))))));
    }
    // caption：見出しの上に、表全体にわたる小さな文字の行（凡例など。例：本-営業-A0004 の推薦・分類の記号）
    if (b.caption) tbl.querySelector('thead').prepend(h('tr', null, h('th', { class: 'tbl-cap', colspan: cols.length }, b.caption)));
    const tb = h('tbody');
    // groupRows: n 行を1組にする（例：日報の1日3行）。grouped: true の列は組ごとに縦にまとめ（rowspan）、
    // 組の先頭行の r で rowCalc を呼ぶ。組の境目は罫線を太くする
    const gn = b.groupRows || 1;
    // 入力できる列（コピー・貼り付けの対象）
    const editCols = cols.filter((c) => !c.grouped && !c.rowNo && !c.head && !c.calc && !c.rowCalc && c.type !== 'calc' && c.type !== 'mark');
    const cellKey = (r, c) => `${b.key}.${r}.${c.key}`;
    const putCell = (r, c, text) => {
      let t = String(text ?? '').trim();
      if (c.type === 'money' || c.type === 'number') { const n = toNum(t); if (t !== '' && !isNaN(n)) t = fmtNum(n, c.dec ?? (c.type === 'money' ? 0 : 2)); }
      setVal(cellKey(r, c), t);
      const el = inputs[cellKey(r, c)];
      if (el && 'value' in el) el.value = t;
    };
    // Excel などからの貼り付け：タブ・改行を含む文字列は、貼った欄から右・下へ順に入れる
    const onPaste = (r, c) => (e) => {
      const text = (e.clipboardData || window.clipboardData).getData('text');
      if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return; // 1つの値だけなら普通に貼り付け
      e.preventDefault();
      const lines = text.replace(/\r/g, '').replace(/\n$/, '').split('\n');
      const ci = editCols.indexOf(c);
      lines.forEach((line, i) => {
        if (r + i > b.rows) return;
        line.split('\t').forEach((v, j) => { const cc = editCols[ci + j]; if (cc) putCell(r + i, cc, v); });
      });
    };
    // groupCopy：まとめた列（日など）をクリックすると、その組（1日分）のコピー・貼り付け・クリア
    const openGroupMenu = (r0, td) => {
      document.querySelectorAll('.grp-menu').forEach((m) => m.remove());
      const rows = Array.from({ length: gn }, (_, k) => r0 + k);
      const copy = () => {
        groupClip = rows.map((r) => editCols.map((c) => values[cellKey(r, c)] ?? ''));
        // システムのクリップボードにも（Excel に貼れるようにタブ区切りで）
        try { navigator.clipboard.writeText(groupClip.map((row) => row.join('\t')).join('\n')); } catch (e) { /* noop */ }
      };
      const paste = () => { if (groupClip) rows.forEach((r, k) => editCols.forEach((c, j) => putCell(r, c, (groupClip[k] || [])[j] ?? ''))); };
      const clear = () => { if (confirm('この日の入力をすべて消去します。よろしいですか？')) rows.forEach((r) => editCols.forEach((c) => putCell(r, c, ''))); };
      const item = (label, fn, dis) => h('button', { type: 'button', disabled: dis, onclick: (e) => { e.stopPropagation(); fn(); menu.remove(); } }, label);
      const menu = h('div', { class: 'grp-menu no-print' },
        item('この日をコピー', copy), item('ここに貼り付け', paste, !groupClip), item('この日をクリア', clear));
      const rc = td.getBoundingClientRect();
      menu.style.left = `${rc.right + window.scrollX + 4}px`;
      menu.style.top = `${rc.top + window.scrollY}px`;
      document.body.append(menu);
      setTimeout(() => document.addEventListener('click', () => menu.remove(), { once: true }), 0);
    };
    for (let r = 1; r <= b.rows; r++) {
      const gStart = (r - 1) % gn === 0;
      tb.append(h('tr', { class: gn > 1 && gStart && r > 1 ? 'grp-start' : null }, cols.map((c) => {
        if (c.grouped && gn > 1) {
          if (!gStart) return null;
          const f = { ...c, key: `${b.key}.${r}.${c.key}`, type: 'calc', calc: (n, v) => c.rowCalc(r, v) };
          const td = h('td', { rowspan: gn, class: 'grp-cell' + (b.groupCopy ? ' grp-copy' : ''), title: b.groupCopy ? 'クリックでこの日のコピー・貼り付け' : null }, field(f));
          if (b.groupCopy) td.addEventListener('click', (e) => { e.stopPropagation(); openGroupMenu(r, td); });
          return td;
        }
        const key = `${b.key}.${r}.${c.key}`;
        if (c.rowNo) return h('td', { class: 'txt', style: 'text-align:center' + (b.rowH ? `;height:${b.rowH}mm` : '') }, String(r + (b.rowNoStart || 1) - 1));
        // head(r) が文字列なら固定表示、null なら入力欄（予備行など）
        const headText = c.head ? c.head(r) : null;
        if (headText != null) return h('td', { class: 'txt', style: `text-align:${c.align || 'center'}` + (b.rowH ? `;height:${b.rowH}mm` : '') }, headText);
        const f = { ...c, key };
        if (typeof c.placeholder === 'function') f.placeholder = c.placeholder(r) || ''; // 行ごとの案内（般-56 の摘要の注記）
        // 行ごとの初期値（営-03 の契約条件確認事項。消す・書き換えるのは自由。2026-12-25）
        if (typeof c.default === 'function') f.default = c.default(r) ?? null;
        if (c.calc) f.calc = (n) => c.calc((k) => n(`${b.key}.${r}.${k}`));
        if (c.rowCalc) { f.type = 'calc'; f.calc = (n, v) => c.rowCalc(r, v); }
        if (c.rowAuto) f.auto = (v) => c.rowAuto(r, v); // mark の自動判定（行ごと）
        const td = h('td', { style: b.rowH ? `height:${b.rowH}mm` : '' }, field(f));
        if (editCols.includes(c)) td.addEventListener('paste', onPaste(r, c));
        return td;
      })));
    }
    tbl.append(tb);
    if (b.foot) {
      const tf = h('tfoot');
      b.foot.forEach((row) => {
        tf.append(h('tr', null, row.map((c) => {
          if (c.sum) {
            const key = `${b.key}.sum.${c.sum}`;
            const f = { key, type: 'calc', unit: c.unit, calc: (n) => { let s = 0; for (let r = 1; r <= b.rows; r++) s += n(`${b.key}.${r}.${c.sum}`); return s; } };
            return h('td', { colspan: c.span || 1 }, field(f));
          }
          if (c.key) return h('td', { colspan: c.span || 1 }, field(c));
          // cls：見た目を足す（fnote：計の行の左の空き欄に小さく注意書き。工-02。2026-12-21）
          return h('td', { class: (c.lbl === false ? 'txt' : 'lbl') + (c.cls ? ' ' + c.cls : ''), colspan: c.span || 1 }, c.label || '');
        })));
      });
      tbl.append(tf);
    }
    return wrapTitle(b, tbl);
  }

  // ---------- 記述欄の罫線（なし／あり） ----------
  // 罫線は初期値「なし」（2026-10-26 ユーザー指定）。使う人が画面で「あり」に切り替えられる（画面だけ、印刷には出ない）。
  // 選んだ状態は `<key>__plain`（'1'＝なし、'0'＝あり）に保存。帳票の定義で plain: false なら初期値「あり」、
  // lineToggle: false なら切り替えなし（定義の plain のまま固定）
  const linePlain = (key, def) => { const v = values[key + '__plain']; return v === '1' ? true : v === '0' ? false : def; };
  // 表の中の記述欄（textarea）用：欄の右上に小さな「罫線」ボタン（押すと罫線あり／なしが入れ替わる）
  function lineButton(key, ta, def) {
    const btn = h('button', { type: 'button', class: 'ln-btn no-print', title: '罫線の表示を切り替え（あり／なし）' }, '罫線');
    const paint = () => { const p = linePlain(key, def); ta.classList.toggle('plain', p); btn.classList.toggle('on', !p); };
    btn.addEventListener('click', () => { setVal(key + '__plain', linePlain(key, def) ? '0' : '1'); paint(); });
    ta.classList.add('lt');
    paint();
    return btn;
  }

  // ---------- 文字の装飾ができる記述欄（free ブロックの rich: true。2026-11 ユーザー指定：般-06 の内容） ----------
  // values[key] に文字だけ（これまでと同じ）、values[key + '__html'] に装飾つきのHTMLを保存する
  // 開いたファイルの内容をそのまま画面に入れないよう、決まったタグと色だけを新しく組み立てる（それ以外は捨てる）
  const RICH_COLORS = { '0,0,0': 'rgb(0,0,0)', '192,0,0': 'rgb(192,0,0)', '0,51,204': 'rgb(0,51,204)' };
  const RICH_MARK = '255,255,0';
  const rgbKey = (s) => (String(s || '').match(/\d+/g) || []).slice(0, 3).join(',');
  function richClean(html) {
    const src = new DOMParser().parseFromString(String(html ?? ''), 'text/html').body;
    const out = document.createElement('div');
    const walk = (from, to) => from.childNodes.forEach((n) => {
      if (n.nodeType === 3) { to.append(n.data); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (tag === 'BR') { to.append(document.createElement('br')); return; }
      if (!['DIV', 'P', 'SPAN', 'B', 'STRONG', 'U'].includes(tag)) return; // 他のタグは中身ごと捨てる
      let cur = to;
      const wrap = (el) => { cur.append(el); cur = el; return el; };
      const st = n.style;
      if (tag === 'DIV' || tag === 'P') wrap(document.createElement('div'));
      if (tag === 'B' || tag === 'STRONG' || st.fontWeight === 'bold' || Number(st.fontWeight) >= 600) wrap(document.createElement('b'));
      if (tag === 'U' || /underline/.test(`${st.textDecorationLine} ${st.textDecoration}`)) wrap(document.createElement('u'));
      const color = RICH_COLORS[rgbKey(st.color)];
      if (color) wrap(document.createElement('span')).style.color = color;
      if (rgbKey(st.backgroundColor) === RICH_MARK) wrap(document.createElement('span')).style.backgroundColor = 'rgb(255,255,0)';
      walk(n, cur);
    });
    walk(src, out);
    return out;
  }
  // 文字だけを取り出す（innerText は空行の改行が1つ多くなるので使わない）
  function richText(el) {
    const lines = [];
    let cur = '';
    const walk = (node) => node.childNodes.forEach((n) => {
      if (n.nodeType === 3) cur += n.data;
      else if (n.tagName === 'BR') { lines.push(cur); cur = ''; }
      else if (n.tagName === 'DIV') {
        if (cur) { lines.push(cur); cur = ''; }
        walk(n);
        if (cur) { lines.push(cur); cur = ''; }
      } else if (n.nodeType === 1) walk(n);
    });
    walk(el);
    if (cur) lines.push(cur);
    return lines.join('\n').replace(/\n+$/, '');
  }
  function richField(b) {
    const htmlKey = b.key + '__html';
    const el = h('div', { class: 'inp lt rich-body', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': b.label || '' });
    el.style.setProperty('--rich-min', `calc(${b.lines || 6} * 7mm + 2mm)`);
    if (values[htmlKey]) el.append(...richClean(values[htmlKey]).childNodes);
    else if (values[b.key]) String(values[b.key]).split('\n').forEach((line) => { const d = document.createElement('div'); if (line) d.textContent = line; else d.append(document.createElement('br')); el.append(d); });
    const sync = () => {
      const text = richText(el);
      setVal(b.key, text);
      setVal(htmlKey, text.trim() ? richClean(el.innerHTML).innerHTML : '');
    };
    el.addEventListener('input', sync);
    // 太字・下線以外の装飾（Ctrl+I や iPad の書式メニューの斜体など）は入れない
    el.addEventListener('beforeinput', (e) => { if (/^format/.test(e.inputType) && !['formatBold', 'formatUnderline'].includes(e.inputType)) e.preventDefault(); });
    el.addEventListener('drop', (e) => e.preventDefault());
    // 文字の貼り付けは書式を捨てて文字だけ（画像は freeBlock の貼り付けが受け取る）
    el.addEventListener('paste', (e) => {
      const items = [...(e.clipboardData?.items || [])];
      if (b.images && items.some((x) => x.type.startsWith('image/'))) return;
      e.preventDefault();
      document.execCommand('insertText', false, e.clipboardData?.getData('text/plain') || '');
    });
    // ボタンを押しても選んだ文字を覚えておく（iPad はボタンに触れると選択が外れることがある）
    let range = null;
    const onSel = () => {
      if (!el.isConnected) { document.removeEventListener('selectionchange', onSel); return; }
      const s = getSelection();
      if (s.rangeCount && el.contains(s.getRangeAt(0).commonAncestorContainer)) range = s.getRangeAt(0).cloneRange();
    };
    document.addEventListener('selectionchange', onSel);
    const restore = () => {
      el.focus();
      if (range) { const s = getSelection(); s.removeAllRanges(); s.addRange(range); }
    };
    const run = (cmd) => {
      restore();
      document.execCommand('styleWithCSS', false, true);
      document.execCommand(cmd);
      sync();
    };
    // 文字の色・マーカー：選んだ文字を行ごと・部分ごとに span で囲む
    //   （execCommand の foreColor は、入力した文字に対して Safari 系で効かないことがあった。2026-11）
    const paint = (prop, val) => {
      restore();
      const s = getSelection();
      if (!s.rangeCount || s.isCollapsed) return;
      const r = s.getRangeAt(0);
      const parts = [];
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!r.intersectsNode(n)) continue;
        const start = n === r.startContainer ? r.startOffset : 0, end = n === r.endContainer ? r.endOffset : n.length;
        if (start < end) parts.push({ n, start, end });
      }
      const spans = parts.map(({ n, start, end }) => {
        if (end < n.length) n.splitText(end);
        const mid = start > 0 ? n.splitText(start) : n;
        const up = mid.parentNode;
        // すでに同じ文字だけを囲んでいる span は作り直さない（色を変えるたびに入れ子が増えないように）
        if (up.tagName === 'SPAN' && up.childNodes.length === 1) { up.style[prop] = val; return up; }
        const sp = document.createElement('span');
        sp.style[prop] = val;
        mid.replaceWith(sp);
        sp.append(mid);
        return sp;
      });
      if (spans.length) {
        const nr = document.createRange();
        nr.setStartBefore(spans[0]);
        nr.setEndAfter(spans[spans.length - 1]);
        s.removeAllRanges();
        s.addRange(nr);
        range = nr.cloneRange();
      }
      sync();
    };
    const btn = (label, title, cls, fn) => {
      const x = h('button', { type: 'button', class: cls, title }, label);
      x.addEventListener('mousedown', (e) => e.preventDefault());
      x.addEventListener('click', fn);
      return x;
    };
    el.richTools = h('span', { class: 'rich-tools no-print' },
      btn('太字', '選んだ文字を太字にする（もう一度押すと戻す）', 'rt-b', () => run('bold')),
      btn('下線', '選んだ文字に下線を引く（もう一度押すと戻す）', 'rt-u', () => run('underline')),
      btn('黒', '選んだ文字を黒にする', 'rt-k', () => paint('color', 'rgb(0,0,0)')),
      btn('赤', '選んだ文字を赤にする', 'rt-r', () => paint('color', 'rgb(192,0,0)')),
      btn('青', '選んだ文字を青にする', 'rt-l', () => paint('color', 'rgb(0,51,204)')),
      btn('マーカー', '選んだ文字に黄色のマーカーを引く', 'rt-m', () => paint('backgroundColor', 'rgb(255,255,0)')),
      btn('解除', '選んだ文字の装飾を消す', 'rt-x', () => run('removeFormat')));
    return el;
  }

  function freeBlock(b) {
    // 罫線は初期値なし（b.plain === false なら初期値あり）。見出しの右に「罫線 なし／あり」の切り替え（lineToggle: false で付けない）
    // 高さは lines 行分、grow なら残りいっぱい
    const lines = b.lines || 6;
    const pk = b.key + '__plain';
    const def = b.plain ?? true;
    const canToggle = b.lineToggle !== false;
    const isPlain = () => (canToggle ? linePlain(b.key, def) : def);
    const el = b.rich ? richField(b) : field({ key: b.key, type: 'textarea', lines, placeholder: b.placeholder, fitBox: b.fitBox }); // fitBox：長文は小さく（A0001 の所見）
    if (!b.rich) {
      el.classList.add('lt');
      el.style.height = b.grow ? '' : `calc(${lines} * 7mm + 2mm)`;
    }
    let toggle = null;
    if (canToggle) {
      const btn = (label, plain) => h('button', { type: 'button', 'data-plain': plain ? '1' : '0', onclick: () => { setVal(pk, plain ? '1' : '0'); paint(); } }, label);
      toggle = h('span', { class: 'line-toggle no-print' }, '罫線', btn('なし', true), btn('あり', false));
    }
    const paint = () => {
      const p = isPlain();
      el.classList.toggle('plain', p);
      if (toggle) toggle.querySelectorAll('button').forEach((x) => x.classList.toggle('on', (x.dataset.plain === '1') === p));
    };
    paint();
    // images: true で、Ctrl+V（または「画像を追加」）で画像を貼れる。画像は文章の下に並べて印刷にも出す。
    //   画像は `<key>__imgs`（data URL の配列）に保存。長辺1200pxに縮める
    let imgArea = null, imgTools = null;
    if (b.images) {
      const ik = b.key + '__imgs';
      const list = () => (Array.isArray(values[ik]) ? values[ik] : []);
      imgArea = h('div', { class: 'free-imgs' });
      const file = h('input', { type: 'file', accept: 'image/*', multiple: true, style: 'display:none',
        onchange: (e) => { [...e.target.files].forEach(add); e.target.value = ''; } });
      imgTools = h('span', { class: 'img-tools no-print' },
        h('button', { type: 'button', onclick: () => file.click(), title: 'Ctrl+V で貼り付けることもできます' }, '画像を追加'), file);
      // 用紙からはみ出すときは、1ページに収まるまで画像の高さを縮める（75mm → 最小20mm）
      const fit = () => {
        const sheet = imgArea.closest('.sheet');
        if (!sheet) return;
        const limit = () => sheet.scrollHeight > layoutH(sheet) + 1 || sheet.scrollHeight > parseFloat(getComputedStyle(sheet).minHeight) + 1;
        let mm = 75;
        imgArea.style.setProperty('--img-h', mm + 'mm');
        while (limit() && mm > 20) { mm -= 5; imgArea.style.setProperty('--img-h', mm + 'mm'); }
      };
      const draw = () => {
        imgArea.innerHTML = '';
        list().forEach((src, i) => imgArea.append(h('div', { class: 'free-img' },
          h('img', { src, alt: '', onload: fit }),
          h('button', { type: 'button', class: 'no-print', title: 'この画像を削除', onclick: () => { setVal(ik, list().filter((_, j) => j !== i)); draw(); } }, '×'))));
        imgArea.style.display = list().length ? '' : 'none';
        imgArea.parentElement && imgArea.parentElement.classList.toggle('has-img-items', list().length > 0);
        fit();
      };
      function add(blob) { shrinkImage(blob, 1200, 0.8, (data) => { setVal(ik, [...list(), data]); draw(); }); }
      el.addEventListener('paste', (e) => {
        const its = [...(e.clipboardData?.items || [])].filter((x) => x.type.startsWith('image/'));
        if (!its.length) return; // 文字の貼り付けはそのまま
        e.preventDefault();
        its.forEach((x) => add(x.getAsFile()));
      });
      if (b.rich) el.addEventListener('input', fit); // 文章が伸びる欄なので、打つたびに画像の大きさを調整する
      draw();
    }
    const head = b.label || toggle || imgTools;
    const box = h('div', { class: 'free' + (b.images ? ' has-imgs' : ''), style: b.grow ? 'flex:1' : '' },
      head ? h('div', { class: 'free-label' + (toggle || imgTools ? ' has-toggle' : '') }, b.label || '', el.richTools || null, imgTools, toggle) : null,
      el, imgArea);
    if (imgArea) box.classList.toggle('has-img-items', imgArea.childElementCount > 0);
    return wrapTitle(b, box);
  }

  // sketch：略図の欄。図形・記号・文字を何個でも置き、マウスで自由に動かせる（下絵の画像も敷ける）
  //   保存：values[key] = 図形の配列（座標は欄の左上からの mm）、values[key + '__bg'] = 下絵（JPEG の data URL）
  //   図形：line/arrow {x1,y1,x2,y2}、rect/ellipse {x,y,w,h,rot}、text {x,y,text,size,rot,box}、sym {x,y,sym,size,rot}、
  //         img {x,y,w,h,rot,src}（写真など。何枚でも置けて動かせる。保存量を抑えるため長辺1000pxのJPEGに縮める）
  const SK_SYMS = [['①', '①当方'], ['②', '②相手車'], ['✖', '✖衝突場所'], ['♀', '♀人'], ['▽', '▽一時停止'], ['signal', '信号']];
  // 図形・文字の色（color。省略は黒）。色を選んでから置くか、置いた図形を選んで色を押すと変わる（2026-11-26 ユーザー指定）
  const SK_COLORS = [['#000000', '黒'], ['#d40000', '赤'], ['#0047d4', '青'], ['#008a3e', '緑']];
  // 線種（dash。省略は実線）。線・矢印・四角・丸・枠文字の枠に使う（2026-11-26 ユーザー指定）。間隔は mm（線の太さ 0.5mm）
  const SK_DASHES = [['', '実線', null], ['dash', '破線', '2 1.2'], ['dot', '点線', '0.05 1'], ['chain', '一点鎖線', '3 1 0.05 1']];
  const SK_DASHABLE = ['line', 'arrow', 'rect', 'ellipse', 'text'];
  // 塗りつぶし（fill）。四角・丸・枠文字の枠の中。省略は 四角・丸＝なし、枠文字＝白（2026-11-26 ユーザー指定）。下絵の地図が見えるよう薄い色
  const SK_FILLS = [['none', 'なし'], ['#ffffff', '白'], ['#d9d9d9', '灰'], ['#fff3a0', '薄い黄'], ['#ffd0d0', '薄い赤'], ['#d0e0ff', '薄い青'], ['#d4f2dc', '薄い緑']];
  const skFillable = (it) => it && (it.t === 'rect' || it.t === 'ellipse' || (it.t === 'text' && it.box));
  const skFillOf = (it) => it.fill || (it.t === 'text' ? '#ffffff' : 'none');
  const dashAttrs = (d) => { const x = SK_DASHES.find((s) => s[0] === d); return x && x[2] ? { 'stroke-dasharray': x[2], 'stroke-linecap': 'round' } : {}; };
  function sketchBlock(b) {
    const key = b.key, bgKey = key + '__bg';
    const NS = 'http://www.w3.org/2000/svg';
    const S = (tag, attrs) => {
      const e = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs || {})) if (v != null) e.setAttribute(k, v);
      return e;
    };
    // 以前の「画像を1枚貼る欄」で保存した画像は下絵として引き継ぐ
    if (typeof values[key] === 'string' && values[key].startsWith('data:')) { values[bgKey] = values[key]; values[key] = []; }
    let items = Array.isArray(values[key]) ? values[key].map((x) => ({ ...x })) : [];
    let sel = -1, drag = null;
    let W = 100, H = 60;
    const svg = S('svg', { class: 'sk-svg', preserveAspectRatio: 'xMinYMin meet' });
    const area = h('div', { class: 'sk-area', tabindex: 0 }, svg);
    const commit = () => setVal(key, items.map((x) => ({ ...x })));
    const measure = () => {
      const r = area.getBoundingClientRect();
      if (!r.width || !r.height) return;
      W = r.width / zoom * 25.4 / 96; H = r.height / zoom * 25.4 / 96;
      svg.setAttribute('viewBox', `0 0 ${W.toFixed(2)} ${H.toFixed(2)}`);
    };
    const toMM = (e) => { const r = area.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * W / r.width }; };
    const rotT = (it, cx, cy) => (it.rot ? `rotate(${it.rot} ${cx} ${cy})` : null);
    const hit = (i, hname) => ({ 'data-i': i, 'data-h': hname || null });

    function draw() {
      svg.textContent = '';
      const defs = S('defs');
      // 矢印の先は色ごとに用意する（marker は線の色を引き継がないため）
      const arrowId = (c) => `sk-ar-${key}-${c.replace('#', '')}`.replace(/[^\w-]/g, '_');
      [...new Set(items.filter((x) => x.t === 'arrow').map((x) => x.color || '#000000'))].forEach((c) => {
        const mk = S('marker', { id: arrowId(c), viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse' });
        mk.append(S('path', { d: 'M0,0 L10,5 L0,10 z', fill: c }));
        defs.append(mk);
      });
      svg.append(defs);
      if (values[bgKey]) svg.append(S('image', { href: values[bgKey], x: 0, y: 0, width: W, height: H, preserveAspectRatio: 'xMidYMid meet' }));
      items.forEach((it, i) => {
        const g = S('g', { class: 'sk-item' + (i === sel ? ' on' : '') });
        const col = it.color || '#000000';
        const line = { stroke: col, 'stroke-width': 0.5, fill: 'none', ...(SK_DASHABLE.includes(it.t) ? dashAttrs(it.dash) : {}) };
        if (it.t === 'line' || it.t === 'arrow') {
          g.append(S('line', { x1: it.x1, y1: it.y1, x2: it.x2, y2: it.y2, ...line, 'marker-end': it.t === 'arrow' ? `url(#${arrowId(col)})` : null }));
          g.append(S('line', { x1: it.x1, y1: it.y1, x2: it.x2, y2: it.y2, stroke: 'transparent', 'stroke-width': 4, ...hit(i) }));
          if (i === sel) ['1', '2'].forEach((n) => g.append(S('circle', { class: 'sk-handle', cx: it['x' + n], cy: it['y' + n], r: 1.6, ...hit(i, 'p' + n) })));
        } else if (it.t === 'img') {
          const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
          const sg = S('g', { transform: rotT(it, cx, cy) });
          sg.append(S('image', { href: it.src, x: it.x, y: it.y, width: it.w, height: it.h, preserveAspectRatio: 'none' }));
          sg.append(S('rect', { x: it.x, y: it.y, width: it.w, height: it.h, fill: 'rgba(0,0,0,0)', stroke: i === sel ? 'var(--accent)' : 'none', 'stroke-width': 0.4, 'stroke-dasharray': '1.5 1', ...hit(i) }));
          if (i === sel) sg.append(S('circle', { class: 'sk-handle', cx: it.x + it.w, cy: it.y + it.h, r: 1.6, ...hit(i, 'size') }));
          g.append(sg);
        } else if (it.t === 'rect' || it.t === 'ellipse') {
          const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
          const sg = S('g', { transform: rotT(it, cx, cy) });
          sg.append(it.t === 'rect'
            ? S('rect', { x: it.x, y: it.y, width: it.w, height: it.h, ...line, fill: skFillOf(it) === 'none' ? 'rgba(0,0,0,0)' : skFillOf(it), ...hit(i) })
            : S('ellipse', { cx, cy, rx: it.w / 2, ry: it.h / 2, ...line, fill: skFillOf(it) === 'none' ? 'rgba(0,0,0,0)' : skFillOf(it), ...hit(i) }));
          if (i === sel) sg.append(S('circle', { class: 'sk-handle', cx: it.x + it.w, cy: it.y + it.h, r: 1.6, ...hit(i, 'size') }));
          g.append(sg);
        } else {
          // 文字・記号：中心が (x, y)。大きさは size（mm）
          const sg = S('g', { transform: rotT(it, it.x, it.y) });
          if (it.t === 'sym' && it.sym === 'signal') {
            const s = it.size, w = s * 1.9, hh = s * 0.75;
            sg.append(S('rect', { x: it.x - w / 2, y: it.y - hh / 2, width: w, height: hh, rx: hh / 2, ...line, fill: '#fff', ...hit(i) }));
            [-1, 0, 1].forEach((k) => sg.append(S('circle', { cx: it.x + k * s * 0.6, cy: it.y, r: s * 0.22, ...line, 'data-i': i })));
          } else {
            const lines = String(it.t === 'sym' ? it.sym : it.text).split('\n');
            const tx = S('text', { x: it.x, y: it.y - (lines.length - 1) * it.size * 0.6, 'font-size': it.size, fill: col, 'text-anchor': 'middle', 'dominant-baseline': 'central', ...hit(i) });
            lines.forEach((l, k) => { const sp = S('tspan', { x: it.x, dy: k ? it.size * 1.2 : 0 }); sp.textContent = l; tx.append(sp); });
            sg.append(tx);
          }
          g.append(sg);
          // 文字の枠（テキストボックス）と、選択中の大きさの取っ手は、描いた文字の大きさから
          requestAnimationFrame(() => {
            if (!sg.isConnected) return;
            const bb = sg.firstChild.getBBox();
            if (it.t === 'text' && it.box) sg.insertBefore(S('rect', { x: bb.x - 1.2, y: bb.y - 0.8, width: bb.width + 2.4, height: bb.height + 1.6, ...line, fill: skFillOf(it) === 'none' ? 'rgba(0,0,0,0)' : skFillOf(it), 'data-i': i }), sg.firstChild);
            if (i === sel) sg.append(S('circle', { class: 'sk-handle', cx: bb.x + bb.width + 1, cy: bb.y + bb.height + 1, r: 1.6, ...hit(i, 'size') }));
          });
        }
        svg.append(g);
      });
      paintColor(); // 選んだ図形の色を、色のボタンに表示
    }

    let curColor = '#000000'; // これから置く図形・文字の色
    let curDash = ''; // これから置く線・図形の線種
    let curFill = ''; // これから置く四角・丸・枠文字の塗りつぶし（'' は省略＝それぞれの既定）
    function add(it) {
      if (curColor !== '#000000') it.color = curColor;
      if (curDash && SK_DASHABLE.includes(it.t)) it.dash = curDash;
      if (curFill && skFillable(it) && curFill !== skFillOf(it)) it.fill = curFill;
      items.push(it); sel = items.length - 1; commit(); draw(); area.focus();
    }
    const colorBtns = [], dashBtns = [], fillBtns = [];
    const selStyled = () => { const it = selected(); return it && it.t !== 'img' ? it : null; };
    const paintColor = () => {
      const it = selStyled();
      const c = it ? (it.color || '#000000') : curColor;
      const d = it ? (it.dash || '') : curDash;
      const f = it && skFillable(it) ? skFillOf(it) : (curFill || 'none');
      colorBtns.forEach((bt) => bt.classList.toggle('on', bt.dataset.c === c));
      dashBtns.forEach((bt) => bt.classList.toggle('on', bt.dataset.d === d));
      fillBtns.forEach((bt) => bt.classList.toggle('on', bt.dataset.f === f));
      colorMain.style.setProperty('--c', c);
    };
    const setFill = (f) => {
      curFill = f;
      const it = selected();
      if (skFillable(it)) {
        if (f === (it.t === 'text' ? '#ffffff' : 'none')) delete it.fill; else it.fill = f; // 既定と同じなら省略
        commit(); draw();
      }
      paintColor();
    };
    const setColor = (c) => {
      curColor = c;
      const it = selStyled();
      if (it) { if (c === '#000000') delete it.color; else it.color = c; commit(); draw(); }
      paintColor();
    };
    const setDash = (d) => {
      curDash = d;
      const it = selected();
      if (it && SK_DASHABLE.includes(it.t)) { if (d) it.dash = d; else delete it.dash; commit(); draw(); }
      paintColor();
    };
    const pal = h('div', { class: 'sk-pal', hidden: '' },
      h('div', { class: 'sk-pal-row' }, h('span', { class: 'sk-pal-lbl' }, '色'), SK_COLORS.map(([c, name]) => {
        const bt = h('button', { type: 'button', class: 'sk-color', 'data-c': c, title: name, style: `--c:${c}`,
          onclick: (e) => { e.preventDefault(); setColor(c); pal.hidden = true; } });
        colorBtns.push(bt);
        return bt;
      })),
      // 線種：見本の線を描いたボタン
      h('div', { class: 'sk-pal-row' }, h('span', { class: 'sk-pal-lbl' }, '線'), SK_DASHES.map(([d, name]) => {
        const sv = S('svg', { viewBox: '0 0 16 4', width: '16mm', height: '4mm' });
        sv.append(S('line', { x1: 1, y1: 2, x2: 15, y2: 2, stroke: '#333', 'stroke-width': 0.6, ...dashAttrs(d) }));
        const bt = h('button', { type: 'button', class: 'sk-dash', 'data-d': d, title: name, onclick: (e) => { e.preventDefault(); setDash(d); pal.hidden = true; } }, sv);
        dashBtns.push(bt);
        return bt;
      })),
      // 塗りつぶし：四角・丸・枠文字の枠の中（「なし」は斜線の見本）
      h('div', { class: 'sk-pal-row' }, h('span', { class: 'sk-pal-lbl' }, '塗り'), SK_FILLS.map(([f, name]) => {
        const bt = h('button', { type: 'button', class: 'sk-fill' + (f === 'none' ? ' none' : ''), 'data-f': f, title: `塗りつぶし：${name}（四角・丸・枠文字）`, style: f === 'none' ? '' : `--c:${f}`,
          onclick: (e) => { e.preventDefault(); setFill(f); pal.hidden = true; } });
        fillBtns.push(bt);
        return bt;
      })));
    const colorMain = h('button', { type: 'button', class: 'sk-colorbtn', title: '色・線種・塗りつぶし（選んだ図形・文字を変える。何も選んでいなければ、これから置くもの）',
      onclick: (e) => { e.preventDefault(); pal.hidden = !pal.hidden; } }, h('span', { class: 'sk-sw' }), '色・線');
    const colorWrap = h('span', { class: 'sk-colorwrap' }, colorMain, pal);
    document.addEventListener('pointerdown', (e) => { if (!pal.hidden && !colorWrap.contains(e.target)) pal.hidden = true; });
    const cx = () => W / 2 + (items.length % 5) * 3, cy = () => H / 2 + (items.length % 5) * 3; // 重ならないよう少しずつずらす
    // 文字・枠文字の入力と直し：文字の位置にその場で入力欄を開く（2026-11-26 ユーザー指定。前は入力の窓（prompt））。
    //   Enter で決定、Shift＋Enter で改行、Esc でやめる、欄の外を押しても決定。空にして決定すると文字を消す
    let editing = null;
    function editText(i) {
      const it = items[i];
      if (!it || it.t !== 'text') return;
      if (editing) editing.done(true);
      const k = area.clientWidth / W; // 欄の中の 1mm の大きさ（px。拡大・縮小する前）
      const fs = it.size * k;
      const ta = h('textarea', { class: 'sk-edit no-print', placeholder: '文字を入力', title: 'Enter で決定、Shift＋Enter で改行、Esc でやめる' });
      ta.value = it.text || '';
      ta.style.fontSize = fs + 'px';
      ta.style.color = it.color || '#000';
      const place = () => {
        const ls = ta.value.split('\n');
        const w = Math.max(30 * k, ...ls.map((l) => [...l].length * fs * 1.05 + 14));
        const hh = ls.length * fs * 1.3 + 8;
        Object.assign(ta.style, { width: w + 'px', height: hh + 'px', left: (it.x * k - w / 2) + 'px', top: (it.y * k - hh / 2) + 'px' });
      };
      let closed = false;
      const done = (ok) => {
        if (closed) return;
        closed = true; editing = null;
        const v = ta.value.replace(/\s+$/, '');
        ta.remove();
        if (ok && v.trim()) it.text = v;
        if ((ok && !v.trim()) || (!ok && !it.text)) { items.splice(items.indexOf(it), 1); sel = -1; } // 空にした・新しい文字をやめた
        commit(); draw(); area.focus();
      };
      ta.addEventListener('input', place);
      ta.addEventListener('keydown', (e) => {
        e.stopPropagation(); // 欄の Delete・矢印の操作を動かさない
        if (e.isComposing) return;
        if (e.key === 'Escape') { e.preventDefault(); done(false); } else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); done(true); }
      });
      ta.addEventListener('pointerdown', (e) => e.stopPropagation());
      ta.addEventListener('blur', () => done(true));
      area.append(ta);
      place();
      ta.focus(); ta.select();
      editing = { done };
    }
    const tb = (label, fn, title) => h('button', { type: 'button', title: title || '', onclick: (e) => { e.preventDefault(); fn(); } }, label);
    const selected = () => (sel >= 0 ? items[sel] : null);
    const rotate = (d) => { const it = selected(); if (!it || it.t === 'line' || it.t === 'arrow') return; it.rot = ((it.rot || 0) + d + 360) % 360; commit(); draw(); };
    const del = () => { if (sel < 0) return; items.splice(sel, 1); sel = -1; commit(); draw(); };
    const file = h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: (e) => e.target.files[0] && setBg(e.target.files[0]) });
    function setBg(blob) { shrinkImage(blob, 1600, 0.85, (data) => { setVal(bgKey, data); draw(); }); }
    // 画像（写真など）を図形と同じように置く。図形の下（配列の先頭）に入れて、矢印や文字が上に重なるように
    const imgFile = h('input', { type: 'file', accept: 'image/*', multiple: true, style: 'display:none',
      onchange: (e) => { [...e.target.files].forEach(addImg); e.target.value = ''; } });
    function addImg(blob) {
      shrinkImage(blob, 1000, 0.8, (src) => {
        const im = new Image();
        im.onload = () => {
          const w0 = Math.min(W * 0.45, H * 0.8 * im.width / im.height); // 欄の半分くらいの大きさで置く
          const n = items.filter((x) => x.t === 'img').length;
          items.unshift({ t: 'img', x: 4 + n * 6, y: 4 + n * 6, w: w0, h: w0 * im.height / im.width, rot: 0, src });
          sel = 0; commit(); draw(); area.focus();
        };
        im.src = src;
      });
    }
    // ボタンは見出しの行に1行で並べる（画面だけ。見出しの行の高さを印刷と同じにして、描く範囲を画面と印刷でそろえる）
    const tools = h('div', { class: 'sk-tools no-print' },
      tb('→', () => add({ t: 'arrow', x1: cx() - 10, y1: cy(), x2: cx() + 10, y2: cy() }), '矢印（両端の○で向き・長さを変える）'),
      tb('─', () => add({ t: 'line', x1: cx() - 10, y1: cy(), x2: cx() + 10, y2: cy() }), '線'),
      tb('□', () => add({ t: 'rect', x: cx() - 10, y: cy() - 6, w: 20, h: 12, rot: 0 }), '四角（右下の○で大きさを変える）'),
      tb('○', () => add({ t: 'ellipse', x: cx() - 6, y: cy() - 6, w: 12, h: 12, rot: 0 }), '丸'),
      tb('文字', () => { add({ t: 'text', x: cx(), y: cy(), text: '', size: 4, rot: 0, box: false }); editText(sel); }, '文字（置いた後は、ダブルクリック または 選んで Enter で直す）'),
      tb('枠文字', () => { add({ t: 'text', x: cx(), y: cy(), text: '', size: 4, rot: 0, box: true }); editText(sel); }, '枠付きの文字（テキストボックス。置いた後は、ダブルクリック または 選んで Enter で直す）'),
      h('span', { class: 'sk-sep' }),
      // hideSyms：帳票ごとに使わない記号のボタンを隠す（例：盗難現場見取図では信号を出さない）
      SK_SYMS.filter(([sym]) => !(b.hideSyms || []).includes(sym)).map(([sym, label]) => tb(sym === 'signal' ? '信号' : sym, () => add({ t: 'sym', x: cx(), y: cy(), sym, size: sym === 'signal' ? 4 : 6, rot: 0 }), label)),
      h('span', { class: 'sk-sep' }),
      // 色：「色」のボタンで4色の選択肢を開く（見出しの1行に収まるように1つのボタンにまとめる）。
      //   選んだ図形・文字の色を変える。何も選んでいなければ、これから置くものの色
      colorWrap,
      h('span', { class: 'sk-sep' }),
      tb('⟲', () => rotate(-15), '選んだ図形を左に15°回す'), tb('⟳', () => rotate(15), '選んだ図形を右に15°回す'),
      tb('削除', del, '選んだ図形を消す（Delete キーでも可）'),
      h('span', { class: 'sk-sep' }),
      tb('画像', () => imgFile.click(), '写真などの画像を置く（何枚でも。欄を選んで Ctrl+V でも貼り付け可）。右下の○で大きさを変える'),
      tb('下絵', () => file.click(), '地図などの画像を欄いっぱいに下に敷く（動かさない1枚）'),
      tb('外す', () => { setVal(bgKey, ''); draw(); }, '下絵を外す'),
      tb('全消去', () => { if (!confirm('この欄の図形と下絵をすべて消します。よろしいですか？')) return; items = []; sel = -1; commit(); setVal(bgKey, ''); draw(); }, '図形と下絵をすべて消す'),
      file, imgFile);

    // ダブルクリックは自分で見分ける（1回目の押下で描き直すので、ブラウザの dblclick は同じ図形の上と見なされず届かない）
    let lastDown = { i: -1, t: 0 };
    svg.addEventListener('pointerdown', (e) => {
      const t = e.target.closest('[data-i]');
      if (!t) { sel = -1; lastDown = { i: -1, t: 0 }; draw(); return; }
      const i = Number(t.getAttribute('data-i'));
      const now = Date.now();
      if (lastDown.i === i && now - lastDown.t < 450 && items[i] && items[i].t === 'text' && !t.getAttribute('data-h')) {
        lastDown = { i: -1, t: 0 };
        sel = i; draw(); editText(i); e.preventDefault();
        return;
      }
      lastDown = { i, t: now };
      sel = i;
      drag = { i, h: t.getAttribute('data-h') || 'move', p: toMM(e), o: { ...items[i] } };
      svg.setPointerCapture(e.pointerId);
      area.focus();
      draw();
      e.preventDefault();
    });
    svg.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const p = toMM(e), dx = p.x - drag.p.x, dy = p.y - drag.p.y, o = drag.o, it = items[drag.i];
      if (drag.h === 'move') {
        if ('x1' in o) Object.assign(it, { x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy });
        else Object.assign(it, { x: o.x + dx, y: o.y + dy });
      } else if (drag.h === 'p1' || drag.h === 'p2') {
        const n = drag.h[1];
        it['x' + n] = o['x' + n] + dx; it['y' + n] = o['y' + n] + dy;
      } else if (it.t === 'img') {
        // 画像は縦横の比率を保ったまま大きさを変える
        const a = -(o.rot || 0) * Math.PI / 180, ux = dx * Math.cos(a) - dy * Math.sin(a);
        it.w = Math.max(5, o.w + ux); it.h = it.w * o.h / o.w;
      } else if (it.t === 'rect' || it.t === 'ellipse') {
        // 回っている図形は、回す前の向きに直してから幅・高さを変える
        const a = -(o.rot || 0) * Math.PI / 180, ux = dx * Math.cos(a) - dy * Math.sin(a), uy = dx * Math.sin(a) + dy * Math.cos(a);
        it.w = Math.max(2, o.w + ux); it.h = Math.max(2, o.h + uy);
      } else {
        it.size = Math.max(2, Math.min(40, o.size + (dx + dy) / 2));
      }
      draw();
    });
    const end = () => { if (drag) { drag = null; commit(); } };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    area.addEventListener('keydown', (e) => {
      const it = selected();
      if (!it) return;
      if (it.t === 'text' && (e.key === 'Enter' || e.key === 'F2')) { editText(sel); e.preventDefault(); return; } // 選んだ文字を直す
      if (e.key === 'Delete' || e.key === 'Backspace') { del(); e.preventDefault(); return; }
      const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!mv) return;
      const [mx, my] = mv.map((v) => v * (e.shiftKey ? 5 : 0.5));
      if ('x1' in it) { it.x1 += mx; it.x2 += mx; it.y1 += my; it.y2 += my; } else { it.x += mx; it.y += my; }
      commit(); draw(); e.preventDefault();
    });
    area.addEventListener('paste', (e) => {
      // 貼り付けた画像は動かせる画像として置く（下絵は「下絵」ボタンから）
      const fs = [...(e.clipboardData?.items || [])].filter((x) => x.type.startsWith('image/'));
      if (fs.length) { e.preventDefault(); fs.forEach((f) => addImg(f.getAsFile())); }
    });
    // 印刷のときは選択の取っ手を消す
    window.addEventListener('beforeprint', () => { if (sel >= 0) { sel = -1; draw(); } });
    new ResizeObserver(() => { measure(); draw(); }).observe(area);

    // note：記号の説明など、印刷だけに出す見出しの続き（画面ではその場所にボタンを置く）
    return h('div', { class: 'free sketch', style: b.grow ? 'flex:1' : `height:${b.h || 80}mm` },
      h('div', { class: 'free-label sk-head' }, h('span', { class: 'sk-title' }, b.label || ''), b.note ? h('span', { class: 'sk-note' }, b.note) : null, tools), area);
  }

  function wrapTitle(b, el) {
    if (!b.title) return b.grow ? h('div', { style: 'flex:1;display:flex;flex-direction:column' }, el) : el;
    return h('div', { style: b.grow ? 'flex:1;display:flex;flex-direction:column' : '' }, h('div', { class: 'blk-title' }, b.title), el);
  }

  const BLOCKS = {
    grid: gridBlock,
    table: tableBlock,
    free: freeBlock,
    sketch: sketchBlock,
    image: (b) => h('div', { class: 'free', style: b.grow ? 'flex:1' : `height:${b.h || 80}mm` },
      b.label ? h('div', { class: 'free-label' }, b.label) : null, imageField({ key: b.key })),
    para: (b) => h('p', { class: 'para', style: b.style || '' }, b.text),
    // cls：見た目を足す（'no-print screen-note'：画面だけの注意書き。工-02 の内訳。2026-12-21）
    notes: (b) => h('ul', { class: 'notes' + (b.cls ? ' ' + b.cls : '') }, b.items.map((t) => h('li', null, t))),
    addressee: (b) => h('div', { class: 'addressee', style: b.style || '' }, b.lines.map((l) => h('div', null, l))),
    spacer: () => h('div', { class: 'spacer' }),
    stamps: (b) => h('div', { class: 'inline-stamps', style: b.align === 'right' ? 'justify-content:flex-end' : b.align === 'center' ? 'justify-content:center' : '' }, // center：表紙の押印欄（本-設計-A0019）
      h('div', null, b.title ? h('div', { class: 'is-title' }, b.title) : null, stampsEl(b.groups))),
    // row の grow：残りの高さいっぱいに伸ばす（A3横で左右2段に組むときなど）
    row: (b) => h('div', { style: `display:flex;gap:${b.gap ?? 4}mm;align-items:${b.align || 'stretch'}` + (b.grow ? ';flex:1' : '') },
      b.items.map((x) => h('div', { style: (x.w ? `width:${x.w}%;flex-shrink:0` : 'flex:1;min-width:0') + ';display:flex;flex-direction:column' }, renderBlock(x)))),
    // col：ブロックを縦に並べる（row の中の1段）。中の grow のブロックが残りの高さを使う
    //   fit: true なら伸ばさない（本文の中で、表どうしを隙間なくつなぐとき。本-品質-A0014）
    col: (b) => h('div', { class: b.fit ? 'col-fit' : null, style: `display:flex;flex-direction:column;gap:${b.gap ?? 3}mm;flex:${b.w ? `0 0 ${b.w}%` : b.fit ? 'none' : 1}` + (b.w ? ';min-width:0' : '') }, b.items.map(renderBlock)), // w：幅（％）
    // rebuild：帳票を作り直す（台帳のページを増やすときなど）。newFile：開いたファイルを忘れる（次の保存は新しいファイル。月報の翌月分など）
    custom: (b) => b.render({ h, field, values, setVal, rebuild: () => rebuild(true), newFile: () => { fileHandle = null; } }),
  };
  function renderBlock(b) {
    const fn = BLOCKS[b.type];
    if (!fn) throw new Error('unknown block ' + b.type);
    return fn(b);
  }

  // ---------- 用紙 ----------
  // 保管部署（一般書式。帳票一覧Excelの「保管部署」。2026-11-10 ユーザー指定）：フッター右の番号・帳票名の後ろに
  const hokanText = (pd) => (pd.hokan ? `　　保管部署：${pd.hokan}` : '');
  function sheetEl(d, page) {
    const paper = page.paper || d.paper || 'A4';
    const orient = page.orientation || d.orientation || 'portrait';
    const pd = { ...d, ...page };
    let blocks = page.blocks, bottom = null;
    // 登録済検印など下部に置く押印欄（最後のページのみ）。
    // 末尾が注意書き（後ろは余白だけ）なら、その横に並べて縦の段を増やさない。
    if (pd.bottomStamps && page === (d.pages || [page]).slice(-1)[0]) {
      let i = blocks.length - 1;
      while (i >= 0 && blocks[i].type === 'spacer') i--;
      const notes = i >= 0 && blocks[i].type === 'notes' ? blocks[i] : null;
      if (notes) blocks = [...blocks.slice(0, i), ...blocks.slice(i + 1)];
      bottom = h('div', { class: 'bottom-stamps' }, notes ? renderBlock(notes) : null, stampsEl(pd.bottomStamps));
    }
    // bare: 元のExcelのままの見た目で作る帳票（般-50）。共通の表題・押印欄は出さず、
    //   フッターは左にYESマークだけ、右に footerRight（例：制定日）
    if (pd.bare) {
      return h('div', { class: `sheet ${paper} ${orient} bare` },
        h('div', { class: 'sheet-body' }, blocks.map(renderBlock)),
        h('div', { class: 'f-footer bare' },
          h('img', { class: 'mark-only', src: 'assets/logo-mark.jpg', alt: '' }),
          h('div', { class: 'f-ver' }, (pd.footerRight || '') + hokanText(pd))));
    }
    // sheetClass：帳票ごとの見た目の調整（例：'tight-checks' 選択肢の多い帳票で文字と間隔を詰める）
    // 帳票と違う向き・用紙のページ（本-購買-A0002 の2ページ目はA4縦）は、名前付きの @page でその用紙に印刷する
    const own = paper !== (d.paper || 'A4') || orient !== (d.orientation || 'portrait');
    return h('div', { class: `sheet ${paper} ${orient}` + (pd.sheetClass ? ' ' + pd.sheetClass : ''), style: own ? `page:${paper}-${orient}` : null },
      headerEl(pd),
      h('div', { class: 'sheet-body' }, blocks.map(renderBlock)),
      bottom,
      h('div', { class: 'f-footer' },
        h('div', { class: 'brand' },
          h('img', { class: 'mark', src: 'assets/logo-mark.jpg', alt: '' }),
          // ロゴタイプはホームページと同じローマ字表記（書体は近いもの：Montserrat ExtraBold）
          h('span', { class: 'word', title: '株式会社 雄電社' }, 'YUDENSHA')),
        // 品質記録様式：制定日（元の様式のまま固定）と最終改訂日（ユーザーが都度指定）を番号の後ろに
        h('div', { class: 'f-ver' }, `${pd.code}　${pd.title}` + (pd.seitei ? `　　${pd.seitei}制定　　${pd.kaitei || pd.seitei}最終改訂` : '') + hokanText(pd))));
  }

  // ---------- desknet's NEO へ送る（def.desknet。試作 2026-12-11） ----------
  // 入力内容を desknet の申請書の部品名に置きかえて、先頭に YFORMAT-DESKNET: を付けた JSON をクリップボードへコピーする。
  // desknet の「申請の作成」で申請書を選んだあと、ブックマーク「Y-Format から入力」（desknet.html、assets/desknet-fill.js）で流し込む。
  // desknet には外から申請を作る仕組みがない（ベンダー回答 2026-12）ので、申請の「作成」は人が押す
  function desknetPayload() {
    const m = def.desknet;
    const plain = (v) => String(v ?? '').trim();
    const num = (v) => plain(v).replace(/[,，￥¥円\s]/g, '');
    // 金額・数値の欄（表の外）はカンマなどを外して送る
    const numKeys = new Set();
    // 表部品（type 'table'）の rows は行数（数）なので、配列のときだけ見る（2026-12-17 購-01 で止まっていたのを修正）
    (def.blocks || []).forEach((b) => (Array.isArray(b.rows) ? b.rows : []).forEach((row) => Array.isArray(row) && row.forEach((c) => { if (c && c.key && (c.type === 'money' || c.type === 'number')) numKeys.add(c.key); })));
    const fields = {};
    // m.convert[key]：desknet に合わせて値を変える関数（例：年月 2026-12 → 2026年12月、印 1 → 〇）
    Object.entries(m.fields || {}).forEach(([k, name]) => {
      let v = numKeys.has(k) ? num(values[k]) : plain(values[k]);
      if (m.convert && m.convert[k]) v = plain(m.convert[k](v, values));
      if (v) fields[name] = v;
    });
    const tables = {};
    Object.entries(m.tables || {}).forEach(([k, t]) => {
      const blk = (def.blocks || []).find((b) => b.key === k) || {};
      const numCols = new Set((blk.columns || []).filter((c) => c.type === 'money' || c.type === 'number').map((c) => c.key));
      const rows = [];
      for (let r = 1; r <= (blk.rows || 50); r++) {
        const row = {};
        Object.entries(t.cols).forEach(([ck, cname]) => { const raw = values[`${k}.${r}.${ck}`]; const v = numCols.has(ck) ? num(raw) : plain(raw); if (v) row[cname] = v; });
        if (Object.keys(row).length) rows.push(row);
      }
      if (rows.length) tables[t.name] = rows;
    });
    const skipped = Object.entries(m.skip || {}).filter(([k]) => plain(values[k])).map(([, label]) => label);
    return { v: 1, form: m.form, code: def.code, fields, tables, skipped };
  }
  // desknet の URL（…/dneo/ まで）は公開リポジトリに書かず、使い方ページ（desknet.html）で各自が登録してブラウザに保存する（2026-12-17）
  const DESKNET_URL_KEY = 'yformat.desknetUrl';
  function desknetEntryUrl() {
    let base = '';
    try { base = localStorage.getItem(DESKNET_URL_KEY) || ''; } catch (e) { /* 保存領域が使えない */ }
    if (!base) return '';
    // 「申請の作成」を、この帳票の申請書（fid）を選んだ状態で開く
    return base + 'zflow.cgi?cmd=flowindex#cmd=flowentry' + (def.desknet.fid ? '&fid=' + def.desknet.fid : '');
  }
  // desknet の画面の URL から「…/dneo/」までを取り出して保存（desknet.html の登録欄と同じ決まり）
  function saveDesknetUrl(raw) {
    const m = String(raw || '').trim().match(/^(https:\/\/[^\s#?]*?\/dneo\/)/);
    if (!m) return false;
    try { localStorage.setItem(DESKNET_URL_KEY, m[1]); return true; } catch (e) { return false; }
  }
  // 画面の下に出すお知らせ（alert だと desknet を開いた後に止まるため）。openUrl があれば「desknet を開く」ボタンを付ける
  function desknetNotice(msg, openUrl) {
    document.querySelectorAll('.dn-notice').forEach((x) => x.remove());
    const n = h('div', { class: 'dn-notice no-print', style: 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;background:#1f3f8f;color:#fff;padding:12px 18px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.25);font-size:14px;line-height:1.6;white-space:pre-line;max-width:90vw' },
      msg,
      openUrl ? h('div', { style: 'margin-top:8px;display:flex;gap:8px;justify-content:flex-end' },
        h('button', { type: 'button', style: 'font-size:14px;font-weight:700;padding:6px 14px;border-radius:6px;border:0;background:#fff;color:#1f3f8f;cursor:pointer', onclick: () => { window.open(openUrl, 'yformat-desknet'); n.remove(); } }, 'desknet を開く'),
        h('button', { type: 'button', style: 'font-size:14px;padding:6px 12px;border-radius:6px;border:1px solid #fff;background:transparent;color:#fff;cursor:pointer', onclick: () => n.remove() }, '閉じる')) : null);
    document.body.appendChild(n);
    if (!openUrl) setTimeout(() => n.remove(), 8000);
  }
  async function sendDesknet() {
    const payload = desknetPayload();
    const text = 'YFORMAT-DESKNET:' + JSON.stringify(payload);
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { /* クリップボードが使えない */ }
    const skippedMsg = payload.skipped.length ? `\n※ desknet の申請書に無い欄は送っていません：${payload.skipped.join('、')}` : '';
    const steps = '1. desknet\'s NEO の「ワークフロー → 申請の作成」を開く\n2. 申請書「' + def.desknet.form + '」を選ぶ\n3. 「Y-Format から入力」を押す\n4. 内容を確かめて「作成内容の確認」→「作成」';
    if (!ok) { prompt('コピーできませんでした。下の文字をすべて選んでコピー（Ctrl＋C）してから、desknet で「Y-Format から入力」を押してください。\n\n' + steps, text); return; }
    let url = desknetEntryUrl();
    let asked = false;
    // URL が未登録なら、その場で登録できるようにする（2026-12-17：使い方ページの場所が分からないとの声）
    if (!url) {
      asked = true;
      if (confirm('desknet へ送る内容をコピーしました。\n\ndesknet\'s NEO の URL がまだ登録されていません。\n登録すると、このボタンで desknet の申請書が自動で開くようになります。\n\nいま登録しますか？（desknet\'s NEO の画面のアドレスバーの URL を貼り付けます）')) {
        for (;;) {
          const raw = prompt('desknet\'s NEO の画面（どの画面でも可）のアドレスバーの URL を貼り付けて OK を押してください。\n（https:// で始まり、途中に /dneo/ がある URL）', '');
          if (raw === null) break;
          if (saveDesknetUrl(raw)) { url = desknetEntryUrl(); break; }
          alert('desknet\'s NEO の URL ではないようです。もう一度貼り付けてください。');
        }
      }
      if (!url) { alert('desknet へ送る内容はコピー済みです。\n\n' + steps + '\n\n※ URL はあとから「desknet へ送る」の横の「使い方」で登録できます。' + skippedMsg); return; }
    }
    // コピーのあと desknet の「申請の作成」を開く（コピーより先に開くと、こちらの画面が裏に回ってコピーできない）
    const w = asked ? null : window.open(url, 'yformat-desknet');
    if (w) { desknetNotice(`入力内容をコピーして、desknet の申請書「${def.desknet.form}」を開きました。\ndesknet の画面で「Y-Format から入力」を押してください。${skippedMsg}`); return; }
    // 登録した直後や、ポップアップが止められたときはボタンで開いてもらう
    desknetNotice((asked ? 'desknet の URL を登録しました（次からはボタンを押すと自動で開きます）。\n' : '') + `入力内容をコピーしました。「desknet を開く」を押し、desknet の画面で「Y-Format から入力」を押してください。${skippedMsg}`, url);
  }

  // ---------- ファイルへの保存・読み込み（def.fileIO） ----------
  // 中身は { form, code, title, savedAt, values }（JSON）。開いた（保存した）ファイルは覚えておき、次の保存はそのファイルに上書き
  //   （File System Access API のある Chrome・Edge。ないブラウザはダウンロード・ファイル選択で代用）
  // 拡張子は Y-Format 専用の .yfmt（2026-12-08 ユーザー指定）。アプリとしてインストールすると .yfmt をダブルクリックで開ける
  //   （manifest.json の file_handlers → form.html が受け取り、ファイルの form の帳票を開く → applyLaunch）
  //   def.fileExt: 'json' の帳票は .json のまま（工-10 作図依頼書：CAD部の作図予定表アプリが .json を取り込むため）
  //   前に保存した .json も「ファイルを開く」・ドロップで開ける（次の保存は .yfmt で保存先を聞く）
  let fileHandle = null;
  let handleBase = ''; // fileHandle を選んだ・開いたときの fileBase の名前
  const OPEN_TYPES = [{ description: 'Y-Formatのファイル', accept: { 'application/x-yformat': ['.yfmt'], 'application/json': ['.json'] } }];
  // iPad・iPhone は知らない拡張子を選べなくなることがあるので、ファイルの種類で絞らない
  const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const OPEN_ACCEPT = IS_IOS ? '' : '.yfmt,.json,application/json';
  const OPENED_KEY = 'shoshiki:opened'; // 別の帳票のファイルを開いて移ったとき、移った先で「ファイルを開きました」と出す（sessionStorage）
  function fileExt() { return def.fileExt === 'json' ? '.json' : '.yfmt'; }
  function saveTypes() {
    if (def.fileExt === 'json') return [{ description: 'JSONファイル', accept: { 'application/json': ['.json'] } }];
    return [{ description: 'Y-Formatのファイル', accept: { 'application/x-yformat': ['.yfmt'] } }];
  }
  function baseName() {
    if (!def.fileBase) return '';
    return String(def.fileBase(values) || '').replace(/[\\/:*?"<>|\r\n\t]+/g, '_').replace(/\s+/g, '').slice(0, 80);
  }
  function fileName() {
    const d = new Date();
    const p2 = (x) => String(x).padStart(2, '0');
    const yymmdd = `${p2(d.getFullYear() % 100)}${p2(d.getMonth() + 1)}${p2(d.getDate())}`;
    const safe = (x) => String(x).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40);
    const title = String(def.title).replace(/\s+/g, '').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 40); // 表題の空白は詰める（日　報 → 日報）
    const ext = fileExt();
    // fileKeys：ファイル名に使う項目（fileNameStyle を指定した帳票だけ）
    const name = safe(def.fileKeys ? def.fileKeys.map((k) => values[k]).filter(Boolean).join('_') : '');
    // fileBase(values)：帳票ごとに決めた名前（拡張子なし）。PDFで保存するときの名前（印刷時のページ名）にも使う（工-02 日報。2026-11-13）
    const base = baseName();
    if (base) return `${base}${ext}`;
    // fileNameStyle: 'title'：「帳票名_工番」（日付なし。同じ台帳を上書きしていく。本-工務-A0001。修正指示書）
    if (def.fileNameStyle === 'title') return `${title}${name ? '_' + name : ''}${ext}`;
    // fileNameStyle: 'keys'：「番号_管理番号_機器名_日付」（機器ごとに保存。本-品質-A0013。ユーザー指定）
    if (def.fileNameStyle === 'keys') return `${def.code}_${name ? name + '_' : ''}${yymmdd}${ext}`;
    // ふつうは「帳票名_yymmdd」（2026-11 ユーザー指定）
    return `${title}_${yymmdd}${ext}`;
  }
  async function saveFile(id, whole) {
    // def.splitSave：2つ以上に分かれるときは、分けるか・まとめるかを聞く（whole：まとめて保存を選んだあと）
    if (def.splitSave && !whole) {
      const parts = def.splitSave(values) || [];
      if (parts.length > 1) { askSplit(id, parts); return; }
    }
    const text = JSON.stringify({ form: id, code: def.code, title: def.title, savedAt: new Date().toISOString(), values }, null, 2);
    try {
      if (window.showSaveFilePicker) {
        // fileBase の帳票：名前（期間・苗字など）が変わっていたら、前のファイルに上書きせず新しいファイルとして保存
        if (def.fileBase && fileHandle && baseName() !== handleBase) fileHandle = null;
        if (!fileHandle) { fileHandle = await window.showSaveFilePicker({ suggestedName: fileName(), types: saveTypes() }); handleBase = baseName(); }
        const w = await fileHandle.createWritable();
        await w.write(text); await w.close();
        setSaved(`ファイルに保存しました（${fileHandle.name}）`);
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return; // 保存先の選択をやめた
      fileHandle = null;
    }
    const type = fileExt() === '.json' ? 'application/json' : 'application/octet-stream';
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: fileName() });
    document.body.append(a); a.click(); a.remove();
    setSaved('ファイルに保存しました（ダウンロード）');
  }
  // ---------- 分けて保存（def.splitSave。本-購買-A0004 の業者ごと。2026-12-11 ユーザー指定） ----------
  // def.splitSave(values) は [{ values, name }]（name は拡張子なしのファイル名）。2つ以上に分かれるときは、保存の前に
  //   「業者ごとに別々のファイル」か「1つのファイルにまとめる」かを画面の中のボタンで聞く（ボタンを押したそのままでフォルダを選べるように）
  function safeName(s) {
    return String(s || '').replace(/[\\/:*?"<>|\r\n\t]+/g, '_').replace(/\s+/g, '').slice(0, 80);
  }
  function askSplit(id, parts) {
    const noun = def.splitNoun || '業者';
    const close = () => { dlg.close(); dlg.remove(); };
    const btn = (label, primary, fn) => h('button', { type: 'button', class: primary ? 'primary' : null, onclick: () => { close(); if (fn) fn(); } }, label);
    const dlg = h('dialog', { class: 'ed-dialog split-dlg no-print' },
      h('div', { class: 'split-msg' }, `${noun}が ${parts.length} 件あります。保存のしかたを選んでください。`),
      h('ul', { class: 'split-list' }, ...parts.map((p) => h('li', null, safeName(p.name) + fileExt()))),
      h('div', { class: 'split-btns' },
        btn(`${noun}ごとに別々のファイルで保存（フォルダを選ぶ）`, true, () => saveSplit(id, parts)),
        btn('1つのファイルにまとめて保存', false, () => saveFile(id, true)),
        btn('やめる', false, null)));
    document.body.append(dlg);
    dlg.addEventListener('cancel', () => dlg.remove());
    dlg.showModal();
  }
  async function saveSplit(id, parts) {
    const savedAt = new Date().toISOString();
    // 同じ名前（業者名などが同じ・空欄）は _2, _3 を付けて分ける
    const used = {};
    const files = parts.map((p) => {
      let base = safeName(p.name) || safeName(def.title);
      if (used[base]) { used[base] += 1; base = `${base}_${used[base]}`; } else used[base] = 1;
      return { name: base + fileExt(), text: JSON.stringify({ form: id, code: def.code, title: def.title, savedAt, values: p.values }, null, 2) };
    });
    if (window.showDirectoryPicker) {
      try {
        const dir = await window.showDirectoryPicker({ id: 'yformat-split', mode: 'readwrite' });
        const exists = [];
        for (const f of files) { try { await dir.getFileHandle(f.name); exists.push(f.name); } catch (e) { /* ない */ } }
        if (exists.length && !confirm(`次のファイルは、もうこのフォルダにあります。上書きしますか？\n\n${exists.join('\n')}`)) return;
        for (const f of files) {
          const fh = await dir.getFileHandle(f.name, { create: true });
          const w = await fh.createWritable();
          await w.write(f.text); await w.close();
        }
        fileHandle = null; // まとめたファイルへの上書きはしない（次にまとめて保存するときは保存先を聞く）
        setSaved(`${files.length} 件のファイルに分けて保存しました（フォルダ：${dir.name}）`);
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return; // フォルダの選択をやめた
        alert('フォルダに保存できませんでした。ダウンロードで保存します。');
      }
    }
    // フォルダを選べないブラウザ（iPad など）：1件ずつダウンロード
    for (const f of files) {
      const a = h('a', { href: URL.createObjectURL(new Blob([f.text], { type: 'application/octet-stream' })), download: f.name });
      document.body.append(a); a.click(); a.remove();
      await new Promise((r) => setTimeout(r, 400));
    }
    setSaved(`${files.length} 件のファイルに分けて保存しました（ダウンロード）`);
  }
  // ファイルの文字を読む（読めなかったときは '' にして、parseData で知らせる）
  async function readText(f) {
    try { return await f.text(); } catch (e) { return ''; }
  }
  // ファイルの中身を読む。Y-Format のファイルでなければ知らせて null
  // f：読んだファイル（名前・大きさを知らせるのに使う）。先頭の BOM・前後の空白は飛ばす
  // 2026-12-17：iPad（Safari・OneDrive のファイル）で読み込めなかったので、原因が分かるようにファイル名・大きさ・先頭の文字を出す
  function parseData(text, f) {
    const src = String(text || '').replace(/^﻿/, '').trim();
    let data = null;
    try { data = JSON.parse(src); } catch (e) { data = null; }
    if (!data || typeof data !== 'object' || !data.form || !data.values || typeof data.values !== 'object') {
      const info = f ? `\n\nファイル：${f.name || '（名前なし）'}（${f.size} バイト）` : '';
      // 2026-12-17：iPad の Safari で OneDrive のファイルを開くと、会社の管理設定（Intune のアプリ保護）で暗号化されたまま渡される
      //   （先頭が MSMAMARPCRYPT）。会社用アプリの Microsoft Edge で開けば読める（ユーザーが実機で確認）
      if (/^MSMAMARPCRYPT/.test(src)) {
        alert('このファイルは、会社の管理設定で暗号化されたまま渡されたため読み込めません。' + info
          + '\n\niPad・iPhone では、Safari ではなく Microsoft Edge（会社のアカウントでサインイン）で Y-Format を開き、'
          + 'もう一度「ファイルを開く」から選んでください。');
      } else if (f && !src) {
        alert('ファイルの中身が空でした。' + info
          + '\n\nOneDrive などのファイルが、まだこの端末に届いていない（ダウンロードされていない）ことがあります。'
          + '「ファイル」アプリでそのファイルを一度開く（またはこの iPad に保存する）と、読み込めるようになることがあります。');
      } else {
        const head = src.slice(0, 60).replace(/[\r\n\t]+/g, ' ');
        alert('Y-Formatで保存したファイルとして読み込めませんでした。' + info + (f ? `\n先頭の文字：${head || '（なし）'}` : ''));
      }
      return null;
    }
    return data;
  }
  // 読んだファイルを、いまの帳票に入れる。hd：上書き保存に使うファイル（ないときは null）、name：ファイル名
  function applyData(id, data, hd, name) {
    if (data.form !== id) { openOther(data, name); return false; }
    const same = JSON.stringify(values) === JSON.stringify(data.values);
    if (Object.keys(values).length && !same && !confirm('いまの入力内容を、ファイルの内容に置き換えます。よろしいですか？')) return false;
    try { localStorage.setItem(storeKey, JSON.stringify(data.values)); } catch (e) { alert('読み込めませんでした（保存できる容量を超えています）。'); return false; }
    // 前に保存した .json を開いたときは、次の保存で .yfmt の保存先を聞く（ダブルクリックで開けるファイルに置き換えていく）
    const oldJson = /\.json$/i.test(name || '') && fileExt() === '.yfmt';
    fileHandle = hd && !oldJson ? hd : null;
    rebuild();
    handleBase = baseName();
    setSaved(`ファイルを開きました（${name}）` + (oldJson ? '　※次の保存は .yfmt で保存先を選びます' : ''));
    return true;
  }
  // 別の帳票のファイル：その帳票を開くか確かめ、中身を入れてから移る（上書き保存の先は、移った先で保存するときに選ぶ）
  function openOther(data, name) {
    const fid = String(data.form);
    const label = `${data.code || ''} ${data.title || ''}`.trim() || fid;
    if (!/^[0-9A-Za-z_-]+$/.test(fid)) { alert('Y-Formatで保存したファイルとして読み込めませんでした。'); return; }
    if (!confirm(`このファイルは「${label}」の帳票です（いま開いているのは ${def.code} ${def.title}）。\n\n「${label}」を開いて、ファイルの内容を入れますか？`)) return;
    const key = STORE_PREFIX + fid;
    let cur = {};
    try { cur = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { cur = {}; }
    if (Object.keys(cur).length && JSON.stringify(cur) !== JSON.stringify(data.values)
      && !confirm(`「${label}」に前の入力が残っています。ファイルの内容に置き換えます。よろしいですか？`)) return;
    try { localStorage.setItem(key, JSON.stringify(data.values)); } catch (e) { alert('読み込めませんでした（保存できる容量を超えています）。'); return; }
    try { sessionStorage.setItem(OPENED_KEY, name || ''); } catch (e) { /* noop */ }
    location.href = 'form.html?id=' + encodeURIComponent(fid);
  }
  async function openFile(id) {
    try {
      if (window.showOpenFilePicker) {
        const [hd] = await window.showOpenFilePicker({ types: OPEN_TYPES, multiple: false });
        const f = await hd.getFile();
        // 再読み込みせずに入れ替えて、開いたファイルへそのまま上書きできるようにする
        const data = parseData(await readText(f), f);
        if (data) applyData(id, data, hd, hd.name);
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    const inp = h('input', { type: 'file', accept: OPEN_ACCEPT, style: 'display:none' });
    inp.addEventListener('change', async () => {
      const f = inp.files[0];
      inp.remove();
      if (!f) return;
      const data = parseData(await readText(f), f);
      if (data) applyData(id, data, null, f.name);
    });
    document.body.append(inp); inp.click();
  }
  // ファイルを画面にドロップして開く（インストールしていない人・ブラウザで使う人も）。画像のドラッグは貼り付け欄に任せる
  function setupDrop(id) {
    const ov = h('div', { class: 'drop-ov no-print', hidden: '' },
      h('div', { class: 'drop-box' }, 'ここにドロップして開く', h('small', null, 'Y-Formatのファイル（.yfmt／.json）')));
    document.body.append(ov);
    const isFile = (e) => {
      const items = [...((e.dataTransfer && e.dataTransfer.items) || [])];
      return items.some((x) => x.kind === 'file') && !items.some((x) => /^image\//.test(x.type));
    };
    let depth = 0;
    window.addEventListener('dragenter', (e) => { if (!isFile(e)) return; depth++; ov.hidden = false; });
    window.addEventListener('dragleave', (e) => { if (!isFile(e)) return; depth = Math.max(0, depth - 1); if (!depth) ov.hidden = true; });
    window.addEventListener('dragover', (e) => { if (!isFile(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    window.addEventListener('drop', async (e) => {
      if (!isFile(e)) return;
      e.preventDefault();
      depth = 0; ov.hidden = true;
      const item = [...e.dataTransfer.items].find((x) => x.kind === 'file');
      // 上書き保存の先：getAsFileSystemHandle は drop の中ですぐ呼ぶ（await の後では取れない。Chrome・Edge）
      const hp = item && item.getAsFileSystemHandle ? item.getAsFileSystemHandle() : null;
      const f = e.dataTransfer.files[0];
      if (!f) return;
      const data = parseData(await readText(f), f);
      if (!data) return;
      let hd = null;
      try { hd = hp ? await hp : null; } catch (er) { hd = null; }
      if (hd && hd.kind !== 'file') hd = null;
      applyData(id, data, hd, f.name);
    });
  }
  // 起動したとき：ダブルクリックで開いたファイル（form.html が window.__yLaunch に入れる）、別の帳票から移ってきたとき
  function applyLaunch(id) {
    const L = window.__yLaunch;
    if (L) {
      window.__yLaunch = null;
      applyData(id, L.data, L.handle || null, L.name || '');
      return;
    }
    let opened = null;
    try { opened = sessionStorage.getItem(OPENED_KEY); sessionStorage.removeItem(OPENED_KEY); } catch (e) { opened = null; }
    if (opened !== null) setSaved(`ファイルを開きました（${opened}）　※上書きせず、保存のときに保存先を選びます`);
  }
  // def.pages は配列、または values からページを作る関数（台帳のようにページ数が入力で変わる帳票）
  function pageList() {
    if (typeof def.pages === 'function') return def.pages(values);
    return def.pages || [{ blocks: def.blocks }];
  }
  // 帳票を作り直す（ファイルを開いたとき。ページを再読み込みしないので、開いたファイルを覚えたまま）
  //   keep: true なら今の入力内容のまま作り直す（台帳のページを増やしたときなど）
  function rebuild(keep) {
    if (keep !== true) { try { values = JSON.parse(localStorage.getItem(storeKey) || '{}') || {}; } catch (e) { values = {}; } }
    const root = document.getElementById('app');
    root.querySelectorAll('.sheet').forEach((s) => s.remove());
    calcs.length = 0;
    Object.keys(inputs).forEach((k) => delete inputs[k]);
    const pages = pageList();
    pages.forEach((p) => zoomBox.append(sheetEl(def, p)));
    if (def.selfStamp) calcs.push(renderSelfStamps);
    recalc();
    if (def.setup) def.setup({ inputs, values, setVal });
    fitTitles();
  }

  // ---------- 付属帳票への転記 ----------
  // 元の帳票の def.attach: [{ id, code, title, fill: { 付属の key: 元の key }, labels: { 付属の key: '工番' など } }]
  // 付属帳票を form.html?id=<id>&v.<key>=<値> で開き、開いた側（applyFill）で入力欄に入れる（空の値は送らない）
  function openAttach(a) {
    const sp = new URLSearchParams({ id: a.id });
    Object.entries(a.fill || {}).forEach(([to, from]) => { const v = values[from]; if (v != null && String(v).trim() !== '') sp.set('v.' + to, String(v)); });
    window.open('form.html?' + sp.toString(), '_blank');
  }
  // URL の v.<key> を入力に入れる。付属帳票に別の工番などの入力が残っていれば、消去してから転記するか確かめる
  function applyFill(id) {
    const sp = new URLSearchParams(location.search);
    const fill = {};
    sp.forEach((v, k) => { if (k.startsWith('v.')) fill[k.slice(2)] = v; });
    if (!Object.keys(fill).length) return;
    const filled = (v) => v != null && String(v) !== '';
    const differs = Object.keys(fill).filter((k) => filled(values[k]) && values[k] !== fill[k]);
    if (differs.length) {
      const show = differs.map((k) => `「${values[k]}」→「${fill[k]}」`).join('\n');
      if (confirm(`この帳票には前の入力が残っています。\n${show}\n\nOK：前の入力をすべて消去して転記\nキャンセル：ほかの入力はそのまま、転記する欄だけ書き換え`)) values = {};
    }
    Object.assign(values, fill);
    try { localStorage.setItem(storeKey, JSON.stringify(values)); } catch (e) { /* noop */ }
    // 再読み込みで二重に転記しないよう、URL から v.<key> を消す
    history.replaceState(null, '', 'form.html?id=' + encodeURIComponent(id));
  }

  // ---------- 起動 ----------
  function boot() {
    const id = new URLSearchParams(location.search).get('id');
    def = window.FORM_DEFS[id];
    const root = document.getElementById('app');
    if (!def) { root.textContent = '帳票が見つかりません: ' + id; return; }
    document.title = `${def.code} ${def.title}`;
    // 印刷（PDFで保存）のときだけ、ページ名を fileBase の名前に（ブラウザが PDF の名前の候補にする）
    if (def.fileBase) {
      const pageTitle = document.title;
      window.addEventListener('beforeprint', () => { const b = baseName(); if (b) document.title = b; });
      window.addEventListener('afterprint', () => { document.title = pageTitle; });
    }
    storeKey = STORE_PREFIX + id;
    try { values = JSON.parse(localStorage.getItem(storeKey) || '{}') || {}; } catch (e) { values = {}; }
    applyFill(id);

    const paper = def.paper || 'A4', orient = def.orientation || 'portrait';
    const st = document.createElement('style');
    st.textContent = `@page { size: ${paper} ${orient}; margin: 0; }`
      + ['A4', 'A3'].flatMap((p) => ['portrait', 'landscape'].map((o) => `@page ${p}-${o} { size: ${p} ${o}; margin: 0; }`)).join('');
    document.head.append(st);

    root.append(h('div', { class: 'toolbar' },
      h('div', { class: 'tb-title' }, h('a', { href: './', class: 'tb-home', title: '帳票一覧へ' }, h('span', { class: 'app-name' }, h('span', { class: 'y' }, 'Y'), '-Format'), h('span', { class: 'sep' }, '＞')), ` ${def.code}　${def.title}${def.tbNote || ''}`),
      h('span', { class: 'saved' }),
      h('span', { class: 'tb-zoom' },
        h('button', { type: 'button', title: '用紙を縮小（Ctrl＋「－」）', 'aria-label': '縮小', onclick: () => stepZoom(-1) }, '－'),
        zoomLabel = h('button', { type: 'button', class: 'tb-zoom-pct', title: 'クリックで100%に戻す（Ctrl＋0）', onclick: () => setZoom(1) }, '100%'),
        h('button', { type: 'button', title: '用紙を拡大（Ctrl＋「＋」）', 'aria-label': '拡大', onclick: () => stepZoom(1) }, '＋')),
      h('button', { onclick: () => {
        if (!confirm('入力内容をすべて消去します。よろしいですか？')) return;
        try { localStorage.removeItem(storeKey); } catch (e) { /* noop */ }
        location.reload();
      } }, 'クリア'),
      // 入力内容をファイル（.yfmt）に保存・読み込み（全帳票。2026-11 ユーザー指定。fileIO: false で付けない）
      def.fileIO !== false ? h('button', { onclick: () => openFile(id), title: '保存したファイル（.yfmt）を読み込む。ファイルを画面にドロップしても開けます' }, 'ファイルを開く') : null,
      def.fileIO !== false ? h('button', { onclick: () => saveFile(id), title: '入力内容をファイル（.yfmt）に保存（開いたファイルには上書き）' }, 'ファイルに保存') : null,
      def.selfStamp ? h('button', { onclick: () => openStampDialog() }, '押印設定') : null,
      // desknet's NEO の申請書へ流し込む内容をコピー（def.desknet がある帳票だけ。試作 2026-12-11）
      def.desknet ? h('button', { class: 'tb-attach', onclick: () => sendDesknet(), title: `desknet's NEO の申請書「${def.desknet.form}」に入力する内容をコピーします` }, 'desknet へ送る') : null,
      // 使い方のページ（desknet の URL の登録・ブックマーク）への入り口（2026-12-17）
      def.desknet ? h('a', { class: 'tb-help', href: 'desknet.html', target: '_blank', rel: 'noopener', title: '「desknet へ送る」の使い方・desknet の URL の登録' }, '使い方') : null,
      // attach：付属帳票を開くボタン（工-04 → 工-14 など。事業所・工番・件名を転記）
      ...(def.attach || []).map((a) => h('button', { class: 'tb-attach', onclick: () => openAttach(a), title: `付属帳票「${a.code} ${a.title}」を新しいタブで開きます（${Object.values(a.labels || {}).join('・')}を転記）` }, `付属：${a.code} ${a.title}`)),
      // printNote：印刷の前に注意を出す（両面印刷など。A3の帳票は用紙の注意を自動で出す。修正指示書）
      h('button', { class: 'primary', onclick: () => {
        if (def.stopped) { alert('この帳票は使用中止です。'); return; }
        const note =def.printNote || (paper === 'A3' ? '用紙サイズは「A3」を選んで印刷してください。（A4のままだと縮小されたり、はみ出したりします）' : '');
        if (note && !confirm(note + '\n\nこのまま印刷画面を開きますか？')) return;
        window.print();
      } }, '印刷')));
    // 用紙はこの中に入れる（zoomBox を拡大し、zoomStage がその分の場所を取る）
    root.classList.add('zoom-app');
    zoomBox = h('div', { class: 'zoom-box' });
    zoomStage = h('div', { class: 'zoom-stage' }, zoomBox);
    root.append(zoomStage);
    const syncBarWidth = () => root.style.setProperty('--tb-w', `${document.documentElement.clientWidth}px`);
    new ResizeObserver(() => requestAnimationFrame(fitZoomStage)).observe(zoomBox);
    new ResizeObserver(() => requestAnimationFrame(syncBarWidth)).observe(document.documentElement);
    syncBarWidth();
    bindZoomInputs();
    const pages = pageList();
    pages.forEach((p) => zoomBox.append(sheetEl(def, p)));
    if (def.selfStamp) calcs.push(renderSelfStamps); // 日付の入力に追従
    recalc();
    // 帳票ごとの追加の動き（例：般-22 物件略称の漢字→カタカナ自動入力）
    if (def.setup) def.setup({ inputs, values, setVal });
    fitTitles();
    if (document.fonts) document.fonts.ready.then(fitTitles);
    let saved = 1;
    try { saved = Number(localStorage.getItem(ZOOM_KEY)) || 1; } catch (e) { /* noop */ }
    setZoom(saved);
    window.scrollTo(0, 0);
    // ファイルのドロップ、ダブルクリックで開いたファイル（2026-12-08）
    if (def.fileIO !== false) { setupDrop(id); applyLaunch(id); }
    // stopped：使用中止の帳票（ブックマークなどから直接開いたとき）。用紙の上にマスクをかけて入力できなくし、印刷も白紙に（2026-12-03 本-安全-A0014）
    if (def.stopped) {
      document.body.classList.add('form-stopped');
      root.append(h('div', { class: 'stop-mask' },
        h('div', { class: 'stop-box' },
          h('div', { class: 'stop-mark' }, '使用中止'),
          h('div', null, `${def.code} ${def.title} は使用中止になりました（${def.stopped}〜）。`),
          h('a', { href: './' }, '帳票一覧へ戻る'))));
    }
  }

  // 施工地区（chiku）：都道府県・市区町村の候補（forms/data/prefectures.js、「コード5桁 名称」）から選び、選ぶと工事場所（place）の先頭に名称を入れる
  //   （前に入れた名称（placePrefix）だけを差し替え、その後ろに入力した番地などは残す）。営-06・営-08 の 04.施工地区（2026-11-27 ユーザー指定。工-04 の 06 と同じ作り）
  //   前のコード・名称の2つの欄（areaCd・areaName）で保存した下書き・JSON は、1つの欄にまとめて引き継ぐ。帳票の setup から ShoshikiApp.bindChiku(ctx)
  function bindChiku({ inputs, values, setVal }) {
    const chiku = inputs.chiku, place = inputs.place;
    if (!chiku || !place) return;
    if (!values.chiku && (values.areaCd || values.areaName)) {
      chiku.value = `${values.areaCd || ''} ${values.areaName || ''}`.trim();
      setVal('chiku', chiku.value);
      // 工事場所が前の名称で始まっていれば、そこを差し替える部分として覚える（選び直したときに前の名称が残らないように）
      if (values.areaName && !values.placePrefix && String(values.place || '').startsWith(values.areaName)) setVal('placePrefix', values.areaName);
    }
    const ready = () => {
      if (!document.getElementById('dl_chiku_pref')) {
        const dl = document.createElement('datalist');
        dl.id = 'dl_chiku_pref';
        window.PREFECTURES.forEach((p) => { const o = document.createElement('option'); o.value = p; dl.append(o); });
        document.body.append(dl);
      }
      chiku.setAttribute('list', 'dl_chiku_pref');
    };
    if (window.PREFECTURES) ready();
    else {
      const s = document.createElement('script');
      s.src = 'forms/data/prefectures.js';
      s.onload = ready;
      document.head.append(s);
    }
    let last = chiku.value;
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
      place.dispatchEvent(new Event('blur')); // 入りきらないときは文字を小さく
    };
    chiku.addEventListener('input', apply);
    chiku.addEventListener('change', apply);
  }

  window.ShoshikiApp = { boot, version: APP_VERSION, toNum, fmtNum, layoutH, shrinkImage, bindChiku };
})();
