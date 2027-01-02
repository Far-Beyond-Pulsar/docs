/**
 * Outline gear trains turning behind the page while developer mode is on.
 *
 * Every gear has the same tooth module, so any two can mesh. A gear is placed
 * against its driver at the sum of their pitch radii, phased so a tooth sits in
 * a gap, and turns the other way with the same time per tooth.
 */

const MODULE = 9;
const SECONDS_PER_TOOTH = 1.1;

type Link = { from: number; angle: number; teeth: number };
type Train = { style: React.CSSProperties; teeth: number; links: Link[] };
type Gear = { x: number; y: number; teeth: number; phase: number; turn: 1 | -1 };

const TRAINS: Train[] = [
  {
    style: { top: "17%", right: "4%" },
    teeth: 26,
    links: [
      { from: 0, angle: 148, teeth: 13 },
      { from: 1, angle: 82, teeth: 18 },
    ],
  },
  {
    style: { bottom: "2%", left: "1%" },
    teeth: 30,
    links: [
      { from: 0, angle: -28, teeth: 14 },
      { from: 1, angle: -74, teeth: 10 },
    ],
  },
  { style: { bottom: "9%", right: "19%" }, teeth: 12, links: [{ from: 0, angle: 24, teeth: 20 }] },
  { style: { top: "44%", left: "17%" }, teeth: 11, links: [{ from: 0, angle: -40, teeth: 16 }] },
];

function place(train: Train): Gear[] {
  const gears: Gear[] = [{ x: 0, y: 0, teeth: train.teeth, phase: 0, turn: 1 }];
  for (const link of train.links) {
    const driver = gears[link.from];
    const angle = (link.angle * Math.PI) / 180;
    const distance = (MODULE * (driver.teeth + link.teeth)) / 2;
    // How far past a driver tooth the contact point is, in teeth.
    const past = ((angle - driver.phase) * driver.teeth) / (2 * Math.PI);
    const fraction = past - Math.floor(past);
    gears.push({
      x: driver.x + distance * Math.cos(angle),
      y: driver.y + distance * Math.sin(angle),
      teeth: link.teeth,
      phase: angle + Math.PI + (2 * Math.PI * fraction - Math.PI) / link.teeth,
      turn: driver.turn === 1 ? -1 : 1,
    });
  }
  return gears;
}

function outline(teeth: number, phase: number) {
  const pitch = (2 * Math.PI) / teeth;
  const radius = (MODULE * teeth) / 2;
  const tip = radius + MODULE * 0.9;
  const root = radius - MODULE * 1.15;
  const at = (r: number, a: number) =>
    `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
  let path = `M ${at(root, phase - 0.32 * pitch)}`;
  for (let i = 0; i < teeth; i++) {
    const c = phase + i * pitch;
    path += ` L ${at(tip, c - 0.15 * pitch)} A ${tip} ${tip} 0 0 1 ${at(tip, c + 0.15 * pitch)}`;
    path += ` L ${at(root, c + 0.32 * pitch)} A ${root} ${root} 0 0 1 ${at(root, c + 0.68 * pitch)}`;
  }
  return `${path} Z`;
}

function GearShape({ gear }: { gear: Gear }) {
  const radius = (MODULE * gear.teeth) / 2;
  const rim = radius - MODULE * 2.4;
  const hub = Math.max(7, radius * 0.17);
  const spokes = gear.teeth > 16 ? 6 : 4;
  return (
    <g transform={`translate(${gear.x} ${gear.y})`}>
      <g
        className="dev-gear"
        style={{
          animationDuration: `${gear.teeth * SECONDS_PER_TOOTH}s`,
          animationDirection: gear.turn === 1 ? "normal" : "reverse",
        }}
      >
        <path d={outline(gear.teeth, gear.phase)} />
        {rim > hub + 8 && <circle r={rim} />}
        <circle r={hub} />
        <circle r={hub * 0.4} />
        {rim > hub + 8 &&
          Array.from({ length: spokes }, (_, i) => {
            const a = (i * 2 * Math.PI) / spokes;
            return (
              <line
                key={i}
                x1={hub * Math.cos(a)}
                y1={hub * Math.sin(a)}
                x2={rim * Math.cos(a)}
                y2={rim * Math.sin(a)}
              />
            );
          })}
      </g>
    </g>
  );
}

export default function DevGears() {
  return (
    <div className="dev-gears" aria-hidden="true">
      {TRAINS.map((train, i) => (
        <svg key={i} width="1" height="1" style={train.style}>
          {place(train).map((gear, j) => (
            <GearShape key={j} gear={gear} />
          ))}
        </svg>
      ))}
    </div>
  );
}
