import type { SeatingStyle } from '../data/venues';

/** Small line icons, after the ones on the capacity chart. */
export function StyleIcon({ style }: { style: SeatingStyle }) {
  const dot = (x: number, y: number, k: string | number) => <circle key={k} cx={x} cy={y} r={1.6} />;
  let body: JSX.Element[] = [];
  switch (style) {
    case 'theatre':
      body = [0, 1, 2, 3].flatMap((r) => [0, 1, 2, 4, 5, 6].map((c) => dot(7 + c * 4.3, 12 + r * 5.5, `${r}${c}`)));
      body.push(<rect key="s" x={10} y={3} width={20} height={3} rx={1} />);
      break;
    case 'classroom':
      body = [0, 1, 2].flatMap((r) => [
        <rect key={`t${r}`} x={7} y={11 + r * 9} width={26} height={2.4} rx={1} />,
        ...[0, 1, 2, 3, 4].map((c) => dot(9 + c * 5.5, 16.5 + r * 9, `${r}${c}`)),
      ]);
      body.push(<rect key="s" x={12} y={3} width={16} height={3} rx={1} />);
      break;
    case 'cluster':
      body = [
        [11, 13],
        [29, 13],
        [11, 30],
        [29, 30],
      ].flatMap(([x, y], i) => [
        <circle key={`t${i}`} cx={x} cy={y} r={4} />,
        ...[0, 1, 2, 3, 4, 5].map((k) => dot(x + Math.cos((k * Math.PI) / 3) * 7, y + Math.sin((k * Math.PI) / 3) * 7, `${i}${k}`)),
      ]);
      break;
    case 'ushape':
      body = [
        <path key="u" d="M10 8 V32 H30 V8" fill="none" strokeWidth={2.6} stroke="currentColor" />,
        ...[0, 1, 2, 3, 4].map((k) => dot(5.5, 9 + k * 5.5, `l${k}`)),
        ...[0, 1, 2, 3, 4].map((k) => dot(34.5, 9 + k * 5.5, `r${k}`)),
        ...[0, 1, 2, 3].map((k) => dot(13 + k * 4.7, 36.5, `b${k}`)),
      ];
      break;
    case 'boardroom':
      body = [
        <rect key="t" x={13} y={8} width={14} height={24} rx={1.5} fill="none" strokeWidth={2.4} stroke="currentColor" />,
        ...[0, 1, 2, 3, 4].map((k) => dot(8.5, 10 + k * 5, `l${k}`)),
        ...[0, 1, 2, 3, 4].map((k) => dot(31.5, 10 + k * 5, `r${k}`)),
        dot(20, 4, 'h'),
        dot(20, 36, 'f'),
      ];
      break;
    case 'reception':
      body = [
        [12, 12],
        [28, 14],
        [14, 28],
        [29, 29],
      ].flatMap(([x, y], i) => [
        <circle key={`t${i}`} cx={x} cy={y} r={3} />,
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => <circle key={`${i}${k}`} cx={x + Math.cos((k * Math.PI) / 4) * 5.8} cy={y + Math.sin((k * Math.PI) / 4) * 5.8} r={1} />),
      ]);
      break;
  }
  return (
    <svg className="style-icon" viewBox="0 0 40 40" fill="currentColor" aria-hidden>
      {body}
    </svg>
  );
}
