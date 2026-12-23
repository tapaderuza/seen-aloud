// What the reader would give for a simple slide, table or bar chart.
const phrase = (text, x, y, h = 26) => ({ text, conf: 95, box: { x0: x, y0: y, x1: x + Math.max(20, text.length * h * 0.5), y1: y + h } });
const frame = (phrases, shapes = []) => ({ width: 1280, height: 720, phrases, shapes, flatness: 0.9, unread: [] });
export const READ = {
  slide: (lines) => frame(lines.map((l, i) => phrase(l, 100, 60 + i * 90, i ? 28 : 44))),
  table: (rows) => frame(rows.flatMap((r, i) => r.map((c, j) => phrase(c, 100 + j * 330, 160 + i * 70)))),
  chart: ({ title, data, unit = '' }) => {
    const top = Math.max(...data.map(([, v]) => v));
    const phrases = [phrase(title, 80, 40, 44)];
    const shapes = data.map(([label, v], i) => {
      const [x, height, value] = [120 + i * 210, (380 * v) / top, `${v}${unit}`];
      phrases.push(phrase(value, x + 55 - value.length * 6.5, 566 - height), phrase(label, x + 55 - label.length * 6.5, 612));
      return { box: { x0: x, y0: 600 - height, x1: x + 110, y1: 600 }, fill: 1, color: [40, 90, 180] };
    });
    return frame(phrases, shapes);
  },
};
