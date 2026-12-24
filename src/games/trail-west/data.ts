export const C = {
  black: '#000000', blue: '#0000aa', green: '#00aa00', cyan: '#00aaaa', red: '#aa0000', magenta: '#aa00aa',
  brown: '#aa5500', lgray: '#aaaaaa', dgray: '#555555', lblue: '#5555ff', lgreen: '#55ff55', lcyan: '#55ffff',
  lred: '#ff5555', lmag: '#ff55ff', yellow: '#ffff55', white: '#ffffff',
} as const;

export type LType = 'town' | 'river' | 'fort' | 'land' | 'raft' | 'end';
export type Art = 'town' | 'river' | 'fort' | 'spire' | 'bluff' | 'trees' | 'mountain' | 'flats' | 'gorge' | 'valley';

export interface Landmark {
  name: string;
  mile: number;
  type: LType;
  art: Art;
  depth?: number;
  width?: number;
  ferry?: number;
  talk: string[];
}

export const LANDMARKS: Landmark[] = [
  { name: 'Kesterton, Missouri', mile: 0, type: 'town', art: 'town', talk: ['Folks say the trail is two thousand miles. Folks also say a lot of things.'] },
  {
    name: 'Blue Fork River', mile: 102, type: 'river', art: 'river', depth: 3.0, width: 620, ferry: 5,
    talk: [
      'A boatman: "Spring melt runs her high. If she\'s over three feet, pay for my ferry and keep your flour dry."',
      'A widow: "Don\'t ford where the water runs fast and brown. My brother learned that the hard way."',
    ],
  },
  {
    name: 'Fort Calder', mile: 185, type: 'fort', art: 'fort',
    talk: [
      'A soldier: "Buy spare parts here. Past the dry country a wagon tongue costs more than a horse."',
      'A trader: "Keep your oxen fed and rested. A dead ox is a long walk."',
    ],
  },
  {
    name: 'Broadsand River', mile: 304, type: 'river', art: 'river', depth: 2.2, width: 1150, ferry: 8,
    talk: [
      'A scout: "Broadsand is a mile wide and an inch deep, mostly. Mostly."',
      'A girl with a bucket: "Boil the water if you can. Lots of folks are taking sick upstream."',
    ],
  },
  {
    name: 'Needle Rock', mile: 554, type: 'land', art: 'spire',
    talk: [
      'An old man: "You can see that rock for three days before you reach it. Seems to walk away from you."',
      'A preacher: "Carve your name on the stone if you like. Plenty have."',
    ],
  },
  {
    name: 'Owl Bluff', mile: 596, type: 'land', art: 'bluff',
    talk: [
      'A teamster: "Grass is thin from here on. Ration your feed and your food both."',
      'A mother: "My boy found wild berries in the draws below the bluff. Sweet as candy."',
    ],
  },
  {
    name: 'Fort Larkin', mile: 640, type: 'fort', art: 'fort',
    talk: [
      'A clerk: "Prices go up the farther west you get. Freight is dear."',
      'A blacksmith: "If your axle cracks out there, you\'ll wish you\'d bought two."',
    ],
  },
  {
    name: 'Hollow Spring', mile: 830, type: 'land', art: 'trees',
    talk: [
      'A traveler: "Best water on the whole trail. Fill every barrel you\'ve got."',
      'A hunter: "Bison graze north of here. Big meat, but you can only haul so much."',
    ],
  },
  {
    name: 'Windy Saddle Pass', mile: 932, type: 'land', art: 'mountain',
    talk: [
      'A guide: "The slope is gentle but the wind never quits. Warm clothes, friend."',
      'A tired father: "Snow can come any month up here. Don\'t dawdle."',
    ],
  },
  {
    name: 'Greenstone River', mile: 989, type: 'river', art: 'river', depth: 4.6, width: 400, ferry: 10,
    talk: [
      'A ferryman: "Greenstone is deep and cold. My raft or a long swim, your choice."',
      'A drover: "Caulk the wagon tight if you float. Pitch the seams twice."',
    ],
  },
  {
    name: 'Fort Breck', mile: 1151, type: 'fort', art: 'fort',
    talk: [
      'A captain: "Beyond the flats the trail forks a dozen ways. Keep the sun on your left in the morning."',
      'A cook: "Bare bones rations will keep you moving, but not for long."',
    ],
  },
  {
    name: 'Soda Flats', mile: 1208, type: 'land', art: 'flats',
    talk: [
      'A stranger: "Water here tastes like soap and bites like a snake. Don\'t let the oxen drink."',
      'A child: "The ground sparkles! Pa says it\'s salt."',
    ],
  },
  {
    name: 'Fort Haven', mile: 1288, type: 'fort', art: 'fort',
    talk: [
      'A missionary: "You are past halfway now. The hardest miles are still ahead."',
      'A trapper: "Trade your extra bullets for flour. Game gets scarce in the high country."',
    ],
  },
  {
    name: 'Coiling River', mile: 1470, type: 'river', art: 'river', depth: 5.5, width: 980, ferry: 12,
    talk: [
      'A guide: "The Coiling twists back on itself four times. Pick your crossing careful."',
      'A soldier: "Lost a whole wagon here last month. The ferry is worth every penny."',
    ],
  },
  {
    name: 'Grey Pine Range', mile: 1630, type: 'land', art: 'mountain',
    talk: [
      'A woodcutter: "Rough climb, rough descent. Check your wheels before you start down."',
      'A traveler: "Snow by October up here, sure as sunrise."',
    ],
  },
  {
    name: 'Fort Willet', mile: 1720, type: 'fort', art: 'fort',
    talk: [
      'A pilot: "At Thunder Gorge the road ends. You\'ll raft the last stretch down the rapids."',
      'A trader: "Steer clear of the rocks in the gorge. The river doesn\'t forgive."',
    ],
  },
  {
    name: 'Thunder Gorge', mile: 1880, type: 'raft', art: 'gorge',
    talk: ['The roar of the rapids drowns out every word.'],
  },
  { name: 'Valley of Plenty', mile: 2000, type: 'end', art: 'valley', talk: ['Welcome home.'] },
];

export const TOTAL_MILES = 2000;

export const NAMES = [
  'Ezra', 'Clara', 'Silas', 'Mabel', 'Hiram', 'Ada', 'Jonah', 'Etta', 'Amos', 'Lydia', 'Caleb', 'Nell',
  'Abner', 'Ruth', 'Gideon', 'Hattie', 'Wyatt', 'Cora', 'Levi', 'Ione', 'Josiah', 'Opal', 'Eli', 'Bess',
  'Otis', 'Pearl', 'Moses', 'Ivy', 'Rufus', 'Dora', 'Asa', 'Willa',
];

export const DISEASES = ['dysentery', 'cholera', 'measles', 'typhoid', 'a fever', 'exhaustion', 'a broken arm'];

export const PROFS = [
  { name: 'banker', money: 1600, mult: 1, desc: 'a banker from the city' },
  { name: 'carpenter', money: 800, mult: 2, desc: 'a carpenter from Ohio' },
  { name: 'farmer', money: 400, mult: 3, desc: 'a farmer from Illinois' },
];

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const PACES = ['steady', 'strenuous', 'grueling'];
export const RATIONS = ['filling', 'meager', 'bare bones'];

/** Inventory slots. */
export const OX = 0, FOOD = 1, CLOTH = 2, AMMO = 3, WHEEL = 4, AXLE = 5, TONGUE = 6;

export interface Item { name: string; price: number; step: number; max: number; advice: string }
/** Prices are per inventory unit (one ox, one lb, one set, one bullet, one part). */
export const ITEMS: Item[] = [
  { name: 'Oxen', price: 20, step: 2, max: 20, advice: 'Oxen are sold by the yoke, two to a yoke. I recommend at least three yoke.' },
  { name: 'Food', price: 0.2, step: 50, max: 2000, advice: 'I\'d say 200 pounds of flour, bacon and beans per person to start.' },
  { name: 'Clothing', price: 10, step: 1, max: 30, advice: 'Mountain nights are bitter. Take two sets of clothes per person.' },
  { name: 'Ammunition', price: 0.1, step: 20, max: 2000, advice: 'Bullets come twenty to a box. You\'ll want them for hunting.' },
  { name: 'Wheels', price: 10, step: 1, max: 3, advice: 'A spare wheel can save weeks. Wagon carries three of each part.' },
  { name: 'Axles', price: 10, step: 1, max: 3, advice: 'Axles crack on rocky ground. One or two spares is wise.' },
  { name: 'Tongues', price: 10, step: 1, max: 3, advice: 'The tongue hitches your oxen. A spare is cheap insurance.' },
];

export const TEMPS = [22, 28, 38, 52, 63, 73, 82, 79, 68, 55, 40, 28];

export const LEARN = [
  'In 1848 thousands of families sold their farms, packed a wagon, and set out from Missouri for the green valleys of the far West.',
  'The trail runs two thousand miles across prairie, desert and mountains. You must cross rivers, buy and trade supplies, and hunt along the way.',
  'Disease, accidents and weather take many travelers. Rest when your party is sick, keep your rations up, and try to beat the winter snows.',
];

export interface AnimalKind { name: string; spd: number; lbs: number; hp: number; w: number; h: number }
export const ANIMALS: AnimalKind[] = [
  { name: 'rabbit', spd: 85, lbs: 3, hp: 1, w: 7, h: 5 },
  { name: 'deer', spd: 62, lbs: 60, hp: 1, w: 15, h: 12 },
  { name: 'bison', spd: 34, lbs: 400, hp: 2, w: 22, h: 14 },
  { name: 'bear', spd: 44, lbs: 120, hp: 2, w: 16, h: 12 },
];

export function wrapText(s: string, max: number): string[] {
  const out: string[] = [];
  for (const para of s.split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      if (!line) line = w;
      else if ((line + ' ' + w).length <= max) line += ' ' + w;
      else { out.push(line); line = w; }
    }
    out.push(line);
  }
  return out;
}
