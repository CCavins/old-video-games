/**
 * Map legend (each room is 10 columns x 3 rows; rooms tile the map):
 *  .  empty air            #  solid wall           _  floor
 *  ^  spikes               ~  loose floor          r  rubble
 *  t  floor + wall torch   |  floor + pillar       h  healing potion
 *  L  life potion (+max)   S  exit switch plate    E  exit door
 *  A-D gate (on floor)     a-d pressure plate opening the matching gate
 *  P  prince start         g  guard (see `guards`, row-major order)
 */
export interface GuardDef { skill: number; hp: number }

export interface LevelDef {
  name: string;
  theme: 0 | 1;
  map: string[];
  guards: GuardDef[];
  /** Frames a gate stays fully open after its plate is released. */
  gateTime: Record<string, number>;
}

const W10 = '##########';

export const LEVELS: LevelDef[] = [
  {
    name: 'The Dungeon Cells',
    theme: 0,
    guards: [{ skill: 0, hp: 3 }],
    gateTime: { A: 60 * 12 },
    map: [
      W10 + W10 + '#.~a_#####' + W10,
      '#_P_t_h_._' + '_____..___' + '___A______' + '_t__g_.__#',
      '#######__#' + '#####__###' + W10 + '######__.#',
      W10 + W10 + W10 + '#E__t_S__#',
      W10 + W10 + W10 + W10,
      W10 + W10 + W10 + W10,
    ],
  },
  {
    name: 'The Lower Dungeon',
    theme: 0,
    guards: [{ skill: 1, hp: 3 }, { skill: 1, hp: 3 }],
    gateTime: { B: 60 * 15 },
    map: [
      W10 + '####._____' + '_t__g__.__' + '___b___L_#',
      '#P_t_^^___' + '_____#####' + '#####.___#' + W10,
      W10 + W10 + '###._____#' + W10,
      W10 + '#.___~~___' + '__B_____##' + W10,
      '#E_S__g___' + '______^^##' + W10 + W10,
      W10 + W10 + W10 + W10,
    ],
  },
  {
    name: 'The Palace Halls',
    theme: 1,
    guards: [{ skill: 2, hp: 4 }, { skill: 1, hp: 3 }],
    gateTime: { C: 50 },
    map: [
      W10 + W10 + W10 + W10 + W10,
      W10 + W10 + W10 + W10 + W10,
      W10 + W10 + W10 + '##~#######' + '#####E_.##',
      W10 + '#####.____' + '____..____' + '__c____C__' + '_t__g__S_#',
      W10 + '#####_.###' + '####^^####' + W10 + W10,
      '#P__t_h___' + '__g_t__###' + W10 + W10 + W10,
    ],
  },
  {
    name: "The Sultan's Tower",
    theme: 1,
    guards: [{ skill: 2, hp: 4 }, { skill: 3, hp: 4 }, { skill: 3, hp: 5 }],
    gateTime: { D: 60 * 11 },
    map: [
      W10 + W10 + W10 + W10,
      '#P_t__g___' + '____^__.__' + '_^___L_###' + W10,
      W10 + '####.___##' + W10 + '####E.__##',
      W10 + '#.____####' + W10 + '#####_.###',
      '#t_d______' + '______g___' + '__D__..___' + '___g__tS_#',
      W10 + W10 + '#####^^###' + W10,
    ],
  },
];
