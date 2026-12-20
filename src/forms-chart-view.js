// Draws the charts of the answers, on the screen and as a picture to keep.
window.BrightdeskFormsChartView = (() => {
  'use strict';

  const charts = window.BrightdeskFormsCharts;
  const WIDTH = 640;
  const SCREEN = {
    ink: 'var(--bd-ink2)',
    quiet: 'var(--bd-quiet)',
    line: 'var(--bd-rule)',
    track: 'var(--bd-bar)',
    back: 'var(--bd-field)',
    main: 'var(--bd-accent2)',
    slot: index => `var(--forms-slot-${index})`,
    group: name => `var(--forms-${name})`
  };
  const paper = accent => ({
    ink: '#1f1f24',
    quiet: '#5b5b66',
    line: '#dcdce2',
    track: '#f1f1f4',
    back: '#ffffff',
    main: accent,
    slot: index => charts.LIGHT[index],
    group: name => charts.GROUPS[name][0]
  });
  // The colours of the pieces, for a light and a dark window.
  const names = at =>
    [
      ...(at ? charts.DARK : charts.LIGHT).map((colour, index) => `--forms-slot-${index}:${colour}`),
      ...Object.entries(charts.GROUPS).map(([name, pair]) => `--forms-${name}:${pair[at]}`)
    ].join(';');
  const STYLES = `html.bd-forms .forms-chart{${names(0)}}html.bd-forms.bd-dark .forms-chart{${names(1)}}`;

  const short = (text, letters) => (text.length > letters ? `${text.slice(0, letters - 1).trimEnd()}…` : text);
  function shape(tag, values = {}, children = []) {
    const part = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(values)) part.setAttribute(name, value);
    part.append(...children);
    return part;
  }
  const words = (text, x, y, fill, more = {}) => shape('text', { x, y, fill, 'font-size': 13, ...more }, [text]);
  const hint = text => shape('title', {}, [text]);
  const share = (total, whole) => (whole ? Math.round((total / whole) * 100) : 0);
  const said = ({ name, total }, whole) => `${name}: ${total} (${share(total, whole)}%)`;

  function bars(rows, whole, paint) {
    const most = Math.max(1, whole);
    const parts = rows.flatMap((row, index) => {
      const y = index * 34 + 6;
      const long = (row.total / most) * 340;
      return [
        shape('g', {}, [
          hint(said(row, whole)),
          words(short(row.name, 25), 0, y + 15, paint.ink),
          shape('rect', {
            x: 190,
            y,
            width: 340,
            height: 20,
            rx: 4,
            fill: paint.track
          }),
          ...(long
            ? [
                shape('rect', {
                  x: 190,
                  y,
                  width: long,
                  height: 20,
                  rx: Math.min(4, long / 2),
                  fill: paint.main
                })
              ]
            : []),
          words(`${row.total}  (${share(row.total, whole)}%)`, 542, y + 15, paint.ink)
        ])
      ];
    });
    return { height: rows.length * 34 + 4, parts };
  }
  function columns(rows, whole, paint) {
    const plan = charts.columns(rows, { width: WIDTH });
    const lines = plan.lines.flatMap(({ value, y }) => [
      shape('line', {
        x1: plan.left,
        x2: WIDTH,
        y1: y,
        y2: y,
        stroke: paint.line
      }),
      words(String(value), plan.left - 8, y + 4, paint.quiet, {
        'text-anchor': 'end',
        'font-size': 11.5
      })
    ]);
    const posts = plan.columns.map(column =>
      shape('g', {}, [
        hint(said(column, whole)),
        shape('rect', {
          x: column.x - 6,
          y: 0,
          width: column.width + 12,
          height: plan.low,
          fill: 'transparent'
        }),
        ...(column.height
          ? [
              shape('rect', {
                x: column.x,
                y: column.y,
                width: column.width,
                height: column.height,
                rx: Math.min(4, column.height / 2),
                fill: column.group ? paint.group(column.group) : paint.main
              })
            ]
          : []),
        ...(column.total ? [words(String(column.total), column.middle, column.y - 6, paint.ink, { 'text-anchor': 'middle' })] : []),
        words(short(column.name, plan.letters), column.middle, plan.low + 20, paint.ink, { 'text-anchor': 'middle' })
      ])
    );
    return { height: plan.height, parts: [...lines, ...posts] };
  }
  function pie(rows, whole, paint, hole) {
    const pieces = charts.pie(rows, { size: 220, hole });
    const round = pieces.map(piece =>
      shape(
        'path',
        {
          d: piece.d,
          fill: paint.slot(piece.index),
          stroke: paint.back,
          'stroke-width': pieces.length > 1 ? 2 : 0
        },
        [hint(said(piece, whole))]
      )
    );
    if (hole)
      round.push(
        words(String(whole), 110, 112, paint.ink, {
          'text-anchor': 'middle',
          'font-size': 30,
          'font-weight': 600
        }),
        words(whole === 1 ? 'answer' : 'answers', 110, 132, paint.quiet, {
          'text-anchor': 'middle'
        })
      );
    const all = charts.gather(rows);
    const height = Math.max(224, all.length * 28 + 12);
    const top = (height - all.length * 28) / 2;
    const list = all.map((row, index) =>
      shape('g', {}, [
        hint(said(row, whole)),
        shape('rect', {
          x: 262,
          y: top + index * 28 + 7,
          width: 14,
          height: 14,
          rx: 3,
          fill: paint.slot(index)
        }),
        words(short(row.name, 34), 286, top + index * 28 + 19, paint.ink),
        words(`${row.total}  (${share(row.total, whole)}%)`, 542, top + index * 28 + 19, paint.ink)
      ])
    );
    return {
      height,
      parts: [shape('g', { transform: `translate(0 ${(height - 220) / 2})` }, round), ...list]
    };
  }
  // The score from -100 to 100, who it is made of, and every number from 0 to 10.
  function score(rows, whole, paint, { score: value, groups }) {
    const kinds = [
      ['unhappy', '0 to 6: unhappy'],
      ['neutral', '7 or 8: neutral'],
      ['happy', '9 or 10: happy']
    ];
    let from = 150;
    const strip = kinds.flatMap(([name, caption]) => {
      const wide = whole ? (groups[name] / whole) * 490 : 0;
      const at = from;
      from += wide;
      if (!wide) return [];
      return [
        shape(
          'rect',
          {
            x: at,
            y: 14,
            width: Math.max(2, wide - 2),
            height: 24,
            rx: 4,
            fill: paint.group(name)
          },
          [hint(said({ name: caption, total: groups[name] }, whole))]
        )
      ];
    });
    const list = kinds.flatMap(([name, caption], index) => [
      shape('rect', {
        x: 150 + index * 166,
        y: 52,
        width: 12,
        height: 12,
        rx: 3,
        fill: paint.group(name)
      }),
      words(`${caption}, ${share(groups[name], whole)}%`, 168 + index * 166, 63, paint.ink, { 'font-size': 12 })
    ]);
    const name = [
      words(value > 0 ? `+${value}` : String(value), 0, 48, paint.ink, {
        'font-size': 42,
        'font-weight': 600
      }),
      words('score', 2, 68, paint.quiet)
    ];
    const below = columns(
      rows.map((row, index) => ({
        ...row,
        group: index < 7 ? 'unhappy' : index < 9 ? 'neutral' : 'happy'
      })),
      whole,
      paint
    );
    return {
      height: below.height + 86,
      parts: [...name, ...strip, ...list, shape('g', { transform: 'translate(0 86)' }, below.parts)]
    };
  }

  // The words that come back most in written answers. The larger a word, the more people used it.
  const isCloud = question => ['short-text', 'long-text'].includes(question.type);
  const pen = document.createElement('canvas').getContext('2d');
  function cloud(rows, paint) {
    const font = paint === SCREEN ? getComputedStyle(document.body).fontFamily : 'Arial, Liberation Sans, sans-serif';
    const measure = (text, size) => {
      pen.font = `600 ${size}px ${font}`;
      return pen.measureText(text).width;
    };
    const { placed, height } = window.BrightdeskFormsCloud.place(rows, { width: WIDTH, measure });
    const most = rows[0].total;
    const parts = placed.map(({ name, total, size, x, y, width: wide, height: high }) =>
      shape('g', {}, [
        hint(`${name}: ${total}`),
        words(name, x + wide / 2, y + high * 0.78, total === most ? paint.main : total * 2 > most ? paint.ink : paint.quiet, {
          'font-size': size,
          'font-weight': 600,
          'text-anchor': 'middle'
        })
      ])
    );
    return { height, parts };
  }

  function plan(question, summary, paint) {
    if (isCloud(question)) return cloud(summary.counts, paint);
    const rows = summary.counts.map(({ name, total }) => ({
      name: question.type === 'rating' ? `${name} of ${question.levels}` : name,
      total
    }));
    if (question.type === 'nps') return score(rows, summary.answered, paint, summary);
    const kind = charts.kindOf(question);
    if (kind === 'columns') return columns(rows, summary.answered, paint);
    if (kind === 'bars') return bars(rows, summary.answered, paint);
    return pie(rows, summary.answered, paint, kind === 'ring' ? 0.62 : 0);
  }
  function draw(question, summary) {
    const { height, parts } = plan(question, summary, SCREEN);
    const picture = shape('svg', { viewBox: `0 0 ${WIDTH} ${height}`, role: 'img' }, parts);
    const all = summary.counts.map(row => (isCloud(question) ? `${row.name}: ${row.total}` : said(row, summary.answered))).join(', ');
    picture.setAttribute('aria-label', question.type === 'nps' ? `Score ${summary.score}. ${all}` : all);
    return picture;
  }

  // The chart as a PNG picture on white, with the question above it.
  async function save(question, summary, accent) {
    const paint = paper(accent);
    const { height, parts } = plan(question, summary, paint);
    const [wide, high] = [WIDTH + 48, height + 84];
    const whole = shape(
      'svg',
      {
        xmlns: 'http://www.w3.org/2000/svg',
        width: wide * 2,
        height: high * 2,
        viewBox: `0 0 ${wide} ${high}`,
        'font-family': 'Arial, Liberation Sans, sans-serif'
      },
      [
        shape('rect', { width: wide, height: high, fill: paint.back }),
        words(short(question.label, 70), 24, 38, paint.ink, {
          'font-size': 17,
          'font-weight': 600
        }),
        shape('g', { transform: 'translate(24 60)' }, parts)
      ]
    );
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(whole))}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), {
      width: wide * 2,
      height: high * 2
    });
    canvas.getContext('2d').drawImage(image, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    const link = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(blob),
      download: `${
        question.label
          .replace(/[^\p{L}\p{N} _-]+/gu, ' ')
          .trim()
          .slice(0, 80) || 'Chart'
      }.png`
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  return Object.freeze({ STYLES, draw, save });
})();
