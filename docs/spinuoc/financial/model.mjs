// Three-year projection. Every number below is a hypothesis unless a source is named.
// There is no income today. Usage: node docs/spinuoc/financial/model.mjs  (rewrites the CSV and prints the tables)
import { writeFileSync } from 'node:fs';

/** Employer's social security in 2026: 30.65 % (common 23.60, unemployment 5.50, FOGASA 0.20, training 0.60, MEI 0.75) + about 1.5 % for work accidents. */
const SOCIAL = 0.3215;
const PRICE = { university: 9000, onPremises: 16000, centre: 900, teacher: 96, reviewedMinute: 9 };
const REVIEW_COST = 6; // paid to a professional describer, per finished minute

// customers at the end of each year; new ones are counted for half of their first year
const scenarios = {
  conservador: { university: [0, 2, 4], onPremises: [0, 0, 1], centre: [0, 5, 12], teacher: [10, 40, 90], minutes: [0, 300, 900], churn: 0.2,
    people: [0.25, 0.5, 1], salary: 26000 },
  base: { university: [1, 5, 11], onPremises: [0, 1, 3], centre: [2, 15, 40], teacher: [30, 150, 400], minutes: [200, 1500, 5000], churn: 0.12,
    people: [0.5, 1.5, 2.5], salary: 28000 },
  optimista: { university: [2, 10, 24], onPremises: [0, 3, 7], centre: [5, 40, 110], teacher: [60, 400, 1200], minutes: [500, 5000, 16000], churn: 0.08,
    people: [1, 3, 5], salary: 30000 },
};

const other = (year, s) => {
  const universities = s.university[year] + s.onPremises[year];
  return {
    'pruebas pagadas con personas ciegas o con baja visión': [2400, 3600, 5000][year], // 40 € per person-hour
    'auditoría de accesibilidad y seguridad': [1500, 6000, 9000][year],
    'gestoría, seguro, constitución y marca': [2600, 2800, 3200][year],
    'alojamiento, correo y herramientas': [400, 1200, 2400][year], // analysis runs on the customer's computer
    'viajes y venta': [600, 1500, 3000][year] + 250 * universities,
    'implantación y soporte externos': 600 * universities,
  };
};

const rows = [];
const euros = (n) => `${Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' })} €`;
const summary = {};
for (const [name, s] of Object.entries(scenarios)) {
  let cash = 0;
  let lowest = 0;
  summary[name] = [];
  for (const year of [0, 1, 2]) {
    const paid = (k) => {
      const before = year ? s[k][year - 1] * (1 - s.churn) : 0;
      return before + Math.max(0, s[k][year] - before) / 2;
    };
    const income = {
      'licencias de universidad': paid('university') * PRICE.university,
      'licencias en servidor propio': paid('onPremises') * PRICE.onPremises,
      'licencias de centro': paid('centre') * PRICE.centre,
      'suscripciones de profesor': paid('teacher') * PRICE.teacher,
      'minutos con revisión profesional': s.minutes[year] * PRICE.reviewedMinute,
    };
    const cost = {
      'personal (con Seguridad Social)': s.people[year] * s.salary * (1 + SOCIAL),
      'pago a audiodescriptores': s.minutes[year] * REVIEW_COST,
      ...other(year, s),
    };
    const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
    const result = sum(income) - sum(cost);
    cash += result;
    lowest = Math.min(lowest, cash);
    for (const [type, o] of [['ingreso', income], ['coste', cost]]) for (const [k, v] of Object.entries(o)) rows.push([name, year + 1, type, k, Math.round(v)]);
    const fixed = sum(cost) - cost['pago a audiodescriptores'];
    const besides = sum(income) - income['licencias de universidad'] - income['licencias en servidor propio'] - cost['pago a audiodescriptores'];
    const n = s.university[year] + s.onPremises[year];
    summary[name].push({ income: sum(income), cost: sum(cost), result, cash, institutions: n, needed: n ? (fixed - besides) / n : null });
  }
  summary[name].lowest = lowest;
}
writeFileSync(new URL('projection.csv', import.meta.url), ['escenario,año,tipo,concepto,euros', ...rows.map((r) => r.map((c) => (/,/u.test(String(c)) ? `"${c}"` : c)).join(','))].join('\n') + '\n');

for (const [name, years] of Object.entries(summary)) {
  console.log(`\n**${name}** (caja mínima acumulada: ${euros(years.lowest)})\n\n| | Año 1 | Año 2 | Año 3 |\n| --- | ---: | ---: | ---: |`);
  const line = (label, f) => console.log(`| ${label} | ${years.map(f).join(' | ')} |`);
  line('Instituciones clientes al cierre', (y) => y.institutions);
  line('Ingresos', (y) => euros(y.income));
  line('Costes', (y) => euros(y.cost));
  line('Resultado', (y) => euros(y.result));
  line('Caja acumulada', (y) => euros(y.cash));
  line('Precio por institución que cubriría los costes', (y) => (y.needed === null ? 'no aplica' : euros(Math.max(0, y.needed))));
}
// How many institutions at the list price cover a minimal, stable team.
const team = 1.5 * 28000 * (1 + SOCIAL) + 3600 + 6000 + 2800 + 1200 + 1500;
console.log(`\nEquipo mínimo estable (1,5 personas): ${euros(team)} al año.`);
for (const n of [5, 8, 10, 15, 20]) console.log(`| ${n} | ${euros(team / n + 850)} |`);
console.log(`Universidades a ${PRICE.university} € para cubrirlo solo con licencias: ${Math.ceil(team / (PRICE.university - 850))}`);
