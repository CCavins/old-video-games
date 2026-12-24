import type { GameMeta } from '../shared/types';

export const GAMES: GameMeta[] = [
  {
    id: 'klondike', title: 'Klondike Table', year: '1990', genre: 'Cards',
    blurb: 'The office classic. Build four suits from ace to king, draw one or three, and chase a high score.',
    controls: 'Click or drag cards. Double-click sends a card home. D: draw 1/3. U: undo. N: new deal.',
    width: 640, height: 480, colors: ['#0b6b2e', '#083d1c'], load: () => import('./klondike/index'),
  },
  {
    id: 'freecell', title: 'Free Cell Table', year: '1991', genre: 'Cards',
    blurb: 'Every deal is open. Use four free cells to shuffle columns home. Almost every game can be won.',
    controls: 'Click or drag cards. Double-click sends a card home. U: undo. N: new deal.',
    width: 640, height: 480, colors: ['#11683a', '#0a2f1d'], load: () => import('./freecell/index'),
  },
  {
    id: 'minefield', title: 'Minefield', year: '1990', genre: 'Puzzle',
    blurb: 'Clear the field without touching a mine. Numbers tell you how many mines are nearby.',
    controls: 'Left click: reveal. Right click: flag. Both/middle on a number: chord. 1-3: difficulty.',
    width: 640, height: 480, colors: ['#9aa3ad', '#3a4250'], load: () => import('./minefield/index'),
  },
  {
    id: 'crate-push', title: 'Crate Push', year: '1984', genre: 'Puzzle',
    blurb: 'A warehouse keeper pushes crates onto marked spots. Crates never pull. Think ahead.',
    controls: 'Arrows: move. U/Backspace: undo. R: restart level. [ ]: change level.',
    width: 320, height: 240, colors: ['#b5651d', '#3b2410'], load: () => import('./crate-push/index'),
  },
  {
    id: 'cliff-walkers', title: 'Cliff Walkers', year: '1991', genre: 'Puzzle',
    blurb: 'Tiny walkers march blindly toward danger. Give them jobs (dig, build, block, float) to lead them home.',
    controls: 'Click a skill, then click a walker. +/-: release rate. Space: pause. N: nuke.',
    width: 320, height: 240, colors: ['#2a7de1', '#0a1f45'], load: () => import('./cliff-walkers/index'),
  },
  {
    id: 'brick-breaker', title: 'Brick Breaker', year: '1987', genre: 'Arcade',
    blurb: 'Bounce the energy ball, break every brick, and catch power-ups as they fall.',
    controls: 'Mouse or arrows: move. Click/Space: launch.',
    width: 320, height: 240, colors: ['#e23d8f', '#2a0b3a'], load: () => import('./brick-breaker/index'),
  },
  {
    id: 'star-swarm', title: 'Star Swarm', year: '1981', genre: 'Arcade',
    blurb: 'An alien formation dives from the stars. Hold the line with one ship and a fast trigger.',
    controls: 'Arrows: move. Space/Z: fire.',
    width: 320, height: 240, colors: ['#22d3ee', '#05081a'], load: () => import('./star-swarm/index'),
  },
  {
    id: 'rock-field', title: 'Rock Field', year: '1980', genre: 'Arcade',
    blurb: 'Vector rocks and a lonely ship. Split the boulders, dodge the saucers, use hyperspace sparingly.',
    controls: 'Left/Right: rotate. Up: thrust. Space: fire. Shift: hyperspace.',
    width: 640, height: 480, colors: ['#e5e7eb', '#0a0a0a'], load: () => import('./rock-field/index'),
  },
  {
    id: 'maze-chase', title: 'Maze Chase', year: '1981', genre: 'Arcade',
    blurb: 'Gobble every dot in the maze while four ghosts hunt you. Power pellets turn the tables.',
    controls: 'Arrows: steer.',
    width: 224, height: 288, colors: ['#facc15', '#0b0b3b'], load: () => import('./maze-chase/index'),
  },
  {
    id: 'block-drop', title: 'Block Drop', year: '1989', genre: 'Arcade',
    blurb: 'Falling four-block pieces. Complete rows to clear them. It only gets faster.',
    controls: 'Left/Right: move. Up/X: rotate. Z: rotate back. Down: soft drop. Space: hard drop. C: hold.',
    width: 320, height: 240, colors: ['#8b5cf6', '#140a33'], load: () => import('./block-drop/index'),
  },
  {
    id: 'serpent', title: 'Serpent', year: '1982', genre: 'Arcade',
    blurb: 'Eat, grow, and never bite your own tail. Speed climbs with every meal.',
    controls: 'Arrows / WASD: steer.',
    width: 320, height: 240, colors: ['#4ade80', '#062814'], load: () => import('./serpent/index'),
  },
  {
    id: 'paddle-duel', title: 'Paddle Duel', year: '1976', genre: 'Arcade',
    blurb: 'Two paddles, one ball, first to eleven. Play the computer or a friend on the same keyboard.',
    controls: 'Player 1: W/S or mouse. Player 2: Up/Down. 1/2: one or two players.',
    width: 320, height: 240, colors: ['#f8fafc', '#111827'], load: () => import('./paddle-duel/index'),
  },
  {
    id: 'bomb-grid', title: 'Bomb Grid', year: '1990', genre: 'Arcade',
    blurb: 'Drop bombs, blast walls, grab power-ups, and be the last bomber standing in the arena.',
    controls: 'Arrows: move. Space/X: drop bomb.',
    width: 320, height: 240, colors: ['#f97316', '#3b1404'], load: () => import('./bomb-grid/index'),
  },
  {
    id: 'missile-watch', title: 'Missile Watch', year: '1980', genre: 'Arcade',
    blurb: 'Incoming warheads rain on six cities. Aim your interceptors and catch them in the blast.',
    controls: 'Mouse: aim. Click or 1/2/3: fire from a battery.',
    width: 320, height: 240, colors: ['#ef4444', '#1a0606'], load: () => import('./missile-watch/index'),
  },
  {
    id: 'lunar-lander', title: 'Lunar Lander', year: '1979', genre: 'Arcade',
    blurb: 'Set your module down gently on a pad before the fuel runs out. Tougher pads score more.',
    controls: 'Left/Right: rotate. Up/Space: thrust.',
    width: 640, height: 480, colors: ['#cbd5e1', '#020617'], load: () => import('./lunar-lander/index'),
  },
  {
    id: 'trail-west', title: 'Trail West', year: '1985', genre: 'Adventure',
    blurb: '1848: outfit a wagon in Missouri and lead your family two thousand miles to the Pacific.',
    controls: 'Number keys / click: choose. Enter: continue. Hunting: arrows aim, Space shoots.',
    width: 320, height: 200, colors: ['#d97706', '#3a1d04'], load: () => import('./trail-west/index'),
  },
  {
    id: 'city-mayor', title: 'City Mayor', year: '1989', genre: 'Simulation',
    blurb: 'Zone neighborhoods, lay roads and power, balance the budget, and survive the odd disaster.',
    controls: 'Pick a tool, click/drag on the map. Arrows/WASD: scroll. Space: pause time.',
    width: 640, height: 480, colors: ['#38bdf8', '#0c2a3d'], load: () => import('./city-mayor/index'),
  },
  {
    id: 'sand-command', title: 'Sand Command', year: '1992', genre: 'Strategy',
    blurb: 'Harvest crystal in the desert, build a base, and crush the rival house in real time.',
    controls: 'Left click/drag: select. Right click: move/attack. Sidebar: build. Arrows: scroll.',
    width: 640, height: 480, colors: ['#eab308', '#3d2a05'], load: () => import('./sand-command/index'),
  },
  {
    id: 'palace-escape', title: 'Palace Escape', year: '1989', genre: 'Adventure',
    blurb: 'Locked in the sultan\u2019s dungeon with one hour left. Run, leap, climb, and duel your way out.',
    controls: 'Arrows: run/climb/crouch. Up: jump. Shift+arrow: careful step. Space: strike. Down in a duel: block.',
    width: 320, height: 200, colors: ['#60a5fa', '#0f1b3d'], load: () => import('./palace-escape/index'),
  },
  {
    id: 'scene-studio', title: 'Scene Studio', year: '1995', genre: 'Creative',
    blurb: 'Your own cartoon studio: pick a backdrop, stamp props, animate characters, add balloons and sound.',
    controls: 'Click tools on the toolbar, click the stage to place. Space: play/stop. Del: remove selected.',
    width: 640, height: 480, colors: ['#f43f5e', '#2b0712'], load: () => import('./scene-studio/index'),
  },
  {
    id: 'pinball', title: 'Pinball', year: '1979', genre: 'Arcade',
    blurb: 'A classic flipper table: pop bumpers, drop targets, rollover lanes and a bonus multiplier. Three balls.',
    controls: 'Left Shift / Z: left flipper. Right Shift / /: right flipper. Hold Down/Space: pull plunger, release to launch. T: nudge.',
    width: 320, height: 480, colors: ['#e879f9', '#1e0b36'], load: () => import('./pinball/index'),
  },
  {
    id: 'road-hopper', title: 'Road Hopper', year: '1981', genre: 'Arcade',
    blurb: 'Hop across five lanes of traffic and a rushing river to fill every home bay before time runs out.',
    controls: 'Arrows / WASD: hop one space.',
    width: 224, height: 256, colors: ['#84cc16', '#0b2a12'], load: () => import('./road-hopper/index'),
  },
  {
    id: 'tile-pairs', title: 'Tile Pairs', year: '1986', genre: 'Puzzle',
    blurb: 'Clear a towering stack of carved tiles, two matching free tiles at a time. Every deal is solvable.',
    controls: 'Click two matching free tiles to remove them. H: hint. U: undo. S: shuffle. N: new layout. G: give up.',
    width: 640, height: 480, colors: ['#34d399', '#06261b'], load: () => import('./tile-pairs/index'),
  },
];

export const GENRES = ['All', 'Arcade', 'Puzzle', 'Cards', 'Strategy', 'Simulation', 'Adventure', 'Creative'] as const;

export const gameById = (id: string): GameMeta | undefined => GAMES.find((g) => g.id === id);
