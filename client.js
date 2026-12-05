window.__ModuleLoader__.load({
  id: '@lanbr-dg/dsh-peak-price',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'dsh-peak-price';

    // ==== pure-time-rules:start ====
    const MINUTE = 60 * 1000;
    const DAY = 24 * 60 * MINUTE;
    // Asia/Shanghai has no DST: a fixed +08:00 offset is exact.
    const SHANGHAI_OFFSET = 8 * 60 * MINUTE;
    // Official DeepSeek pricing rule, in Beijing wall-clock minutes.
    const PEAK_WINDOWS = [[9 * 60, 12 * 60], [14 * 60, 18 * 60]];

    /**
     * Chinese statutory days off, from the State Council arrangements published
     * for 2026 and 2027. Each row is [first day, last day, zh name, en name].
     * Weekend dates inside a range are harmless: weekends are off-peak anyway.
     * Beyond 2027 the rule falls back to plain weekdays.
     */
    const HOLIDAY_RANGES = [
      ['2026-01-01', '2026-01-03', '元旦', "New Year's Day"],
      ['2026-02-15', '2026-02-23', '春节', 'Spring Festival'],
      ['2026-04-04', '2026-04-06', '清明节', 'Qingming Festival'],
      ['2026-05-01', '2026-05-05', '劳动节', 'Labour Day'],
      ['2026-06-19', '2026-06-21', '端午节', 'Dragon Boat Festival'],
      ['2026-09-25', '2026-09-27', '中秋节', 'Mid-Autumn Festival'],
      ['2026-10-01', '2026-10-07', '国庆节', 'National Day'],
      ['2027-01-01', '2027-01-03', '元旦', "New Year's Day"],
      ['2027-02-05', '2027-02-14', '春节', 'Spring Festival'],
      ['2027-04-03', '2027-04-05', '清明节', 'Qingming Festival'],
      ['2027-05-01', '2027-05-05', '劳动节', 'Labour Day'],
      ['2027-06-09', '2027-06-09', '端午节', 'Dragon Boat Festival'],
      ['2027-09-15', '2027-09-15', '中秋节', 'Mid-Autumn Festival'],
      ['2027-10-01', '2027-10-07', '国庆节', 'National Day'],
    ];

    function pad2(value) {
      return value < 10 ? '0' + value : String(value);
    }

    function parseDay(value) {
      const parts = value.split('-');
      return Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    }

    function formatDayKey(ms) {
      const date = new Date(ms);
      return date.getUTCFullYear() + '-' + pad2(date.getUTCMonth() + 1) + '-' + pad2(date.getUTCDate());
    }

    // One source of truth: the holiday set and both name maps come from the ranges.
    const HOLIDAYS = new Set();
    const HOLIDAY_NAMES = { zh: {}, en: {} };
    HOLIDAY_RANGES.forEach(function (range) {
      const stop = parseDay(range[1]);
      for (let cursor = parseDay(range[0]); cursor <= stop; cursor += DAY) {
        const key = formatDayKey(cursor);
        HOLIDAYS.add(key);
        HOLIDAY_NAMES.zh[key] = range[2];
        HOLIDAY_NAMES.en[key] = range[3];
      }
    });

    /** Beijing wall-clock fields for an instant, independent of the browser zone. */
    function shanghaiParts(ms) {
      const local = new Date(ms + SHANGHAI_OFFSET);
      const year = local.getUTCFullYear();
      const month = local.getUTCMonth() + 1;
      const day = local.getUTCDate();
      return {
        year: year,
        month: month,
        day: day,
        hour: local.getUTCHours(),
        minute: local.getUTCMinutes(),
        weekday: local.getUTCDay(),
        key: year + '-' + pad2(month) + '-' + pad2(day),
      };
    }

    /** 'peak' or 'off' for one instant, under the official Beijing-time rule. */
    function classify(ms) {
      const parts = shanghaiParts(ms);
      if (parts.weekday === 0 || parts.weekday === 6) return 'off';
      if (HOLIDAYS.has(parts.key)) return 'off';
      const wallMinutes = parts.hour * 60 + parts.minute;
      for (let i = 0; i < PEAK_WINDOWS.length; i += 1) {
        const start = PEAK_WINDOWS[i][0];
        const end = PEAK_WINDOWS[i][1];
        if (wallMinutes >= start && wallMinutes < end) return 'peak';
      }
      return 'off';
    }

    function shanghaiDayStart(ms) {
      const shifted = ms + SHANGHAI_OFFSET;
      return Math.floor(shifted / DAY) * DAY - SHANGHAI_OFFSET;
    }

    /** The next instant at which the state flips, with the state it flips to. */
    function nextStateChange(fromMs) {
      const current = classify(fromMs);
      const points = [0, 9 * 60, 12 * 60, 14 * 60, 18 * 60];
      const base = shanghaiDayStart(fromMs);
      for (let day = 0; day < 16; day += 1) {
        const dayStart = base + day * DAY;
        for (let i = 0; i < points.length; i += 1) {
          const at = dayStart + points[i] * MINUTE;
          if (at <= fromMs) continue;
          const state = classify(at);
          if (state !== current) return { at: at, state: state };
        }
      }
      return null;
    }

    /** Human duration; `t` supplies the unit templates. */
    function formatDuration(ms, t) {
      const totalMinutes = Math.max(1, Math.ceil(ms / MINUTE));
      const days = Math.floor(totalMinutes / 1440);
      const hours = Math.floor((totalMinutes % 1440) / 60);
      const minutes = totalMinutes % 60;
      if (days > 0) {
        if (hours === 0 && minutes === 0) return t('durDayOnly', { d: days });
        return t('durDay', { d: days, h: hours });
      }
      if (hours > 0) {
        return minutes === 0 ? t('durHourOnly', { h: hours }) : t('durHour', { h: hours, m: minutes });
      }
      return t('durMin', { m: minutes });
    }
    // ==== pure-time-rules:end ====

    const DICTS = {
      en: {
        title: 'DeepSeek price hours',
        peak: 'Peak price',
        off: 'Off-peak price',
        peakShort: 'peak',
        offShort: 'off-peak',
        toPeak: 'peak in {time}',
        toOff: 'off-peak in {time}',
        durDay: '{d}d {h}h',
        durDayOnly: '{d}d',
        durHour: '{h}h {m}m',
        durHourOnly: '{h}h',
        durMin: '{m}m',
        nowPeak: 'Peak hours: the standard price applies.',
        nowOff: 'Off-peak hours: prices are half the peak rate.',
        nextSwitch: 'Next switch',
        nextSwitchAgain: 'Switch after that',
        ruleTitle: 'Rule',
        rulePeak: 'Peak: Beijing time Mon-Fri 09:00-12:00 and 14:00-18:00, Chinese statutory holidays excluded.',
        ruleOff: 'Off-peak: every other time, including weekends and holidays; half the peak price.',
        source: 'Rule from the DeepSeek pricing page; holidays follow the State Council calendar for 2026-2027, then the weekday rule.',
        inLabel: '(in {time})',
        stamp: '{wd} {m}/{d} {hh}:{mm}',
        wd: 'Sun,Mon,Tue,Wed,Thu,Fri,Sat',
        holidaySuffix: ' · {name}',
        aria: 'DeepSeek pricing: {state}. It switches to {switch} in {time}.',
      },
      zh: {
        title: 'DeepSeek 峰谷价',
        peak: '高峰价',
        off: '低谷价',
        peakShort: '高峰',
        offShort: '低谷',
        toPeak: '{time}后转高峰',
        toOff: '{time}后转低谷',
        durDay: '{d}天{h}小时',
        durDayOnly: '{d}天',
        durHour: '{h}小时{m}分',
        durHourOnly: '{h}小时',
        durMin: '{m}分钟',
        nowPeak: '当前为高峰时段，按标准价计费。',
        nowOff: '当前为空闲时段，价格为高峰的 5 折。',
        nextSwitch: '下次切换',
        nextSwitchAgain: '再下一次切换',
        ruleTitle: '判定规则',
        rulePeak: '高峰：北京时间周一至周五 09:00–12:00、14:00–18:00（不含中国法定节假日）',
        ruleOff: '低谷：其余时间，含周末与法定节假日全天，价格为高峰的 5 折',
        source: '价格规则来自 DeepSeek 官方价格页；节假日按国务院公布日期（2026–2027），之后按工作日时段判断',
        inLabel: '（{time}后）',
        stamp: '{m}月{d}日 周{wd} {hh}:{mm}',
        wd: '日,一,二,三,四,五,六',
        holidaySuffix: ' · {name}',
        aria: 'DeepSeek 计价时段：{state}，{time}后转{switch}。',
      },
    };

    const STYLE = `
      .dshp-chip {
        box-sizing: border-box;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        height: 28px;
        padding: 0 10px;
        border: 1px solid var(--dsw-alias-border-l3);
        border-radius: 6px;
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        font: inherit;
        font-size: 12px;
        line-height: 1;
        white-space: nowrap;
        cursor: pointer;
        transition: background-color 120ms ease, border-color 120ms ease;
      }
      .dshp-chip:hover { background: var(--dsw-alias-interactive-bg-hover-solid); }
      .dshp-chip:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 2px;
      }
      .dshp-chip[aria-expanded="true"] {
        background: var(--dsw-alias-interactive-bg-hover-solid);
        border-color: var(--dsw-alias-border-l2);
      }
      .dshp-dot {
        flex: 0 0 auto;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--dsw-alias-state-success-primary);
      }
      .dshp-chip.is-peak .dshp-dot { background: var(--dsw-alias-state-warn-primary); }
      .dshp-state {
        color: var(--dsw-alias-label-primary);
        font-weight: 500;
      }
      .dshp-remain {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding-left: 8px;
        border-left: 1px solid var(--dsw-alias-border-l1);
        color: var(--dsw-alias-label-tertiary);
        font-variant-numeric: tabular-nums;
      }
      .dshp-panel {
        position: fixed;
        z-index: 90;
        box-sizing: border-box;
        inline-size: min(348px, calc(100vw - 16px));
        overflow: auto;
        padding: 12px 14px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: 12px;
        background: var(--dsw-specific-menu, var(--dsw-alias-bg-overlay));
        -webkit-backdrop-filter: var(--dsw-menu-backdrop-filter, none);
        backdrop-filter: var(--dsw-menu-backdrop-filter, none);
        box-shadow: var(--dsw-elevation-prominent, 0 16px 40px rgba(0, 0, 0, 0.18));
        color: var(--dsw-alias-label-primary);
        font: inherit;
        font-size: 12px;
        line-height: 1.6;
        animation: dshp-pop 120ms ease-out;
      }
      .dshp-panel:focus { outline: none; }
      @keyframes dshp-pop {
        from { opacity: 0; transform: translateY(-4px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .dshp-panel-head {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 600;
      }
      .dshp-panel-desc {
        margin: 6px 0 0;
        color: var(--dsw-alias-label-secondary);
      }
      .dshp-rows {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin-top: 10px;
        padding-top: 8px;
        border-top: 1px solid var(--dsw-alias-border-l1);
      }
      .dshp-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
      }
      .dshp-row-label { flex: 0 0 auto; color: var(--dsw-alias-label-tertiary); }
      .dshp-row-value {
        color: var(--dsw-alias-label-primary);
        text-align: right;
        font-variant-numeric: tabular-nums;
      }
      .dshp-rule {
        display: flex;
        flex-direction: column;
        gap: 3px;
        margin-top: 10px;
        padding-top: 8px;
        border-top: 1px solid var(--dsw-alias-border-l1);
        color: var(--dsw-alias-label-secondary);
      }
      .dshp-rule-title { color: var(--dsw-alias-label-tertiary); font-weight: 500; }
      .dshp-source {
        margin-top: 8px;
        color: var(--dsw-alias-label-tertiary);
        font-size: 11px;
      }
      @container (max-width: 640px) {
        .dshp-remain { display: none; }
      }
      @media (prefers-reduced-motion: reduce) {
        .dshp-panel { animation: none; }
      }
    `;

    function createTranslator(locale) {
      let translate = null;
      if (locale) {
        try {
          translate = locale.bind(NS);
        } catch (error) {
          translate = null;
        }
      }
      return function translateKey(key, vars) {
        let text = null;
        if (translate) {
          try {
            const value = translate(key);
            if (typeof value === 'string' && value !== key) text = value;
          } catch (error) {
            text = null;
          }
        }
        if (text === null) text = DICTS.zh[key];
        if (text === null) text = key;
        if (vars) {
          Object.keys(vars).forEach(function (name) {
            text = text.split('{' + name + '}').join(String(vars[name]));
          });
        }
        return text;
      };
    }

    function readActiveLocale(locale) {
      if (locale && typeof locale.getLocale === 'function') {
        try {
          const snapshot = locale.getLocale();
          if (snapshot && typeof snapshot.active === 'string') return snapshot.active;
        } catch (error) {
          return 'zh';
        }
      }
      return 'zh';
    }

    function createPeakBadge(locale) {
      return function PeakBadge() {
        const [nowMs, setNowMs] = React.useState(function () { return Date.now(); });
        const [open, setOpen] = React.useState(false);
        const [position, setPosition] = React.useState(null);
        const chipRef = React.useRef(null);
        const panelRef = React.useRef(null);

        const t = createTranslator(locale);

        React.useEffect(function () {
          const handle = setInterval(function () { setNowMs(Date.now()); }, 1000);
          return function () { clearInterval(handle); };
        }, []);

        React.useEffect(function () {
          if (!open) return undefined;
          const panel = panelRef.current;
          if (panel && typeof panel.focus === 'function') panel.focus({ preventScroll: true });
          function handlePointer(event) {
            const target = event.target;
            if (panel && typeof panel.contains === 'function' && panel.contains(target)) return;
            if (chipRef.current && chipRef.current.contains(target)) return;
            setOpen(false);
          }
          function handleKey(event) {
            if (event.key === 'Escape') {
              setOpen(false);
              if (chipRef.current && typeof chipRef.current.focus === 'function') chipRef.current.focus();
            }
          }
          function handleResize() { setOpen(false); }
          document.addEventListener('mousedown', handlePointer, true);
          document.addEventListener('keydown', handleKey);
          window.addEventListener('resize', handleResize);
          return function () {
            document.removeEventListener('mousedown', handlePointer, true);
            document.removeEventListener('keydown', handleKey);
            window.removeEventListener('resize', handleResize);
            if (panel && typeof panel.contains === 'function'
              && typeof document.activeElement !== 'undefined'
              && panel.contains(document.activeElement)
              && chipRef.current && typeof chipRef.current.focus === 'function') {
              chipRef.current.focus();
            }
          };
        }, [open]);

        const state = classify(nowMs);
        const isPeak = state === 'peak';
        const change = nextStateChange(nowMs);
        const remainMs = change ? Math.max(0, change.at - nowMs) : 0;
        const durationText = change ? formatDuration(remainMs, t) : '';
        const remainText = change ? t(isPeak ? 'toOff' : 'toPeak', { time: durationText }) : '';
        const stateLabel = t(isPeak ? 'peak' : 'off');
        const activeLocale = readActiveLocale(locale);
        const holidayLang = activeLocale.indexOf('zh') === 0 ? 'zh' : 'en';

        function stamp(ms) {
          const parts = shanghaiParts(ms);
          const weekdayName = t('wd').split(',')[parts.weekday];
          let text = t('stamp', {
            m: parts.month,
            d: parts.day,
            wd: weekdayName,
            hh: pad2(parts.hour),
            mm: pad2(parts.minute),
          });
          const name = HOLIDAY_NAMES[holidayLang][parts.key];
          if (name) text += t('holidaySuffix', { name: name });
          return text;
        }

        function openPanel() {
          const chip = chipRef.current;
          if (chip) {
            const rect = chip.getBoundingClientRect();
            const top = Math.round(rect.bottom) + 6;
            setPosition({
              top: top,
              right: Math.max(8, Math.round(window.innerWidth - rect.right)),
              maxHeight: Math.max(180, Math.round(window.innerHeight - top - 16)),
            });
          }
          setOpen(true);
        }

        function togglePanel() {
          if (open) setOpen(false);
          else openPanel();
        }

        const secondChange = change ? nextStateChange(change.at) : null;
        const ariaLabel = t('aria', {
          state: stateLabel,
          switch: t(isPeak ? 'offShort' : 'peakShort'),
          time: durationText,
        });

        const chipClass = 'dshp-chip' + (isPeak ? ' is-peak' : '');

        const panel = open
          ? h('div', {
              ref: panelRef,
              className: 'dshp-panel',
              role: 'dialog',
              tabIndex: -1,
              'aria-label': t('title'),
              style: position
                ? { top: position.top + 'px', right: position.right + 'px', maxHeight: position.maxHeight + 'px' }
                : undefined,
            },
              h('div', { className: 'dshp-panel-head' },
                h('span', { className: 'dshp-dot', 'aria-hidden': 'true' }),
                h('span', null, stateLabel),
              ),
              h('p', { className: 'dshp-panel-desc' }, t(isPeak ? 'nowPeak' : 'nowOff')),
              h('div', { className: 'dshp-rows' },
                h('div', { className: 'dshp-row' },
                  h('span', { className: 'dshp-row-label' }, t('nextSwitch')),
                  h('span', { className: 'dshp-row-value' },
                    change ? stamp(change.at) : '—',
                    change ? ' ' + t('inLabel', { time: durationText }) : '',
                  ),
                ),
                secondChange === null ? null : h('div', { className: 'dshp-row' },
                  h('span', { className: 'dshp-row-label' }, t('nextSwitchAgain')),
                  h('span', { className: 'dshp-row-value' }, stamp(secondChange.at)),
                ),
              ),
              h('div', { className: 'dshp-rule' },
                h('span', { className: 'dshp-rule-title' }, t('ruleTitle')),
                h('span', null, t('rulePeak')),
                h('span', null, t('ruleOff')),
              ),
              h('div', { className: 'dshp-source' }, t('source')),
            )
          : null;

        return h(React.Fragment, null,
          h('style', { dangerouslySetInnerHTML: { __html: STYLE } }),
          h('span', { style: { display: 'inline-flex', alignItems: 'center' } },
            h('button', {
              type: 'button',
              ref: chipRef,
              className: chipClass,
              'aria-label': ariaLabel,
              'aria-expanded': open,
              'aria-haspopup': 'dialog',
              onClick: togglePanel,
            },
              h('span', { className: 'dshp-dot', 'aria-hidden': 'true' }),
              h('span', { className: 'dshp-state' }, stateLabel),
              remainText
                ? h('span', { className: 'dshp-remain', 'aria-hidden': 'true' }, remainText)
                : null,
            ),
          ),
          panel,
        );
      };
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const locale = ctx.get('locale');
        if (locale && typeof locale.register === 'function') {
          [
            ['en', DICTS.en],
            ['zh', DICTS.zh],
          ].forEach(function (pair) {
            ctx.effect(function () {
              try {
                return locale.register(NS, pair[0], pair[1]);
              } catch (error) {
                console.error('[dsh-peak-price] locale registration failed', pair[0], error);
                return function () {};
              }
            }, 'dsh-peak-price locale ' + pair[0]);
          });
        }

        const Badge = createPeakBadge(locale);

        ctx.slots.inject('conversation.session.header.utilities', function () {
          return ctx.slots.register({
            name: 'conversation.session.header.utilities',
            id: 'dsh-peak-price',
            order: 5,
            label: function () {
              return createTranslator(locale)('title');
            },
          }, Badge);
        });
      },
    };
  },
});
